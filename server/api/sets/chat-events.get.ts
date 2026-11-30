export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar || !(await seasonSettings()).activity_visible) return []
  const { rows } = await seasonDb().query<{ id: string; summary: string; applied_at: string }>(`
    SELECT id,summary,applied_at FROM collector.chat_events
    ORDER BY applied_at DESC,id DESC LIMIT 8`)
  return rows
})
