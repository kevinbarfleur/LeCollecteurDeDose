import type { SeasonInfo } from '~/types/ladder'
import { listSeasons } from '~/server/utils/seasonLadder'

// The seasons, oldest first, and for the player signed in the name they had in each closed one
// (null when no collection of theirs was archived): the chapters of the Coffre (pages/collection.vue).
export default defineEventHandler(async (event): Promise<{ seasons: Array<SeasonInfo & { login: string | null }> }> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar) throw createError({ statusCode: 404 })
  const db = seasonDb()
  const playerId = (await getUserSession(event)).user?.id
  const seasons = await listSeasons(db)
  const { rows } = playerId
    ? await db.query<{ season: number, login: string }>('SELECT season,login FROM collector.archive_players WHERE twitch_id=$1', [String(playerId)])
    : { rows: [] }
  return { seasons: seasons.map(season => ({ ...season, login: rows.find(row => row.season === season.number)?.login ?? null })) }
})
