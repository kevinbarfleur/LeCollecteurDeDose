import { hasPrelaunchAccess, prelaunchEnabled } from '~/server/utils/prelaunchAccess'

const publicRoutes = new Set([
  '/bientot',
  '/auth/twitch/start',
  '/auth/twitch',
  '/auth/desktop/start',
  '/auth/desktop/browser',
  '/auth/desktop/finish',
  '/api/_auth/session',
  '/api/sets/prelaunch',
  '/favicon.ico',
  '/images/logo.png',
])

export default defineEventHandler(async event => {
  const url = getRequestURL(event)
  const path = url.pathname

  if (!prelaunchEnabled(event)) {
    if (path === '/bientot') {
      setResponseHeader(event, 'Cache-Control', 'private, no-store')
      return sendRedirect(event, '/', 302)
    }
    return
  }

  if (path.startsWith('/_nuxt/')) return
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (publicRoutes.has(path) || await hasPrelaunchAccess(event)) return

  if (path.startsWith('/api/') || !['GET', 'HEAD'].includes(event.method)) {
    throw createError({ statusCode: 403, statusMessage: wording('prelaunch.errors.closed') })
  }
  const destination = url.searchParams.get('error') === 'auth_failed' ? '/bientot?error=auth_failed' : '/bientot'
  return sendRedirect(event, destination, 302)
})
