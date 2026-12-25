import type { SeasonInfo } from '~/types/ladder'
import type { EventClaim } from '~/utils/eventCards'
import { listSeasons, pickSeason, seasonLadder } from '~/server/utils/seasonLadder'
import { findExile } from '~/server/utils/exileIdentity'

export interface ExileCoffre {
  /** The name of the exile in the season shown */
  login: string
  season: SeasonInfo
  /** The seasons the exile played, oldest first */
  seasons: SeasonInfo[]
  rank: number
  completion: number
  owned: number
  total: number
  cards: Array<{ uid: number, normal: number, foil: number, synthesised: number, corrupted: number }>
  /** Their event cards, which count nowhere (none in a closed season) */
  events: EventClaim[]
}

// The Coffre of an exile, read only (pages/ladder/[login]/coffre.vue): every card they hold in a season,
// by finish. The same exiles as the steles (server/utils/exileIdentity.ts).
export default defineEventHandler(async (event): Promise<ExileCoffre> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar) throw createError({ statusCode: 404 })
  const db = seasonDb()
  const { player, archived } = await findExile(db, String(getRouterParam(event, 'login') ?? ''))
  const all = await listSeasons(db)
  const seasons = all.filter(season => (season.archived ? archived.some(row => row.season === season.number) : Boolean(player)))
  if (!seasons.length) throw createError({ statusCode: 404, statusMessage: wording('ladder.stele.unknown') })
  const asked = pickSeason(all, getQuery(event).season)
  const season = seasons.find(entry => entry.number === asked.number) ?? seasons.at(-1)!

  const archive = archived.find(row => row.season === season.number)
  const { rows: cards } = season.archived
    ? await db.query<ExileCoffre['cards'][number]>(
      'SELECT uid,normal,foil,synthesised,0 AS corrupted FROM collector.archive_cards WHERE season=$1 AND login=$2 ORDER BY uid', [season.number, archive!.login])
    : await db.query<ExileCoffre['cards'][number]>(`
      WITH cards AS (SELECT c.uid FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id WHERE c.set_id=$2 OR s.shared)
      SELECT uid,sum(normal)::int AS normal,sum(foil)::int AS foil,sum(synthesised)::int AS synthesised,sum(corrupted)::int AS corrupted FROM (
        SELECT uid,CASE WHEN foil THEN 0 ELSE quantity END AS normal,CASE WHEN foil THEN quantity ELSE 0 END AS foil,0 AS synthesised,0 AS corrupted
          FROM collector.owned_cards WHERE player_id=$1 AND quantity>0
        UNION ALL SELECT uid,0,0,quantity,0 FROM collector.synthesised_inventory WHERE player_id=$1 AND quantity>0
        UNION ALL SELECT uid,0,0,0,quantity FROM collector.corrupted_inventory WHERE player_id=$1 AND quantity>0
      ) q JOIN cards USING (uid) GROUP BY uid ORDER BY uid`, [player!.twitch_id, season.setId])

  const { players, globalStats } = await seasonLadder(db, season)
  const id = season.archived ? archive!.twitch_id ?? `s${season.number}:${archive!.login}` : player!.twitch_id
  const entry = players.find(exile => exile.userId === id)
  return {
    login: season.archived ? archive!.login : player!.login, season, seasons,
    rank: entry?.rank ?? players.length + 1, completion: entry?.completionPercent ?? 0,
    owned: entry?.uniqueCards ?? 0, total: globalStats.totalUniqueCards, cards,
    events: season.archived ? [] : await eventClaims(db, player!.twitch_id),
  }
})
