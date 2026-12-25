// Where an event stands, for its page (pages/event/[slug].vue), and whether its gift waits for the player
// signed in. Not launched yet, it does not exist but for its testers, before and after their choice.
export default defineEventHandler(async (event): Promise<{ state: 'soon' | 'open' | 'over', waiting: boolean }> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar || !process.env.DATABASE_URL) throw createError({ statusCode: 404 })
  const gift = getRouterParam(event, 'gift')
  const playerId = (await getUserSession(event)).user?.id
  const { rows: [row] } = await seasonDb().query<{ state: 'soon' | 'open' | 'over' | null, waiting: boolean, chosen: boolean }>(
    `SELECT collector.event_gift_state($1) AS state, coalesce(collector.event_gift_waiting($2)=$1, false) AS waiting,
       EXISTS (SELECT 1 FROM collector.event_gift_claims WHERE gift_id=$1 AND player_id=$2) AS chosen`, [gift, playerId ? String(playerId) : null])
  if (!row?.state || (row.state === 'soon' && !row.waiting && !row.chosen)) throw createError({ statusCode: 404 })
  return { state: row.state, waiting: row.waiting }
})
