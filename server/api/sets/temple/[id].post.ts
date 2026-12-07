import { summonTestCrowd } from '~/server/utils/templeTestCrowd'
// Every move in a session: players place, change or withdraw their card; admins close, sacrifice or cancel.
export default defineEventHandler(async event => {
  requireTempleSeason(event)
  const id = getRouterParam(event, 'id') ?? ''
  if (!templeIdPattern.test(id)) throw createError({ statusCode: 404 })
  requireSameOrigin(event)
  const body = await readBody<{ action?: unknown, uid?: unknown, foil?: unknown, requestId?: unknown }>(event)
  const validCard = typeof body?.uid === 'number' && Number.isSafeInteger(body.uid) && body.uid > 0 && typeof body.foil === 'boolean'
  const db = seasonDb()
  switch (body?.action) {
    case 'place':
    case 'withdraw': {
      const { user } = await requireUserSession(event)
      if (!user?.id) throw createError({ statusCode: 401 })
      if (body.action === 'place' && !validCard) throw createError({ statusCode: 400 })
      await db.query('SELECT collector.temple_place($1,$2,$3,$4)',
        body.action === 'place' ? [user.id, id, body.uid, body.foil] : [user.id, id, null, null]).catch(templeError)
      return { ok: true }
    }
    case 'close':
    case 'cancel': {
      const actor = await requireSeasonAdmin(event)
      await db.query(`SELECT collector.temple_${body.action}($1,$2)`, [actor, id]).catch(templeError)
      return { ok: true }
    }
    case 'sacrifice': {
      const actor = await requireSeasonAdmin(event)
      if (!validCard || typeof body.requestId !== 'string' || !uuidPattern.test(body.requestId)) throw createError({ statusCode: 400 })
      const { rows: [{ result }] } = await db.query('SELECT collector.temple_sacrifice($1,$2,$3,$4,$5) AS result',
        [actor, id, body.requestId, body.uid, body.foil]).catch(templeError)
      return result
    }
    case 'crowd': {
      // Development only: ten test players join, one by one.
      if (!import.meta.dev) throw createError({ statusCode: 404 })
      await requireSeasonAdmin(event)
      return { started: summonTestCrowd(id) }
    }
    default:
      throw createError({ statusCode: 400 })
  }
})
