import type { ActivityLog } from '~/types/database'
import type { Card } from '~/types/card'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  const id = getRouterParam(event, 'id')
  if (!cardSets || !setsLiveAltar || !id || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
    throw createError({ statusCode: 404, statusMessage: wording('altar.errors.ritualNotFound') })
  }
  const { rows } = await seasonDb().query<ActivityLog & { foil: boolean, original: Card | null, replacement: Card | null }>(
    seasonChronicleQuery.replace('SELECT h.replay_id', 'SELECT d.data AS original, rd.data AS replacement, h.replay_id') + ' WHERE h.replay_id=$1',
    [id],
  )
  if (!rows[0]) throw createError({ statusCode: 404, statusMessage: wording('altar.errors.ritualNotFound') })
  return rows[0]
})
