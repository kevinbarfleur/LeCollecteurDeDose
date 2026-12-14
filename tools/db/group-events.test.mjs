import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, test } from 'node:test'
import { addPlayer, createDatabase, seedSeason } from './harness.mjs'
import { applySeasonEvent } from '../../twitch-bot/season-event-store.mjs'
import { eventChatLines } from '../../twitch-bot/season-event-messages.mjs'

// A group event (decision of December 13, 2026) falls on several people drawn like an individual
// event's one: four at most, never someone touched in the last hours, one part of the summary each.
let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
// The bot's pool over the database in memory: node-postgres says rowCount where PGlite says affectedRows
const pool = { connect: async () => ({ query: async (sql, params) => { const result = await db.query(sql, params); return { ...result, rowCount: result.affectedRows ?? result.rows.length } }, release() {} }) }
const catalog = new Map([1, 2, 3, 4, 5].map(uid => [uid, { uid, name: `Carte ${uid}`, itemClass: 'Rings', tier: 'T2' }]))

test('a group event falls on four people at most, never on someone protected, one part each', async () => {
  const people = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6']
  for (const id of people) await addPlayer(db, id, { cards: [[4, false, 2]] })
  // g6 was touched by an event an hour ago: protected
  await db.query("INSERT INTO collector.chat_events(id,channel,scenario,source,summary,applied_at) VALUES ('past','test','heist_tax','automatic','x',now() - interval '1 hour')")
  await db.query("INSERT INTO collector.chat_event_players VALUES ('past','g6')")

  const result = await applySeasonEvent(pool, catalog, {
    id: `automatic:${randomUUID()}`, channel: 'test', scenario: 'divine_blessing', source: 'automatic',
    candidates: people.map(id => ({ id, login: id, spoken: 1 })),
  })
  assert.equal(result.group, true)
  assert.equal(result.plans.length, 4)
  const touched = result.plans.flatMap(plan => plan.players)
  assert.ok(!touched.includes('g6'), 'the protected one is left alone')
  const { rows: [stored] } = await db.query("SELECT summary FROM collector.chat_events WHERE scenario='divine_blessing'")
  assert.equal(stored.summary.split(' ; ').length, 4, 'one part per person')
  const [line] = eventChatLines(result, {}, () => 0, { announced: true })
  assert.match(line, /^🌟 Divine Blessing · 4 exilés : .+ passent foil\.$/)
})
