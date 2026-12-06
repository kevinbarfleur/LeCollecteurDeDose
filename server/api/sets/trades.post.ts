// Offer a normal duplicate, withdraw an offer, or accept one with a duplicate of the same tier.
const messages: Record<string, string> = {
  'Not enough of the registry': 'Il faut posséder une plus grande part du registre pour échanger.',
  'Too many open offers': 'Tu as déjà le maximum d’offres ouvertes.',
  'Only a normal duplicate can be offered': 'Seul un doublon standard peut être proposé.',
  'Unknown offer': 'Cette offre n’existe plus.',
  'The offer is no longer open': 'Cette offre n’est plus ouverte.',
  'You cannot accept your own offer': 'Tu ne peux pas accepter ta propre offre.',
  'Daily trade limit reached': 'Tu as atteint ta limite d’échanges du jour.',
  'The author reached the daily trade limit': 'L’auteur de l’offre a atteint sa limite d’échanges du jour.',
  'This card does not fit the offer': 'Cette carte ne convient pas : il faut un doublon standard du même tier.',
  'The author already has this card': 'L’auteur de l’offre possède déjà cette carte.',
}

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id || getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403 })
  const body = await readBody<{ action?: unknown, uid?: unknown, offerId?: unknown, requestId?: unknown }>(event)
  const validUid = typeof body?.uid === 'number' && Number.isSafeInteger(body.uid) && body.uid > 0
  const validOffer = typeof body?.offerId === 'string' && uuidPattern.test(body.offerId)
  const validRequest = typeof body?.requestId === 'string' && uuidPattern.test(body.requestId)
  const refused = (error: { code?: string, message?: string }) => {
    if (error.code && ['P0001', 'P0002', '22023'].includes(error.code)) {
      throw createError({ statusCode: 409, statusMessage: messages[error.message ?? ''] ?? 'Échange refusé.' })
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
  throw createError({ statusCode: 400 })
})
