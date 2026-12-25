import assert from 'node:assert/strict'
import { before, beforeEach, afterEach, test } from 'node:test'
import { addPlayer, createDatabase, seedSeason } from './harness.mjs'

// The gifts of the events (db/neon/041_event_gifts.sql): who sees one, and one choice each, for good.

const GIFT = 'merry-vaalmas-2026'
let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
beforeEach(() => db.exec('BEGIN'))
afterEach(() => db.exec('ROLLBACK'))

const waiting = async player => (await db.query('SELECT collector.event_gift_waiting($1) AS gift', [player])).rows[0].gift
const claim = async (player, choice) => (await db.query('SELECT collector.claim_event_gift($1,$2,$3) AS choice', [GIFT, player, choice])).rows[0].choice
const set = (opened, closes) => db.query('UPDATE collector.event_gifts SET opened_at=now()+$1::interval, closes_at=now()+$2::interval WHERE id=$3', [opened, closes, GIFT])

test('the gift closes at the end of January 1, in Paris', async () => {
  const { rows: [{ closes }] } = await db.query("SELECT to_char(closes_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI') AS closes FROM collector.event_gifts WHERE id=$1", [GIFT])
  assert.equal(closes, '2027-01-01 23:00')
})

test('nobody sees a gift that is not launched, but its testers', async () => {
  await db.query("UPDATE collector.event_gifts SET closes_at=now()+interval '1 day', testers=ARRAY['1'] WHERE id=$1", [GIFT])
  assert.equal(await waiting('1'), GIFT)
  assert.equal(await waiting('2'), null)
  await assert.rejects(claim('2', 'keep'), error => error.code === '22023')
})

test('a launched gift waits until the choice, which is for good', async () => {
  await set('-1 hour', '1 day')
  assert.equal(await waiting('2'), GIFT)
  assert.equal(await waiting('2'), GIFT, 'seen without choosing, it is still there')
  assert.equal(await claim('2', 'vaal'), 'vaal')
  assert.equal(await waiting('2'), null)
  assert.equal(await claim('2', 'keep'), 'vaal', 'a second choice answers the first')
  assert.equal(await waiting('3'), GIFT)
})

test('once closed, no more choices, and a card already given stays', async () => {
  await set('-2 days', '1 day')
  await claim('2', 'keep')
  await set('-2 days', '-1 minute')
  assert.equal(await waiting('3'), null)
  assert.equal(await claim('2', 'vaal'), 'keep')
  await assert.rejects(claim('3', 'vaal'), error => error.code === '22023')
})

test('the page of an event knows where it stands', async () => {
  const state = async gift => (await db.query('SELECT collector.event_gift_state($1) AS state', [gift])).rows[0].state
  await db.query("UPDATE collector.event_gifts SET opened_at=NULL, closes_at=now()+interval '1 day' WHERE id=$1", [GIFT])
  assert.equal(await state(GIFT), 'soon')
  await set('-1 hour', '1 day')
  assert.equal(await state(GIFT), 'open')
  await set('-1 hour', '-1 minute')
  assert.equal(await state(GIFT), 'over')
  assert.equal(await state('nothing'), null)
})

test('only the two choices exist', async () => {
  await set('-1 hour', '1 day')
  await assert.rejects(claim('2', 'later'), error => error.code === '23514')
})

// The same gifts in the admin (db/neon/042_admin_event_gifts.sql): the choices, and closing one for a while.
const ACTOR = '9'
const REQUEST = '00000000-0000-4000-8000-000000000001'
const pause = (paused, request = REQUEST) => db.query('SELECT collector.admin_event_gift_pause($1,$2,$3,$4) AS v', [ACTOR, request, GIFT, paused])
const view = async () => (await db.query('SELECT collector.admin_event_gifts() AS v')).rows[0].v.gifts.find(gift => gift.id === GIFT)

test('the admin reads who chose what, the latest first, a player without a name too', async () => {
  await set('-1 hour', '1 day')
  await addPlayer(db, '2')
  await claim('2', 'keep')
  await claim('3', 'vaal')
  await db.query("UPDATE collector.event_gift_claims SET claimed_at=now()-interval '10 minutes' WHERE player_id='2'")
  const gift = await view()
  assert.equal(gift.state, 'open')
  assert.deepEqual(gift.claims.map(({ playerId, login, choice }) => [playerId, login, choice]), [['3', null, 'vaal'], ['2', '2', 'keep']])
})

test('closed by an admin, a gift waits for nobody until it is opened again, and the choices stay', async () => {
  await set('-1 hour', '1 day')
  await claim('2', 'vaal')
  await pause(true)
  assert.equal((await view()).state, 'paused')
  assert.equal(await waiting('3'), null)
  assert.equal((await db.query('SELECT collector.event_gift_state($1) AS state', [GIFT])).rows[0].state, 'over')
  assert.equal(await claim('2', 'keep'), 'vaal')
  await pause(true)
  assert.equal((await db.query("SELECT count(*)::int AS n FROM collector.admin_audit WHERE action='event_gift'")).rows[0].n, 1, 'the same request is recorded once')
  await pause(false, '00000000-0000-4000-8000-000000000002')
  assert.equal((await view()).state, 'open')
  assert.equal(await waiting('3'), GIFT)
  assert.equal(await waiting('2'), null)
})

test('a closed gift takes no choice', async () => {
  await set('-1 hour', '1 day')
  await pause(true)
  await assert.rejects(claim('3', 'vaal'), error => error.code === '22023')
})

test('the admin cannot launch a gift', async () => {
  await db.query("UPDATE collector.event_gifts SET opened_at=NULL, closes_at=now()+interval '1 day' WHERE id=$1", [GIFT])
  await assert.rejects(pause(false), error => error.code === '22023')
})
