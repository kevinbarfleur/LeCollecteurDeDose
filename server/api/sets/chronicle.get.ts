import type { ActivityLog } from '~/types/database'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar || !(await seasonSettings()).activity_visible) return []
  // wording-ignore: SQL
  const { rows } = await seasonDb().query<ActivityLog>(`${seasonChronicleQuery}
    JOIN collector.season season ON season.active_set=h.set_id AND season.singleton
    ORDER BY h.created_at DESC, h.replay_id DESC LIMIT 12`)
  return rows
})
