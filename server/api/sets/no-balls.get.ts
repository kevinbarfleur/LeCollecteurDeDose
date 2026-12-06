// The No Balls gauge of the signed-in player: points, level, foil share kept, next threshold.
export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id) throw createError({ statusCode: 401 })
  const { rows: [{ status }] } = await seasonDb().query('SELECT collector.no_balls_status($1) AS status', [user.id])
  return status as {
    enabled: boolean, started: boolean, points: number, level: number, multiplier: number, open: boolean,
    nextThreshold: number | null, hoursToNext: number | null, vaalDebit: number, peak: number,
  }
})
