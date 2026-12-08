// One spin of the Perandus Gambler's machine. The prize says what it gave (orbs, cards, a card
// that changed): see collector.apply_effect in db/neon/015_gambler_explorer.sql.
// The refusals of the database, by message, to their text (ascendancy.errors.gambler.*).
const messages: Record<string, string> = {
  'Wrong ascendancy': 'wrongAscendancy',
  'Not enough Vaal Orbs': 'orbs',
  'The machine is empty': 'empty',
}

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id || getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403 })
  const body = await readBody<{ requestId?: unknown }>(event)
  if (typeof body?.requestId !== 'string' || !uuidPattern.test(body.requestId)) throw createError({ statusCode: 400 })
  const { rows: [{ result }] } = await seasonDb().query('SELECT collector.gambler_spin($1,$2) AS result', [user.id, body.requestId])
    .catch((error: { code?: string, message?: string }) => {
      if (error.code && ['P0001', 'P0002', '22023'].includes(error.code)) {
        const code = messages[error.message ?? '']
        throw createError({ statusCode: 409, statusMessage: code ? wording(`ascendancy.errors.gambler.${code}`) : wording('ascendancy.errors.gambler.refused') })
      }
      throw error
    })
  return result
})
