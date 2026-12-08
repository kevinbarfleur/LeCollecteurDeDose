import type { H3Event } from 'h3'

export const seasonOwnerTwitchId = '263566677'
export const seasonTwitchIdPattern = /^[0-9]{1,25}$/

export function protectedSeasonAdmins() {
  const configured = (process.env.SEASON_ADMIN_TWITCH_IDS ?? '').split(/[\s,]+/)
  return [...new Set([seasonOwnerTwitchId, ...configured.filter(id => seasonTwitchIdPattern.test(id))])]
}

export async function isSeasonAdmin(event: H3Event, twitchId: string | undefined) {
  if (!twitchId || !seasonTwitchIdPattern.test(twitchId)) return false
  if (protectedSeasonAdmins().includes(twitchId)) return true
  const context = event.context as { seasonAdminAccess?: { twitchId: string; allowed: Promise<boolean> } }
  if (context.seasonAdminAccess?.twitchId !== twitchId) {
    const allowed = Promise.resolve().then(() => seasonDb().query(
      'SELECT 1 FROM collector.season_admin_accounts WHERE twitch_id=$1 AND granted_at IS NOT NULL',
      [twitchId],
    )).then(result => result.rowCount === 1).catch(() => false)
    context.seasonAdminAccess = { twitchId, allowed }
  }
  return context.seasonAdminAccess.allowed
}

export async function requireSeasonAdmin(event: H3Event) {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const config = useRuntimeConfig(event).public
  if (!config.cardSets || !config.setsTwitchLogin) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id || !await isSeasonAdmin(event, user.id)) throw createError({ statusCode: 403, statusMessage: wording('seasonAdmin.errors.forbidden') })
  return user.id
}
