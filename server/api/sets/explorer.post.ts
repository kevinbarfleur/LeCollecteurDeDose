// Kalguuran Explorer: buy a pack of runes (action "pack"), or make a recipe (action "craft",
// with the chosen card when the recipe acts on one).
const messages: Record<string, string> = {
  'Wrong ascendancy': 'Seul un Kalguuran Explorer peut utiliser les runes.',
  'Not enough Vaal Orbs': 'Il te manque des orbes de Vaal pour ce paquet.',
  'The pack is empty': 'Aucun paquet de runes n’est disponible pour le moment.',
  'Unknown recipe': 'Cette recette n’existe plus.',
  'The recipe needs a card': 'Choisis la carte sur laquelle graver la recette.',
  'Not enough runes': 'Il te manque des runes pour cette recette.',
  'Card unavailable': 'Cette carte n’est plus dans ton Coffre.',
  'The card is already foil': 'Cette carte est déjà foil.',
  'The card is already warded': 'Cette carte est déjà gardée.',
}

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id || getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403 })
  const body = await readBody<{ action?: unknown, recipe?: unknown, uid?: unknown, foil?: unknown, requestId?: unknown }>(event)
  if (typeof body?.requestId !== 'string' || !uuidPattern.test(body.requestId)) throw createError({ statusCode: 400 })
  const refused = (error: { code?: string, message?: string }) => {
    if (error.code && ['P0001', 'P0002', '22023'].includes(error.code)) {
      throw createError({ statusCode: 409, statusMessage: messages[error.message ?? ''] ?? 'Action refusée.' })
    }
    throw error
  }
  const db = seasonDb()
  if (body.action === 'pack') {
    const { rows: [{ result }] } = await db.query('SELECT collector.explorer_buy_pack($1,$2) AS result', [user.id, body.requestId]).catch(refused)
    return result
  }
  if (body.action === 'craft') {
    const card = body.uid !== undefined && body.uid !== null
    if (typeof body.recipe !== 'string' || !/^[a-z][a-z0-9_]{0,40}$/.test(body.recipe)
      || (card && (typeof body.uid !== 'number' || !Number.isSafeInteger(body.uid) || body.uid < 1 || typeof body.foil !== 'boolean'))) {
      throw createError({ statusCode: 400 })
    }
    const { rows: [{ result }] } = await db.query('SELECT collector.explorer_craft($1,$2,$3,$4,$5) AS result',
      [user.id, body.requestId, body.recipe, card ? body.uid : null, card ? body.foil : null]).catch(refused)
    return result
  }
  throw createError({ statusCode: 400 })
})
