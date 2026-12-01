import type { SeasonAdminBotSignal } from '~/types/seasonAdmin'

export default defineEventHandler(async (event) => {
  await requireSeasonAdmin(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { rows } = await seasonDb().query<{ bot: SeasonAdminBotSignal | null }>(
    "SELECT collector.admin_summary()->'bot' AS bot",
  )
  return { bot: rows[0]?.bot ?? null }
})
