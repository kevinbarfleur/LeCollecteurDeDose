import type { ActivityLog } from '~/types/database'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  const id = getRouterParam(event, 'id')
  if (!cardSets || !setsLiveAltar || !id || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Ritual not found' })
  }
  const { rows } = await seasonDb().query<ActivityLog & { foil: boolean }>(
    seasonChronicleQuery + ' WHERE h.replay_id=$1',
    [id],
  )
  if (!rows[0]) throw createError({ statusCode: 404, statusMessage: 'Ritual not found' })
  return rows[0]
})
