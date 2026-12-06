// Gives the local test accounts real cards and orbs, on the database of .env.neon.local only.
// Usage: npm run db:test-players. Never run it against the production branch.
import pg from 'pg'
import { randomUUID } from 'node:crypto'

const connectionString = process.env.DATABASE_URL_UNPOOLED
if (!connectionString) throw Error('DATABASE_URL_UNPOOLED is required (.env.neon.local)')
if (process.env.COLLECTEUR_ALLOW_TEST_PLAYERS !== '1') throw Error('Set COLLECTEUR_ALLOW_TEST_PLAYERS=1 to confirm this is a development database')
const accounts = [['263566677', 'proprietaire'], ['900000001', 'joueur_test_1'], ['900000002', 'joueur_test_2'], ['900000003', 'joueur_test_3']]
const db = new pg.Client({ connectionString })
await db.connect()
try {
  for (const [id, login] of accounts) {
    // Ten real boosters, opened through the same function as the chat command.
    await db.query('SELECT * FROM collector.open_packs_at($1,$2,$3,10,$4)', ['test-' + randomUUID(), id, login, new Date()])
      .catch(error => console.warn(login, 'boosters:', error.message))
    await db.query('UPDATE collector.players SET vaal_orbs=GREATEST(vaal_orbs,25) WHERE twitch_id=$1', [id])
    const { rows: [summary] } = await db.query(`SELECT p.vaal_orbs, COALESCE(sum(o.quantity),0)::int AS cards
      FROM collector.players p LEFT JOIN collector.owned_cards o ON o.player_id=p.twitch_id WHERE p.twitch_id=$1 GROUP BY p.vaal_orbs`, [id])
    console.log(login, summary)
  }
} finally {
  await db.end()
}
