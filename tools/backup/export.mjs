// A full backup of the season: every table of the collector schema, row by row, in one gzip file.
// Run each day by a scheduled task of Windows (tools/backup/schedule.ps1); kept 35 days.
// The Free plan of Supabase keeps no backup at all: this file is the daily backup. Restore with tools/backup/restore.mjs.
//
// Usage: node tools/backup/export.mjs [--to <folder>]
//   Reads PRODUCTION_DATABASE_URL_UNPOOLED from .env.production-db.local (read only: one
//   REPEATABLE READ transaction, so every table is read at the same instant).
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import pg from 'pg'
import { databaseConnection } from '../../twitch-bot/database-address.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
process.loadEnvFile(join(root, '.env.production-db.local'))
const url = process.env.PRODUCTION_DATABASE_URL_UNPOOLED
if (!url) throw Error('PRODUCTION_DATABASE_URL_UNPOOLED is required (.env.production-db.local)')
const argument = process.argv.indexOf('--to')
const folder = argument > 0 ? process.argv[argument + 1] : join(process.env.OneDrive ?? process.env.USERPROFILE, 'Sauvegardes Collecteur de Dose')
const KEEP_DAYS = 35

const db = new pg.Client(databaseConnection(url))
await db.connect()
try {
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  const { rows: tables } = await db.query(`SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='collector' AND c.relkind='r' ORDER BY 1`)
  // Format 2: each row stays the JSON text Postgres wrote. Read as numbers of JavaScript (format 1), the
  // long decimals of the No Balls gauge lost their last digits (seen on December 23, 2026).
  const backup = { format: 2, takenAt: new Date().toISOString(), tables: {} }
  for (const { name } of tables) {
    const { rows } = await db.query(`SELECT row_to_json(t)::text AS row FROM collector.${db.escapeIdentifier(name)} t`)
    backup.tables[name] = rows.map(row => row.row)
  }
  await db.query('COMMIT')
  mkdirSync(folder, { recursive: true })
  const file = join(folder, `collecteur-${backup.takenAt.slice(0, 19).replace(/[:T]/g, '-')}.json.gz`)
  writeFileSync(file, gzipSync(JSON.stringify(backup)))
  const counts = Object.entries(backup.tables).map(([name, rows]) => [name, rows.length])
  console.log(`Backup written: ${file} (${counts.length} tables, ${counts.reduce((sum, [, n]) => sum + n, 0)} rows)`)
  // Older than 35 days: removed.
  for (const name of readdirSync(folder).filter(entry => /^collecteur-.*\.json\.gz$/.test(entry))) {
    const path = join(folder, name)
    if (Date.now() - statSync(path).mtimeMs > KEEP_DAYS * 86_400_000) { rmSync(path); console.log(`Removed old backup: ${name}`) }
  }
} finally {
  await db.end()
}
