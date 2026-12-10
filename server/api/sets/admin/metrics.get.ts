import type { SeasonAdminMetrics } from '~/types/seasonAdmin'

export default defineEventHandler(async (event) => {
  await requireSeasonAdmin(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { rows } = await seasonDb().query<{ metrics: SeasonAdminMetrics }>(
    "SELECT collector.admin_overview() || jsonb_build_object('season', collector.admin_season_pulse()) AS metrics",
  )
  return rows[0].metrics
})
