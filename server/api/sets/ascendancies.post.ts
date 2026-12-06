// Choose or change an ascendancy, raise a Karui shield, buy back a card in Priest reprieve.
const ascendancies = ['vaal_priest', 'perandus_gambler', 'kalguuran_explorer', 'karui_guardian']
const messages: Record<string, string> = {
  'Ascendancy locked': 'Cette ascendance n’est pas encore débloquée.',
  'Not enough Vaal Orbs': 'Il te manque des orbes de Vaal.',
  'A card is in reprieve': 'Une de tes cartes est en sursis : rachète-la ou attends la fin du sursis avant de changer.',
  'Only a Karui Guardian can raise a shield': 'Seul un Karui Guardian peut lever un bouclier.',
  'A shield is already active': 'Ton bouclier est déjà levé.',
  'Unknown reprieve': 'Cette carte n’est pas en sursis.',
  'The card was already bought back': 'Cette carte a déjà été rachetée.',
  'The reprieve is over': 'Le sursis est terminé : la destruction est définitive.',
  'Only a Vaal Priest can buy a card back': 'Seul un Vaal Priest peut racheter une carte.',
}

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id || getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403 })
  const body = await readBody<{ action?: unknown, ascendancy?: unknown, reprieveId?: unknown, requestId?: unknown }>(event)
  if (typeof body?.requestId !== 'string' || !uuidPattern.test(body.requestId)) throw createError({ statusCode: 400 })
  const db = seasonDb()
  const refused = (error: { code?: string, message?: string }) => {
    if (error.code && ['P0001', 'P0002', '22023'].includes(error.code)) {
      throw createError({ statusCode: 409, statusMessage: messages[error.message ?? ''] ?? 'Action refusée.' })
    }
    throw error
  }
  if (body.action === 'choose') {
    if (typeof body.ascendancy !== 'string' || !ascendancies.includes(body.ascendancy)) throw createError({ statusCode: 400 })
    const { rows: [{ state }] } = await db.query('SELECT collector.choose_ascendancy($1,$2,$3) AS state',
      [user.id, body.requestId, body.ascendancy]).catch(refused)
    return state
  }
  if (body.action === 'shield') {
    const { rows: [{ state }] } = await db.query('SELECT collector.karui_buy_shield($1,$2) AS state', [user.id, body.requestId]).catch(refused)
    return state
  }
  if (body.action === 'redeem') {
    if (typeof body.reprieveId !== 'string' || !uuidPattern.test(body.reprieveId)) throw createError({ statusCode: 400 })
    const { rows: [row] } = await db.query(
      'SELECT outcome,result_uid,blocked_outcome,reprieve_id,no_balls_before,no_balls_after FROM collector.priest_redeem($1,$2,$3)',
      [user.id, body.requestId, body.reprieveId]).catch(refused)
    return { outcome: row.outcome, resultUid: row.result_uid, reprieveId: row.reprieve_id }
  }
  throw createError({ statusCode: 400 })
})
