// How production was first set up, on Neon (December 2026). It has since moved to Supabase
// (docs/HEBERGEMENT.md): kept for a new branch of Neon, never for the production of today.
//
// Prepares the production branch of Neon from the development one, apart from it:
//   1. creates the site's role on the production branch (a password drawn here, never printed);
//   2. installs every migration (tools/catalog/seed.mjs, then migrate-admin.mjs);
//   3. gives the new site role exactly the rights the development site role has (read from the
//      catalogue of the development database, so rights granted by hand at the first setup follow);
//   4. copies the configuration of the season (settings, lines, content, card corrections, admins),
//      never the players, their cards or their history;
//   5. writes the connection strings to .env.production-db.local (ignored by Git).
//
// Usage: node --env-file=.env.neon.local tools/catalog/provision-production.mjs --host <production endpoint host> [--dry-run]
// The development connection is DATABASE_URL_UNPOOLED (owner role). The production branch must not
// hold players yet: the script refuses otherwise.
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import pg from 'pg'

const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined }
const dryRun = process.argv.includes('--dry-run')
const host = arg('--host')
const devUrl = process.env.DATABASE_URL_UNPOOLED
const devSiteRole = process.env.COLLECTEUR_SITE_ROLE
if (!devUrl || !devSiteRole || !host) throw Error('DATABASE_URL_UNPOOLED, COLLECTEUR_SITE_ROLE (.env.neon.local) and --host are required')
const devHost = new URL(devUrl).hostname
if (host === devHost || host.includes('-pooler')) throw Error('--host must be the direct host of another branch')

const prodOwner = new URL(devUrl)
prodOwner.hostname = host
const ownerUrl = prodOwner.toString()

// Configuration of the season, in an order that respects their references. Players' data never moves.
const CONFIG = ['season', 'game_settings', 'admin_settings', 'admin_event_messages', 'ascendancy_lines', 'card_descriptors', 'card_art',
  'effect_pools', 'effect_pool_entries', 'explorer_runes', 'explorer_recipes', 'explorer_recipe_runes', 'content_seeds', 'season_admin_accounts']
// Columns of the catalogue an admin may edit, carried over card by card.
const CARD_COLUMNS = ['tier', 'weight', 'enabled']
const TEST_ACCOUNT = /^9000001\d\d$|^90000000\d$/

const dev = new pg.Client({ connectionString: devUrl })
const prod = new pg.Client({ connectionString: ownerUrl })
await dev.connect()
await prod.connect()
const log = (...parts) => console.log('[production]', ...parts)
try {
  const { rows: [{ exists }] } = await prod.query("SELECT to_regclass('collector.players') IS NOT NULL AS exists")
  if (exists) {
    const { rows: [{ n }] } = await prod.query('SELECT count(*)::int AS n FROM collector.players')
    if (n > 0) throw Error(`The production branch already holds ${n} players: refused`)
  }

  // ---- 1. The site's role ----
  const existing = await prod.query("SELECT rolname FROM pg_roles WHERE rolname LIKE 'collector_site_%'")
  let siteRole = existing.rows[0]?.rolname
  let sitePassword
  if (!siteRole) {
    siteRole = `collector_site_${randomBytes(4).toString('hex')}`
    sitePassword = randomBytes(24).toString('base64url')
    if (!dryRun) await prod.query(`CREATE ROLE ${prod.escapeIdentifier(siteRole)} WITH LOGIN PASSWORD ${prod.escapeLiteral(sitePassword)}`)
    log('site role created:', siteRole)
  } else {
    log('site role already there:', siteRole, '(its password is kept; reset it in Neon if it is lost)')
  }
  if (dryRun) { log('dry run: stops before the migrations'); process.exit(0) }

  // ---- 2. The migrations ----
  const env = { ...process.env, DATABASE_URL_UNPOOLED: ownerUrl, COLLECTEUR_SITE_ROLE: siteRole, COLLECTEUR_BOT_ROLE: new URL(devUrl).username }
  for (const script of ['tools/catalog/seed.mjs', 'tools/catalog/migrate-admin.mjs']) {
    const run = spawnSync(process.execPath, [script], { env, stdio: ['ignore', 'inherit', 'inherit'] })
    if (run.status !== 0) throw Error(`${script} failed`)
  }

  // ---- 3. The rights of the site role, as in development ----
  const grants = await dev.query(`
    SELECT format('GRANT %s ON %s TO %%I', a.privilege_type, c.oid::regclass) AS sql
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace, aclexplode(c.relacl) a
      WHERE n.nspname='collector' AND a.grantee=$1::regrole
    UNION ALL
    SELECT format('GRANT %s(%I) ON %s TO %%I', a.privilege_type, att.attname, c.oid::regclass)
      FROM pg_attribute att JOIN pg_class c ON c.oid=att.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace, aclexplode(att.attacl) a
      WHERE n.nspname='collector' AND a.grantee=$1::regrole
    UNION ALL
    SELECT format('GRANT EXECUTE ON FUNCTION %s TO %%I', p.oid::regprocedure)
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace, aclexplode(p.proacl) a
      WHERE n.nspname='collector' AND a.grantee=$1::regrole AND a.privilege_type='EXECUTE'
    UNION ALL
    SELECT format('GRANT USAGE ON SCHEMA collector TO %%I') WHERE has_schema_privilege($1, 'collector', 'USAGE')`, [devSiteRole])
  let applied = 0
  for (const { sql } of grants.rows) {
    await prod.query(sql.replace('%I', prod.escapeIdentifier(siteRole)))
    applied++
  }
  log('rights of the site role:', applied, 'grants')

  // ---- 4. The configuration of the season ----
  await prod.query('BEGIN')
  for (const table of [...CONFIG].reverse()) await prod.query(`DELETE FROM collector.${table}`)
  for (const table of CONFIG) {
    let { rows } = await dev.query(`SELECT * FROM collector.${table}`)
    if (table === 'season_admin_accounts') rows = rows.filter(row => !TEST_ACCOUNT.test(row.twitch_id))
    if (!rows.length) continue
    // Binary columns (the art of card_art) travel as Postgres hex text: JSON.stringify would turn a
    // Buffer into {"type":"Buffer","data":[...]}, stored as is (live bug of December 10, 2026: the
    // easter eggs' images became that text in production).
    rows = rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Buffer.isBuffer(value) ? `\\x${value.toString('hex')}` : value])))
    await prod.query(`INSERT INTO collector.${table} SELECT * FROM json_populate_recordset(NULL::collector.${table}, $1)`, [JSON.stringify(rows)])
    log(`${table}: ${rows.length}`)
  }
  const { rows: cards } = await dev.query(`SELECT uid, ${CARD_COLUMNS.join(', ')} FROM collector.cards`)
  const updated = await prod.query(`UPDATE collector.cards c SET ${CARD_COLUMNS.map(column => `${column}=r.${column}`).join(', ')}
    FROM json_populate_recordset(NULL::collector.cards, $1) r WHERE c.uid=r.uid
      AND (${CARD_COLUMNS.map(column => `c.${column}`).join(',')}) IS DISTINCT FROM (${CARD_COLUMNS.map(column => `r.${column}`).join(',')})`, [JSON.stringify(cards)])
  log('cards corrected:', updated.rowCount)
  // Sequences follow the rows copied
  const sequences = await prod.query(`SELECT s.oid::regclass AS seq, t.oid::regclass AS tbl, a.attname AS col
    FROM pg_class s JOIN pg_depend d ON d.objid=s.oid JOIN pg_class t ON t.oid=d.refobjid JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=d.refobjsubid
    JOIN pg_namespace n ON n.oid=t.relnamespace WHERE s.relkind='S' AND n.nspname='collector'`)
  for (const { seq, tbl, col } of sequences.rows) {
    await prod.query(`SELECT setval('${seq}', GREATEST(1, COALESCE((SELECT max(${prod.escapeIdentifier(col)}) FROM ${tbl}), 1)))`)
  }
  await prod.query('COMMIT')

  // ---- 5. The connection strings ----
  if (sitePassword) {
    const site = new URL(ownerUrl)
    site.username = siteRole
    site.password = sitePassword
    site.hostname = host.replace(/^(ep-[^.]+)/, '$1-pooler')
    const bot = new URL(ownerUrl)
    bot.hostname = site.hostname
    writeFileSync('.env.production-db.local', [
      '# Production branch of Neon (main), written by tools/catalog/provision-production.mjs. Never commit.',
      '# The site, on Vercel (Production): DATABASE_URL',
      `PRODUCTION_SITE_DATABASE_URL=${site}`,
      '# The bot (desktop app, its DATABASE_URL), and the migrations (DATABASE_URL_UNPOOLED)',
      `PRODUCTION_BOT_DATABASE_URL=${bot}`,
      `PRODUCTION_DATABASE_URL_UNPOOLED=${ownerUrl}`,
      `PRODUCTION_SITE_ROLE=${siteRole}`,
      '',
    ].join('\n'))
    log('connection strings written to .env.production-db.local')
  }
  log('done')
} catch (error) {
  await prod.query('ROLLBACK').catch(() => {})
  throw error
} finally {
  await dev.end()
  await prod.end()
}
