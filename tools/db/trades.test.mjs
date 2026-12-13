import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, beforeEach, afterEach, test } from 'node:test'
import { createDatabase, seedSeason, addPlayer } from './harness.mjs'

let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
  // More T3 cards, so that two players can hold different duplicates of the same tier.
  await db.exec(`INSERT INTO collector.cards(uid,slug,set_id,tier,weight) VALUES (7,'g','poe2','T3',8),(8,'h','poe2','T3',8)`)
})
beforeEach(async () => {
  await db.exec('BEGIN')
  await db.exec("UPDATE collector.game_settings SET value=0 WHERE key='trades.registry_percent'")
})
afterEach(() => db.exec('ROLLBACK'))

const offer = (player, uid, request = randomUUID()) => db.query('SELECT collector.trade_offer_create($1,$2,$3) AS id', [player, request, uid]).then(r => r.rows[0].id)
const accept = (player, id, uid, request = randomUUID()) => db.query('SELECT collector.trade_offer_accept($1,$2,$3,$4) AS r', [player, request, id, uid]).then(r => r.rows[0].r)
const inventory = player => db.query('SELECT uid,foil,quantity FROM collector.inventory WHERE player_id=$1 ORDER BY uid,foil', [player]).then(r => r.rows)
const market = player => db.query('SELECT collector.trade_market($1) AS m', [player]).then(r => r.rows[0].m)
const fails = (promise, code) => assert.rejects(promise, error => error.code === code)
async function savepoint(run) {
  await db.exec('SAVEPOINT s')
  try { await run() } finally { await db.exec('ROLLBACK TO SAVEPOINT s') }
}

test('only a normal duplicate can be offered, and it is set aside', async () => {
  await addPlayer(db, 'a', { cards: [[4, false, 2], [7, false, 1], [8, true, 2]] })
  await savepoint(() => fails(offer('a', 7), 'P0002'))
  await savepoint(() => fails(offer('a', 8), 'P0002'))
  const request = randomUUID()
  const id = await offer('a', 4, request)
  assert.equal(await offer('a', 4, request), id, 'a replay returns the same offer')
  assert.deepEqual((await inventory('a')).find(row => row.uid === 4), { uid: 4, foil: false, quantity: 1 })
  const owned = (await db.query("SELECT quantity,reserved FROM collector.owned_cards WHERE player_id='a' AND uid=4 AND NOT foil")).rows[0]
  assert.deepEqual(owned, { quantity: 2, reserved: 1 }, 'still owned, one copy set aside')
})

test('a trade swaps the two cards at once and is recorded', async () => {
  await addPlayer(db, 'a', { cards: [[4, false, 2]] })
  await addPlayer(db, 'b', { cards: [[7, false, 3]] })
  const id = await offer('a', 4)
  const { offers } = await market('b')
  assert.deepEqual(offers.map(entry => [entry.uid, entry.matches]), [[4, [7]]])
  const request = randomUUID()
  await accept('b', id, 7, request)
  await accept('b', id, 7, request)
  assert.deepEqual(await inventory('a'), [{ uid: 4, foil: false, quantity: 1 }, { uid: 7, foil: false, quantity: 1 }])
  assert.deepEqual(await inventory('b'), [{ uid: 4, foil: false, quantity: 1 }, { uid: 7, foil: false, quantity: 2 }])
  const partners = (await db.query("SELECT collector.trade_partners('a') AS a, collector.trade_partners('b') AS b")).rows[0]
  assert.deepEqual(partners, { a: 1, b: 1 })
})

test('the card given must fit: same tier, a duplicate, one the author lacks', async () => {
  await addPlayer(db, 'a', { cards: [[4, false, 2], [8, false, 1]] })
  await addPlayer(db, 'b', { cards: [[7, false, 1], [8, false, 2], [3, false, 2]] })
  const id = await offer('a', 4)
  await savepoint(() => fails(accept('b', id, 7), 'P0002'), 'not a duplicate')
  await savepoint(() => fails(accept('b', id, 8), 'P0002'), 'the author has it')
  await savepoint(() => fails(accept('b', id, 3), 'P0002'), 'another tier')
  await savepoint(() => fails(accept('a', id, 4), 'P0001'), 'own offer')
})

test('the registry gate and the daily limit hold', async () => {
  await db.exec("UPDATE collector.game_settings SET value=1, maximum=50 WHERE key='trades.daily_limit'")
  await addPlayer(db, 'a', { cards: [[4, false, 3]] })
  await addPlayer(db, 'b', { cards: [[7, false, 3], [8, false, 3]] })
  const first = await offer('a', 4)
  const second = await offer('a', 4)
  await accept('b', first, 7)
  await savepoint(() => fails(accept('b', second, 8), 'P0001'))
  await db.exec("UPDATE collector.game_settings SET value=90 WHERE key='trades.registry_percent'")
  await savepoint(() => fails(offer('a', 4), 'P0001'))
})

test('withdrawing or expiring an offer gives the card back', async () => {
  await addPlayer(db, 'a', { cards: [[4, false, 2], [7, false, 2]] })
  const kept = await offer('a', 4)
  await db.query("SELECT collector.trade_offer_withdraw('a',$1)", [kept])
  const expiring = await offer('a', 7)
  await db.query("UPDATE collector.trade_offers SET expires_at=now() - interval '1 minute' WHERE id=$1", [expiring])
  const { mine } = await market('a')
  assert.deepEqual(mine.map(entry => entry.status).sort(), ['expired', 'withdrawn'])
  assert.deepEqual(await inventory('a'), [{ uid: 4, foil: false, quantity: 2 }, { uid: 7, foil: false, quantity: 2 }])
})

test('withdrawing an offer someone took says so, withdrawing twice stays quiet', async () => {
  await addPlayer(db, 'a', { cards: [[4, false, 2], [7, false, 2]] })
  await addPlayer(db, 'b', { cards: [[8, false, 3]] })
  const taken = await offer('a', 4)
  await accept('b', taken, 8)
  await savepoint(() => assert.rejects(db.query("SELECT collector.trade_offer_withdraw('a',$1)", [taken]),
    error => error.code === 'P0001' && error.message === 'The offer is no longer open'))
  const kept = await offer('a', 7)
  await db.query("SELECT collector.trade_offer_withdraw('a',$1)", [kept])
  await db.query("SELECT collector.trade_offer_withdraw('a',$1)", [kept])
  assert.equal((await inventory('a')).find(row => row.uid === 7)?.quantity, 2)
})

test('three distinct partners unlock the Kalguuran Explorer', async () => {
  await db.exec("UPDATE collector.game_settings SET value=0 WHERE key='ascendancy.registry_percent'")
  await addPlayer(db, 'a', { cards: [[4, false, 4]] })
  const partners = [['b', 7], ['c', 8], ['d', 5]]
  for (const [player, uid] of partners) {
    await addPlayer(db, player, { cards: [[uid, false, 2]] })
    await accept(player, await offer('a', 4), uid)
    await db.query("UPDATE collector.trade_offers SET accepted_day=accepted_day - 1")
  }
  const state = (await db.query("SELECT collector.ascendancy_state('a') AS s")).rows[0].s
  assert.ok(state.ascendancies.find(entry => entry.id === 'kalguuran_explorer').unlockedAt)
})

test('an author who has the card corrupted has it: the market neither offers nor trades it to them', async () => {
  await addPlayer(db, 'a', { cards: [[4, false, 2]] })
  await addPlayer(db, 'b', { cards: [[7, false, 3]] })
  await db.query("INSERT INTO collector.corrupted_inventory(player_id,uid,quantity) VALUES ('a',7,1)")
  const id = await offer('a', 4)
  const { offers } = await market('b')
  assert.deepEqual(offers.map(entry => [entry.uid, entry.matches]), [[4, []]])
  await savepoint(() => fails(accept('b', id, 7), 'P0002'))
})
