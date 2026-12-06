// One spin of the Perandus Gambler's machine. The prize says what it gave (orbs, cards, a card
// that changed): see collector.apply_effect in db/neon/015_gambler_explorer.sql.
const messages: Record<string, string> = {
  'Wrong ascendancy': 'Seul un Perandus Gambler peut jouer à la machine.',
  'Not enough Vaal Orbs': 'Il te manque des orbes de Vaal pour la mise.',
  'The machine is empty': 'La machine est vide pour le moment.',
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
        throw createError({ statusCode: 409, statusMessage: messages[error.message ?? ''] ?? 'Partie refusée.' })
      }
      throw error
    })
  return result
})
