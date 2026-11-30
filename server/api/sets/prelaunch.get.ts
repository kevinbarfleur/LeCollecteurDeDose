import { hasPrelaunchAccess } from '~/server/utils/prelaunchAccess'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return { allowed: await hasPrelaunchAccess(event) }
})
