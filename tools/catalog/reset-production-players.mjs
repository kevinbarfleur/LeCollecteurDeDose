// Launch day: empties the production branch of everything players did during the tests (players,
// cards, orbs, ascendancies, Temple, trades, logs), and keeps the configuration of the season (the
// catalogue, the settings, the lines, the content, the admins).
//
// Usage: node --env-file=.env.production-db.local tools/catalog/reset-production-players.mjs          (lists)
//        node --env-file=.env.production-db.local tools/catalog/reset-production-players.mjs --confirm
// Reads PRODUCTION_DATABASE_URL_UNPOOLED only: it can never reach the development branch by mistake.
import pg from 'pg'
import { databaseConnection } from '../../twitch-bot/database-address.mjs'

const url = process.env.PRODUCTION_DATABASE_URL_UNPOOLED
if (!url) throw Error('PRODUCTION_DATABASE_URL_UNPOOLED is required (.env.production-db.local)')
const KEEP = new Set(['cards', 'sets', 'season', 'season_history', 'game_settings', 'admin_settings', 'admin_event_messages', 'ascendancy_lines',
  'card_descriptors', 'card_art', 'effect_pools', 'effect_pool_entries', 'explorer_runes', 'explorer_recipes',
  'explorer_recipe_runes', 'content_seeds', 'season_admin_accounts', 'prelaunch_testers'])

const db = new pg.Client(databaseConnection(url))
await db.connect()
try {
  const { rows } = await db.query(`SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='collector' AND c.relkind='r' ORDER BY 1`)
  const emptied = rows.map(row => row.name).filter(name => !KEEP.has(name))
  const { rows: [{ players }] } = await db.query('SELECT count(*)::int AS players FROM collector.players')
  console.log(`${players} players; tables emptied:`, emptied.join(', '))
  if (!process.argv.includes('--confirm')) {
    console.log('Nothing changed. Add --confirm to empty them.')
  } else {
    await db.query('BEGIN')
    // CASCADE would reach a kept table that references a player: none does, the check below proves it
    await db.query(`TRUNCATE ${emptied.map(name => `collector.${db.escapeIdentifier(name)}`).join(', ')} RESTART IDENTITY`)
    const kept = await db.query('SELECT count(*)::int AS n FROM collector.cards')
    if (kept.rows[0].n === 0) throw Error('The catalogue would be lost: rolled back')
    // Without the season's history no booster can be opened (open_packs reads it, STRICT).
    const history = await db.query('SELECT count(*)::int AS n FROM collector.season_history')
    if (history.rows[0].n === 0) throw Error('The season history would be lost: rolled back')
    await db.query('COMMIT')
    console.log('Emptied. The configuration of the season is kept.')
  }
} catch (error) {
  await db.query('ROLLBACK').catch(() => {})
  throw error
} finally {
  await db.end()
}
