// The Perandus Gambler's machine for the signed-in player: stake, prizes with their chances, last spins.
export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id) throw createError({ statusCode: 401 })
  const { rows: [{ state }] } = await seasonDb().query('SELECT collector.gambler_state($1) AS state', [user.id])
  return state
})
