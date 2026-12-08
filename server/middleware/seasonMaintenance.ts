import { isSeasonAdmin } from '~/server/utils/seasonAdmin'

let cached: { until: number; maintenance: boolean } | undefined

export default defineEventHandler(async event => {
  if (!useRuntimeConfig(event).public.cardSets) return
  const path = getRequestURL(event).pathname
  const gameplay = path === '/api/sets/corrupt'
    || (/^\/api\/sets\/(?:temple|ascendancies|trades|gambler|explorer)(?:\/|$)/.test(path) && event.method === 'POST')
  const page = path === '/' || /^\/(?:catalogue|collection|altar|ladder|rituel|temple)(?:\/|$)/.test(path)
  if (!gameplay && !page) return
  if (!cached || cached.until < Date.now()) {
    const settings = await seasonSettings().catch(() => null)
    cached = { maintenance: settings?.maintenance ?? false, until: Date.now() + 5000 }
  }
  if (!cached.maintenance) return
  const { user } = await getUserSession(event)
  if (await isSeasonAdmin(event, user?.id)) return
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (gameplay) throw createError({ statusCode: 503, statusMessage: wording('maintenance.errors.gameplay') })
  return sendRedirect(event, '/maintenance', 302)
})
