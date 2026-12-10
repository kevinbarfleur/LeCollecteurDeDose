// Offer a normal duplicate, withdraw an offer, or accept one with a duplicate of the same tier.
// The refusal of the database, to the key of its text (trades.errors.*).
const messages: Record<string, string> = {
  'Not enough of the registry': 'notEnoughRegistry',
  'Too many open offers': 'tooManyOffers',
  'Only a normal duplicate can be offered': 'onlyStandardDuplicate',
  'Unknown offer': 'unknownOffer',
  'The offer is no longer open': 'offerClosed',
  'You cannot accept your own offer': 'ownOffer',
  'Daily trade limit reached': 'dailyLimit',
  'The author reached the daily trade limit': 'authorDailyLimit',
  'This card does not fit the offer': 'cardDoesNotFit',
  'The author already has this card': 'authorHasCard',
  'Conflicting trade request': 'conflict',
}

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar) throw createError({ statusCode: 404, statusMessage: wording('common.errors.request.unavailable') })
  const { user } = await requireUserSession(event)
  if (!user?.id || getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403, statusMessage: wording('trades.errors.session') })
  const body = await readBody<{ action?: unknown, uid?: unknown, offerId?: unknown, requestId?: unknown }>(event)
  const validUid = typeof body?.uid === 'number' && Number.isSafeInteger(body.uid) && body.uid > 0
  const validOffer = typeof body?.offerId === 'string' && uuidPattern.test(body.offerId)
  const validRequest = typeof body?.requestId === 'string' && uuidPattern.test(body.requestId)
  const refused = (error: { code?: string, message?: string }) => {
    if (error.code && ['P0001', 'P0002', '22023'].includes(error.code)) {
      throw createError({ statusCode: 409, statusMessage: wording(`trades.errors.${messages[error.message ?? ''] ?? 'refused'}`) })
    }
    throw error
  }
  const db = seasonDb()
  if (body?.action === 'offer' && validUid && validRequest) {
    const { rows: [{ id }] } = await db.query('SELECT collector.trade_offer_create($1,$2,$3) AS id', [user.id, body.requestId, body.uid]).catch(refused)
    return { id }
  }
  if (body?.action === 'withdraw' && validOffer) {
    await db.query('SELECT collector.trade_offer_withdraw($1,$2)', [user.id, body.offerId]).catch(refused)
    return { ok: true }
  }
  if (body?.action === 'accept' && validOffer && validUid && validRequest) {
    const { rows: [{ result }] } = await db.query('SELECT collector.trade_offer_accept($1,$2,$3,$4) AS result',
      [user.id, body.requestId, body.offerId, body.uid]).catch(refused)
    return result
  }
  throw createError({ statusCode: 400, statusMessage: wording('trades.errors.invalid') })
})
