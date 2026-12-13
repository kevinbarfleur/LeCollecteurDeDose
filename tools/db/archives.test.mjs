import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { afterEach, before, beforeEach, test } from 'node:test'
import { addPlayer, createDatabase, seedSeason } from './harness.mjs'

// The seasons and the archive of season 1 (db/neon/037), and what the ladder reads of every exile.
let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
beforeEach(() => db.exec('BEGIN'))
afterEach(() => db.exec('ROLLBACK'))

const fails = (promise, code) => assert.rejects(promise, error => error.code === code)

test('season 1 is an archive of the set poe1, season 2 the current one', async () => {
  const { rows } = await db.query('SELECT number,set_id,archived FROM collector.seasons ORDER BY number')
  assert.deepEqual(rows, [{ number: 1, set_id: 'poe1', archived: true }, { number: 2, set_id: 'poe2', archived: false }])
})

test('an account holds one name per season, and a name leaves with its cards', async () => {
  await db.query("INSERT INTO collector.archive_players(season,login,twitch_id) VALUES (1,'orange_mecanique','42'),(1,'sinangmc',NULL),(1,'other',NULL)")
  await db.query("INSERT INTO collector.archive_cards(season,login,uid,normal,foil,synthesised) VALUES (1,'orange_mecanique',6,2,1,0)")
  await db.exec('SAVEPOINT s')
  await fails(db.query("INSERT INTO collector.archive_players(season,login,twitch_id) VALUES (1,'orangus','42')"), '23505')
  await db.exec('ROLLBACK TO SAVEPOINT s')
  await fails(db.query("INSERT INTO collector.archive_cards(season,login,uid) VALUES (1,'sinangmc',6)"), '23514')
  await db.exec('ROLLBACK TO SAVEPOINT s')
  await db.query("DELETE FROM collector.archive_players WHERE login='orange_mecanique'")
  assert.equal((await db.query('SELECT count(*)::int AS n FROM collector.archive_cards')).rows[0].n, 0)
})

test('the archive is never the inventory: the Registre of the season does not count it', async () => {
  await addPlayer(db, 'p', { cards: [[4, false, 1]] })
  await db.query("INSERT INTO collector.archive_players(season,login,twitch_id) VALUES (1,'p_then','p')")
  await db.query("INSERT INTO collector.archive_cards(season,login,uid,normal) VALUES (1,'p_then',1,1),(1,'p_then',2,1),(1,'p_then',3,1)")
  const { rows: [{ percent }] } = await db.query("SELECT collector.registry_percent('p')::float AS percent")
  assert.equal(percent, 20, 'one card of five, the archive aside')
})

test('the ladder reads the ascendancy worn this season and the level of No Balls', async () => {
  await addPlayer(db, 'a')
  await addPlayer(db, 'b')
  await db.query("INSERT INTO collector.player_ascendancies(player_id,set_id,ascendancy) VALUES ('a','poe2','vaal_priest')")
  const marks = Object.fromEntries((await db.query('SELECT * FROM collector.ladder_marks()')).rows.map(row => [row.player_id, row]))
  assert.equal(marks.a.ascendancy, 'vaal_priest')
  assert.equal(marks.b.ascendancy, null)
  assert.equal(marks.a.no_balls, 0)
})

test('the feats count the Vaals of the Altar, not the verdicts of the Temple', async () => {
  await addPlayer(db, 'v', { orbs: 5, cards: [[4, false, 3]] })
  const requests = [randomUUID(), randomUUID()]
  for (const request of requests) {
    await db.query("SELECT set_config('collector.test_outcome','nothing',true)")
    await db.query("SELECT * FROM collector.corrupt_card('v',$1,4,false)", [request])
  }
  await db.query("UPDATE collector.corruptions SET source='temple' WHERE player_id='v' AND request_id=$1", [requests[1]])
  await db.query("INSERT INTO collector.synthesised_inventory VALUES ('v',2,2)")
  const { rows: [{ feats }] } = await db.query("SELECT collector.exile_feats('v') AS feats")
  assert.equal(Number(feats.vaals), 1)
  assert.equal(Number(feats.synthesised), 2)
  assert.equal(Number(feats.trades), 0)
})
