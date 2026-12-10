import { summonTestCrowd } from '~/server/utils/templeTestCrowd'
// Every move in a session: players place, change or withdraw their card; admins close, sacrifice or cancel.
export default defineEventHandler(async event => {
  requireTempleSeason(event)
  const id = getRouterParam(event, 'id') ?? ''
  if (!templeIdPattern.test(id)) throw createError({ statusCode: 404, statusMessage: wording('temple.errors.unknownSession') })
  requireSameOrigin(event)
  const body = await readBody<{ action?: unknown, uid?: unknown, foil?: unknown, requestId?: unknown, outcome?: unknown }>(event)
  const validCard = typeof body?.uid === 'number' && Number.isSafeInteger(body.uid) && body.uid > 0 && typeof body.foil === 'boolean'
  const db = seasonDb()
  switch (body?.action) {
    case 'place':
    case 'withdraw': {
      const { user } = await requireUserSession(event)
      if (!user?.id) throw createError({ statusCode: 401, statusMessage: wording('common.errors.request.session') })
      if (body.action === 'place' && !validCard) throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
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
      if (!validCard || typeof body.requestId !== 'string' || !uuidPattern.test(body.requestId)) throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
      // In development the streamer may impose the outcome, as in the test mode of the solo Altar.
      // Such a sacrifice is a rehearsal: everything is computed, the verdict is sent back for the
      // animations, then the transaction is rolled back. Nothing is spent or changed; the doors
      // stay closed, and the same room can be tried again after a reload, as often as needed.
      const forced = import.meta.dev && typeof body.outcome === 'string' && /^[a-z_]{4,12}$/.test(body.outcome) ? body.outcome : ''
      // The build of the end-to-end tests: a test account may impose the outcome of a real sacrifice
      // (header x-test-outcome), recorded like any other (docs/TESTS.md).
      const imposed = import.meta.e2e && /^9000001\d\d$/.test(actor) ? String(getHeader(event, 'x-test-outcome') ?? '').slice(0, 40) : ''
      const client = await db.connect()
      try {
        await client.query('BEGIN')
        await client.query("SELECT set_config('collector.test_outcome', $1, true)", [forced || imposed])
        const { rows: [{ result }] } = await client.query('SELECT collector.temple_sacrifice($1,$2,$3,$4,$5) AS result',
          [actor, id, body.requestId, body.uid, body.foil])
        if (forced) {
          const temple = await readTemple(id, client)
          await client.query('ROLLBACK')
          return { ...result, rehearsal: true, temple }
        }
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {})
        return templeError(error)
      } finally {
        client.release()
      }
    }
    case 'crowd': {
      // Development only: ten test players join, one by one.
      if (!import.meta.dev) throw createError({ statusCode: 404 })
      await requireSeasonAdmin(event)
      return { started: summonTestCrowd(id) }
    }
    default:
      throw createError({ statusCode: 400, statusMessage: wording('common.errors.request.invalid') })
  }
})
