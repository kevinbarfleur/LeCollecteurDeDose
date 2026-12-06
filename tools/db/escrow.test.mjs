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

const take = (uid, foil, holder = 'session-1', player = 'p') =>
  db.query("SELECT collector.escrow_take($1,$2,$3,'temple',$4) AS id", [player, uid, foil, holder]).then(r => r.rows[0].id)
const inventory = async () => (await db.query("SELECT uid,foil,quantity FROM collector.inventory WHERE player_id='p' ORDER BY uid,foil")).rows
const owned = async () => (await db.query("SELECT uid,foil,quantity,reserved FROM collector.owned_cards WHERE player_id='p' ORDER BY uid,foil")).rows
const corrupt = (uid, foil) => db.query("SELECT * FROM collector.corrupt_card('p',gen_random_uuid(),$1,$2)", [uid, foil])

test('a card set aside leaves the inventory but is still owned', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await take(3, false)
  assert.deepEqual(await inventory(), [{ uid: 3, foil: false, quantity: 1 }])
  assert.deepEqual(await owned(), [{ uid: 3, foil: false, quantity: 2, reserved: 1 }])
})

test('the Altar cannot reach a card set aside, but can reach another copy', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 1], [4, false, 2]] })
  await take(3, false)
  await db.exec('SAVEPOINT s')
  await assert.rejects(corrupt(3, false), error => error.code === 'P0002')
  await db.exec('ROLLBACK TO SAVEPOINT s')
  await take(4, false, 'session-2')
  await corrupt(4, false)
  assert.equal((await owned()).find(row => row.uid === 4 && !row.foil)?.reserved, 1, 'the reserved copy is untouched')
})

test('a card cannot be set aside twice or without a copy', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 1], [4, false, 1]] })
  await take(3, false)
  await db.exec('SAVEPOINT s')
  await assert.rejects(take(3, false, 'session-2'), error => error.code === 'P0002')
  await db.exec('ROLLBACK TO SAVEPOINT s')
  await assert.rejects(take(4, false, 'session-1'), error => error.code === '23505', 'one card per player and holder')
})

test('releasing gives the card back once', async () => {
  await addPlayer(db, 'p', { cards: [[2, true, 1]] })
  const id = await take(2, true)
  assert.deepEqual(await inventory(), [])
  const release = () => db.query('SELECT collector.escrow_release($1) AS done', [id]).then(r => r.rows[0].done)
  assert.equal(await release(), true)
  assert.equal(await release(), false)
  assert.deepEqual(await inventory(), [{ uid: 2, foil: true, quantity: 1 }])
  assert.deepEqual(await owned(), [{ uid: 2, foil: true, quantity: 1, reserved: 0 }])
})

test('the admin player search counts cards set aside', async () => {
  await addPlayer(db, 'p', { cards: [[3, false, 2]] })
  await take(3, false)
  const [player] = (await db.query("SELECT collector.admin_player('p') AS players")).rows[0].players
  assert.equal(player.cards, 2)
})
