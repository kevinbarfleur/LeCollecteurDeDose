// The ascendancies of the signed-in player: registry gate, feats, unlocks, current choice,
// Karui shield and Priest reprieve. Reading it records the unlocks reached.
export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id) throw createError({ statusCode: 401 })
  const { rows: [{ state }] } = await seasonDb().query('SELECT collector.ascendancy_state($1) AS state', [user.id])
  return state
})
