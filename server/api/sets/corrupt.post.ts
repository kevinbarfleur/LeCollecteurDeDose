import { cardByUid } from '~/utils/staticCardCatalog'
import type { AnyVaalOutcome } from '~/types/vaalOutcome'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar) {
    throw createError({ statusCode: 403, statusMessage: 'Season altar is closed' })
  }
  const { user } = await requireUserSession(event)
  if (!user?.id || getHeader(event, 'origin') !== getRequestURL(event).origin) {
    throw createError({ statusCode: 403, statusMessage: 'Invalid altar session' })
  }
  const body = await readBody<{ uid?: unknown, foil?: unknown, requestId?: unknown }>(event)
  if (typeof body?.uid !== 'number' || !Number.isSafeInteger(body.uid) || !cardByUid.has(body.uid) ||
    typeof body.foil !== 'boolean' || typeof body.requestId !== 'string' ||
    !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.requestId)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid corruption request' })
  }

  const db = seasonDb()
  const result = await db.query<{ outcome: AnyVaalOutcome, result_uid: number | null }>(
    'SELECT outcome,result_uid FROM collector.corrupt_card($1,$2,$3,$4)',
    [user.id, body.requestId, body.uid, body.foil],
  ).catch((error: { code?: string }) => {
    if (error.code === 'P0001' || error.code === 'P0002') {
      throw createError({ statusCode: 409, statusMessage: 'Unavailable card or Vaal Orb' })
    }
    if (error.code === '22023') throw createError({ statusCode: 409, statusMessage: 'Conflicting corruption request' })
    throw error
  })
  const { outcome, result_uid } = result.rows[0]!
  const replacement = result_uid ? cardByUid.get(result_uid) : undefined
  const balance = await db.query<{ vaal_orbs: number }>('SELECT vaal_orbs FROM collector.players WHERE twitch_id=$1', [user.id])
  return {
    outcome,
    vaalOrbs: balance.rows[0]!.vaal_orbs,
    newCard: replacement && {
      uid: replacement.uid, id: replacement.id, name: replacement.name, tier: replacement.tier, game_data: replacement.gameData,
    },
  }
})
