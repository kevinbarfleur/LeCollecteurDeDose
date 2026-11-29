export default defineEventHandler(event => {
  // This development environment owns only the new game. Legacy mutations belong to the legacy deployment.
  if (!useRuntimeConfig(event).public.cardSets) return
  const path = getRequestURL(event).pathname
  if (path.startsWith('/api/') && !path.startsWith('/api/sets/') && !path.startsWith('/api/_auth/')) {
    throw createError({ statusCode: 503, statusMessage: 'Legacy service disabled in card-set environment' })
  }
})
