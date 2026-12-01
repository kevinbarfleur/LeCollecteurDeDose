import { clearDesktopProof, requireDesktopOrigin } from '~/server/utils/desktopAuth'
import { seasonTwitch } from '~/server/utils/seasonTwitch'

export default defineEventHandler(event => {
  const { callback } = seasonTwitch(event)
  requireDesktopOrigin(event, callback)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (getHeader(event, 'origin') !== callback.origin) {
    throw createError({ statusCode: 403, statusMessage: 'Invalid application callback origin' })
  }
  clearDesktopProof(event, callback)
  return sendNoContent(event)
})
