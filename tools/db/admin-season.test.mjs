import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, beforeEach, afterEach, test } from 'node:test'
import { createDatabase, seedSeason, addPlayer } from './harness.mjs'
import { botLine, botLineKinds, validBotLine } from '../../twitch-bot/bot-lines.mjs'

// The admin of season 2 beyond the player sheet (db/neon/024_admin_season_two.sql): the pulse of the
// overview, the Temple's sessions and their cancellation, the Marché, and the bot's new lines.
let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
  await db.exec(`INSERT INTO collector.cards(uid,slug,set_id,tier,weight) VALUES (7,'g','poe2','T3',8)`)
})
beforeEach(async () => {
  await db.exec('BEGIN')
  await db.exec("UPDATE collector.game_settings SET value=0 WHERE key='trades.registry_percent'")
})
afterEach(() => db.exec('ROLLBACK'))

const HOST = '100'
const one = (sql, values = []) => db.query(sql, values).then(r => r.rows[0])
const pulse = () => one('SELECT collector.admin_season_pulse() AS v').then(r => r.v)
const temples = () => one('SELECT collector.admin_temples() AS v').then(r => r.v)
const market = () => one('SELECT collector.admin_market() AS v').then(r => r.v)
const cancel = (temple, request = randomUUID()) => one('SELECT collector.admin_temple_cancel($1,$2,$3) AS r', ['1', request, temple]).then(r => r.r)
const openTemple = () => one('SELECT collector.temple_open($1,$2) AS id', [HOST, randomUUID()]).then(r => r.id)
const place = (temple, player, uid) => db.query('SELECT collector.temple_place($1,$2,$3,false)', [player, temple, uid])
const offer = (player, uid) => one('SELECT collector.trade_offer_create($1,$2,$3) AS id', [player, randomUUID(), uid]).then(r => r.id)
const setLines = (kind, lines) => one('SELECT collector.admin_set_ascendancy_lines($1,$2,$3,$4) AS r', ['1', randomUUID(), kind, lines])
const lines = kind => db.query('SELECT line FROM collector.ascendancy_lines WHERE kind=$1 ORDER BY line', [kind]).then(r => r.rows.map(row => row.line))
const quantity = (player, uid) => one('SELECT COALESCE(sum(quantity),0)::int AS q FROM collector.inventory WHERE player_id=$1 AND uid=$2 AND NOT foil', [player, uid]).then(r => r.q)
async function refused(run, code = '22023') {
  await db.exec('SAVEPOINT refusal')
  try { await assert.rejects(run(), error => error.code === code) } finally { await db.exec('ROLLBACK TO SAVEPOINT refusal') }
}

test('the pulse of the season counts the Temple, the ascendancies, the Marché and No Balls', async () => {
  const empty = await pulse()
  assert.equal(empty.temple.live, null)
  assert.deepEqual(empty.market, { open: 0, week: 0 })
  assert.equal(typeof empty.noBalls.enabled, 'boolean')

  await addPlayer(db, 'a', { cards: [[4, false, 2], [3, false, 1]] })
  await db.query("SELECT collector.admin_set_ascendancy('1',gen_random_uuid(),'a','karui_guardian')")
  await offer('a', 4)
  const temple = await openTemple()
  await place(temple, 'a', 3)
  const busy = await pulse()
  assert.deepEqual(busy.ascendancies, { karui_guardian: 1 })
  assert.equal(busy.market.open, 1)
  assert.equal(busy.temple.live.id, temple)
  assert.equal(busy.temple.live.status, 'open')
  assert.equal(busy.temple.live.entries, 1)
})

test('a stuck Temple is cancelled once: the cards go back and the action is audited', async () => {
  await addPlayer(db, 'a', { cards: [[3, false, 1]] })
  const temple = await openTemple()
  await place(temple, 'a', 3)
  assert.equal(await quantity('a', 3), 0, 'the card placed is set aside')
  const [live] = await temples()
  assert.equal(live.id, temple)
  assert.deepEqual(live.entries.map(entry => [entry.login, entry.uid, entry.status]), [['a', 3, 'placed']])

  const request = randomUUID()
  assert.deepEqual(await cancel(temple, request), { cancelled: true })
  assert.deepEqual(await cancel(temple, request), { cancelled: true }, 'a replay answers the same')
  assert.equal(await quantity('a', 3), 1, 'the card is back')
  assert.equal((await temples())[0].status, 'cancelled')
  const audit = await db.query("SELECT payload FROM collector.admin_audit WHERE action='temple_cancel'")
  assert.deepEqual(audit.rows.map(row => row.payload), [{ temple }])
  await refused(() => cancel(temple), '22023')
  await refused(() => cancel('zzzzzzzzzz'), '22023')
})

test('the Marché lists the open offers and the trades; an offer is withdrawn from the admin', async () => {
  await addPlayer(db, 'a', { cards: [[4, false, 2]] })
  await addPlayer(db, 'b', { cards: [[7, false, 3]] })
  const first = await offer('a', 4)
  let view = await market()
  assert.deepEqual(view.offers.map(entry => [entry.id, entry.playerId, entry.login, entry.uid]), [[first, 'a', 'a', 4]])
  assert.deepEqual(view.trades, [])

  await db.query('SELECT collector.trade_offer_accept($1,$2,$3,$4)', ['b', randomUUID(), first, 7])
  view = await market()
  assert.deepEqual(view.offers, [])
  assert.deepEqual(view.trades.map(entry => [entry.login, entry.uid, entry.partner, entry.partnerUid]), [['a', 4, 'b', 7]])

  const second = await offer('b', 7)
  await db.query("SELECT collector.admin_player_power('1',gen_random_uuid(),'b','offer_withdraw',$1)", [{ offer: second }])
  assert.deepEqual((await market()).offers, [])
})

test('the new lines of the bot have defaults and only take their own values', async () => {
  for (const kind of ['no_balls_orbs', 'no_balls_gauge', 'priest_claim']) assert.ok((await lines(kind)).length > 0, kind)
  // The reserve of orbs is no longer said in the chat (db/neon/038): the default line lost it, and a line
  // asking for it is refused
  assert.ok((await lines('priest_claim')).every(line => !line.includes('{balance}')), 'no stored line of the Priest names the reserve')
  await refused(() => setLines('priest_claim', ['reçoit {count} orbes. Réserve : {balance}.']))
  // Nor the orbs waiting in the No Balls taunt
  assert.ok((await lines('no_balls_orbs')).every(line => !line.includes('{count}')), 'no stored taunt names the orbs')
  await refused(() => setLines('no_balls_orbs', ['Orbes : {count}.']))
  await setLines('no_balls_gauge', ['No Balls {level} : {points} points.'])
  assert.deepEqual(await lines('no_balls_gauge'), ['No Balls {level} : {points} points.'])
  await setLines('priest_claim', ['reçoit {count} orbes (+{bonus}).'])
  await refused(() => setLines('no_balls_orbs', ['{username} garde ses orbes.']))
  await refused(() => setLines('priest_claim', ['reçoit {count} orbes {']))
  await refused(() => setLines('witch_curse', ['Une malédiction.']))
  // The kinds of season 1 keep {username}.
  await setLines('karui_shield', ['Le bouclier de @{username} tient.'])
})

test('the bot and the admin agree on the kinds, and the bot falls back on the dictionary', async () => {
  const sql = await db.query('SELECT kind, collector.bot_line_tokens(kind) AS tokens FROM unnest($1::text[]) AS kind', [Object.keys(botLineKinds)])
  for (const row of sql.rows) assert.deepEqual(row.tokens, botLineKinds[row.kind], row.kind)

  assert.ok(validBotLine('no_balls_gauge', 'No Balls {level}'))
  assert.ok(!validBotLine('no_balls_gauge', 'No Balls {count}'))
  assert.ok(!validBotLine('unknown', 'Bonjour'))
  assert.ok(!validBotLine('priest_claim', 'x'.repeat(261)))

  const stored = { query: async () => ({ rows: [{ line: 'Des orbes qui dorment.' }] }) }
  assert.equal(await botLine(stored, 'no_balls_orbs', {}, 'bot.noBalls.orbsWaiting'), 'Des orbes qui dorment.')
  const broken = { query: async () => { throw Error('offline') } }
  // Never a number of orbs in the chat (db/neon/039), not even in the dictionary's line
  assert.doesNotMatch(await botLine(broken, 'no_balls_orbs', {}, 'bot.noBalls.orbsWaiting'), /\d/)
  const empty = { query: async () => ({ rows: [] }) }
  assert.match(await botLine(empty, 'no_balls_gauge', { level: 'II', points: 40 }, 'bot.noBalls.gauge'), /No Balls II/)
})

test('the journal names the admin and the player, whatever key the payload uses', async () => {
  await addPlayer(db, 'p')
  await db.query("UPDATE collector.players SET login='joueur' WHERE twitch_id='p'")
  await db.query("INSERT INTO collector.players(twitch_id, login, login_observed_at, vaal_orbs) VALUES ('1', 'admin', now(), 0) ON CONFLICT (twitch_id) DO UPDATE SET login='admin'")
  await db.query("SELECT collector.admin_set_ascendancy('1',gen_random_uuid(),'p','karui_guardian')")
  await db.query("SELECT collector.admin_player_power('1',gen_random_uuid(),'p','shield_give','{}')")
  const entries = (await one('SELECT collector.admin_journal(10) AS j')).j
  // Both actions are recorded in the same instant: their order in the journal is not the point here
  assert.deepEqual(entries.map(entry => [entry.action, entry.actorLogin, entry.playerLogin]).sort(),
    [['ascendancy', 'admin', 'joueur'], ['player_power', 'admin', 'joueur']])
  assert.ok(entries.every(entry => entry.at && entry.requestId && entry.payload))
  assert.equal((await one('SELECT jsonb_array_length(collector.admin_journal(0)) AS n')).n, 1, 'at least one entry is asked')
})