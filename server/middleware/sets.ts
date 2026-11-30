export default defineEventHandler(event => {
  // This development environment owns only the new game. Legacy mutations belong to the legacy deployment.
  const { cardSets, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets) return
  const path = getRequestURL(event).pathname
  if (!setsTwitchLogin && path === '/api/_auth/session' && event.method === 'GET') {
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    return {}
  }
  if (path.startsWith('/api/') && !path.startsWith('/api/sets/') && !path.startsWith('/api/_auth/')) {
    throw createError({ statusCode: 503, statusMessage: 'Legacy service disabled in card-set environment' })
  }
})
