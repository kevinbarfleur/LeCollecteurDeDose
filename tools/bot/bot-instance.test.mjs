import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { acquireSeasonBotInstance } from '../../twitch-bot/season-bot-instance.mjs'

// The bot's hold on its channel (twitch-bot/season-bot-instance.mjs). On December 12, 2026 the
// connection of its lock dropped at 9:10 and the bot stopped for good until restarted by hand. A drop
// is now taken back; only another bot holding the channel stops it. On December 13 at 2:15 the retake
// found the lock still held by the bot's own former session (the server had not seen the cut) and
// stopped the bot: a lock held by one of its own sessions is now freed and taken again.

/**
 * Fake Postgres connections: `held` says whether the lock is taken, `holder` by which session (none:
 * another bot's). Each connection is a session of its own number.
 */
function fakeDatabase() {
  const state = { held: false, holder: null, refuse: 0, clients: [], listens: 0, listenFails: 0, terminated: [] }
  let sessions = 100
  const createClient = () => {
    const client = new EventEmitter()
    client.pid = ++sessions
    client.ended = false
    client.mute = false
    client.connect = async () => {
      if (state.refuse > 0) { state.refuse--; throw Object.assign(new Error('unreachable'), { code: 'ENOTFOUND' }) }
    }
    client.query = async (sql, params) => {
      // What pg throws when query_timeout runs out: no code, only the message
      if (client.mute) throw new Error('Query read timeout')
      if (sql.includes('pg_try_advisory_lock')) {
        if (state.held) return { rows: [{ acquired: false, pid: client.pid }] }
        state.held = true
        state.holder = client.pid
        client.owner = true
        return { rows: [{ acquired: true, pid: client.pid }] }
      }
      if (sql.includes('pg_locks')) return { rows: state.held ? [{ pid: state.holder ?? 999 }] : [] }
      if (sql.includes('pg_terminate_backend')) {
        state.terminated.push(params[0])
        if (params[0] === state.holder) { state.held = false; state.holder = null }
        return { rows: [{ pg_terminate_backend: true }] }
      }
      if (sql.includes('LISTEN')) {
        if (state.listenFails > 0) { state.listenFails--; throw new Error('Query read timeout') }
        state.listens++
      }
      return { rows: [] }
    }
    client.end = async () => {
      if (client.ended) return
      client.ended = true
      if (client.owner && state.holder === client.pid) { state.held = false; state.holder = null }
      client.emit('end')
    }
    state.clients.push(client)
    return client
  }
  /** The network drops the current connection: the server releases its lock. */
  const drop = () => {
    const client = state.clients.findLast(c => c.owner && !c.ended)
    client.ended = true
    state.held = false
    state.holder = null
    client.emit('error', Object.assign(new Error('reset'), { code: 'ECONNRESET' }))
  }
  /** The network is cut on the bot's side only: the server keeps its session, and the lock with it. */
  const cut = () => {
    const client = state.clients.findLast(c => c.owner && !c.ended)
    client.ended = true
    client.emit('error', Object.assign(new Error('reset'), { code: 'ECONNRESET' }))
  }
  return { state, createClient, drop, cut }
}

const tick = () => new Promise(resolve => setTimeout(resolve, 5))
const until = async test => { for (let i = 0; i < 200 && !test(); i++) await tick() }

test('a dropped connection is taken back, and the bot keeps listening', async () => {
  const db = fakeDatabase()
  const heard = []
  let lost = false
  const instance = await acquireSeasonBotInstance('postgres://x@ep-a.eu.neon.tech/db', 'les_doseurs', () => { lost = true },
    { dropped: code => heard.push(`dropped ${code}`), retaken: attempts => heard.push(`retaken ${attempts}`) },
    { delays: [1, 1, 1], createClient: db.createClient })
  await instance.listenForEvents(() => {}, () => {}, () => {}, () => {})
  assert.equal(db.state.listens, 1)
  db.drop()
  assert.equal(await instance.check(), false, 'not held while being taken back')
  await until(() => heard.includes('retaken 1'))
  assert.deepEqual(heard, ['dropped ECONNRESET', 'retaken 1'])
  assert.equal(await instance.check(), true)
  assert.equal(db.state.listens, 2, 'the notifications are listened to again on the new connection')
  assert.equal(lost, false)
  await instance.close()
})

test('it keeps trying while the database is out of reach', async () => {
  const db = fakeDatabase()
  const tries = []
  const instance = await acquireSeasonBotInstance('postgres://x@ep-a.eu.neon.tech/db', 'les_doseurs', () => assert.fail('not lost'),
    { retrying: (code, attempt) => tries.push(`${code} ${attempt}`), retaken: attempts => tries.push(`retaken ${attempts}`) },
    { delays: [1], createClient: db.createClient })
  db.state.refuse = 3
  db.drop()
  await until(() => tries.at(-1)?.startsWith('retaken'))
  assert.deepEqual(tries, ['ENOTFOUND 1', 'ENOTFOUND 2', 'ENOTFOUND 3', 'retaken 4'])
  await instance.close()
})

test('another bot that took the channel meanwhile stays, this one stops', async () => {
  const db = fakeDatabase()
  let lost = false
  const instance = await acquireSeasonBotInstance('postgres://x@ep-a.eu.neon.tech/db', 'les_doseurs', () => { lost = true },
    {}, { delays: [20], createClient: db.createClient })
  db.drop()
  db.state.held = true
  await until(() => lost)
  assert.equal(lost, true)
  await instance.close()
})

test('a connection that no longer answers is dropped and taken back', async () => {
  const db = fakeDatabase()
  const heard = []
  const instance = await acquireSeasonBotInstance('postgres://x@ep-a.eu.neon.tech/db', 'les_doseurs', () => assert.fail('not lost'),
    { dropped: code => heard.push(`dropped ${code}`), retaken: () => heard.push('retaken') }, { delays: [1], createClient: db.createClient })
  db.state.clients[0].mute = true
  assert.equal(await instance.check(), false)
  await until(() => heard.includes('retaken'))
  // The journal says the answer came too late, not that the connection was cut
  assert.deepEqual(heard, ['dropped slow', 'retaken'])
  assert.equal(await instance.check(), true)
  await instance.close()
})

test('a bot already on the channel at start-up is refused', async () => {
  const db = fakeDatabase()
  db.state.held = true
  await assert.rejects(acquireSeasonBotInstance('postgres://x@ep-a.eu.neon.tech/db', 'les_doseurs', () => {}, {}, { createClient: db.createClient }),
    { code: 'BOT_ALREADY_RUNNING' })
})

test('a lock still held by the bot\'s own former session is freed and taken back', async () => {
  const db = fakeDatabase()
  const heard = []
  const instance = await acquireSeasonBotInstance('postgres://x@ep-a.eu.neon.tech/db', 'les_doseurs', () => assert.fail('not lost'),
    { dropped: code => heard.push(`dropped ${code}`), cleared: pid => heard.push(`cleared ${pid}`), retaken: attempts => heard.push(`retaken ${attempts}`) },
    { delays: [1], createClient: db.createClient })
  await instance.listenForEvents(() => {}, () => {}, () => {}, () => {})
  const first = db.state.clients[0].pid
  db.cut()
  await until(() => heard.some(line => line.startsWith('retaken')))
  assert.deepEqual(heard, ['dropped ECONNRESET', `cleared ${first}`, 'retaken 1'])
  assert.deepEqual(db.state.terminated, [first], 'only its own former session is closed')
  assert.equal(await instance.check(), true)
  // A second cut: the session taken back is recognised as the bot's own too
  const second = db.state.holder
  db.cut()
  await until(() => heard.filter(line => line.startsWith('retaken')).length === 2)
  assert.deepEqual(db.state.terminated, [first, second])
  assert.equal(await instance.check(), true)
  await instance.close()
})

test('a retake whose listening fails closes its connection, so the next try is not blocked by it', async () => {
  const db = fakeDatabase()
  const heard = []
  const instance = await acquireSeasonBotInstance('postgres://x@ep-a.eu.neon.tech/db', 'les_doseurs', () => assert.fail('not lost'),
    { retrying: (code, attempt) => heard.push(`retrying ${code} ${attempt}`), retaken: attempts => heard.push(`retaken ${attempts}`) },
    { delays: [1], createClient: db.createClient })
  await instance.listenForEvents(() => {}, () => {}, () => {}, () => {})
  db.state.listenFails = 1
  db.drop()
  await until(() => heard.some(line => line.startsWith('retaken')))
  assert.deepEqual(heard, ['retrying Error 1', 'retaken 2'])
  assert.equal(db.state.terminated.length, 0, 'nothing to close: the failed connection let its lock go')
  assert.equal(await instance.check(), true)
  await instance.close()
})
