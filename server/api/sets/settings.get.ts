export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets) throw createError({ statusCode: 404 })
  const settings = await seasonSettings()
  return { altarOpen: setsLiveAltar && settings.altar_open, activityVisible: settings.activity_visible, maintenance: settings.maintenance }
})
