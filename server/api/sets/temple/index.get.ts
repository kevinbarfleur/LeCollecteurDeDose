// The Temple sessions, most recent first, and whether the viewer may open one.
export default defineEventHandler(async event => {
  requireTempleSeason(event)
  const { user } = await getUserSession(event)
  const [{ rows: [{ sessions }] }, canHost] = await Promise.all([
    seasonDb().query<{ sessions: Array<{ id: string, status: string, openedAt: string, resolvedAt: string | null, hostOutcome: string | null, hostLogin: string | null, entries: number }> }>(
      'SELECT collector.temple_list(100) AS sessions'),
    isSeasonAdmin(event, user?.id),
  ])
  return { sessions, canHost, live: sessions.find(session => session.status === 'open' || session.status === 'closed') ?? null }
})
