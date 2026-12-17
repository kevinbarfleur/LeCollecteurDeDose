// The ladder of any season (sprint-001): the current one from the inventories, a closed one from its
// archive (db/neon/037). The same order everywhere (utils/ladderOrder.ts). Read by the Panthéon
// (server/api/sets/ladder.get.ts), the steles (server/api/sets/exiles/[login].get.ts) and the Coffre's
// tab of a closed season (server/api/sets/archive.get.ts).
import type { Pool } from 'pg'
import type { CardTier } from '~/types/card'
import type { AscendancyId } from '~/types/ascendancy'
import type { LadderExile, LadderGlobalStats, SeasonInfo } from '~/types/ladder'
import { rankLadder } from '~/utils/ladderOrder'
import { avatarKey, twitchAvatars } from '~/server/utils/twitchAvatars'

const ASCENDANCIES = new Set(['vaal_priest', 'perandus_gambler', 'karui_guardian', 'kalguuran_explorer'])
type Row = { player_id: string | null, login: string, owned: number, copies: number, foils: number, t0: number, t1: number, t2: number, t3: number, ascendancy?: string | null, no_balls?: number }

export async function listSeasons(db: Pool): Promise<SeasonInfo[]> {
  const { rows } = await db.query<{ number: number, name: string, set_id: string, archived: boolean, started_on: string | null, ended_on: string | null }>(
    `SELECT number,name,set_id,archived,to_char(started_on,'YYYY-MM-DD') AS started_on,to_char(ended_on,'YYYY-MM-DD') AS ended_on
     FROM collector.seasons ORDER BY number`)
  return rows.map(row => ({ number: row.number, name: row.name, setId: row.set_id, archived: row.archived, startedOn: row.started_on, endedOn: row.ended_on }))
}

/** The season asked for (by its number), else the current one. */
export function pickSeason(seasons: SeasonInfo[], asked: unknown) {
  const number = Number(asked)
  return seasons.find(season => season.number === number) ?? seasons.find(season => !season.archived) ?? seasons.at(-1)!
}

export async function seasonLadder(db: Pool, season: SeasonInfo) {
  // A closed season counts every card of its set and of the shared sets, as it was played; the
  // current one only the cards still enabled, as the Registre does.
  const cards = season.archived
    ? `SELECT c.uid,c.tier FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id WHERE c.set_id=$1 OR s.shared`
    : `SELECT c.uid,c.tier FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id WHERE (c.set_id=$1 OR s.shared) AND c.enabled`
  const quantities = season.archived
    ? `SELECT a.twitch_id AS player_id,a.login,c.uid,c.normal+c.foil+c.synthesised AS quantity,c.foil AS foils
       FROM collector.archive_cards c JOIN collector.archive_players a USING (season,login) WHERE c.season=$2`
    : `SELECT q.player_id,p.login,q.uid,q.quantity,CASE WHEN q.foil THEN q.quantity ELSE 0 END AS foils FROM (
         SELECT player_id,uid,quantity,foil FROM collector.owned_cards
         UNION ALL SELECT player_id,uid,quantity,false FROM collector.synthesised_inventory
         UNION ALL SELECT player_id,uid,quantity,false FROM collector.corrupted_inventory
       ) q JOIN collector.players p ON p.twitch_id=q.player_id WHERE $2::smallint IS NOT NULL`
  // A closed season had no ascendancies nor No Balls
  const marks = season.archived
    ? 'SELECT NULL::text AS player_id,NULL::text AS ascendancy,0 AS no_balls WHERE false'
    : 'SELECT * FROM collector.ladder_marks()'
  const { rows: [result] } = await db.query<{ catalogue: number, tiers: Record<CardTier, number>, players: Row[] }>(`
    WITH cards AS (${cards}), quantities AS (${quantities}), ladder AS (
      SELECT q.player_id,q.login,count(DISTINCT q.uid)::integer AS owned,sum(q.quantity)::integer AS copies,sum(q.foils)::integer AS foils,
        count(DISTINCT q.uid) FILTER (WHERE cards.tier='T0')::integer AS t0,
        count(DISTINCT q.uid) FILTER (WHERE cards.tier='T1')::integer AS t1,
        count(DISTINCT q.uid) FILTER (WHERE cards.tier='T2')::integer AS t2,
        count(DISTINCT q.uid) FILTER (WHERE cards.tier='T3')::integer AS t3
      FROM quantities q JOIN cards USING (uid) GROUP BY q.player_id,q.login
    )
    SELECT (SELECT count(*)::integer FROM cards) AS catalogue,
      (SELECT jsonb_object_agg(tier,total) FROM (SELECT tier,count(*)::integer AS total FROM cards GROUP BY tier) t) AS tiers,
      COALESCE((SELECT jsonb_agg(l ORDER BY owned DESC, login) FROM (
        SELECT ladder.*,m.ascendancy,m.no_balls FROM ladder LEFT JOIN (${marks}) m USING (player_id)
        ORDER BY owned DESC, login LIMIT 300) l),'[]') AS players
  `, [season.setId, season.number])
  const { catalogue, players } = result!
  const tiers: Record<CardTier, number> = { T0: 0, T1: 0, T2: 0, T3: 0, ...result!.tiers }
  // Each exile's Twitch picture: by their account, or by their name for a season-1 name alone
  const accounts = players.map(row => ({ id: row.player_id, login: row.login }))
  const avatars = await twitchAvatars(db, accounts)
  const exiles: LadderExile[] = players.map(row => ({
    // A season-1 name without an account today has no id: it is known by its name only
    userId: row.player_id ?? `s${season.number}:${row.login}`, twitchUsername: row.login, displayName: row.login, avatarUrl: avatars.get(avatarKey({ id: row.player_id, login: row.login })) ?? null,
    uniqueCards: row.owned, totalCards: row.copies, foilCount: row.foils,
    t0Count: row.t0, t1Count: row.t1, t2Count: row.t2, t3Count: row.t3,
    // Rounded down, as the registry's seal and the Labyrinth's threshold count it
    completionPercent: Math.floor(row.owned * 100 / Math.max(1, catalogue)),
    rank: 0,
    ascendancy: row.ascendancy && ASCENDANCIES.has(row.ascendancy) ? row.ascendancy as AscendancyId : null,
    noBalls: row.no_balls ?? 0,
    linked: Boolean(row.player_id),
  }))
  const globalStats: LadderGlobalStats = {
    totalPlayers: exiles.length,
    totalCardsDistributed: exiles.reduce((sum, exile) => sum + exile.totalCards, 0),
    totalUniqueCards: catalogue,
  }
  return { players: rankLadder(exiles, 'uniqueCards'), globalStats, tierTotals: tiers }
}
