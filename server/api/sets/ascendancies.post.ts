import { resolveSeasonCard } from '~/utils/staticCardCatalog'
import type { Card, CardTier } from '~/types/card'

// Choose or change an ascendancy, raise a Karui shield, buy back a card in Priest reprieve.
const ascendancies = ['vaal_priest', 'perandus_gambler', 'kalguuran_explorer', 'karui_guardian']
// The refusals of the database, by message, to their text (ascendancy.errors.ascendancies.*).
const messages: Record<string, string> = {
  'Ascendancy locked': 'locked',
  'Not enough Vaal Orbs': 'orbs',
  'A card is in reprieve': 'reprieve',
  'Only a Karui Guardian can raise a shield': 'notKarui',
  'A shield is already active': 'shieldActive',
  'Unknown reprieve': 'unknownReprieve',
  'The card was already bought back': 'boughtBack',
  'The reprieve is over': 'reprieveOver',
  'Only a Vaal Priest can buy a card back': 'notPriest',
  'A card is held for the Vaal': 'held',
}

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar) throw createError({ statusCode: 404, statusMessage: wording('common.errors.request.unavailable') })
  const { user } = await requireUserSession(event)
  if (!user?.id || getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403, statusMessage: wording('common.errors.request.session') })
  const body = await readBody<{ action?: unknown, ascendancy?: unknown, reprieveId?: unknown, requestId?: unknown }>(event)
  if (typeof body?.requestId !== 'string' || !uuidPattern.test(body.requestId)) throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
  const db = seasonDb()
  const refused = (error: { code?: string, message?: string }) => {
    if (error.code && ['P0001', 'P0002', '22023'].includes(error.code)) {
      const code = messages[error.message ?? '']
      throw createError({ statusCode: 409, statusMessage: code ? wording(`ascendancy.errors.ascendancies.${code}`) : wording('ascendancy.errors.refused') })
    }
    throw error
  }
  if (body.action === 'choose') {
    if (typeof body.ascendancy !== 'string' || !ascendancies.includes(body.ascendancy)) throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
    const { rows: [{ state }] } = await db.query('SELECT collector.choose_ascendancy($1,$2,$3) AS state',
      [user.id, body.requestId, body.ascendancy]).catch(refused)
    return state
  }
  if (body.action === 'shield') {
    const { rows: [{ state }] } = await db.query('SELECT collector.karui_buy_shield($1,$2) AS state', [user.id, body.requestId]).catch(refused)
    return state
  }
  if (body.action === 'redeem') {
    if (typeof body.reprieveId !== 'string' || !uuidPattern.test(body.reprieveId)) throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
    const { rows: [row] } = await db.query(
      'SELECT outcome,result_uid,blocked_outcome,reprieve_id,no_balls_before,no_balls_after FROM collector.priest_redeem($1,$2,$3)',
      [user.id, body.requestId, body.reprieveId]).catch(refused)
    // What the Altar needs to play the new Vaal: the card it became, the balance, the gauge.
    const replacement = row.result_uid ? await db.query<{ uid: number, tier: CardTier, descriptor: Card | null }>(
      'SELECT c.uid,c.tier,d.data AS descriptor FROM collector.cards c LEFT JOIN collector.card_descriptors d USING(uid) WHERE c.uid=$1',
      [row.result_uid]).then(({ rows }) => rows[0] && resolveSeasonCard(rows[0])) : undefined
    const balance = await db.query<{ vaal_orbs: number }>('SELECT vaal_orbs FROM collector.players WHERE twitch_id=$1', [user.id])
    return {
      outcome: row.outcome, resultUid: row.result_uid, reprieveId: row.reprieve_id, vaalOrbs: balance.rows[0]?.vaal_orbs ?? 0,
      noBalls: row.no_balls_before === null ? null : { before: Number(row.no_balls_before), after: Number(row.no_balls_after) },
      newCard: replacement && { uid: replacement.uid, id: replacement.id, name: replacement.name, tier: replacement.tier, game_data: replacement.gameData },
    }
  }
  // Vaal Priest: save a destroyed card (it comes back held for the Vaal), or let it go.
  if (body.action === 'save' || body.action === 'release') {
    if (typeof body.reprieveId !== 'string' || !uuidPattern.test(body.reprieveId)) throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
    if (body.action === 'release') {
      const { rows: [{ result }] } = await db.query('SELECT collector.priest_release($1,$2) AS result', [user.id, body.reprieveId]).catch(refused)
      return result
    }
    const { rows: [{ result }] } = await db.query('SELECT collector.priest_save($1,$2,$3) AS result', [user.id, body.requestId, body.reprieveId]).catch(refused)
    return { uid: result.uid, foil: result.foil, vaalOrbs: result.orbs }
  }
  throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
})
