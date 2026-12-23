// The bot's lock and lease (twitch-bot/season-bot-instance.mjs) against a real database, through
// the cuts that happen to a bot on an admin's PC. Each bot reaches the database through a proxy of its
// own, which can:
// - cut the bot's side only, the server keeping the session open (a Wi-Fi cut, a PC put to sleep);
// - refuse the bot any new connection (the network still down);
// - have the server close the session (a restart of the database).
// The times are shortened (a sign of life every second, silent after six).
//
//     node --env-file=.env.neon.local tools/bot/lease-scenarios.mjs
//
// Never against production: it takes and closes sessions on test channels of the database it is given.
import net from 'node:net'
import assert from 'node:assert/strict'
import pg from 'pg'
import { databaseConnection, PRODUCTION_PROJECT } from '../../twitch-bot/database-address.mjs'
import { acquireSeasonBotInstance } from '../../twitch-bot/season-bot-instance.mjs'

const url = new URL(process.env.DATABASE_URL_UNPOOLED ?? '')
// Production is refused by name: its project on Supabase, and its former address on Neon
if (!url.hostname || url.href.includes(PRODUCTION_PROJECT) || /nameless-dust|prod/i.test(url.hostname)) throw Error('A development database is required (DATABASE_URL_UNPOOLED)')
const TIMING = { delays: [500, 1000], heartbeatMs: 1000, silentMs: 6000, seatSilentMs: 2500 }
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const until = async (test, ms = 20_000) => { const end = Date.now() + ms; while (!(await test())) { if (Date.now() > end) throw Error('Timed out'); await wait(100) } }
const admin = new pg.Client(databaseConnection(url.href))
await admin.connect()
const t0 = Date.now()
const log = (...parts) => console.log(String(Date.now() - t0).padStart(6), ...parts)

function proxy() {
  const pairs = []
  let blocked = false
  const server = net.createServer(down => {
    if (blocked) { down.destroy(); return }
    const up = net.connect(5432, url.hostname)
    down.pipe(up); up.pipe(down)
    down.on('error', () => {}); up.on('error', () => {})
    down.on('close', () => { if (!pairs.find(p => p.down === down)?.ghost) up.destroy() })
    pairs.push({ down, up })
  }).listen(0)
  return {
    ready: new Promise(resolve => server.once('listening', resolve)),
    get port() { return server.address().port },
    /** The bot's side cut, the server's left open: the session stays, with its lock. */
    cut() { for (const pair of pairs) if (!pair.down.destroyed) { pair.ghost = true; pair.down.resetAndDestroy() } },
    block() { blocked = true },
    unblock() { blocked = false },
    close() { for (const pair of pairs) { pair.down.destroy(); pair.up.destroy() } server.close() },
  }
}

const bots = []
async function bot(name, channel, place, extra = {}) {
  const link = proxy()
  await link.ready
  const heard = []
  const state = { name, heard, lost: undefined, link }
  const createClient = () => new pg.Client({
    host: '127.0.0.1', port: link.port, user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    database: url.pathname.slice(1), ssl: { ...databaseConnection(url.href).ssl, servername: url.hostname }, application_name: 'collecteur:twitch-instance',
    connectionTimeoutMillis: 5000, query_timeout: 4000, keepAlive: true,
  })
  const note = (...line) => { heard.push(line.join(' ')); log(name, ...line) }
  state.instance = await acquireSeasonBotInstance(url.href, channel, holder => { state.lost = holder; note('LOST to', holder?.host) }, {
    dropped: code => note('dropped', code), retrying: (code, n) => note('retrying', code, n), retaken: n => note('retaken', n),
    cleared: holder => note('cleared', holder.reason, holder.host),
  }, { ...TIMING, createClient, version: 'test', place, ...extra })
  note('holds the channel')
  bots.push(state)
  return state
}
const place = (host, kind = 'app') => ({ host, seat: `${host}/admin/${kind}` })
async function refused(name, channel, where) {
  try {
    await bot(name, channel, where)
  } catch (error) {
    log(name, 'refused:', error.code, error.holder?.host ?? '')
    return error
  }
  throw Error(name + ' was not refused')
}
const lease = async channel => (await admin.query('SELECT host, instance, pid FROM collector.bot_lease WHERE channel=$1', [channel])).rows[0]
const results = []
async function scenario(title, run) {
  log('==', title)
  try { await run(); results.push(['ok', title]) } catch (error) { results.push(['FAIL', title, error.message]); log('FAIL', error.stack) }
  for (const state of bots.splice(0)) { state.link.unblock(); await state.instance.close().catch(() => {}); state.link.close() }
  await wait(300)
}

await scenario('a second PC is refused while the first runs, and told which', async () => {
  await bot('A', 'lease_t1', place('PC-A'))
  const error = await refused('B', 'lease_t1', place('PC-B'))
  assert.equal(error.code, 'BOT_ALREADY_RUNNING')
  assert.equal(error.holder.host, 'PC-A')
})

await scenario('a cut bot frees its own session left on the server and goes on, listening again', async () => {
  const a = await bot('A', 'lease_t2', place('PC-A'))
  await a.instance.listenForEvents(() => {}, () => {}, () => {}, () => {})
  a.link.cut()
  // Another PC starting during the cut is refused: the first is only silent for a moment
  await wait(300)
  await refused('B', 'lease_t2', place('PC-B'))
  await until(() => a.heard.some(line => line.startsWith('retaken')))
  assert.ok(a.heard.includes('cleared own PC-A'))
  assert.equal(a.instance.owns(), true)
  assert.equal(await a.instance.check(), true)
  assert.equal(a.lost, undefined)
})

await scenario('a bot silent for a minute is replaced, and stops when it comes back', async () => {
  const a = await bot('A', 'lease_t3', place('PC-A'))
  a.link.block()
  a.link.cut()
  await until(() => a.instance.owns() === false)
  await wait(TIMING.silentMs + 500)
  const b = await bot('B', 'lease_t3', place('PC-B'))
  assert.ok(b.heard.includes('cleared silent PC-A'))
  assert.equal((await lease('lease_t3')).host, 'PC-B')
  a.link.unblock()
  await until(() => a.lost !== undefined)
  assert.equal(a.lost.host, 'PC-B')
  assert.equal(b.instance.owns(), true)
})

await scenario('a stopped bot lets the next one start at once', async () => {
  const a = await bot('A', 'lease_t4', place('PC-A'))
  await a.instance.close()
  bots.splice(bots.indexOf(a), 1); a.link.close()
  assert.equal(await lease('lease_t4'), undefined, 'the lease goes with the bot')
  await bot('B', 'lease_t4', place('PC-B'))
})

await scenario('the app started again on the same PC replaces its own former run, not a live one', async () => {
  const a = await bot('A', 'lease_t5', place('PC-A'))
  a.link.block()
  a.link.cut()
  await wait(TIMING.seatSilentMs + 500)
  // Another PC is still refused: the former run is not silent for a minute yet
  await refused('B', 'lease_t5', place('PC-B'))
  const again = await bot('A2', 'lease_t5', place('PC-A'))
  assert.ok(again.heard.includes('cleared seat PC-A'))
  // The former run comes back: the new one is alive, the former stops (no back and forth)
  a.link.unblock()
  await until(() => a.lost !== undefined)
  await wait(2500)
  assert.equal(again.instance.owns(), true)
  assert.equal(again.lost, undefined)
})

await scenario('two PCs replacing the same silent bot at once: one takes it, the other is refused', async () => {
  const a = await bot('A', 'lease_t6', place('PC-A'))
  a.link.block()
  a.link.cut()
  await wait(TIMING.silentMs + 500)
  const outcomes = await Promise.allSettled([bot('B', 'lease_t6', place('PC-B')), bot('C', 'lease_t6', place('PC-C'))])
  const won = outcomes.filter(outcome => outcome.status === 'fulfilled')
  assert.equal(won.length, 1, 'exactly one holds the channel')
  assert.equal(outcomes.find(outcome => outcome.status === 'rejected').reason.code, 'BOT_ALREADY_RUNNING')
  a.link.unblock()
  await until(() => a.lost !== undefined)
})

await scenario('the server closing the session (a database restart): the bot takes the lock back', async () => {
  const a = await bot('A', 'lease_t7', place('PC-A'))
  const { pid } = await lease('lease_t7')
  await admin.query('SELECT pg_terminate_backend($1)', [pid])
  await until(() => a.heard.some(line => line.startsWith('retaken')))
  assert.equal(a.instance.owns(), true)
  assert.notEqual((await lease('lease_t7')).pid, pid)
})

await scenario('the sign of life keeps the lease fresh, and a lease removed by hand is written again', async () => {
  const a = await bot('A', 'lease_t8', place('PC-A'))
  const first = (await admin.query('SELECT heartbeat_at FROM collector.bot_lease WHERE channel=$1', ['lease_t8'])).rows[0].heartbeat_at
  await wait(2500)
  const later = (await admin.query('SELECT heartbeat_at FROM collector.bot_lease WHERE channel=$1', ['lease_t8'])).rows[0].heartbeat_at
  assert.ok(later > first)
  await admin.query('DELETE FROM collector.bot_lease WHERE channel=$1', ['lease_t8'])
  await wait(2500)
  assert.equal((await lease('lease_t8')).host, 'PC-A')
  assert.equal(a.instance.owns(), true)
})

await admin.query("DELETE FROM collector.bot_lease WHERE channel LIKE 'lease\\_t%'")
await admin.end()
console.log('')
for (const [status, title, why] of results) console.log(status.padEnd(4), title, why ? '· ' + why : '')
process.exit(results.some(([status]) => status !== 'ok') ? 1 : 0)
