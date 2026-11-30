export default defineEventHandler(async event => {
  const digest = getRouterParam(event, 'digest')
  if (!useRuntimeConfig(event).public.cardSets || !digest || !/^[0-9a-f]{64}$/.test(digest)) throw createError({ statusCode: 404 })
  const { rows } = await seasonDb().query<{ mime: string, bytes: Buffer }>('SELECT mime,bytes FROM collector.card_art WHERE digest=$1', [digest])
  if (!rows[0]) throw createError({ statusCode: 404 })
  setResponseHeader(event, 'Content-Type', rows[0].mime)
  setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
  if (useRuntimeConfig(event).public.prelaunch) {
    setResponseHeader(event, 'Cache-Control', 'private, max-age=86400')
  } else {
    setResponseHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  }
  return rows[0].bytes
})
