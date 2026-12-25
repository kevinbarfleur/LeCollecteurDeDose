import type { GiftChoice } from '~/utils/eventCards'

// The player's choice, once: the answer is the choice recorded, the first one when there was one already.
export default defineEventHandler(async (event): Promise<{ choice: GiftChoice }> => {
  const playerId = await giftPlayer(event)
  if (getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403, statusMessage: wording('common.errors.request.session') })
  const body = await readBody<{ gift?: unknown, choice?: unknown }>(event)
  if (typeof body?.gift !== 'string' || (body.choice !== 'keep' && body.choice !== 'vaal')) throw createError({ statusCode: 400 })
  try {
    const { rows: [row] } = await seasonDb().query<{ choice: GiftChoice }>('SELECT collector.claim_event_gift($1,$2,$3) AS choice', [body.gift, playerId, body.choice])
    return { choice: row!.choice }
  } catch (error) {
    if ((error as { code?: string }).code === '22023') throw createError({ statusCode: 410 })
    throw error
  }
})
