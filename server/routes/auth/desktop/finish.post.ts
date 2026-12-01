import { redeemDesktopTicket, requireDesktopOrigin } from '~/server/utils/desktopAuth'
import { recordSeasonTwitchAccount, seasonTwitch } from '~/server/utils/seasonTwitch'

export default defineEventHandler(async (event) => {
  const { callback } = seasonTwitch(event)
  requireDesktopOrigin(event, callback)
  setResponseHeaders(event, { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' })
  if (getHeader(event, 'origin') !== callback.origin ||
    getHeader(event, 'content-type')?.split(';')[0] !== 'application/json') {
    throw createError({ statusCode: 403, statusMessage: 'Invalid application callback origin' })
  }
  const length = getHeader(event, 'content-length')
  if (length && Number(length) > 5000) {
    throw createError({ statusCode: 413, statusMessage: 'Invalid application callback size' })
  }
  const body = await readBody<{ ticket?: unknown }>(event)
  const user = await redeemDesktopTicket(event, callback, body?.ticket)
  if (!user) throw createError({ statusCode: 401, statusMessage: 'Invalid application callback' })
  await recordSeasonTwitchAccount(user)
  return { ok: true }
})
