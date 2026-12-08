import { isSeasonAltarAdmin } from '~/server/utils/seasonAltarAdmin'
import { FOIL_VAAL_OUTCOMES, VAAL_OUTCOMES, type AnyVaalOutcome } from '~/types/vaalOutcome'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin) throw createError({ statusCode: 403, statusMessage: wording('altar.errors.adminOnly') })
  const { user } = await requireUserSession(event)
  if (!user?.id || !await isSeasonAltarAdmin(event, user.id)) {
    throw createError({ statusCode: 403, statusMessage: wording('altar.errors.adminOnly') })
  }

  const body = await readBody<{ outcome?: unknown; foil?: unknown }>(event)
  if (typeof body?.foil !== 'boolean' || typeof body.outcome !== 'string' ||
    !Object.hasOwn(body.foil ? FOIL_VAAL_OUTCOMES : VAAL_OUTCOMES, body.outcome)) {
    throw createError({ statusCode: 400, statusMessage: wording('altar.errors.invalidOutcome') })
  }
  return { outcome: body.outcome as AnyVaalOutcome }
})
