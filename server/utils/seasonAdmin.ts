import type { H3Event } from 'h3'
import { isSiteOwner } from '~/server/utils/prelaunchAccess'

export function isSeasonAdmin(twitchId: string | undefined) {
  return Boolean(twitchId && /^\d+$/.test(twitchId) && (
    isSiteOwner(twitchId) || (process.env.SEASON_ADMIN_TWITCH_IDS ?? '').split(/[\s,]+/).includes(twitchId)
  ))
}

export async function requireSeasonAdmin(event: H3Event) {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const config = useRuntimeConfig(event).public
  if (!config.cardSets || !config.setsTwitchLogin) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id || !isSeasonAdmin(user.id)) throw createError({ statusCode: 403, statusMessage: 'Administration réservée' })
  return user.id
}
