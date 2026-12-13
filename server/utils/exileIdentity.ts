// Who an exile of the Panthéon is (sprint-001): a login of the current season, or a name of a closed
// one. An exile of the current season is found by their account, and their closed seasons by that same
// account only (db/neon/037), never by a name; a closed-season name leads to its account when it has
// one, and stands alone otherwise. Read by the steles and the read-only Coffre of an exile.
import type { Pool } from 'pg'

export type ArchivedName = { season: number, login: string, twitch_id: string | null, vaals: number, boosters: number }
export type ExileIdentity = {
  player: { twitch_id: string, login: string } | undefined
  /** Their names in the closed seasons */
  archived: ArchivedName[]
  /** Their Twitch account, when one is known */
  account: string | null
}

export async function findExile(db: Pool, asked: string): Promise<ExileIdentity> {
  const login = asked.trim().toLowerCase().slice(0, 64)
  const columns = 'season,login,twitch_id,vaals,boosters'
  let { rows: [player] } = await db.query<{ twitch_id: string, login: string }>(
    'SELECT twitch_id,login FROM collector.players WHERE lower(login)=$1 ORDER BY login_observed_at DESC NULLS LAST LIMIT 1', [login])
  const { rows: [byName] } = player ? { rows: [] as ArchivedName[] } : await db.query<ArchivedName>(
    `SELECT ${columns} FROM collector.archive_players WHERE lower(login)=$1 ORDER BY season DESC LIMIT 1`, [login])
  const account = player?.twitch_id ?? byName?.twitch_id ?? null
  if (!player && account) ({ rows: [player] } = await db.query<{ twitch_id: string, login: string }>('SELECT twitch_id,login FROM collector.players WHERE twitch_id=$1', [account]))
  const archived = account
    ? (await db.query<ArchivedName>(`SELECT ${columns} FROM collector.archive_players WHERE twitch_id=$1`, [account])).rows
    : byName ? [byName] : []
  return { player, archived, account }
}
