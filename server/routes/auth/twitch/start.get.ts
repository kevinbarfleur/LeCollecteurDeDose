import { randomBytes } from 'node:crypto'
import { desktopBrowserState } from '~/server/utils/desktopAuth'
import { desktopAuthPage } from '~/server/utils/desktopAuthPage'
import { seasonTwitch, twitchCookie, twitchIssuer } from '~/server/utils/seasonTwitch'

export default defineEventHandler(async (event) => {
  const { clientId, callback } = seasonTwitch(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
  if (getRequestURL(event).origin !== callback.origin) {
    return sendRedirect(event, new URL('/auth/twitch/start', callback).href, 302)
  }

  const state = randomBytes(24).toString('base64url')
  const nonce = randomBytes(24).toString('base64url')
  let stateCookie = `${state}.${nonce}`
  if (getQuery(event).desktop === '1') {
    const desktop = await desktopBrowserState(event, callback)
    if (!desktop) {
      setResponseStatus(event, 400)
      return desktopAuthPage(event, 'Connexion expirée',
        '<p>Relance la connexion depuis l’application pour ouvrir une nouvelle session.</p>')
    }
    stateCookie += '.' + desktop
  }
  setCookie(event, twitchCookie(callback), stateCookie, {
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
