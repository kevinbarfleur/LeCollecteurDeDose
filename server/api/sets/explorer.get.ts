// The Kalguuran Explorer's book for the signed-in player: runes held, pack price and odds,
// recipes (with what they cost and whether they can be made), warded cards, last actions.
export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id) throw createError({ statusCode: 401 })
  const { rows: [{ state }] } = await seasonDb().query('SELECT collector.explorer_state($1) AS state', [user.id])
  return state
})
