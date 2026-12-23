// Puts a backup of tools/backup/export.mjs back into a database whose schema is already in place
// (the same migrations). Every table of the collector schema is emptied, then refilled from the
// backup in the order of its foreign keys, in one transaction: all or nothing.
//
// Restore into another database first (a branch of the development project on Neon), check it, and
// restore into production only once you are sure. tools/backup/compare.mjs compares two databases.
//
// Usage: node tools/backup/restore.mjs <backup.json.gz> <postgres url>            (lists, changes nothing)
//        node tools/backup/restore.mjs <backup.json.gz> <postgres url> --confirm
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import pg from 'pg'
import { databaseConnection } from '../../twitch-bot/database-address.mjs'

const [file, url] = process.argv.slice(2)
if (!file || !url) throw Error('Usage: node tools/backup/restore.mjs <backup.json.gz> <postgres url> [--confirm]')
const backup = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'))
if (![1, 2].includes(backup.format)) throw Error('Unknown backup format')
// Format 2 keeps each row as the text Postgres wrote; format 1 (before December 23, 2026) as an object.
const rowsText = rows => `[${(backup.format === 2 ? rows : rows.map(row => JSON.stringify(row))).join(',')}]`
const host = new URL(url.replace(/^postgres(ql)?:/, 'http:')).hostname
console.log(`Backup of ${backup.takenAt} into ${host}`)

const db = new pg.Client(databaseConnection(url))
await db.connect()
try {
  const { rows: tables } = await db.query(`SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='collector' AND c.relkind='r'`)
  const present = new Set(tables.map(table => table.name))
  const missing = Object.keys(backup.tables).filter(name => !present.has(name))
  if (missing.length) throw Error(`Tables of the backup missing in the database (migrations?): ${missing.join(', ')}`)
  // Parents before children: a table comes after every table it references.
  const { rows: links } = await db.query(`SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent
    FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='collector' AND c.contype='f'`)
  const strip = name => name.replace(/^collector\./, '')
  const order = []
  const visit = (name, path = new Set()) => {
    if (order.includes(name) || path.has(name)) return
    path.add(name)
    for (const link of links) if (strip(link.child) === name && strip(link.parent) !== name) visit(strip(link.parent), path)
    order.push(name)
  }
  for (const name of [...present].sort()) visit(name)
  for (const name of order) console.log(`  ${name}: ${(backup.tables[name] ?? []).length} rows`)
  if (!process.argv.includes('--confirm')) { console.log('Nothing changed. Add --confirm to restore.'); process.exit(0) }

  await db.query('BEGIN')
  await db.query(`TRUNCATE ${order.map(name => `collector.${db.escapeIdentifier(name)}`).join(', ')}`)
  // The triggers (the Priest's guard, the season's history, the journal of closures) would judge or
  // add to rows that are only being put back: off for the transaction, on again before it ends.
  for (const name of order) await db.query(`ALTER TABLE collector.${db.escapeIdentifier(name)} DISABLE TRIGGER USER`)
  for (const name of order) {
    const rows = backup.tables[name] ?? []
    for (let start = 0; start < rows.length; start += 2000) {
      await db.query(`INSERT INTO collector.${db.escapeIdentifier(name)} SELECT * FROM json_populate_recordset(NULL::collector.${db.escapeIdentifier(name)}, $1) ON CONFLICT DO NOTHING`,
        [rowsText(rows.slice(start, start + 2000))])
    }
  }
  for (const name of order) await db.query(`ALTER TABLE collector.${db.escapeIdentifier(name)} ENABLE TRIGGER USER`)
  // Sequences follow the rows put back.
  const { rows: sequences } = await db.query(`SELECT s.oid::regclass AS seq, t.oid::regclass AS tbl, a.attname AS col
    FROM pg_class s JOIN pg_depend d ON d.objid=s.oid JOIN pg_class t ON t.oid=d.refobjid
    JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=d.refobjsubid JOIN pg_namespace n ON n.oid=t.relnamespace
    WHERE s.relkind='S' AND n.nspname='collector'`)
  for (const { seq, tbl, col } of sequences) {
    await db.query(`SELECT setval('${seq}', GREATEST(1, COALESCE((SELECT max(${db.escapeIdentifier(col)}) FROM ${tbl}), 1)))`)
  }
  await db.query('COMMIT')
  console.log('Restored.')
} catch (error) {
  await db.query('ROLLBACK').catch(() => {})
  throw error
} finally {
  await db.end()
}
