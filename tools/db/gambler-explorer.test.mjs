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

const give = (player, ascendancy) => db.query("SELECT collector.admin_set_ascendancy('1',gen_random_uuid(),$1,$2)", [player, ascendancy])
const orbs = player => db.query('SELECT vaal_orbs FROM collector.players WHERE twitch_id=$1', [player]).then(r => r.rows[0].vaal_orbs)
const inventory = player => db.query('SELECT uid,foil,quantity FROM collector.inventory WHERE player_id=$1 ORDER BY uid,foil', [player]).then(r => r.rows)
const runes = player => db.query('SELECT rune_id,quantity FROM collector.rune_inventory WHERE player_id=$1 ORDER BY rune_id', [player])
  .then(r => Object.fromEntries(r.rows.map(row => [row.rune_id, row.quantity])))
/** A refused call aborts only its own savepoint, so the test goes on in the same transaction. */
async function fails(run, code, message) {
  await db.exec('SAVEPOINT refused')
  await assert.rejects(run(), error => error.code === code && (!message || error.message.includes(message)), message)
  await db.exec('ROLLBACK TO SAVEPOINT refused')
}
const spin = (player, request = randomUUID()) => db.query('SELECT collector.gambler_spin($1,$2) AS r', [player, request]).then(r => r.rows[0].r)
const pack = (player, request = randomUUID()) => db.query('SELECT collector.explorer_buy_pack($1,$2) AS r', [player, request]).then(r => r.rows[0].r)
const craft = (player, recipe, uid = null, foil = null, request = randomUUID()) =>
  db.query('SELECT collector.explorer_craft($1,$2,$3,$4,$5) AS r', [player, request, recipe, uid, foil]).then(r => r.rows[0].r)
const setPool = (pool, entries, request = randomUUID()) =>
  db.query('SELECT collector.admin_set_effect_pool($1,$2,$3,$4) AS r', ['1', request, pool, JSON.stringify(entries)]).then(r => r.rows[0].r)
const line = (effect, amount = 1, params = {}, extra = {}) => ({ id: 'only', label: 'Seule ligne', weight: 1, effect, amount, params, valueOrbs: 0, ...extra })
/** The machine gives only this line (written directly, past the admin's guard). */
async function machine(effect, amount = 1, params = {}, extra = {}) {
  const entry = line(effect, amount, params, extra)
  await db.query("DELETE FROM collector.effect_pool_entries WHERE pool_id='gambler'")
  await db.query(`INSERT INTO collector.effect_pool_entries(pool_id,id,position,label,weight,effect,amount,params,value_orbs)
    VALUES ('gambler',$1,10,$2,1,$3,$4,$5,$6)`, [entry.id, entry.label, effect, amount, JSON.stringify(params), entry.valueOrbs])
}
async function corrupt(player, uid, foil, outcome, request = randomUUID()) {
  await db.exec(`ALTER FUNCTION collector.roll_outcome(boolean,boolean) RENAME TO roll_outcome_real;
    CREATE FUNCTION collector.roll_outcome(p_foil boolean, p_atlas boolean) RETURNS text LANGUAGE sql AS $$ SELECT '${outcome}' $$`)
  try {
    return (await db.query('SELECT * FROM collector.corrupt_card($1,$2,$3,$4)', [player, request, uid, foil])).rows[0]
  } finally {
    await db.exec(`DROP FUNCTION collector.roll_outcome(boolean,boolean);
      ALTER FUNCTION collector.roll_outcome_real(boolean,boolean) RENAME TO roll_outcome`)
  }
}

test('the starting content is seeded once, and the machine pays less than its stake', async () => {
  const { rows: [{ content }] } = await db.query('SELECT collector.admin_ascendancy_content() AS content')
  const gambler = content.pools.find(pool => pool.id === 'gambler')
  assert.equal(Number(gambler.stake), 5)
  assert.ok(Number(gambler.expectation) < 5, `expectation ${gambler.expectation}`)
  assert.deepEqual(content.pools.map(pool => pool.id), ['gambler', 'explorer_pack', 'explorer_blessing', 'explorer_chaos'])
  assert.equal(content.runes.length, 5)
  assert.equal(content.recipes.length, 4)
  assert.deepEqual(content.recipes.find(recipe => recipe.id === 'echo').runes, { echo: 3, fate: 1 })
})

test('only a Perandus Gambler plays; a spin costs the stake and is recorded once', async () => {
  await addPlayer(db, 'p', { orbs: 12 })
  await fails(() => spin('p'), 'P0002', 'Wrong ascendancy')
  await give('p', 'perandus_gambler')
  await machine('nothing')
  const request = randomUUID()
  const first = await spin('p', request)
  assert.equal(first.stake, 5)
  assert.equal(first.prize.effect, 'nothing')
  assert.equal(await orbs('p'), 7)
  assert.deepEqual(await spin('p', request), first, 'a retry replays the spin')
  assert.equal(await orbs('p'), 7)
  await spin('p')
  await fails(() => spin('p'), 'P0001', 'Not enough Vaal Orbs')
  assert.equal(await orbs('p'), 2)
  const { rows: [{ state }] } = await db.query('SELECT collector.gambler_state($1) AS state', ['p'])
  assert.equal(state.current, true)
  assert.equal(state.history.length, 2)
  assert.equal(Number(state.prizes[0].chance), 100)
})

test('orbs are won, and lost up to what the player has', async () => {
  await addPlayer(db, 'p', { orbs: 7 })
  await give('p', 'perandus_gambler')
  await machine('orbs', 10)
  assert.equal((await spin('p')).prize.orbs, 10)
  assert.equal(await orbs('p'), 12)
  await machine('lose_orbs', 50)
  const lost = await spin('p')
  assert.equal(lost.prize.orbs, -7)
  assert.equal(await orbs('p'), 0)
})

test('a booster opens at once, on top of the daily quota', async () => {
  await addPlayer(db, 'p', { orbs: 5 })
  await give('p', 'perandus_gambler')
  await machine('booster', 2)
  const { rows: [{ before }] } = await db.query("SELECT collector.remaining_packs('p', statement_timestamp()) AS before")
  const { prize } = await spin('p')
  assert.equal(prize.cards.length, 10)
  const owned = (await inventory('p')).reduce((total, row) => total + row.quantity, 0)
  assert.equal(owned, 10)
  const { rows: [{ after }] } = await db.query("SELECT collector.remaining_packs('p', statement_timestamp()) AS after")
  assert.equal(after, before, 'the quota of the day is untouched')
})

test('a card of a given tier and finish', async () => {
  await addPlayer(db, 'p', { orbs: 5 })
  await give('p', 'perandus_gambler')
  await machine('card', 3, { tier: 'T1', foil: true })
  const { prize } = await spin('p')
  assert.deepEqual(prize.cards, [{ uid: 2, foil: true }, { uid: 2, foil: true }, { uid: 2, foil: true }])
  assert.deepEqual(await inventory('p'), [{ uid: 2, foil: true, quantity: 3 }])
})

test('a random card becomes foil; a duplicate burns, never a last copy', async () => {
  await addPlayer(db, 'p', { orbs: 20, cards: [[3, true, 1], [4, false, 1]] })
  await give('p', 'perandus_gambler')
  await machine('foil_card')
  const foil = await spin('p')
  assert.deepEqual([foil.prize.uid, foil.prize.foil, foil.prize.outcome], [4, false, 'foil'])
  assert.deepEqual(await inventory('p'), [{ uid: 3, foil: true, quantity: 1 }, { uid: 4, foil: true, quantity: 1 }])
  await machine('destroy_duplicate', 1, {}, { valueOrbs: -2 })
  assert.equal((await spin('p')).prize.missed, true, 'no normal duplicate: the punishment misses')
  await db.query("INSERT INTO collector.inventory VALUES ('p',2,false,2)")
  const burnt = await spin('p')
  assert.deepEqual([burnt.prize.uid, burnt.prize.outcome], [2, 'destroyed'])
  assert.deepEqual((await inventory('p')).find(row => row.uid === 2), { uid: 2, foil: false, quantity: 1 })
})

test('the machine may destroy any card, even the last copy, or dull a foil; a ward stops it', async () => {
  await addPlayer(db, 'p', { orbs: 20, cards: [[3, false, 1]] })
  await give('p', 'perandus_gambler')
  await machine('destroy_card', 1, {}, { valueOrbs: -4 })
  const burnt = await spin('p')
  assert.deepEqual([burnt.prize.uid, burnt.prize.outcome], [3, 'destroyed'])
  assert.deepEqual(await inventory('p'), [], 'the last copy is gone')
  assert.equal((await spin('p')).prize.missed, true, 'no card left: the loss misses')
  await db.query("INSERT INTO collector.inventory VALUES ('p',4,true,1)")
  await machine('dull_card', 1, {}, { valueOrbs: -4 })
  const dulled = await spin('p')
  assert.deepEqual([dulled.prize.uid, dulled.prize.outcome], [4, 'lose_foil'])
  assert.deepEqual(await inventory('p'), [{ uid: 4, foil: false, quantity: 1 }])
  // Under an Explorer's ward, the card survives and the ward breaks.
  await db.query("INSERT INTO collector.card_wards(player_id,set_id,uid,foil,request_id) VALUES ('p','poe2',4,false,gen_random_uuid())")
  await machine('destroy_card', 1, {}, { valueOrbs: -4 })
  const warded = await spin('p')
  assert.equal(warded.prize.warded, true)
  assert.deepEqual(await inventory('p'), [{ uid: 4, foil: false, quantity: 1 }])
  const { rows: [{ open }] } = await db.query("SELECT count(*)::int AS open FROM collector.card_wards WHERE player_id='p' AND consumed_at IS NULL")
  assert.equal(open, 0)
})

test('the starting table of the machine takes as often as it gives, and stays under the stake', async () => {
  const { rows } = await db.query("SELECT effect, weight::float8 AS weight FROM collector.effect_pool_entries WHERE pool_id='gambler'")
  const total = rows.reduce((sum, row) => sum + row.weight, 0)
  const bad = rows.filter(row => ['nothing', 'lose_orbs', 'destroy_duplicate', 'destroy_card', 'dull_card'].includes(row.effect)).reduce((sum, row) => sum + row.weight, 0)
  assert.ok(bad / total >= .45, `nothing or a loss ${Math.round(bad / total * 100)} % of the time`)
  assert.ok(rows.some(row => row.effect === 'destroy_card') && rows.some(row => row.effect === 'destroy_duplicate'))
  const { rows: [{ expectation }] } = await db.query("SELECT collector.pool_expectation('gambler') AS expectation")
  assert.ok(Number(expectation) < 5)
})

test('the admin cannot save a machine that pays the stake or more', async () => {
  await fails(() => setPool('gambler', [line('orbs', 5)]), '22023', 'below the stake')
  await fails(() => setPool('gambler', [line('nothing', 1, {}, { weight: 1 }), line('card', 1, {}, { id: 'card', weight: 1, valueOrbs: 12 })]), '22023', 'below the stake')
  const saved = await setPool('gambler', [line('nothing'), { ...line('orbs', 8), id: 'eight' }])
  assert.equal(Number(saved.expectation), 4)
  await fails(() => db.query(`SELECT collector.admin_set_game_settings('1',gen_random_uuid(),'{"gambler.stake":4}')`), '22023', 'below the stake')
  await db.query(`SELECT collector.admin_set_game_settings('1',gen_random_uuid(),'{"gambler.stake":6}')`)
})

test('the admin editor checks every line', async () => {
  await fails(() => setPool('explorer_pack', []), '22023')
  await fails(() => setPool('explorer_pack', [line('teleport')]), '22023', 'unknown effect')
  await fails(() => setPool('explorer_pack', [line('rune', 1, { rune: 'nope' })]), '22023', 'unknown rune')
  await fails(() => setPool('explorer_pack', [line('card', 1, { tier: 'T9' })]), '22023', 'tier')
  await fails(() => setPool('explorer_pack', [line('booster', 11)]), '22023')
  await fails(() => setPool('explorer_pack', [line('nothing', 1, {}, { weight: 0 })]), '22023', 'weight')
  await fails(() => setPool('explorer_pack', [line('nothing'), line('orbs', 2)]), '22023', 'Invalid line 2')
  await fails(() => setPool('explorer_chaos', [line('pool', 1, { pool: 'explorer_chaos' })]), '22023', 'itself')
  await setPool('explorer_chaos', [line('pool', 1, { pool: 'explorer_blessing' })])
  await fails(() => setPool('explorer_blessing', [line('pool', 1, { pool: 'explorer_chaos' })]), '22023', 'itself')
  const request = randomUUID()
  const saved = await setPool('explorer_pack', [line('rune', 2, { rune: 'iron' })], request)
  assert.deepEqual(await setPool('explorer_pack', [line('rune', 2, { rune: 'iron' })], request), saved, 'a retry is harmless')
  await fails(() => setPool('explorer_pack', [line('rune', 3, { rune: 'iron' })], request), '22023', 'Conflicting')
})

test('a rune pack draws its runes, and a recipe spends them', async () => {
  await addPlayer(db, 'p', { orbs: 10, cards: [[3, false, 1]] })
  await fails(() => pack('p'), 'P0002', 'Wrong ascendancy')
  await give('p', 'kalguuran_explorer')
  await setPool('explorer_pack', [line('rune', 1, { rune: 'ward' })])
  const bought = await pack('p')
  assert.equal(bought.items.length, 3)
  assert.equal(await orbs('p'), 5, 'the pack costs 5 orbs, and the No Balls gauge does not move')
  assert.deepEqual(await runes('p'), { ward: 3 })
  await fails(() => craft('p', 'ward', 3, false), 'P0001', 'Not enough runes')
  assert.deepEqual(await runes('p'), { ward: 3 }, 'nothing is spent on a refusal')
  await db.query("INSERT INTO collector.rune_inventory VALUES ('p','iron',1)")
  await fails(() => craft('p', 'ward'), '22023', 'needs a card')
  await fails(() => craft('p', 'ward', 4, false), 'P0002', 'Card unavailable')
  const warded = await craft('p', 'ward', 3, false)
  assert.equal(warded.effect.uid, 3)
  assert.ok(warded.effect.ward)
  assert.deepEqual(await runes('p'), { ward: 1 })
  const { rows: [{ state }] } = await db.query('SELECT collector.explorer_state($1) AS state', ['p'])
  assert.deepEqual(state.wards.map(ward => ward.uid), [3])
  assert.equal(state.recipes.find(recipe => recipe.id === 'ward').craftable, false)
  assert.equal(state.recipes.find(recipe => recipe.id === 'blessing').odds.length, 4)
})

test('a warded card survives its next destruction, at the Altar or in the chat', async () => {
  await addPlayer(db, 'p', { orbs: 10, cards: [[3, false, 1], [4, true, 1]] })
  await db.query("INSERT INTO collector.card_wards(player_id,set_id,uid,foil,request_id) VALUES ('p','poe2',3,false,gen_random_uuid()),('p','poe2',4,true,gen_random_uuid())")
  const saved = await corrupt('p', 3, false, 'destroyed')
  assert.equal(saved.outcome, 'nothing')
  assert.equal(saved.blocked_outcome, 'destroyed')
  assert.ok(saved.ward_id)
  const gone = await corrupt('p', 3, false, 'destroyed')
  assert.equal(gone.outcome, 'destroyed', 'the ward is spent')
  const dulled = await corrupt('p', 4, true, 'lose_foil')
  assert.equal(dulled.outcome, 'lose_foil', 'a ward only stops a destruction')
  const { rows: [{ line: said }] } = await db.query("SELECT collector.ward_absorb('p',4,NULL,'event:sirus') AS line")
  assert.ok(said.includes('{username}'))
  const { rows: [{ line: none }] } = await db.query("SELECT collector.ward_absorb('p',4,NULL,'event:sirus') AS line")
  assert.equal(none, null)
})

test('a duplicate recipe and an event recipe', async () => {
  await addPlayer(db, 'p', { orbs: 10, cards: [[2, true, 1]] })
  await give('p', 'kalguuran_explorer')
  await db.query("INSERT INTO collector.rune_inventory VALUES ('p','echo',3),('p','fate',2),('p','mist',2)")
  const echoed = await craft('p', 'echo', 2, true)
  assert.equal(echoed.effect.outcome, 'duplicate')
  assert.deepEqual(await inventory('p'), [{ uid: 2, foil: true, quantity: 2 }])
  await setPool('explorer_blessing', [line('orbs', 4)])
  const blessed = await craft('p', 'blessing')
  assert.equal(blessed.effect.then.orbs, 4)
  assert.equal(await orbs('p'), 14)
  assert.deepEqual(await runes('p'), {})
})

test('the Explorer content is replaced as a whole; a rune is retired, never deleted', async () => {
  const save = (runesList, recipes) => db.query('SELECT collector.admin_set_explorer_content($1,gen_random_uuid(),$2,$3) AS r',
    ['1', JSON.stringify(runesList), JSON.stringify(recipes)]).then(r => r.rows[0].r)
  const allRunes = ['ward', 'iron', 'mist', 'echo', 'fate'].map(id => ({ id, name: id }))
  await fails(() => save(allRunes.slice(1), []), '22023', 'retired rune')
  await setPool('explorer_pack', [line('rune', 1, { rune: 'iron' })])
  await fails(() => save(allRunes, [{ id: 'x', name: 'X', effect: 'orbs', amount: 1, runes: { gold: 1 } }]), '22023', 'unknown rune gold')
  await fails(() => save(allRunes, [{ id: 'x', name: 'X', effect: 'orbs', amount: 1, runes: {} }]), '22023')
  await save([{ id: 'iron', name: 'Fer' }, { id: 'sun', name: 'Soleil' }], [
    { id: 'gift', name: 'Don', effect: 'orbs', amount: 3, runes: { sun: 2, iron: 1 } }])
  const { rows: [{ content }] } = await db.query('SELECT collector.admin_ascendancy_content() AS content')
  assert.deepEqual(content.runes.filter(rune => rune.enabled).map(rune => rune.id), ['iron', 'sun'])
  assert.equal(content.runes.length, 6, 'the retired runes are kept')
  assert.deepEqual(content.recipes.map(recipe => [recipe.id, recipe.runes]), [['gift', { iron: 1, sun: 2 }]])
})
