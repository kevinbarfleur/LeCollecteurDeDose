import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, beforeEach, afterEach, test } from 'node:test'
import { createDatabase, seedSeason, addPlayer } from './harness.mjs'

// The admin's sheet of a player and its hand on the powers (db/neon/023_admin_player_sheet.sql).
let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
beforeEach(() => db.exec('BEGIN'))
afterEach(() => db.exec('ROLLBACK'))

const sheet = player => db.query('SELECT collector.admin_player_sheet($1) AS s', [player]).then(r => r.rows[0].s)
const power = (player, action, data = {}, request = randomUUID()) =>
  db.query('SELECT collector.admin_player_power($1,$2,$3,$4,$5) AS r', ['1', request, player, action, data]).then(r => r.rows[0].r)
const give = (player, ascendancy) => db.query("SELECT collector.admin_set_ascendancy('1',gen_random_uuid(),$1,$2)", [player, ascendancy])
const fails = (promise, code = '22023') => assert.rejects(promise, error => error.code === code)
async function savepoint(run) {
  await db.exec('SAVEPOINT s')
  try { await run() } finally { await db.exec('ROLLBACK TO SAVEPOINT s') }
}

test('an unknown player has no sheet', async () => {
  assert.equal(await sheet('nobody'), null)
})

test('the sheet gathers the ascendancy, the powers, the Marché and the last Vaals', async () => {
  await addPlayer(db, 'p', { orbs: 30, cards: [[3, false, 2]] })
  await give('p', 'karui_guardian')
  const s = await sheet('p')
  assert.equal(s.ascendancy.current, 'karui_guardian')
  assert.equal(s.ascendancy.shield, null)
  assert.deepEqual(s.wards, [])
  assert.deepEqual(s.offers, [])
  assert.equal(s.trades, 0)
  assert.ok(Array.isArray(s.runes))
  assert.ok(Array.isArray(s.corruptions))
  assert.ok('noBalls' in s)
})

test('unlocking and locking an ascendancy; the worn one stays', async () => {
  await addPlayer(db, 'p')
  await give('p', 'karui_guardian')
  assert.deepEqual(await power('p', 'unlock', { ascendancy: 'vaal_priest' }), { changed: 1 })
  const unlocked = (await sheet('p')).ascendancy.ascendancies.find(entry => entry.id === 'vaal_priest')
  assert.ok(unlocked.unlockedAt)
  assert.deepEqual(await power('p', 'lock', { ascendancy: 'vaal_priest' }), { changed: 1 })
  await savepoint(() => fails(power('p', 'lock', { ascendancy: 'karui_guardian' })))
  await savepoint(() => fails(power('p', 'unlock', { ascendancy: 'witch' })))
})

test('a shield is given once, then taken back; the action is recorded once', async () => {
  await addPlayer(db, 'p')
  await give('p', 'karui_guardian')
  const request = randomUUID()
  await power('p', 'shield_give', {}, request)
  await power('p', 'shield_give', {}, request)
  assert.ok((await sheet('p')).ascendancy.shield)
  await savepoint(() => fails(power('p', 'shield_give')))
  assert.deepEqual(await power('p', 'shield_remove'), { changed: 1 })
  assert.equal((await sheet('p')).ascendancy.shield, null)
  const { rows } = await db.query("SELECT count(*)::int AS n FROM collector.admin_audit WHERE action='player_power'")
  assert.equal(rows[0].n, 2)
})

test('runes are added and taken back, never below zero', async () => {
  await addPlayer(db, 'p')
  const { rows: [rune] } = await db.query('SELECT id FROM collector.explorer_runes WHERE enabled ORDER BY position LIMIT 1')
  await power('p', 'runes', { rune: rune.id, amount: 3 })
  await power('p', 'runes', { rune: rune.id, amount: -5 })
  const held = (await sheet('p')).runes.find(entry => entry.id === rune.id)
  assert.equal(held.quantity, 0)
  await savepoint(() => fails(power('p', 'runes', { rune: 'nope', amount: 1 })))
  await savepoint(() => fails(power('p', 'runes', { rune: rune.id, amount: 0 })))
})

test('a reprieve is released, a ward removed', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 1]] })
  await db.query(`INSERT INTO collector.priest_reprieves(player_id,set_id,uid,foil,corruption_request,expires_at)
    VALUES ('p','poe2',3,false,gen_random_uuid(),now() + interval '10 minutes')`)
  await db.query(`INSERT INTO collector.card_wards(player_id,set_id,uid,foil,request_id) VALUES ('p','poe2',3,false,gen_random_uuid())`)
  assert.deepEqual(await power('p', 'reprieve_release'), { changed: 1 })
  assert.equal((await sheet('p')).ascendancy.reprieve, null)
  assert.deepEqual(await power('p', 'ward_remove', { uid: 3, foil: false }), { changed: 1 })
  assert.deepEqual((await sheet('p')).wards, [])
})
