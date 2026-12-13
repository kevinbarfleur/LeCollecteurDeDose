import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { acquireSeasonBotInstance, judgeHolder } from '../../twitch-bot/season-bot-instance.mjs'

// The bot's hold on its channel (twitch-bot/season-bot-instance.mjs). On December 12, 2026 the
// connection of its lock dropped at 9:10 and the bot stopped for good until restarted by hand. On
// December 13 at 2:15 the retake found the lock still held by the bot's own former session (the server
// had not seen the cut) and stopped the bot. The lease (db/neon/035) now tells whose session holds the
// lock and whether it still lives. The same cuts against a real database: tools/bot/lease-scenarios.mjs.

/**
 * A fake Postgres: one lock, one lease, sessions numbered by the server. `lock.holder` is the session
 * holding the lock; `sessions` are the sessions the server keeps open, with their owner's connection.
 */
function fakeDatabase() {
  const state = { lock: null, lease: null, refuse: 0, listenFails: 0, listens: 0, terminated: [], clients: [], open: new Map(), now: 0 }
  let numbers = 100
  const release = pid => { if (state.lock === pid) state.lock = null; state.open.delete(pid) }
  const createClient = () => {
    const client = new EventEmitter()
    client.ended = false
    client.mute = false
    client.connect = async () => {
      if (state.refuse > 0) { state.refuse--; throw Object.assign(new Error('unreachable'), { code: 'ENOTFOUND' }) }
      client.pid = ++numbers
      state.open.set(client.pid, client)
    }
    client.query = async (sql, params = []) => {
      if (client.ended) throw Object.assign(new Error('Connection terminated'), { code: 'ECONNRESET' })
      // What pg throws when query_timeout runs out: no code, only the message
      if (client.mute) throw new Error('Query read timeout')
      if (sql.includes('INSERT INTO collector.bot_lease')) {
        if (state.lock !== null && state.lock !== client.pid) return { rows: [], rowCount: 0 }
        state.lock = client.pid
        const [channel, instance, seat, host, version] = params
        state.lease = { channel, instance, seat, host, version, pid: client.pid, started: client.pid, beat: state.now, at: state.now }
        return { rows: [{ pid: client.pid, backend_start: client.pid }], rowCount: 1 }
      }
      if (sql.includes('FROM pg_locks')) {
        if (state.lock === null) return { rows: [] }
        const lease = state.lease
        return { rows: [{ pid: state.lock, started: state.lock, instance: lease?.instance, seat: lease?.seat, host: lease?.host, version: lease?.version,
          lease_pid: lease?.pid, lease_start: lease?.started, acquired_at: null, silent_ms: lease ? state.now - lease.beat : null }] }
      }
      if (sql.includes('pg_terminate_backend')) {
        const pid = params[0]
        state.terminated.push(pid)
        const owner = state.open.get(pid)
        if (!owner) return { rows: [{ closed: false }] }
        release(pid)
        // The server closes the session: its connection hears it, if it still listens
        if (!owner.ended) { owner.ended = true; owner.emit('error', Object.assign(new Error('terminated'), { code: '57P01' })) }
        return { rows: [{ closed: true }] }
      }
      if (sql.includes('UPDATE collector.bot_lease')) {
        const lease = state.lease
        if (!lease || lease.pid !== client.pid || lease.instance !== params[1]) return { rows: [], rowCount: 0 }
        lease.beat = state.now
        return { rows: [], rowCount: 1 }
      }
      if (sql.includes('DELETE FROM collector.bot_lease')) {
        if (state.lease?.instance === params[1]) state.lease = null
        return { rows: [], rowCount: 1 }
      }
      if (sql.includes('LISTEN')) {
        if (state.listenFails > 0) { state.listenFails--; throw new Error('Query read timeout') }
        state.listens++
      }
      return { rows: [], rowCount: 0 }
    }
    client.end = async () => {
      if (client.ended) return
      client.ended = true
      release(client.pid)
      client.emit('end')
    }
    state.clients.push(client)
    return client
  }
  const holderClient = () => state.open.get(state.lock)
  /** The network drops the current connection, and the server sees it: the lock goes. */
  const drop = () => {
    const client = holderClient()
    client.ended = true
    release(client.pid)
    client.emit('error', Object.assign(new Error('reset'), { code: 'ECONNRESET' }))
  }
  /** The network is cut on the bot's side only: the server keeps its session, and the lock with it. */
  const cut = () => {
    const client = holderClient()
    client.ended = true
    client.emit('error', Object.assign(new Error('reset'), { code: 'ECONNRESET' }))
  }
  /** Another bot, on another PC, takes the lock (it is free) and keeps its lease fresh. */
  const otherBot = (host = 'PC-B') => {
    const pid = ++numbers
    state.open.set(pid, { ended: false, emit() {} })
    state.lock = pid
    state.lease = { channel: 'les_doseurs', instance: 'other', seat: host + '/x/app', host, version: '0.4.17', pid, started: pid, beat: state.now, at: state.now }
    return pid
  }
  return { state, createClient, drop, cut, otherBot }
}

const PLACE = { host: 'PC-A', seat: 'PC-A/admin/app' }
const options = (db, more = {}) => ({ delays: [1, 1, 1], heartbeatMs: 60_000, createClient: db.createClient, place: PLACE, ...more })
const URL_ = 'postgres://x@ep-a.eu.neon.tech/db'
const tick = () => new Promise(resolve => setTimeout(resolve, 5))
const until = async test => { for (let i = 0; i < 300 && !test(); i++) await tick() }

test('a dropped connection is taken back, and the bot keeps listening', async () => {
  const db = fakeDatabase()
  const heard = []
  let lost = false
  const instance = await acquireSeasonBotInstance(URL_, 'les_doseurs', () => { lost = true },
    { dropped: code => heard.push(`dropped ${code}`), retaken: attempts => heard.push(`retaken ${attempts}`) }, options(db))
  await instance.listenForEvents(() => {}, () => {}, () => {}, () => {})
  assert.equal(db.state.listens, 1)
  db.drop()
  assert.equal(instance.owns(), false, 'it does nothing while taking the lock back')
  assert.equal(await instance.check(), false)
  await until(() => heard.includes('retaken 1'))
  assert.deepEqual(heard, ['dropped ECONNRESET', 'retaken 1'])
  assert.equal(await instance.check(), true)
  assert.equal(instance.owns(), true)
  assert.equal(db.state.listens, 2, 'the notifications are listened to again on the new connection')
  assert.equal(lost, false)
  await instance.close()
})

test('it keeps trying while the database is out of reach', async () => {
  const db = fakeDatabase()
  const tries = []
  const instance = await acquireSeasonBotInstance(URL_, 'les_doseurs', () => assert.fail('not lost'),
    { retrying: (code, attempt) => tries.push(`${code} ${attempt}`), retaken: attempts => tries.push(`retaken ${attempts}`) }, options(db, { delays: [1] }))
  db.state.refuse = 3
  db.drop()
  await until(() => tries.at(-1)?.startsWith('retaken'))
  assert.deepEqual(tries, ['ENOTFOUND 1', 'ENOTFOUND 2', 'ENOTFOUND 3', 'retaken 4'])
  await instance.close()
})

test('another bot, alive, that took the channel meanwhile stays, and this one is told where it runs', async () => {
  const db = fakeDatabase()
  let lost
  const instance = await acquireSeasonBotInstance(URL_, 'les_doseurs', holder => { lost = holder }, {}, options(db, { delays: [20] }))
  db.drop()
  db.otherBot('PC-B')
  await until(() => lost !== undefined)
  assert.equal(lost.host, 'PC-B')
  assert.equal(db.state.terminated.length, 0, 'a live bot is never closed')
  await instance.close()
})

test('a connection that no longer answers is dropped and taken back', async () => {
  const db = fakeDatabase()
  const heard = []
  const instance = await acquireSeasonBotInstance(URL_, 'les_doseurs', () => assert.fail('not lost'),
    { dropped: code => heard.push(`dropped ${code}`), retaken: () => heard.push('retaken') }, options(db, { delays: [1] }))
  db.state.clients[0].mute = true
  assert.equal(await instance.check(), false)
  await until(() => heard.includes('retaken'))
  // The journal says the answer came too late, not that the connection was cut
  assert.deepEqual(heard, ['dropped slow', 'retaken'])
  assert.equal(await instance.check(), true)
  await instance.close()
})

test('a start while another bot runs is refused, with where it runs', async () => {
  const db = fakeDatabase()
  db.otherBot('PC-B')
  await assert.rejects(acquireSeasonBotInstance(URL_, 'les_doseurs', () => {}, {}, options(db)),
    error => error.code === 'BOT_ALREADY_RUNNING' && error.holder.host === 'PC-B')
})

test('a lock still held by the bot\'s own former session is freed and taken back, cut after cut', async () => {
  const db = fakeDatabase()
  const heard = []
  const instance = await acquireSeasonBotInstance(URL_, 'les_doseurs', () => assert.fail('not lost'),
    { dropped: code => heard.push(`dropped ${code}`), cleared: holder => heard.push(`cleared ${holder.reason}`), retaken: attempts => heard.push(`retaken ${attempts}`) },
    options(db, { delays: [1] }))
  await instance.listenForEvents(() => {}, () => {}, () => {}, () => {})
  const first = db.state.lock
  db.cut()
  await until(() => heard.some(line => line.startsWith('retaken')))
  assert.deepEqual(heard, ['dropped ECONNRESET', 'cleared own', 'retaken 1'])
  assert.deepEqual(db.state.terminated, [first], 'only its own former session is closed')
  assert.equal(await instance.check(), true)
  const second = db.state.lock
  db.cut()
  await until(() => heard.filter(line => line.startsWith('retaken')).length === 2)
  assert.deepEqual(db.state.terminated, [first, second])
  assert.equal(await instance.check(), true)
  await instance.close()
})

test('a bot silent for a minute is replaced; one silent for less is not', async () => {
  const db = fakeDatabase()
  const pid = db.otherBot('PC-B')
  db.state.now = 59_000
  await assert.rejects(acquireSeasonBotInstance(URL_, 'les_doseurs', () => {}, {}, options(db)), { code: 'BOT_ALREADY_RUNNING' })
  db.state.now = 61_000
  const cleared = []
  const instance = await acquireSeasonBotInstance(URL_, 'les_doseurs', () => {}, { cleared: holder => cleared.push(holder) }, options(db))
  assert.deepEqual(db.state.terminated, [pid])
  assert.equal(cleared[0].reason, 'silent')
  assert.equal(cleared[0].host, 'PC-B')
  assert.equal(db.state.lease.host, 'PC-A')
  await instance.close()
})

test('a former run of this PC is replaced after two missed signs of life, not before', async () => {
  const db = fakeDatabase()
  db.otherBot('PC-A')
  db.state.lease.seat = PLACE.seat
  db.state.now = 20_000
  await assert.rejects(acquireSeasonBotInstance(URL_, 'les_doseurs', () => {}, {}, options(db)), { code: 'BOT_ALREADY_RUNNING' })
  db.state.now = 26_000
  const cleared = []
  const instance = await acquireSeasonBotInstance(URL_, 'les_doseurs', () => {}, { cleared: holder => cleared.push(holder.reason) }, options(db))
  assert.deepEqual(cleared, ['seat'])
  await instance.close()
})

test('a retake whose listening fails closes its connection, so the next try is not blocked by it', async () => {
  const db = fakeDatabase()
  const heard = []
  const instance = await acquireSeasonBotInstance(URL_, 'les_doseurs', () => assert.fail('not lost'),
    { retrying: (code, attempt) => heard.push(`retrying ${code} ${attempt}`), retaken: attempts => heard.push(`retaken ${attempts}`) }, options(db, { delays: [1] }))
  await instance.listenForEvents(() => {}, () => {}, () => {}, () => {})
  db.state.listenFails = 1
  db.drop()
  await until(() => heard.some(line => line.startsWith('retaken')))
  assert.deepEqual(heard, ['retrying Error 1', 'retaken 2'])
  assert.equal(db.state.terminated.length, 0, 'nothing to close: the failed connection let its lock go')
  assert.equal(await instance.check(), true)
  await instance.close()
})

test('the sign of life runs on its own, and a lease removed by hand is written again', async () => {
  const db = fakeDatabase()
  const instance = await acquireSeasonBotInstance(URL_, 'les_doseurs', () => {}, {}, options(db, { heartbeatMs: 5 }))
  db.state.now = 30_000
  await until(() => db.state.lease.beat === 30_000)
  assert.equal(db.state.lease.beat, 30_000)
  db.state.lease = null
  await until(() => db.state.lease !== null)
  assert.equal(db.state.lease.host, 'PC-A')
  assert.equal(instance.owns(), true)
  await instance.close()
})

test('a bot that stops lets go of its lease, so the admins see it stopped and another may start at once', async () => {
  const db = fakeDatabase()
  const instance = await acquireSeasonBotInstance(URL_, 'les_doseurs', () => {}, {}, options(db))
  assert.equal(db.state.lease.host, 'PC-A')
  await instance.close()
  assert.equal(db.state.lease, null)
  assert.equal(db.state.lock, null)
  assert.equal(instance.owns(), false)
})

test('the holder of the lock is judged by its lease', () => {
  const sessions = new Map([[7, 70]])
  const me = { instance: 'me', seat: 'PC-A/admin/app', sessions }
  const leased = more => ({ pid: 9, started: 90, lease_pid: 9, lease_start: 90, instance: 'other', seat: 'PC-B/x/app', silent_ms: 1000, ...more })
  assert.equal(judgeHolder({ pid: 7, started: 70 }, me), 'own', 'a session this bot opened')
  assert.equal(judgeHolder({ pid: 7, started: 71 }, me), 'busy', 'the same number, reused by another session')
  assert.equal(judgeHolder(leased({ instance: 'me' }), me), 'own')
  assert.equal(judgeHolder(leased(), me), 'busy')
  assert.equal(judgeHolder(leased({ silent_ms: 60_000 }), me), 'silent')
  assert.equal(judgeHolder(leased({ seat: me.seat, silent_ms: 10_000 }), me), 'busy', 'a live bot of the same PC (two terminals) is not closed')
  assert.equal(judgeHolder(leased({ seat: me.seat, silent_ms: 25_000 }), me), 'seat')
  assert.equal(judgeHolder({ pid: 9, started: 90, lease_pid: null }, me), 'busy', 'a holder without a lease (an older bot) keeps the channel')
  assert.equal(judgeHolder(leased({ lease_pid: 8 }), me), 'busy', 'a lease of another session says nothing of this one')
})
