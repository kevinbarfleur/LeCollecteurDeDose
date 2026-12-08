import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { before, beforeEach, afterEach, test } from 'node:test'
import { createDatabase, seedSeason } from './harness.mjs'

let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
beforeEach(() => db.exec('BEGIN'))
afterEach(() => db.exec('ROLLBACK'))

const set = (values, request = randomUUID(), actor = '42') =>
  db.query('SELECT collector.admin_set_game_settings($1,$2,$3) AS result', [actor, request, values]).then(r => r.rows[0].result)
const value = async key => Number((await db.query('SELECT collector.setting($1) AS v', [key])).rows[0].v)
const refused = (promise, message) => assert.rejects(promise, error => error.code === '22023', message)

test('moving shares of a roll together is accepted and audited', async () => {
  const request = randomUUID()
  const result = await set({ 'altar.normal.nothing': 35, 'altar.normal.foil': 25 }, request)
  assert.equal(result.updated, 2)
  assert.deepEqual(result.changes['altar.normal.nothing'], { from: 40, to: 35 })
  assert.equal(await value('altar.normal.foil'), 25)
  const audit = (await db.query('SELECT actor,action FROM collector.admin_audit WHERE request_id=$1', [request])).rows[0]
  assert.deepEqual(audit, { actor: '42', action: 'game_settings' })
  assert.deepEqual(await set({ 'altar.normal.nothing': 35, 'altar.normal.foil': 25 }, request), result, 'a replay returns the same result')
  await refused(set({ 'altar.normal.nothing': 30, 'altar.normal.foil': 30 }, request), 'the same request with other values')
})

test('a roll that no longer totals 100 is refused and nothing is written', async () => {
  await db.exec('SAVEPOINT s')
  await refused(set({ 'altar.normal.nothing': 45 }))
  await db.exec('ROLLBACK TO SAVEPOINT s')
  assert.equal(await value('altar.normal.nothing'), 40)
})

test('values out of bounds, unknown keys and bad types are refused', async () => {
  for (const values of [{ 'altar.foil.destroyed': -1 }, { 'altar.foil.destroyed': 101 }, { 'altar.unknown.key': 1 },
    { 'altar.foil.destroyed': '40' }, { 'altar.foil.destroyed': 33.333 }, {}, []]) {
    await db.exec('SAVEPOINT s')
    await refused(set(values), JSON.stringify(values))
    await db.exec('ROLLBACK TO SAVEPOINT s')
  }
  await refused(db.query("SELECT collector.setting('altar.unknown.key')"))
})

test('the Atlas bonus cannot be larger than the chance of nothing', async () => {
  await refused(set({ 'altar.normal.nothing': 5, 'altar.normal.foil': 55, 'altar.atlas.bonus': 10 }))
})

test('new odds change the next rolls', async () => {
  await set({ 'altar.normal.nothing': 0, 'altar.normal.foil': 0, 'altar.normal.destroyed': 100,
    'altar.normal.transform': 0, 'altar.normal.duplicate': 0, 'altar.atlas.bonus': 0 })
  const { rows } = await db.query('SELECT DISTINCT collector.roll_outcome(false,true) AS o FROM generate_series(1,500)')
  assert.deepEqual(rows, [{ o: 'destroyed' }])
})

test('replaying the migration keeps tuned values', async () => {
  await set({ 'altar.foil.synthesised': 15, 'altar.foil.lose_foil': 45 })
  await db.exec(await readFile(new URL('../../db/neon/009_game_settings.sql', import.meta.url), 'utf8'))
  assert.equal(await value('altar.foil.synthesised'), 15)
})
