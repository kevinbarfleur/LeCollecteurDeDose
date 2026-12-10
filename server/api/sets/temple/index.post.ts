import { summonTestCrowd } from '~/server/utils/templeTestCrowd'
// Opens a session of the Temple. Admins only; the same request id returns the same session.
export default defineEventHandler(async event => {
  requireTempleSeason(event)
  const actor = await requireSeasonAdmin(event)
  requireSameOrigin(event)
  const body = await readBody<{ requestId?: unknown, crowd?: unknown }>(event)
  if (typeof body?.requestId !== 'string' || !uuidPattern.test(body.requestId)) throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
  const { rows: [{ id }] } = await seasonDb().query<{ id: string }>('SELECT collector.temple_open($1,$2) AS id', [actor, body.requestId])
    .catch(templeError)
  // In development, test players fill the session by themselves: the streamer's side can be tried
  // alone. The end-to-end test asks for none (crowd: false), to count its own players.
  if (import.meta.dev && body.crowd !== false) summonTestCrowd(id)
  return { id }
})
