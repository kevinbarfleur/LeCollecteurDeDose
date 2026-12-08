// Makes the streamer a Vaal Priest with one card in reprieve, as if the Vaal had just destroyed it,
// on the database of .env.neon.local only: to test the buy-back on /autel and /ascendances.
// Usage: COLLECTEUR_ALLOW_TEST_PLAYERS=1 npm run db:test-reprieve [-- <player id>]
// Never run it against the production branch.
import pg from 'pg'
import { randomUUID } from 'node:crypto'

const connectionString = process.env.DATABASE_URL_UNPOOLED
if (!connectionString) throw Error('DATABASE_URL_UNPOOLED is required (.env.neon.local)')
if (process.env.COLLECTEUR_ALLOW_TEST_PLAYERS !== '1') throw Error('Set COLLECTEUR_ALLOW_TEST_PLAYERS=1 to confirm this is a development database')
const player = process.argv[2] ?? '263566677'

const db = new pg.Client({ connectionString })
await db.connect()
try {
  await db.query('BEGIN')
  await db.query('SELECT collector.admin_set_ascendancy($1,$2,$1,$3)', [player, randomUUID(), 'vaal_priest'])
  const { rows: [held] } = await db.query(`SELECT r.id, r.uid FROM collector.priest_reprieves r
    WHERE r.player_id=$1 AND r.redeemed_at IS NULL AND r.expires_at > now()`, [player])
  if (held) {
    console.log(`Déjà une carte en sursis (${held.uid}).`)
  } else {
    const { rows: [card] } = await db.query(`SELECT i.uid, i.foil FROM collector.inventory i
      WHERE i.player_id=$1 AND i.quantity > 0 ORDER BY i.foil, md5(i.uid::text) LIMIT 1`, [player])
    if (!card) throw Error('Ce joueur n’a aucune carte')
    await db.query('UPDATE collector.inventory SET quantity=quantity-1 WHERE player_id=$1 AND uid=$2 AND foil=$3', [player, card.uid, card.foil])
    await db.query(`INSERT INTO collector.priest_reprieves(player_id,set_id,uid,foil,corruption_request,expires_at)
      SELECT $1, s.active_set, $2, $3, $4, now() + make_interval(mins => collector.setting('priest.reprieve_minutes')::integer)
      FROM collector.season s WHERE s.singleton`, [player, card.uid, card.foil, randomUUID()])
    console.log(`Carte ${card.uid}${card.foil ? ' (foil)' : ''} en sursis.`)
  }
  await db.query('COMMIT')
  console.log('À tester sur http://streamer.localhost:3000/autel (mode réel) ou /ascendances')
} catch (error) {
  await db.query('ROLLBACK')
  throw error
} finally {
  await db.end()
}
