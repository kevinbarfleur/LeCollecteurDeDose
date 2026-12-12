import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { acquireSeasonBotInstance } from '../../twitch-bot/season-bot-instance.mjs'

// The bot's hold on its channel (twitch-bot/season-bot-instance.mjs). On December 12, 2026 the
// connection of its lock dropped at 9:10 and the bot stopped for good until restarted by hand. A drop
// is now taken back; only another bot holding the channel stops it.

/** Fake Postgres connections: `held` says whether the lock is taken by someone else. */
function fakeDatabase() {
  const state = { held: false, refuse: 0, clients: [], listens: 0 }
  const createClient = () => {
    const client = new EventEmitter()
    client.ended = false
    client.mute = false
    client.connect = async () => {
      if (state.refuse > 0) { state.refuse--; throw Object.assign(new Error('unreachable'), { code: 'ENOTFOUND' }) }
    }
    client.query = async sql => {
      // What pg throws when query_timeout runs out: no code, only the message
      if (client.mute) throw new Error('Query read timeout')
      if (sql.includes('pg_try_advisory_lock')) {
        if (state.held) return { rows: [{ acquired: false }] }
        state.held = true
        client.owner = true
        return { rows: [{ acquired: true }] }
      }
      if (sql.includes('LISTEN')) state.listens++
      return { rows: [] }
    }
    client.end = async () => {
      if (client.ended) return
      client.ended = true
      if (client.owner) state.held = false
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
    client.emit('error', Object.assign(new Error('reset'), { code: 'ECONNRESET' }))
  }
  return { state, createClient, drop }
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
