import { seasonTwitch, twitchCookie, verifyTwitchIdentity } from '~/server/utils/seasonTwitch'

export default defineEventHandler(async (event) => {
  const { clientId, callback } = seasonTwitch(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  if (getHeader(event, 'origin') !== callback.origin ||
    !getHeader(event, 'content-type')?.startsWith('application/json')) {
    throw createError({ statusCode: 403, statusMessage: 'Invalid Twitch callback origin' })
  }
  const cookie = twitchCookie(callback)
  const [expectedState, nonce] = getCookie(event, cookie)?.split('.') ?? []
  const body = await readBody<{ state?: unknown; token?: unknown }>(event)
  if (!expectedState || !nonce || body?.state !== expectedState ||
    typeof body.token !== 'string' || body.token.length > 8192) {
    throw createError({ statusCode: 401, statusMessage: 'Invalid Twitch callback' })
  }
  deleteCookie(event, cookie, { path: '/', secure: callback.protocol === 'https:' })

  const user = await verifyTwitchIdentity(body.token, clientId, nonce).catch(() => {
    throw createError({ statusCode: 401, statusMessage: 'Invalid Twitch identity' })
  })
  await replaceUserSession(event, { user, loggedInAt: Date.now() })
  await seasonDb().query('SELECT collector.record_season_twitch_account($1,$2)', [user.id, user.login])
    .catch(error => console.warn('Twitch account directory unavailable:', error.code ?? error.name))
  return { ok: true }
})
