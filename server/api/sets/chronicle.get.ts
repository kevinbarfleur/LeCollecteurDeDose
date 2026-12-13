import type { ActivityLog } from '~/types/database'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar || !(await seasonSettings()).activity_visible) return []
  // The home page and the Altar show the last 12; the panel of activity asks for more (50 at most)
  const limit = Math.min(50, Math.max(1, Number(getQuery(event).limit) || 12))
  // wording-ignore: SQL
  const { rows } = await seasonDb().query<ActivityLog>(`${seasonChronicleQuery}
    JOIN collector.season season ON season.active_set=h.set_id AND season.singleton
    ORDER BY h.created_at DESC, h.replay_id DESC LIMIT $1`, [limit])
  return rows
})
