import { acceptDesktopBrowser, requireDesktopOrigin } from '~/server/utils/desktopAuth'
import { desktopAuthPage } from '~/server/utils/desktopAuthPage'
import { seasonTwitch } from '~/server/utils/seasonTwitch'

export default defineEventHandler(async (event) => {
  const { callback } = seasonTwitch(event)
  requireDesktopOrigin(event, callback)
  setResponseHeaders(event, { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' })
  if (!await acceptDesktopBrowser(event, callback, getQuery(event).flow)) {
    setResponseStatus(event, 400)
    return desktopAuthPage(event, 'Connexion expirée',
      '<p>Relance la connexion depuis l’application pour ouvrir une nouvelle session.</p>')
  }
  return sendRedirect(event, '/auth/twitch/start?desktop=1', 302)
})
