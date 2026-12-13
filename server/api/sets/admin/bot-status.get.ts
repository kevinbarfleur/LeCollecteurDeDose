import type { SeasonAdminBotHolder, SeasonAdminBotSignal } from '~/types/seasonAdmin'

// The bot's state for the admin's pages: what it last reported (every 30 seconds), and where it runs, from
// its lease (db/neon/035, a sign of life every 10 seconds), its silence measured by the database's clock.
const HOLDER = `SELECT host, version, acquired_at,
  round(extract(epoch FROM statement_timestamp() - heartbeat_at))::integer AS silent_s
  FROM collector.bot_lease ORDER BY heartbeat_at DESC LIMIT 1`

export default defineEventHandler(async (event) => {
  await requireSeasonAdmin(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const db = seasonDb()
  const [summary, lease] = await Promise.all([
    db.query<{ bot: SeasonAdminBotSignal | null }>("SELECT collector.admin_summary()->'bot' AS bot"),
    // A database before migration 035 has no lease: the report alone
    db.query<SeasonAdminBotHolder>(HOLDER).catch((error: { code?: string }) => {
      if (error.code === '42P01') return { rows: [] as SeasonAdminBotHolder[] }
      throw error
    }),
  ])
  const holder = lease.rows[0]
  return {
    bot: summary.rows[0]?.bot ?? null,
    holder: holder ? { ...holder, acquired_at: new Date(holder.acquired_at).toISOString() } : null,
  }
})
