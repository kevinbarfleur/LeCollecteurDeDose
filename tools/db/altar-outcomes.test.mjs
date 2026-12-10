import assert from 'node:assert/strict'
import { before, beforeEach, afterEach, test } from 'node:test'
import { createDatabase, seedSeason, addPlayer } from './harness.mjs'

let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
beforeEach(() => db.exec('BEGIN'))
afterEach(() => db.exec('ROLLBACK'))

const inventory = async player => (await db.query(
  'SELECT uid,foil,quantity FROM collector.inventory WHERE player_id=$1 ORDER BY uid,foil', [player])).rows
const synthesised = async player => (await db.query(
  'SELECT uid,quantity FROM collector.synthesised_inventory WHERE player_id=$1', [player])).rows
const apply = async (outcome, uid, foil) => (await db.query(
  "SELECT * FROM collector.apply_outcome('p',$1,$2,$3,'poe2')", [uid, foil, outcome])).rows[0]

test('every outcome moves exactly one copy', async () => {
  const cases = [
    ['nothing', false, [{ uid: 3, foil: false, quantity: 2 }]],
    ['foil', false, [{ uid: 3, foil: false, quantity: 1 }, { uid: 3, foil: true, quantity: 1 }]],
    ['destroyed', false, [{ uid: 3, foil: false, quantity: 1 }]],
    ['duplicate', false, [{ uid: 3, foil: false, quantity: 3 }]],
  ]
  for (const [outcome, foil, expected] of cases) {
    await db.exec('SAVEPOINT s')
    await addPlayer(db, 'p', { cards: [[3, foil, 2]] })
    assert.equal((await apply(outcome, 3, foil)).applied_outcome, outcome)
    assert.deepEqual(await inventory('p'), expected, outcome)
    await db.exec('ROLLBACK TO SAVEPOINT s')
  }
})

test('a foil climbs to synthesised or falls back to normal', async () => {
  await addPlayer(db, 'p', { cards: [[2, true, 2]] })
  await apply('synthesised', 2, true)
  assert.deepEqual(await synthesised('p'), [{ uid: 2, quantity: 1 }])
  await apply('lose_foil', 2, true)
  assert.deepEqual(await inventory('p'), [{ uid: 2, foil: false, quantity: 1 }])
})

test('a transformed or duplicated foil stays foil', async () => {
  await addPlayer(db, 'p', { cards: [[2, true, 2]] })
  const { applied_outcome, result_uid } = await apply('transform', 2, true)
  assert.equal(applied_outcome, 'transform')
  assert.notEqual(result_uid, 2)
  assert.ok([1, 3, 4, 5].includes(result_uid), 'only the active set and shared sets')
  await apply('duplicate', 2, true)
  const rows = await inventory('p')
  assert.deepEqual(rows.find(row => row.uid === 2), { uid: 2, foil: true, quantity: 2 })
  assert.deepEqual(rows.find(row => row.uid === result_uid), { uid: result_uid, foil: true, quantity: 1 })
})

test('a transformation with no possible replacement changes nothing', async () => {
  await db.exec("UPDATE collector.cards SET enabled=false WHERE uid<>3")
  await addPlayer(db, 'p', { cards: [[3, false, 1]] })
  assert.deepEqual(await apply('transform', 3, false), { applied_outcome: 'nothing', result_uid: null })
  assert.deepEqual(await inventory('p'), [{ uid: 3, foil: false, quantity: 1 }])
})

test('an outcome that does not fit the finish, or a missing card, is refused', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 1], [2, true, 1]] })
  for (const [outcome, uid, foil, code] of [
    ['synthesised', 3, false, '22023'], ['lose_foil', 3, false, '22023'], ['foil', 2, true, '22023'],
    ['exploded', 3, false, '22023'], ['destroyed', 4, false, 'P0002'], ['nothing', 3, true, 'P0002'],
  ]) {
    await db.exec('SAVEPOINT s')
    await assert.rejects(apply(outcome, uid, foil), error => error.code === code, `${outcome} on ${uid}/${foil}`)
    await db.exec('ROLLBACK TO SAVEPOINT s')
  }
})

test('corrupt_card rolls, applies, spends one orb and replays the same request', async () => {
  await addPlayer(db, 'p', { orbs: 2, atlas: true, cards: [[3, false, 2]] })
  const request = '30000000-0000-0000-0000-000000000000'
  const first = (await db.query("SELECT * FROM collector.corrupt_card('p',$1,3,false)", [request])).rows[0]
  const again = (await db.query("SELECT * FROM collector.corrupt_card('p',$1,3,false)", [request])).rows[0]
  assert.deepEqual(again, first)
  const player = (await db.query("SELECT vaal_orbs,atlas_influence FROM collector.players WHERE twitch_id='p'")).rows[0]
  assert.deepEqual(player, { vaal_orbs: 1, atlas_influence: false })
})

test('the roll keeps the Altar odds', async () => {
  await db.query('SELECT setseed(.42)')
  const counts = Object.fromEntries((await db.query(`
    SELECT o,count(*)::int AS n FROM (SELECT collector.roll_outcome(false,false) AS o FROM generate_series(1,20000)) r GROUP BY o`)).rows
    .map(row => [row.o, row.n / 20000]))
  for (const [outcome, odds] of Object.entries({ nothing: .4, foil: .2, destroyed: .15, transform: .15, duplicate: .1 })) {
    assert.ok(Math.abs(counts[outcome] - odds) < .015, `${outcome}: ${counts[outcome]}`)
  }
})

test('a test can impose the roll for its transaction, only when it fits the finish', async () => {
  await db.query("SELECT set_config('collector.test_outcome', 'transform', true)")
  for (let i = 0; i < 20; i++) assert.equal((await db.query('SELECT collector.roll_outcome(false,false) AS o')).rows[0].o, 'transform')
  // A normal-only outcome on a foil is ignored: the foil roll stays one of its own.
  const foil = (await db.query('SELECT collector.roll_outcome(true,false) AS o')).rows[0].o
  assert.ok(['synthesised', 'lose_foil', 'destroyed'].includes(foil))
  await db.query("SELECT set_config('collector.test_outcome', '', true)")
})
