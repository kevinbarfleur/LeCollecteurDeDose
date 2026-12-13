import type { CardTier } from '~/types/card'
import type { SeasonInfo } from '~/types/ladder'
import { listSeasons, seasonLadder } from '~/server/utils/seasonLadder'

export interface SeasonArchive {
  season: SeasonInfo
  /** The name the player had in that season; null when no collection of theirs was archived */
  login: string | null
  rank: number
  players: number
  completion: number
  owned: number
  total: number
  foils: number
  synthesised: number
  tierTotals: Record<CardTier, number>
  cards: Array<{ uid: number, normal: number, foil: number, synthesised: number }>
}

// The Coffre's tab of a closed season (pages/collection.vue): the collection of the player signed in,
// archived under the name they had then and linked to their Twitch account (db/neon/037). Read only.
export default defineEventHandler(async (event): Promise<SeasonArchive> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar || !setsTwitchLogin) throw createError({ statusCode: 404 })
  const playerId = (await getUserSession(event)).user?.id
  if (!playerId) throw createError({ statusCode: 401 })
  const db = seasonDb()
  const season = (await listSeasons(db)).find(entry => entry.archived && entry.number === Number(getQuery(event).season))
  if (!season) throw createError({ statusCode: 404 })
  const { rows: [archive] } = await db.query<{ login: string }>('SELECT login FROM collector.archive_players WHERE season=$1 AND twitch_id=$2', [season.number, String(playerId)])
  const { players, tierTotals } = await seasonLadder(db, season)
  const total = Object.values(tierTotals).reduce((a, b) => a + b, 0)
  if (!archive) return { season, login: null, rank: 0, players: players.length, completion: 0, owned: 0, total, foils: 0, synthesised: 0, tierTotals, cards: [] }
  const entry = players.find(exile => exile.userId === String(playerId))
  const { rows: cards } = await db.query<{ uid: number, normal: number, foil: number, synthesised: number }>(
    'SELECT uid,normal,foil,synthesised FROM collector.archive_cards WHERE season=$1 AND login=$2 ORDER BY uid', [season.number, archive.login])
  return {
    season, login: archive.login, rank: entry?.rank ?? 0, players: players.length, completion: entry?.completionPercent ?? 0,
    owned: entry?.uniqueCards ?? 0, total, foils: entry?.foilCount ?? 0, synthesised: cards.reduce((sum, card) => sum + card.synthesised, 0),
    tierTotals, cards,
  }
})
