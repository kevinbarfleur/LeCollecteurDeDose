import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, beforeEach, afterEach, test } from 'node:test'
import { createDatabase, seedSeason, addPlayer } from './harness.mjs'

let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
beforeEach(() => db.exec('BEGIN'))
afterEach(() => db.exec('ROLLBACK'))

const HOST = '100'
const open = (request = randomUUID()) => db.query('SELECT collector.temple_open($1,$2) AS id', [HOST, request]).then(r => r.rows[0].id)
const place = (temple, player, uid, foil) => db.query('SELECT collector.temple_place($1,$2,$3,$4)', [player, temple, uid, foil])
const close = temple => db.query('SELECT collector.temple_close($1,$2)', [HOST, temple])
const view = temple => db.query('SELECT collector.temple_view($1) AS v', [temple]).then(r => r.rows[0].v)
const inventory = async player => (await db.query(
  'SELECT uid,foil,quantity FROM collector.inventory WHERE player_id=$1 ORDER BY uid,foil', [player])).rows
const synthesised = async player => (await db.query(
  'SELECT uid,quantity FROM collector.synthesised_inventory WHERE player_id=$1', [player])).rows
const orbs = async player => (await db.query('SELECT vaal_orbs FROM collector.players WHERE twitch_id=$1', [player])).rows[0].vaal_orbs
const failsWith = (promise, code) => assert.rejects(promise, error => error.code === code)
async function savepoint(run) {
  await db.exec('SAVEPOINT s')
  try { await run() } finally { await db.exec('ROLLBACK TO SAVEPOINT s') }
}
/** Sacrifices with a forced host outcome: the roll is replaced for the duration of the call. */
async function sacrifice(temple, uid, foil, outcome, request = randomUUID()) {
  await db.exec(`CREATE OR REPLACE FUNCTION pg_temp.forced() RETURNS text LANGUAGE sql AS $$ SELECT '${outcome}' $$`)
  await db.exec(`ALTER FUNCTION collector.roll_outcome(boolean,boolean) RENAME TO roll_outcome_real;
    CREATE FUNCTION collector.roll_outcome(p_foil boolean, p_atlas boolean) RETURNS text LANGUAGE sql AS $$ SELECT pg_temp.forced() $$`)
  await db.exec('SAVEPOINT forced')
  try {
    const result = (await db.query('SELECT collector.temple_sacrifice($1,$2,$3,$4,$5) AS r', [HOST, temple, request, uid, foil])).rows[0].r
    await db.exec('RELEASE SAVEPOINT forced')
    return result
  } catch (error) {
    await db.exec('ROLLBACK TO SAVEPOINT forced')
    throw error
  } finally {
    await db.exec(`DROP FUNCTION collector.roll_outcome(boolean,boolean);
      ALTER FUNCTION collector.roll_outcome_real(boolean,boolean) RENAME TO roll_outcome`)
  }
}

async function scene() {
  await addPlayer(db, HOST, { orbs: 2, cards: [[3, false, 2], [2, true, 1]] })
  await addPlayer(db, 'a', { orbs: 0, cards: [[4, false, 1]] })
  await addPlayer(db, 'b', { orbs: 0, cards: [[2, true, 1]] })
  await addPlayer(db, 'c', { orbs: 0, atlas: true, cards: [[5, false, 2]] })
  const temple = await open()
  await place(temple, 'a', 4, false)
  await place(temple, 'b', 2, true)
  await place(temple, 'c', 5, false)
  await close(temple)
  return temple
}

test('a session opens once per request, and only one can be live', async () => {
  const request = randomUUID()
  const id = await open(request)
  assert.match(id, /^[a-z0-9]{10}$/)
  assert.equal(await open(request), id, 'replaying the request returns the same session')
  await failsWith(open(), 'P0003')
})

test('placing is free and sets the card aside; changing and withdrawing give it back', async () => {
  await addPlayer(db, 'a', { orbs: 0, cards: [[3, false, 1], [4, false, 1]] })
  const temple = await open()
  await place(temple, 'a', 3, false)
  assert.deepEqual(await inventory('a'), [{ uid: 4, foil: false, quantity: 1 }])
  await place(temple, 'a', 4, false)
  assert.deepEqual(await inventory('a'), [{ uid: 3, foil: false, quantity: 1 }])
  const { entries, version } = await view(temple)
  assert.deepEqual(entries.map(entry => [entry.login, entry.uid]), [['a', 4]])
  assert.ok(version >= 3)
  await place(temple, 'a', null, null)
  assert.deepEqual(await inventory('a'), [{ uid: 3, foil: false, quantity: 1 }, { uid: 4, foil: false, quantity: 1 }])
  assert.equal(await orbs('a'), 0)
})

test('once the doors are closed nobody can place, change or withdraw', async () => {
  await addPlayer(db, 'a', { cards: [[3, false, 2]] })
  const temple = await open()
  await place(temple, 'a', 3, false)
  await close(temple)
  await savepoint(() => failsWith(place(temple, 'a', null, null), 'P0001'))
  await savepoint(() => failsWith(place(temple, 'a', 3, false), 'P0001'))
})

test('the sacrifice needs closed doors, an orb and a card of the host', async () => {
  await addPlayer(db, HOST, { orbs: 0, cards: [[3, false, 1]] })
  const temple = await open()
  await savepoint(() => failsWith(sacrifice(temple, 3, false, 'nothing'), 'P0001'))
  await close(temple)
  await savepoint(() => failsWith(sacrifice(temple, 3, false, 'nothing'), 'P0001'))
  await db.query("UPDATE collector.players SET vaal_orbs=1 WHERE twitch_id=$1", [HOST])
  await savepoint(() => failsWith(sacrifice(temple, 4, false, 'nothing'), 'P0002'))
})

test('a normal card that turns foil lifts every card one step', async () => {
  const temple = await scene()
  assert.deepEqual(await sacrifice(temple, 3, false, 'foil'), { outcome: 'foil', resultUid: null })
  assert.deepEqual(await inventory('a'), [{ uid: 4, foil: true, quantity: 1 }])
  assert.deepEqual(await synthesised('b'), [{ uid: 2, quantity: 1 }])
  assert.deepEqual(await inventory('c'), [{ uid: 5, foil: false, quantity: 1 }, { uid: 5, foil: true, quantity: 1 }])
  assert.equal(await orbs(HOST), 1, 'only the host spends an orb')
  const atlas = (await db.query("SELECT atlas_influence FROM collector.players WHERE twitch_id='c'")).rows[0].atlas_influence
  assert.equal(atlas, true, 'Atlas Influence is neither used nor consumed')
  const { status, host, entries } = await view(temple)
  assert.equal(status, 'resolved')
  assert.equal(host.outcome, 'foil')
  assert.deepEqual(entries.map(entry => entry.outcome), ['foil', 'synthesised', 'foil'])
})

test('a foil that loses its shine only dims the foils', async () => {
  const temple = await scene()
  await sacrifice(temple, 2, true, 'lose_foil')
  assert.deepEqual(await inventory('a'), [{ uid: 4, foil: false, quantity: 1 }])
  assert.deepEqual(await inventory('b'), [{ uid: 2, foil: false, quantity: 1 }])
})

test('destruction takes every card, with no protection', async () => {
  const temple = await scene()
  await sacrifice(temple, 3, false, 'destroyed')
  assert.deepEqual(await inventory('a'), [])
  assert.deepEqual(await inventory('b'), [])
  assert.deepEqual(await inventory('c'), [{ uid: 5, foil: false, quantity: 1 }])
  assert.deepEqual(await inventory(HOST), [{ uid: 2, foil: true, quantity: 1 }, { uid: 3, foil: false, quantity: 1 }])
})

test('each card is transformed separately and keeps its finish', async () => {
  const temple = await scene()
  await sacrifice(temple, 3, false, 'transform')
  const { entries } = await view(temple)
  for (const entry of entries) assert.ok(entry.resultUid && entry.resultUid !== entry.uid)
  assert.deepEqual((await inventory('b')).map(row => row.foil), [true])
})

test('the sacrifice is recorded once, and only the host corruption costs an orb', async () => {
  const temple = await scene()
  const request = randomUUID()
  const first = await sacrifice(temple, 3, false, 'duplicate', request)
  assert.deepEqual(await sacrifice(temple, 3, false, 'destroyed', request), first, 'a replay returns the recorded result')
  await savepoint(() => failsWith(sacrifice(temple, 3, false, 'nothing'), '22023'))
  const rows = (await db.query('SELECT source,count(*)::int AS n FROM collector.corruptions WHERE temple_id=$1 GROUP BY source ORDER BY source', [temple])).rows
  assert.deepEqual(rows, [{ source: 'temple', n: 3 }, { source: 'temple_host', n: 1 }])
})

test('cancelling gives every card back and spends nothing', async () => {
  const temple = await scene()
  await db.query('SELECT collector.temple_cancel($1,$2)', [HOST, temple])
  assert.deepEqual(await inventory('a'), [{ uid: 4, foil: false, quantity: 1 }])
  assert.deepEqual(await inventory('b'), [{ uid: 2, foil: true, quantity: 1 }])
  assert.equal(await orbs(HOST), 2)
  assert.equal((await view(temple)).status, 'cancelled')
  assert.equal((await open()).length, 10, 'a new session can open')
})

test('an empty session can still be resolved by the host alone', async () => {
  await addPlayer(db, HOST, { orbs: 1, cards: [[3, false, 1]] })
  const temple = await open()
  await close(temple)
  assert.equal((await sacrifice(temple, 3, false, 'nothing')).outcome, 'nothing')
  const [session] = (await db.query('SELECT collector.temple_list() AS l')).rows[0].l
  assert.deepEqual([session.id, session.status, session.entries], [temple, 'resolved', 0])
})

test('a test outcome imposed for the transaction replaces the roll, and must suit the finish', async () => {
  const temple = await scene()
  await savepoint(async () => {
    await db.query("SELECT set_config('collector.test_outcome','foil',true)")
    await failsWith(db.query('SELECT collector.temple_sacrifice($1,$2,$3,$4,$5)', [HOST, temple, randomUUID(), 2, true]), '22023')
  })
  await db.query("SELECT set_config('collector.test_outcome','duplicate',true)")
  const result = (await db.query('SELECT collector.temple_sacrifice($1,$2,$3,$4,$5) AS r', [HOST, temple, randomUUID(), 3, false])).rows[0].r
  assert.equal(result.outcome, 'duplicate')
  const entries = (await view(temple)).entries
  assert.deepEqual(entries.map(entry => entry.outcome), ['duplicate', 'duplicate', 'duplicate'])
  await db.query("SELECT set_config('collector.test_outcome','',true)")
})
