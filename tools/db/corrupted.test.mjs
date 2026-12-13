import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, beforeEach, afterEach, test } from 'node:test'
import { createDatabase, seedSeason, addPlayer } from './harness.mjs'

// The corrupted rarity (db/neon/036_corrupted_cards.sql, .suivre/tasks/task-040): a normal card the
// Altar leaves as it is three times in a row (two for a Vaal Priest) ends corrupted, in a table of its
// own. The rolls are imposed through collector.test_outcome, as the tests of the site do.

let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
beforeEach(() => db.exec('BEGIN'))
afterEach(() => db.exec('ROLLBACK'))

/** One Vaal on a card, its roll imposed (or random with `outcome` null). */
async function vaal(player, uid, foil, outcome) {
  await db.query("SELECT set_config('collector.test_outcome', $1, true)", [outcome ?? ''])
  return (await db.query('SELECT * FROM collector.corrupt_card($1,$2,$3,$4)', [player, randomUUID(), uid, foil])).rows[0]
}
const inventory = async (player, uid) => (await db.query(
  'SELECT foil,quantity FROM collector.inventory WHERE player_id=$1 AND uid=$2 ORDER BY foil', [player, uid])).rows
const corrupted = async player => (await db.query(
  'SELECT uid,quantity FROM collector.corrupted_inventory WHERE player_id=$1 ORDER BY uid', [player])).rows
const streak = async (player, uid) => (await db.query(
  'SELECT nothings FROM collector.vaal_streaks WHERE player_id=$1 AND uid=$2', [player, uid])).rows[0]?.nothings ?? 0
const ascend = (player, ascendancy) => db.query(
  "INSERT INTO collector.player_ascendancies(player_id,set_id,ascendancy) VALUES ($1,'poe2',$2)", [player, ascendancy])

test('three « rien » in a row corrupt the card: one copy leaves for the corrupted cards', async () => {
  await addPlayer(db, 'p', { orbs: 5, cards: [[3, false, 2]] })
  const first = await vaal('p', 3, false, 'nothing')
  assert.deepEqual([first.outcome, first.corrupted, first.streak], ['nothing', false, 1])
  const second = await vaal('p', 3, false, 'nothing')
  assert.deepEqual([second.outcome, second.corrupted, second.streak], ['nothing', false, 2])
  // The third: still 'nothing' for the site of before, corrupted for the new one
  const third = await vaal('p', 3, false, 'nothing')
  assert.deepEqual([third.outcome, third.corrupted, third.streak], ['nothing', true, 3])
  assert.deepEqual(await inventory('p', 3), [{ foil: false, quantity: 1 }])
  assert.deepEqual(await corrupted('p'), [{ uid: 3, quantity: 1 }])
  assert.equal(await streak('p', 3), 0, 'the series ends with the corruption')
  const { rows: [{ vaal_orbs }] } = await db.query("SELECT vaal_orbs FROM collector.players WHERE twitch_id='p'")
  assert.equal(vaal_orbs, 2, 'one orb per Vaal, the corrupting one too')
})

test('the last copy corrupted leaves the stack empty, and a corrupted card never comes back to the Altar', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 1]] })
  for (let i = 0; i < 3; i++) await vaal('p', 3, false, 'nothing')
  assert.deepEqual(await inventory('p', 3), [])
  assert.deepEqual(await corrupted('p'), [{ uid: 3, quantity: 1 }])
  await assert.rejects(vaal('p', 3, false, 'nothing'), error => error.code === 'P0002')
})

test('a second card corrupted joins the first', async () => {
  await addPlayer(db, 'p', { orbs: 10, cards: [[3, false, 3]] })
  for (let i = 0; i < 6; i++) await vaal('p', 3, false, 'nothing')
  assert.deepEqual(await corrupted('p'), [{ uid: 3, quantity: 2 }])
  assert.deepEqual(await inventory('p', 3), [{ foil: false, quantity: 1 }])
})

test('two « rien » are enough for a Vaal Priest', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await ascend('p', 'vaal_priest')
  assert.equal((await vaal('p', 3, false, 'nothing')).corrupted, false)
  const second = await vaal('p', 3, false, 'nothing')
  assert.deepEqual([second.corrupted, second.streak], [true, 2])
})

test('a real outcome ends the series; the next « rien » starts again', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await vaal('p', 3, false, 'nothing')
  await vaal('p', 3, false, 'nothing')
  const real = await vaal('p', 3, false, 'duplicate')
  assert.deepEqual([real.outcome, real.corrupted, real.streak], ['duplicate', false, null])
  assert.equal(await streak('p', 3), 0)
  assert.equal((await vaal('p', 3, false, 'nothing')).streak, 1)
})

test('every real outcome ends the series', async () => {
  for (const outcome of ['foil', 'destroyed', 'transform', 'duplicate']) {
    await db.exec('SAVEPOINT s')
    await addPlayer(db, 'p', { cards: [[3, false, 3]] })
    await vaal('p', 3, false, 'nothing')
    await vaal('p', 3, false, outcome)
    assert.equal(await streak('p', 3), 0, outcome)
    await db.exec('ROLLBACK TO SAVEPOINT s')
  }
})

test('a destruction the Explorer\'s ward absorbs neither counts nor ends the series', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await vaal('p', 3, false, 'nothing')
  await vaal('p', 3, false, 'nothing')
  await db.query("INSERT INTO collector.card_wards(player_id,set_id,uid,foil,request_id) VALUES ('p','poe2',3,false,gen_random_uuid())")
  const warded = await vaal('p', 3, false, 'destroyed')
  assert.deepEqual([warded.outcome, warded.blocked_outcome, warded.corrupted, warded.streak], ['nothing', 'destroyed', false, null])
  assert.equal(await streak('p', 3), 2)
  assert.equal((await vaal('p', 3, false, 'nothing')).corrupted, true)
})

test('a destruction the Karui shield absorbs neither counts nor ends the series', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await ascend('p', 'karui_guardian')
  await vaal('p', 3, false, 'nothing')
  await db.query("INSERT INTO collector.karui_shields(request_id,player_id,set_id) VALUES (gen_random_uuid(),'p','poe2')")
  const shielded = await vaal('p', 3, false, 'destroyed')
  assert.deepEqual([shielded.outcome, shielded.blocked_outcome, shielded.streak], ['nothing', 'destroyed', null])
  assert.equal(await streak('p', 3), 1)
})

test('a stack that empties forgets its series', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 1]] })
  await vaal('p', 3, false, 'nothing')
  await vaal('p', 3, false, 'nothing')
  assert.equal(await streak('p', 3), 2)
  // The last copy goes (sold, given, sacrificed): the stack is gone, and its series with it
  await db.query("DELETE FROM collector.inventory WHERE player_id='p' AND uid=3 AND NOT foil")
  assert.equal(await streak('p', 3), 0)
  await db.query("INSERT INTO collector.inventory VALUES ('p',3,false,1)")
  assert.equal((await vaal('p', 3, false, 'nothing')).streak, 1)
})

test('a foil copy leaving does not touch the series of the normal copies', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 1], [3, true, 1]] })
  await vaal('p', 3, false, 'nothing')
  await db.query("DELETE FROM collector.inventory WHERE player_id='p' AND uid=3 AND foil")
  assert.equal(await streak('p', 3), 1)
})

test('a foil card never starts a series', async () => {
  await addPlayer(db, 'p', { orbs: 20, cards: [[2, true, 20]] })
  for (let i = 0; i < 6; i++) {
    const row = await vaal('p', 2, true, null)
    assert.equal(row.corrupted, false)
    assert.equal(row.streak, null)
  }
  assert.equal(await streak('p', 2), 0)
  assert.deepEqual(await corrupted('p'), [])
})

test('the series of one player is not another\'s', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await addPlayer(db, 'q', { cards: [[3, false, 2]] })
  await vaal('p', 3, false, 'nothing')
  await vaal('p', 3, false, 'nothing')
  assert.equal((await vaal('q', 3, false, 'nothing')).streak, 1)
  assert.equal(await streak('p', 3), 2)
})

test('the thresholds are settings of the balance', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await db.query("UPDATE collector.game_settings SET value=1 WHERE key='corruption.streak'")
  assert.equal((await vaal('p', 3, false, 'nothing')).corrupted, true)
  const { rows } = await db.query("SELECT key,value::int,minimum::int,maximum::int,unit FROM collector.game_settings WHERE key LIKE 'corruption.%' ORDER BY key")
  assert.deepEqual(rows, [
    { key: 'corruption.priest_streak', value: 2, minimum: 1, maximum: 10, unit: 'count' },
    { key: 'corruption.streak', value: 1, minimum: 1, maximum: 10, unit: 'count' },
  ])
})

test('a replayed request answers the same row and counts once', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await db.query("SELECT set_config('collector.test_outcome', 'nothing', true)")
  const request = randomUUID()
  const first = (await db.query("SELECT * FROM collector.corrupt_card('p',$1,3,false)", [request])).rows[0]
  const again = (await db.query("SELECT * FROM collector.corrupt_card('p',$1,3,false)", [request])).rows[0]
  assert.deepEqual(again, first)
  assert.equal(await streak('p', 3), 1)
})

test('a corrupted card counts in the Registre and in the admin\'s search', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 1]] })
  const before = Number((await db.query("SELECT collector.registry_percent('p') AS pct")).rows[0].pct)
  for (let i = 0; i < 3; i++) await vaal('p', 3, false, 'nothing')
  assert.deepEqual(await inventory('p', 3), [])
  const after = Number((await db.query("SELECT collector.registry_percent('p') AS pct")).rows[0].pct)
  assert.equal(after, before, 'the card still counts, corrupted')
  const { rows: [{ found }] } = await db.query("SELECT collector.admin_player('p') AS found")
  assert.equal(found[0].cards, 1)
})

test('the admin\'s backups keep the corrupted cards, and a restore brings them back', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await addPlayer(db, '900')
  for (let i = 0; i < 3; i++) await vaal('p', 3, false, 'nothing')
  const backup = randomUUID()
  await db.query("SELECT collector.admin_apply('900',$1,'backup','{}'::jsonb)", [backup])
  const { rows: [{ payload }] } = await db.query('SELECT payload FROM collector.admin_backups WHERE id=$1', [backup])
  assert.deepEqual(payload.corrupted, [{ player_id: 'p', uid: 3, quantity: 1 }])
  await db.query("DELETE FROM collector.corrupted_inventory WHERE player_id='p'")
  await db.query("SELECT collector.admin_apply('900',$1,'restore_inventory',jsonb_build_object('playerId','p','backupId',$2::text))", [randomUUID(), backup])
  assert.deepEqual(await corrupted('p'), [{ uid: 3, quantity: 1 }])
})

test('a backup taken before the corrupted cards existed still restores', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await addPlayer(db, '900')
  const backup = randomUUID()
  await db.query("INSERT INTO collector.admin_backups(id,actor,payload) VALUES ($1,'900',jsonb_build_object('set','poe2','players',jsonb_build_array(jsonb_build_object('twitch_id','p','login','p')),'inventory',jsonb_build_array(jsonb_build_object('player_id','p','uid',4,'foil',false,'quantity',1)),'synthesised','[]'::jsonb,'rules','[]'::jsonb))", [backup])
  await db.query("SELECT collector.admin_apply('900',$1,'restore_inventory',jsonb_build_object('playerId','p','backupId',$2::text))", [randomUUID(), backup])
  assert.deepEqual(await inventory('p', 4), [{ foil: false, quantity: 1 }])
})
