import pg from 'pg'
import { databaseConnection, sessionAddress } from '../../twitch-bot/database-address.mjs'
import { installAdminSchema } from './admin-schema.mjs'

const connectionString = process.env.DATABASE_URL_UNPOOLED
const siteRole = process.env.COLLECTEUR_SITE_ROLE
const botRole = process.env.COLLECTEUR_BOT_ROLE
if (!connectionString || !siteRole || !botRole) {
  throw Error('DATABASE_URL_UNPOOLED, COLLECTEUR_SITE_ROLE and COLLECTEUR_BOT_ROLE are required')
}
// A session of its own: neither Neon's pooler nor port 6543 of Supabase's (twitch-bot/database-address.mjs)
if (sessionAddress(connectionString) !== new URL(connectionString).href) throw Error('Use a direct database connection')

const db = new pg.Client(databaseConnection(connectionString))
await db.connect()
try {
  await db.query('BEGIN')
  await db.query("SET LOCAL lock_timeout='3s'; SET LOCAL statement_timeout='30s'")
  await db.query("SELECT pg_advisory_xact_lock(hashtext('collector:catalog-seed'))")
  await installAdminSchema(db, { siteRole, botRole })
  const { rows } = await db.query('SELECT collector.admin_summary() AS state')
  if (!rows[0]?.state?.setId) throw Error('The previous season migrations must already be applied')
  await db.query(process.argv.includes('--dry-run') ? 'ROLLBACK' : 'COMMIT')
  console.log(process.argv.includes('--dry-run') ? 'Administration migration verified and rolled back' : 'Administration migration applied')
} catch (error) {
  await db.query('ROLLBACK')
  throw error
} finally {
  await db.end()
}
