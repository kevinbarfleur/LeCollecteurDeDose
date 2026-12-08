import { issueDesktopTicket } from '~/server/utils/desktopAuth'
import { recordSeasonTwitchAccount, seasonTwitch, twitchCookie, verifyTwitchIdentity } from '~/server/utils/seasonTwitch'

export default defineEventHandler(async (event) => {
  const { clientId, callback } = seasonTwitch(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  if (getHeader(event, 'origin') !== callback.origin ||
    !getHeader(event, 'content-type')?.startsWith('application/json')) {
    throw createError({ statusCode: 403, statusMessage: wording('auth.errors.invalidTwitchOrigin') })
  }
  const cookie = twitchCookie(callback)
  const [expectedState, nonce, desktop] = getCookie(event, cookie)?.split('.') ?? []
  const body = await readBody<{ state?: unknown; token?: unknown }>(event)
  if (!expectedState || !nonce || body?.state !== expectedState ||
    typeof body.token !== 'string' || body.token.length > 8192) {
    throw createError({ statusCode: 401, statusMessage: wording('auth.errors.invalidTwitchCallback') })
  }
  deleteCookie(event, cookie, { path: '/', secure: callback.protocol === 'https:' })

  const user = await verifyTwitchIdentity(body.token, clientId, nonce).catch(() => {
    throw createError({ statusCode: 401, statusMessage: wording('auth.errors.invalidTwitchIdentity') })
  })
  if (desktop) {
    const application = await issueDesktopTicket(event, callback, desktop, user)
    if (!application) throw createError({ statusCode: 403, statusMessage: wording('auth.errors.desktopUnavailable') })
    return { ok: true, application }
  }
  await replaceUserSession(event, { user, loggedInAt: Date.now() })
  await recordSeasonTwitchAccount(user)
  return { ok: true }
})
