import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, beforeEach, afterEach, test } from 'node:test'
import { createDatabase, seedSeason, addPlayer } from './harness.mjs'
import { claimChatVaals } from '../../twitch-bot/chat-vaals.mjs'
import { wording } from '../../twitch-bot/wording.mjs'

let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
beforeEach(() => db.exec('BEGIN'))
afterEach(() => db.exec('ROLLBACK'))

const state = player => db.query('SELECT collector.ascendancy_state($1) AS s', [player]).then(r => r.rows[0].s)
const choose = (player, ascendancy, request = randomUUID()) => db.query('SELECT collector.choose_ascendancy($1,$2,$3) AS s', [player, request, ascendancy]).then(r => r.rows[0].s)
const give = (player, ascendancy) => db.query("SELECT collector.admin_set_ascendancy('1',gen_random_uuid(),$1,$2)", [player, ascendancy])
const orbs = player => db.query('SELECT vaal_orbs FROM collector.players WHERE twitch_id=$1', [player]).then(r => r.rows[0].vaal_orbs)
const inventory = player => db.query('SELECT uid,foil,quantity FROM collector.inventory WHERE player_id=$1 ORDER BY uid,foil', [player]).then(r => r.rows)
const fails = (promise, code) => assert.rejects(promise, error => error.code === code)
async function savepoint(run) {
  await db.exec('SAVEPOINT s')
  try { await run() } finally { await db.exec('ROLLBACK TO SAVEPOINT s') }
}
/** Corrupts with a forced roll, as a test of the passives (the real roll is put back after). */
async function corrupt(player, uid, foil, outcome, request = randomUUID()) {
  await db.exec(`ALTER FUNCTION collector.roll_outcome(boolean,boolean) RENAME TO roll_outcome_real;
    CREATE FUNCTION collector.roll_outcome(p_foil boolean, p_atlas boolean) RETURNS text LANGUAGE sql AS $$ SELECT '${outcome}' $$`)
  await db.exec('SAVEPOINT forced')
  try {
    const row = (await db.query('SELECT * FROM collector.corrupt_card($1,$2,$3,$4)', [player, request, uid, foil])).rows[0]
    await db.exec('RELEASE SAVEPOINT forced')
    return row
  } catch (error) {
    await db.exec('ROLLBACK TO SAVEPOINT forced')
    throw error
  } finally {
    await db.exec(`DROP FUNCTION collector.roll_outcome(boolean,boolean);
      ALTER FUNCTION collector.roll_outcome_real(boolean,boolean) RENAME TO roll_outcome`)
  }
}

test('the page appears at 20 % of the registry, and a feat unlocks its ascendancy', async () => {
  await addPlayer(db, 'p', { orbs: 60, cards: [[3, false, 60]] })
  await db.query("UPDATE collector.game_settings SET value=30 WHERE key='ascendancy.registry_percent'")
  let s = await state('p')
  assert.equal(Number(s.registry), 20, 'one card out of five (the active set and the shared one)')
  assert.equal(s.visible, false)
  await db.query("UPDATE collector.game_settings SET value=5 WHERE key='ascendancy.feat_priest'")
  for (let k = 0; k < 5; k++) await corrupt('p', 3, false, 'nothing')
  assert.equal((await state('p')).ascendancies.find(a => a.id === 'vaal_priest').unlockedAt, null, 'the registry gate comes first')
  await db.query("INSERT INTO collector.inventory VALUES ('p',4,false,1)")
  s = await state('p')
  assert.equal(s.visible, true)
  assert.ok(s.ascendancies.find(a => a.id === 'vaal_priest').unlockedAt)
  await db.query("UPDATE collector.game_settings SET value=500 WHERE key='ascendancy.feat_priest'")
  assert.ok((await state('p')).ascendancies.find(a => a.id === 'vaal_priest').unlockedAt, 'an unlock stays acquired')
})

test('the first choice is free, a change costs orbs and needs the unlock', async () => {
  await addPlayer(db, 'p', { orbs: 60, cards: [[3, false, 1], [4, false, 1]] })
  await db.query("INSERT INTO collector.ascendancy_unlocks(player_id,set_id,ascendancy) VALUES ('p','poe2','karui_guardian'),('p','poe2','vaal_priest')")
  await savepoint(() => fails(choose('p', 'perandus_gambler'), 'P0002'))
  const request = randomUUID()
  assert.equal((await choose('p', 'karui_guardian', request)).current, 'karui_guardian')
  assert.equal(await orbs('p'), 60)
  await choose('p', 'karui_guardian', request)
  assert.equal((await choose('p', 'vaal_priest')).current, 'vaal_priest')
  assert.equal(await orbs('p'), 10, 'a change costs 50 orbs')
  await savepoint(() => fails(choose('p', 'karui_guardian'), 'P0001'))
})

test('the Karui shield turns a destruction into nothing, once', async () => {
  await addPlayer(db, 'p', { orbs: 20, cards: [[3, false, 3]] })
  await give('p', 'karui_guardian')
  await db.query("SELECT collector.karui_buy_shield('p',gen_random_uuid())")
  assert.equal(await orbs('p'), 10)
  await savepoint(() => fails(db.query("SELECT collector.karui_buy_shield('p',gen_random_uuid())"), 'P0001'))
  const saved = await corrupt('p', 3, false, 'destroyed')
  assert.deepEqual([saved.outcome, saved.blocked_outcome], ['nothing', 'destroyed'])
  assert.deepEqual(await inventory('p'), [{ uid: 3, foil: false, quantity: 3 }])
  const lost = await corrupt('p', 3, false, 'destroyed')
  assert.deepEqual([lost.outcome, lost.blocked_outcome], ['destroyed', null], 'the shield is spent')
  const lucky = await corrupt('p', 3, false, 'foil')
  assert.equal(lucky.outcome, 'foil', 'a positive outcome is untouched')
})

test('a Karui shield also answers a threat of the chat, and only a Karui can buy one', async () => {
  await addPlayer(db, 'p', { orbs: 20 })
  await savepoint(() => fails(db.query("SELECT collector.karui_buy_shield('p',gen_random_uuid())"), 'P0002'))
  await give('p', 'karui_guardian')
  await db.query("SELECT collector.karui_buy_shield('p',gen_random_uuid())")
  const line = (await db.query("SELECT collector.karui_absorb('p','event:sirus') AS l")).rows[0].l
  assert.match(line, /\{username\}/)
  assert.equal((await db.query("SELECT collector.karui_absorb('p','event:sirus') AS l")).rows[0].l, null)
})

test('the page knows when the last Karui shield broke, and on what', async () => {
  await addPlayer(db, 'p', { orbs: 30 })
  await give('p', 'karui_guardian')
  const last = () => db.query("SELECT collector.karui_last_break('p') AS b").then(r => r.rows[0].b)
  assert.equal(await last(), null, 'never broken')
  await db.query("SELECT collector.karui_buy_shield('p',gen_random_uuid())")
  assert.equal(await last(), null, 'raised, not broken')
  await db.query("SELECT collector.karui_absorb('p','event:sirus')")
  const broken = await last()
  assert.equal(broken.by, 'event:sirus')
  assert.ok(broken.at)
})

test('a Priest gets more orbs at the first claim of the day', async () => {
  await addPlayer(db, 'p', { orbs: 0 })
  await give('p', 'vaal_priest')
  await db.query("SELECT * FROM collector.claim_vaals('e1','p','p',1)")
  assert.equal(await orbs('p'), 10, '5 + 5 bonus')
  await db.query("SELECT * FROM collector.claim_vaals('e2','p','p',1)")
  assert.equal(await orbs('p'), 15, 'no bonus the second time')
})

test('the bot tells a Priest about the bonus of the first claim of the day, and only then', async () => {
  await addPlayer(db, 'p', { orbs: 0 })
  await addPlayer(db, 'k', { orbs: 0 })
  await give('p', 'vaal_priest')
  const ask = (id, user) => claimChatVaals(db, { id, 'user-id': user, username: user }, '!vaals')
  assert.equal(await ask('m1', 'p'), '@p reçoit 25 orbes de Vaal, plus 5 pour le Vaal Priest. Réserve : 30.')
  assert.equal(await ask('m2', 'p'), '@p ' + wording('bot.vaals.quotaUsed'))
  assert.equal(await ask('m1', 'p'), '@p reçoit 25 orbes de Vaal, plus 5 pour le Vaal Priest. Réserve : 30.', 'a replayed message says the same')
  assert.equal(await ask('m3', 'k'), '@k reçoit 25 orbes de Vaal. Réserve : 25.')
})

test('a destroyed card of a Priest can be bought back and corrupted again', async () => {
  await addPlayer(db, 'p', { orbs: 10, cards: [[3, false, 1]] })
  await give('p', 'vaal_priest')
  const destroyed = await corrupt('p', 3, false, 'destroyed')
  assert.ok(destroyed.reprieve_id)
  assert.deepEqual(await inventory('p'), [], 'the card has left')
  assert.ok((await state('p')).reprieve)
  await savepoint(() => fails(choose('p', 'karui_guardian'), 'P0002'))
  await db.query("INSERT INTO collector.ascendancy_unlocks(player_id,set_id,ascendancy) VALUES ('p','poe2','karui_guardian')")
  await savepoint(() => fails(choose('p', 'karui_guardian'), 'P0001'))
  const request = randomUUID()
  await db.exec(`ALTER FUNCTION collector.roll_outcome(boolean,boolean) RENAME TO roll_outcome_real;
    CREATE FUNCTION collector.roll_outcome(p_foil boolean, p_atlas boolean) RETURNS text LANGUAGE sql AS $$ SELECT 'foil' $$`)
  const again = (await db.query('SELECT * FROM collector.priest_redeem($1,$2,$3)', ['p', request, destroyed.reprieve_id])).rows[0]
  await db.exec(`DROP FUNCTION collector.roll_outcome(boolean,boolean); ALTER FUNCTION collector.roll_outcome_real(boolean,boolean) RENAME TO roll_outcome`)
  assert.equal(again.outcome, 'foil')
  assert.deepEqual(await inventory('p'), [{ uid: 3, foil: true, quantity: 1 }])
  assert.equal(await orbs('p'), 3, '1 + 5 + 1 orbs spent')
  const replay = (await db.query('SELECT * FROM collector.priest_redeem($1,$2,$3)', ['p', request, destroyed.reprieve_id])).rows[0]
  assert.equal(replay.request_id, again.request_id)
  assert.equal(await orbs('p'), 3, 'a replay costs nothing')
})

test('a saved card is held: it alone can go under the Vaal, until it does, and the loop goes on', async () => {
  await addPlayer(db, 'p', { orbs: 20, cards: [[3, false, 1], [4, false, 1]] })
  await give('p', 'vaal_priest')
  const hold = () => db.query('SELECT collector.priest_hold($1) AS h', ['p']).then(r => r.rows[0].h)
  const destroyed = await corrupt('p', 3, false, 'destroyed')
  assert.equal(await hold(), null, 'nothing is held before the choice')
  const request = randomUUID()
  const saved = (await db.query('SELECT collector.priest_save($1,$2,$3) AS s', ['p', request, destroyed.reprieve_id])).rows[0].s
  assert.deepEqual([saved.uid, saved.foil], [3, false])
  assert.equal(await orbs('p'), 14, '20 - 1 Vaal - 5 to save it')
  assert.deepEqual(await inventory('p'), [{ uid: 3, foil: false, quantity: 1 }, { uid: 4, foil: false, quantity: 1 }], 'the card is back in the hand')
  const replay = (await db.query('SELECT collector.priest_save($1,$2,$3) AS s', ['p', request, destroyed.reprieve_id])).rows[0].s
  assert.equal(replay.uid, 3)
  assert.equal(await orbs('p'), 14, 'a replayed save is paid once')
  assert.equal((await hold()).uid, 3, 'the card is held')
  assert.equal((await state('p')).reprieve, null, 'no reprieve is left to answer')
  await savepoint(() => fails(corrupt('p', 4, false, 'nothing'), 'P0001'))
  // The Vaal destroys it again: a new reprieve, the hold is settled, the loop goes on.
  const again = await corrupt('p', 3, false, 'destroyed')
  assert.ok(again.reprieve_id && again.reprieve_id !== destroyed.reprieve_id)
  assert.equal(await hold(), null)
  // Let go this time: the destruction is final, and any card may be corrupted.
  assert.equal((await db.query('SELECT collector.priest_release($1,$2) AS r', ['p', again.reprieve_id])).rows[0].r.released, true)
  assert.equal((await state('p')).reprieve, null)
  await savepoint(() => fails(db.query('SELECT collector.priest_save($1,gen_random_uuid(),$2)', ['p', again.reprieve_id]), 'P0001'))
  assert.equal((await corrupt('p', 4, false, 'nothing')).outcome, 'nothing')
})

test('a reprieve that has expired cannot be bought back', async () => {
  await addPlayer(db, 'p', { orbs: 10, cards: [[3, false, 1]] })
  await give('p', 'vaal_priest')
  const destroyed = await corrupt('p', 3, false, 'destroyed')
  await db.query("UPDATE collector.priest_reprieves SET expires_at=now() - interval '1 minute'")
  await fails(db.query('SELECT * FROM collector.priest_redeem($1,gen_random_uuid(),$2)', ['p', destroyed.reprieve_id]), 'P0001')
})

test('the Temple ignores every passive', async () => {
  await addPlayer(db, '100', { orbs: 2, cards: [[3, false, 2]] })
  await addPlayer(db, 'k', { orbs: 20, cards: [[4, false, 1]] })
  await give('k', 'karui_guardian')
  await db.query("SELECT collector.karui_buy_shield('k',gen_random_uuid())")
  const temple = (await db.query("SELECT collector.temple_open('100',gen_random_uuid()) AS id")).rows[0].id
  await db.query("SELECT collector.temple_place('k',$1,4,false)", [temple])
  await db.query("SELECT collector.temple_close('100',$1)", [temple])
  await db.exec(`ALTER FUNCTION collector.roll_outcome(boolean,boolean) RENAME TO roll_outcome_real;
    CREATE FUNCTION collector.roll_outcome(p_foil boolean, p_atlas boolean) RETURNS text LANGUAGE sql AS $$ SELECT 'destroyed' $$`)
  await db.query("SELECT collector.temple_sacrifice('100',$1,gen_random_uuid(),3,false)", [temple])
  await db.exec(`DROP FUNCTION collector.roll_outcome(boolean,boolean); ALTER FUNCTION collector.roll_outcome_real(boolean,boolean) RENAME TO roll_outcome`)
  assert.deepEqual(await inventory('k'), [], 'destroyed despite the shield')
  assert.ok((await state('k')).shield, 'the shield is still there')
})
