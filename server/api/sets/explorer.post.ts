// Kalguuran Explorer: buy a pack of runes (action "pack"), or make a recipe (action "craft",
// with the chosen card when the recipe acts on one).
// The refusals of the database, by message, to their text (ascendancy.errors.explorer.*).
const messages: Record<string, string> = {
  'Wrong ascendancy': 'wrongAscendancy',
  'Not enough Vaal Orbs': 'orbs',
  'The pack is empty': 'emptyPack',
  'Unknown recipe': 'unknownRecipe',
  'The recipe needs a card': 'needsCard',
  'Not enough runes': 'runes',
  'Card unavailable': 'cardUnavailable',
  'The card is already foil': 'alreadyFoil',
  'The card is already warded': 'alreadyWarded',
}

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar) throw createError({ statusCode: 404, statusMessage: wording('common.errors.request.unavailable') })
  const { user } = await requireUserSession(event)
  if (!user?.id || getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403, statusMessage: wording('common.errors.request.session') })
  const body = await readBody<{ action?: unknown, recipe?: unknown, uid?: unknown, foil?: unknown, requestId?: unknown }>(event)
  if (typeof body?.requestId !== 'string' || !uuidPattern.test(body.requestId)) throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
  const refused = (error: { code?: string, message?: string }) => {
    if (error.code && ['P0001', 'P0002', '22023'].includes(error.code)) {
      const code = messages[error.message ?? '']
      throw createError({ statusCode: 409, statusMessage: code ? wording(`ascendancy.errors.explorer.${code}`) : wording('ascendancy.errors.refused') })
    }
    throw error
  }
  if (body.action === 'pack') {
    // In the build of the tests, a test account may impose the runes (server/utils/testOverride.ts).
    const { rows: [{ result }] } = await seasonQueryWithTestDraw<{ result: unknown }>(event, user.id, 'entry', 'SELECT collector.explorer_buy_pack($1,$2) AS result', [user.id, body.requestId]).catch(refused)
    return result
  }
  if (body.action === 'craft') {
    const card = body.uid !== undefined && body.uid !== null
    if (typeof body.recipe !== 'string' || !/^[a-z][a-z0-9_]{0,40}$/.test(body.recipe)
      || (card && (typeof body.uid !== 'number' || !Number.isSafeInteger(body.uid) || body.uid < 1 || typeof body.foil !== 'boolean'))) {
      throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
    }
    const { rows: [{ result }] } = await seasonQueryWithTestDraw<{ result: unknown }>(event, user.id, 'entry', 'SELECT collector.explorer_craft($1,$2,$3,$4,$5) AS result',
      [user.id, body.requestId, body.recipe, card ? body.uid : null, card ? body.foil : null]).catch(refused)
    return result
  }
  throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
})
