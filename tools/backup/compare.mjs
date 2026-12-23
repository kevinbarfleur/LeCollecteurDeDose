// Compares the collector schema of two databases, to the row: after a move to another host or a
// restore, says whether anything is missing or different. Changes nothing.
//   - every table: its number of rows and a checksum of all of them, whatever their order;
//   - every sequence: its position;
//   - the structure: columns, constraints, indexes, triggers, views, functions, and who may do what.
//
// Usage: node tools/backup/compare.mjs            (the addresses come from the environment:
//        COMPARE_A and COMPARE_B, so that no password shows in the command line)
// Exits with 1 when something differs.
import pg from 'pg'
import { databaseConnection } from '../../twitch-bot/database-address.mjs'

const addresses = [process.env.COMPARE_A, process.env.COMPARE_B]
if (addresses.some(address => !address)) throw Error('COMPARE_A and COMPARE_B are required')

const STRUCTURE = {
  columns: `SELECT c.relname || '.' || a.attname AS name, concat_ws(' ', format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity, a.attgenerated, pg_get_expr(d.adbin, d.adrelid)) AS body
    FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
    WHERE n.nspname='collector' AND c.relkind IN ('r','v') AND a.attnum>0 AND NOT a.attisdropped`,
  constraints: `SELECT conrelid::regclass || '.' || conname AS name, pg_get_constraintdef(c.oid) || convalidated AS body
    FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='collector'`,
  indexes: `SELECT indexname AS name, indexdef AS body FROM pg_indexes WHERE schemaname='collector'`,
  triggers: `SELECT tgrelid::regclass || '.' || tgname AS name, pg_get_triggerdef(t.oid) || tgenabled::text AS body
    FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='collector' AND NOT tgisinternal`,
  views: `SELECT c.oid::regclass::text AS name, pg_get_viewdef(c.oid) || coalesce(c.reloptions::text,'') AS body
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='collector' AND c.relkind='v'`,
  functions: `SELECT p.oid::regprocedure::text AS name, pg_get_functiondef(p.oid) AS body
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='collector'`,
  // The owner's own rights are left out: its name differs from one host to the other.
  rights: `SELECT name || ' ' || privilege || ' ' || coalesce(nullif(grantee,0)::regrole::text,'PUBLIC') AS name, '' AS body FROM (
      SELECT c.oid::regclass::text AS name, a.privilege_type AS privilege, a.grantee, c.relowner AS owner FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace, aclexplode(c.relacl) a WHERE n.nspname='collector'
      UNION ALL SELECT c.oid::regclass || '.' || att.attname, a.privilege_type, a.grantee, c.relowner FROM pg_attribute att JOIN pg_class c ON c.oid=att.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace, aclexplode(att.attacl) a WHERE n.nspname='collector'
      UNION ALL SELECT p.oid::regprocedure::text, a.privilege_type, a.grantee, p.proowner FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE n.nspname='collector'
      UNION ALL SELECT 'schema ' || n.nspname, a.privilege_type, a.grantee, n.nspowner FROM pg_namespace n, aclexplode(n.nspacl) a WHERE n.nspname='collector') r
    WHERE grantee<>owner`,
}

async function read(address) {
  const db = new pg.Client(databaseConnection(address))
  await db.connect()
  try {
    // The same text for the same value on both sides, and every table read at one instant
    await db.query("SET timezone='UTC'; SET datestyle='ISO, YMD'; SET intervalstyle='postgres'; SET bytea_output='hex'; SET extra_float_digits=1; SET search_path=pg_catalog")
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const found = { host: new URL(address).hostname, tables: new Map(), sequences: new Map() }
    const { rows: tables } = await db.query("SELECT relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='collector' AND relkind='r'")
    for (const { name } of tables) {
      const { rows: [row] } = await db.query(`SELECT count(*)::int AS n, md5(coalesce(string_agg(h, '' ORDER BY h COLLATE "C"), '')) AS sum FROM (SELECT md5(t::text) AS h FROM collector.${db.escapeIdentifier(name)} t) hashed`)
      found.tables.set(name, `${row.n} rows ${row.sum}`)
    }
    const { rows: sequences } = await db.query("SELECT relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='collector' AND relkind='S'")
    for (const { name } of sequences) {
      const { rows: [row] } = await db.query(`SELECT last_value, is_called FROM collector.${db.escapeIdentifier(name)}`)
      found.sequences.set(name, `${row.last_value} ${row.is_called}`)
    }
    for (const [kind, sql] of Object.entries(STRUCTURE)) found[kind] = new Map((await db.query(sql)).rows.map(row => [row.name, row.body]))
    await db.query('COMMIT')
    return found
  } finally {
    await db.end()
  }
}

const [a, b] = await Promise.all(addresses.map(read))
console.log(`A ${a.host}\nB ${b.host}`)
let differences = 0
for (const kind of ['tables', 'sequences', ...Object.keys(STRUCTURE)]) {
  const names = [...new Set([...a[kind].keys(), ...b[kind].keys()])].sort()
  const different = names.filter(name => a[kind].get(name) !== b[kind].get(name))
  differences += different.length
  console.log(`${different.length ? 'DIFFERENT' : 'same     '} ${kind}: ${names.length}${different.length ? `, ${different.length} differ` : ''}`)
  for (const name of different.slice(0, 20)) {
    const side = map => !map.has(name) ? 'absent' : ['tables', 'sequences'].includes(kind) ? map.get(name) : 'present'
    console.log(`   ${name}: A ${side(a[kind])} | B ${side(b[kind])}`)
  }
}
const rows = [...a.tables.values()].reduce((sum, value) => sum + Number.parseInt(value), 0)
console.log(differences ? `${differences} differences` : `Identical: ${a.tables.size} tables, ${rows} rows`)
process.exit(differences ? 1 : 0)
