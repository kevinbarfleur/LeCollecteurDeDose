export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar || !(await seasonSettings()).activity_visible) return []
  // The home page shows the last 8; the Twitch tab of the panel of activity asks for more (50 at most)
  const limit = Math.min(50, Math.max(1, Number(getQuery(event).limit) || 8))
  const { rows } = await seasonDb().query<{ id: string; summary: string; applied_at: string }>(`
    SELECT id,summary,applied_at FROM collector.chat_events
    ORDER BY applied_at DESC,id DESC LIMIT $1`, [limit])
  return rows
})
