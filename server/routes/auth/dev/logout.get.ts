export default defineEventHandler(async event => {
  if (!import.meta.dev) throw createError({ statusCode: 404 })
  await clearUserSession(event)
  return sendRedirect(event, '/auth/dev')
})
