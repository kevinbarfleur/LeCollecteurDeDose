import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, test } from 'node:test'
import { createDatabase, seedSeason, addPlayer } from './harness.mjs'
import { applySeasonEvent } from '../../twitch-bot/season-event-store.mjs'
import { scenarios } from '../../twitch-bot/season-scenarios.mjs'

// The chat's events never touch a final card (.suivre/tasks/task-040, decision 2): a synthesised card
// or a corrupted one, kept in tables of their own. Every scenario is run on a player who owns nothing
// else; their final cards must come out as they went in.

let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})

// The bot's pool, over the database in memory
const pool = { connect: async () => ({ query: (sql, params) => db.query(sql, params), release() {} }) }
// The descriptors of the cards (the bot reads them from its catalogue)
const catalog = new Map([1, 2, 3, 4, 5].map(uid => [uid, { uid, name: `Carte ${uid}`, itemClass: uid % 2 ? 'Rings' : 'Amulets', tier: 'T2' }]))

const finals = async player => ({
  synthesised: (await db.query('SELECT uid,quantity FROM collector.synthesised_inventory WHERE player_id=$1 ORDER BY uid', [player])).rows,
  corrupted: (await db.query('SELECT uid,quantity FROM collector.corrupted_inventory WHERE player_id=$1 ORDER BY uid', [player])).rows,
})

test('no event of the chat takes, changes or gives a synthesised or a corrupted card', async () => {
  let index = 0
  for (const scenario of Object.keys(scenarios)) {
    for (let round = 0; round < 4; round++) {
      const id = String(9000 + index++)
      const login = `final_${id}`
      await addPlayer(db, id, { orbs: 20 })
      await db.query('INSERT INTO collector.synthesised_inventory VALUES ($1,2,2)', [id])
      await db.query('INSERT INTO collector.corrupted_inventory(player_id,uid,quantity) VALUES ($1,3,2)', [id])
      const before = await finals(id)
      await applySeasonEvent(pool, catalog, {
        id: `test:${randomUUID()}`, channel: 'test', scenario, source: 'manual', target: login,
        candidates: [{ id, login, spoken: 2 }],
      })
      assert.deepEqual(await finals(id), before, `${scenario}, round ${round + 1}`)
    }
  }
})
