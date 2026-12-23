import pg from 'pg'
import { databaseConnection, PRODUCTION_PROJECT } from '../../../twitch-bot/database-address.mjs'

// The development database (.env.neon.local), for the tests to put their accounts in a known state
// and to read what a scenario wrote. Only the accounts of the tests (9000001xx) are ever written.

// A pool rather than one connection: Neon closes connections left idle (a test that waits on the
// page for a minute), and a lone client would then crash the whole run (ECONNRESET, live test of
// December 10, 2026). The pool drops a closed connection and opens another at the next query.
let pool: pg.Pool | undefined

export function db() {
  if (pool) return pool
  const connectionString = process.env.DATABASE_URL_UNPOOLED
  if (!connectionString) throw Error('DATABASE_URL_UNPOOLED manque (.env.neon.local)')
  if (connectionString.includes(PRODUCTION_PROJECT)) throw Error('Les tests ne tournent jamais sur la production')
  pool = new pg.Pool({ ...databaseConnection(connectionString), max: 3, idleTimeoutMillis: 20_000 })
  pool.on('error', error => console.warn('[e2e] connexion à la base fermée, elle sera rouverte :', error.message))
  return pool
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, values: unknown[] = []) {
  return db().query<T>(text, values)
}

export async function closeDb() {
  await pool?.end()
  pool = undefined
}

// 900000101 to 110 sign in (server/routes/auth/dev.get.ts); the others exist in the database only.
const TEST_ID = /^9000001\d\d$/

type Reference = { table: string, column: string, key: string }
let references: Map<string, Reference[]> | undefined

/** Which columns of which tables point at each table (foreign keys), read from the database. */
async function referencesTo(table: string) {
  if (!references) {
    references = new Map()
    const { rows } = await query<{ target: string, table: string, column: string, key: string }>(`
      SELECT c.confrelid::regclass::text AS target, c.conrelid::regclass::text AS "table",
             a.attname AS "column", ta.attname AS key
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
      JOIN pg_attribute ta ON ta.attrelid=c.confrelid AND ta.attnum=c.confkey[1]
      JOIN pg_namespace n ON n.oid=(SELECT relnamespace FROM pg_class WHERE oid=c.conrelid)
      WHERE c.contype='f' AND n.nspname='collector' AND array_length(c.conkey,1)=1`)
    for (const row of rows) {
      const list = references.get(row.target) ?? []
      list.push({ table: row.table, column: row.column, key: row.key })
      references.set(row.target, list)
    }
  }
  return references.get(table) ?? []
}

/** Deletes the rows of `table` matching `where`, and first every row that points at them. */
async function deleteCascade(table: string, where: string, values: unknown[], depth = 0): Promise<void> {
  if (depth > 6) throw Error(`Suppression trop profonde depuis ${table}`)
  for (const reference of await referencesTo(table)) {
    if (reference.table === table) continue
    await deleteCascade(reference.table,
      `${reference.column} IN (SELECT ${reference.key} FROM ${table} WHERE ${where})`, values, depth + 1)
  }
  await query(`DELETE FROM ${table} WHERE ${where}`, values)
}

/** Removes an account of the tests and everything it owns or did. */
export async function wipePlayer(id: string) {
  if (!TEST_ID.test(id)) throw Error(`Seuls les comptes de test sont effacés (${id})`)
  await deleteCascade('collector.players', 'twitch_id=$1', [id])
  await query('DELETE FROM collector.season_admin_accounts WHERE twitch_id=$1', [id])
  // Rows that name the player without a foreign key (logs, receipts).
  for (const { table, column } of (await query<{ table: string, column: string }>(`
    SELECT c.table_schema||'.'||c.table_name AS "table", c.column_name AS "column"
    FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
    WHERE c.table_schema='collector' AND t.table_type='BASE TABLE'
      AND c.column_name IN ('player_id','twitch_id','host_id','partner_id','target_id')`)).rows) {
    await query(`DELETE FROM ${table} WHERE ${column}::text=$1`, [id]).catch(() => undefined)
  }
}

export type PlayerState = {
  login: string
  orbs?: number
  /** Share of the active set owned, one normal copy each, from its first cards (0 to 1). */
  registry?: number
  /** Extra copies: [uid, foil, quantity]. */
  cards?: Array<[number, boolean, number]>
  ascendancy?: 'vaal_priest' | 'perandus_gambler' | 'kalguuran_explorer' | 'karui_guardian'
  /** Ascendancies unlocked (the chosen one is unlocked too). */
  unlocked?: string[]
  admin?: boolean
}

export async function activeSet() {
  const { rows: [season] } = await query<{ active_set: string }>('SELECT active_set FROM collector.season')
  return season.active_set
}

/** The cards of the active set, in a stable order. */
export async function activeCards() {
  const { rows } = await query<{ uid: number, tier: string }>(
    'SELECT uid, tier FROM collector.cards WHERE set_id=(SELECT active_set FROM collector.season) AND enabled ORDER BY uid')
  return rows
}

/** An account of the tests, wiped then set up as described. */
export async function resetPlayer(id: string, state: PlayerState) {
  await wipePlayer(id)
  const set = await activeSet()
  await query(`INSERT INTO collector.players(twitch_id, login, login_observed_at, vaal_orbs) VALUES ($1,$2,now(),$3)`,
    [id, state.login, state.orbs ?? 0])
  const cards = await activeCards()
  const owned = new Map<string, number>()
  for (const card of cards.slice(0, Math.ceil(cards.length * (state.registry ?? 0)))) owned.set(`${card.uid}:false`, 1)
  for (const [uid, foil, quantity] of state.cards ?? []) owned.set(`${uid}:${foil}`, (owned.get(`${uid}:${foil}`) ?? 0) + quantity)
  for (const [key, quantity] of owned) {
    const [uid, foil] = key.split(':')
    await query('INSERT INTO collector.inventory(player_id, uid, foil, quantity) VALUES ($1,$2,$3,$4)', [id, Number(uid), foil === 'true', quantity])
  }
  for (const ascendancy of new Set([...(state.unlocked ?? []), ...(state.ascendancy ? [state.ascendancy] : [])])) {
    await query('INSERT INTO collector.ascendancy_unlocks(player_id, set_id, ascendancy) VALUES ($1,$2,$3)', [id, set, ascendancy])
  }
  if (state.ascendancy) {
    await query('INSERT INTO collector.player_ascendancies(player_id, set_id, ascendancy) VALUES ($1,$2,$3)', [id, set, state.ascendancy])
  }
  if (state.admin) {
    await query(`INSERT INTO collector.season_admin_accounts(twitch_id, login, granted_at, note) VALUES ($1,$2,now(),'tests automatiques')
      ON CONFLICT (twitch_id) DO UPDATE SET granted_at=now()`, [id, state.login])
  }
}

export async function orbsOf(id: string) {
  const { rows: [row] } = await query<{ vaal_orbs: number }>('SELECT vaal_orbs FROM collector.players WHERE twitch_id=$1', [id])
  return row?.vaal_orbs
}

/** The name people see for a card: the admin's override if any, else the catalogue's. */
export async function cardName(uid: number) {
  const { rows: [custom] } = await query<{ name: string | null }>("SELECT data->>'name' AS name FROM collector.card_descriptors WHERE uid=$1", [uid])
    .catch(() => ({ rows: [] as Array<{ name: string | null }> }))
  if (custom?.name) return custom.name
  const { readFileSync } = await import('node:fs')
  const catalogue = JSON.parse(readFileSync(new URL('../../../catalog-data/cards.json', import.meta.url), 'utf8')) as Array<{ uid: number, name: string }>
  const card = catalogue.find(entry => entry.uid === uid)
  if (!card) throw Error(`Carte ${uid} absente du catalogue`)
  return card.name
}

/**
 * Cancels the Temple sessions a test account opened and left live (a scenario that failed half
 * way): the cards placed go back to their owners, and the Temple is free for a person again.
 */
export async function cancelTestTemples() {
  const { rows } = await query<{ id: string, author: string }>(
    "SELECT id, author FROM collector.temples WHERE status IN ('open','closed') AND author ~ '^9000001[0-9]{2}$'")
  for (const { id, author } of rows) await query('SELECT collector.temple_cancel($1,$2)', [author, id])
  return rows.map(row => row.id)
}

/** Where the accounts of the tests stand: orbs, cards, latest Vaals, offers, Temple places. */
export async function accountsState() {
  const accounts = "twitch_id ~ '^9000001[0-9][0-9]$'"
  const [players, inventory, corruptions, offers, temple] = await Promise.all([
    query(`SELECT twitch_id, login, vaal_orbs, atlas_influence FROM collector.players WHERE ${accounts} ORDER BY twitch_id`),
    query(`SELECT player_id, uid, foil, quantity FROM collector.inventory WHERE player_id ~ '^9000001[0-9][0-9]$' ORDER BY player_id, uid`),
    query(`SELECT player_id, uid, foil, outcome, result_uid, created_at FROM collector.corruptions WHERE player_id ~ '^9000001[0-9][0-9]$' ORDER BY created_at DESC LIMIT 20`),
    query(`SELECT id, player_id, uid, status FROM collector.trade_offers WHERE player_id ~ '^9000001[0-9][0-9]$' ORDER BY created_at DESC LIMIT 20`),
    query(`SELECT temple_id, player_id, uid, foil, status, outcome FROM collector.temple_entries WHERE player_id ~ '^9000001[0-9][0-9]$' ORDER BY placed_at DESC LIMIT 20`),
  ])
  return { players: players.rows, inventory: inventory.rows, corruptions: corruptions.rows, offers: offers.rows, temple: temple.rows }
}
