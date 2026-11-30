import { randomBytes } from 'node:crypto'
import { seasonTwitch, twitchCookie, twitchIssuer } from '~/server/utils/seasonTwitch'

export default defineEventHandler((event) => {
  const { clientId, callback } = seasonTwitch(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
  if (getRequestURL(event).origin !== callback.origin) {
    return sendRedirect(event, new URL('/auth/twitch/start', callback).href, 302)
  }

  const state = randomBytes(24).toString('base64url')
  const nonce = randomBytes(24).toString('base64url')
  setCookie(event, twitchCookie(callback), `${state}.${nonce}`, {
    httpOnly: true,
    secure: callback.protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: 600,
  })

  const authorize = new URL(`${twitchIssuer}/authorize`)
  authorize.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback.href,
    response_type: 'id_token',
    scope: 'openid',
    state,
    nonce,
    claims: JSON.stringify({ id_token: { preferred_username: null, picture: null } }),
  }).toString()
  return sendRedirect(event, authorize.href, 302)
})
