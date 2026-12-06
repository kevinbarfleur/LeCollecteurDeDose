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

const enable = () => db.exec("UPDATE collector.game_settings SET value=1 WHERE key='no_balls.enabled'")
const at = hours => new Date(Date.UTC(2026, 11, 1, 10) + hours * 3_600_000).toISOString()
const open = (player, hours, event = randomUUID()) =>
  db.query("SELECT * FROM collector.open_packs_at($1,$2,$2,1,$3)", [event, player, at(hours)]).then(r => r.rows)
const points = (player, hours) => db.query('SELECT collector.no_balls_points($1,$2)::float8 AS p', [player, at(hours)]).then(r => r.rows[0].p)
const multiplier = (player, hours) => db.query('SELECT collector.no_balls_multiplier($1,$2)::float8 AS m', [player, at(hours)]).then(r => r.rows[0].m)
/** Pins the gauge to a value at a given time. */
const pin = (player, value, hours) => db.query("UPDATE collector.no_balls SET points=$2, measured_at=$3 WHERE player_id=$1", [player, value, at(hours)])

test('the gauge starts at the first booster once enabled, and only then', async () => {
  await addPlayer(db, 'p')
  await open('p', 0)
  assert.equal(await points('p', 10), null, 'disabled: no gauge')
  await enable()
  await open('p', 1)
  assert.equal(await points('p', 1), 0)
  assert.equal(await points('p', 25), 24)
  assert.equal(await points('p', 1000), 100, 'capped at 100')
})

test('the levels follow the thresholds and lower the foil chance', async () => {
  await enable()
  await addPlayer(db, 'p')
  await open('p', 0)
  assert.equal(await multiplier('p', 24.9), 1)
  assert.equal(await multiplier('p', 25), .85)
  assert.equal(await multiplier('p', 50), .7)
  assert.equal(await multiplier('p', 80), .55)
})

test('a closed Altar stops the gauge and lifts its penalty', async () => {
  await enable()
  await addPlayer(db, 'p')
  await open('p', 0)
  // Closed from hour 10 to hour 58: those 48 hours do not count.
  await db.query('INSERT INTO collector.altar_closures VALUES ($1,$2)', [at(10), at(58)])
  assert.equal(await points('p', 59), 11)
  await db.exec('UPDATE collector.admin_settings SET altar_open=false')
  assert.equal(await multiplier('p', 200), 1)
  const closures = (await db.query('SELECT count(*)::int AS n FROM collector.altar_closures WHERE reopened_at IS NULL')).rows[0].n
  assert.equal(closures, 1, 'closing the Altar is recorded')
  await db.exec('UPDATE collector.admin_settings SET altar_open=true')
  assert.equal((await db.query('SELECT count(*)::int AS n FROM collector.altar_closures WHERE reopened_at IS NULL')).rows[0].n, 0)
})

test('a real Vaal lowers the gauge by 25, never below zero, and records it', async () => {
  await enable()
  await addPlayer(db, 'p', { orbs: 5, cards: [[3, false, 5]] })
  await open('p', 0)
  await pin('p', 68, 0)
  await db.query('UPDATE collector.no_balls SET measured_at=now()')
  const vaal = () => db.query("SELECT no_balls_before::float8 AS b, no_balls_after::float8 AS a FROM collector.corrupt_card('p',gen_random_uuid(),3,false)").then(r => r.rows[0])
  const first = await vaal()
  assert.ok(first.b >= 68 && first.b < 68.01 && Math.abs(first.a - (first.b - 25)) < 1e-9)
  await vaal()
  const third = await vaal()
  assert.equal(third.a, 0, 'floored at zero')
  const status = (await db.query("SELECT collector.no_balls_status('p') AS s")).rows[0].s
  assert.equal(status.level, 0)
  assert.ok(status.peak >= 68, 'the peak is kept for the Karui feat')
})

test('a replayed corruption does not lower the gauge twice', async () => {
  await enable()
  await addPlayer(db, 'p', { orbs: 5, cards: [[3, false, 5]] })
  await open('p', 0)
  await db.query("UPDATE collector.no_balls SET points=68, measured_at=now()")
  const request = randomUUID()
  await db.query("SELECT * FROM collector.corrupt_card('p',$1,3,false)", [request])
  await db.query("SELECT * FROM collector.corrupt_card('p',$1,3,false)", [request])
  const left = (await db.query('SELECT points::float8 AS p FROM collector.no_balls')).rows[0].p
  assert.ok(left > 42.9 && left < 43.1)
})

test('boosters at level III lose foils, gifts of the admin do not', async () => {
  await enable()
  await addPlayer(db, 'p')
  await open('p', 0)
  await db.query("UPDATE collector.game_settings SET value=0 WHERE key='no_balls.multiplier3'")
  await pin('p', 100, 1)
  let foils = 0
  for (let day = 0; day < 6; day++) {
    const rows = (await db.query("SELECT * FROM collector.open_packs_at($1,'p','p',10,$2)", [randomUUID(), new Date(Date.UTC(2026, 11, 2 + day, 12)).toISOString()])).rows
    foils += rows.filter(row => row.foil).length
  }
  assert.equal(foils, 0, 'a multiplier of 0 removes every foil')
  let gifts = 0
  for (let k = 0; k < 6; k++) {
    gifts += (await db.query("SELECT * FROM collector.open_packs_at($1,'p','p',10,$2)", ['admin:' + randomUUID(), new Date(Date.UTC(2026, 11, 20 + k, 12)).toISOString()])).rows.filter(row => row.foil).length
  }
  assert.ok(gifts > 0, 'the admin gifts keep their foils')
})

test('the host of the Temple spends an orb and lowers their gauge, players do not', async () => {
  await enable()
  await addPlayer(db, '100', { orbs: 2, cards: [[3, false, 2]] })
  await addPlayer(db, 'a', { orbs: 0, cards: [[4, false, 1]] })
  for (const player of ['100', 'a']) await open(player, 0)
  await db.query("UPDATE collector.no_balls SET points=60, measured_at=now()")
  const temple = (await db.query("SELECT collector.temple_open('100',gen_random_uuid()) AS id")).rows[0].id
  await db.query("SELECT collector.temple_place('a',$1,4,false)", [temple])
  await db.query("SELECT collector.temple_close('100',$1)", [temple])
  await db.query("SELECT collector.temple_sacrifice('100',$1,gen_random_uuid(),3,false)", [temple])
  const gauges = Object.fromEntries((await db.query('SELECT player_id, points::float8 AS p FROM collector.no_balls')).rows.map(r => [r.player_id, r.p]))
  assert.ok(gauges['100'] < 36, 'host lowered')
  assert.ok(gauges.a >= 60, 'player untouched')
})

test('taunts: from level II, once per player a week and per channel every two hours', async () => {
  await enable()
  for (const player of ['p', 'q']) {
    await addPlayer(db, player, { orbs: 12 })
    await open(player, 0)
  }
  await db.query("UPDATE collector.no_balls SET points=30, measured_at=now()")
  const reserve = (player, event = randomUUID()) => db.query("SELECT collector.reserve_no_balls_taunt($1,$2,'chan') AS t", [event, player]).then(r => r.rows[0].t)
  assert.equal(await reserve('p'), null, 'level I: no taunt')
  await db.query("UPDATE collector.no_balls SET points=60, measured_at=now()")
  const event = randomUUID()
  const taunt = await reserve('p', event)
  assert.equal(taunt.orbs, 12)
  assert.equal(await reserve('p', event), null, 'the same message never taunts twice')
  assert.equal(await reserve('q'), null, 'the channel waits two hours')
  await db.query("UPDATE collector.no_balls_taunts SET sent_at=now() - interval '3 hours'")
  assert.ok(await reserve('q'), 'another player after two hours')
  assert.equal(await reserve('p'), null, 'the same player waits a week')
})
