import type { SeasonLadder } from '~/types/ladder'
import { listSeasons, pickSeason, seasonLadder } from '~/server/utils/seasonLadder'

// The Panthéon of a season (pages/ladder.vue): ?season=1 for the archive of season 1, the current
// season otherwise. The order is utils/ladderOrder.ts: the cards owned, then the rarest; players equal
// in all of it share their rank (ex aequo).
export default defineEventHandler(async (event): Promise<SeasonLadder> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar) throw createError({ statusCode: 404 })
  const db = seasonDb()
  const seasons = await listSeasons(db)
  const season = pickSeason(seasons, getQuery(event).season)
  return { season, seasons, ...await seasonLadder(db, season) }
})
