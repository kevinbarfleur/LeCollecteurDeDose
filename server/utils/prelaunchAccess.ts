import type { H3Event } from 'h3'

import { isSeasonAdmin } from '~/server/utils/seasonAdmin'

export function prelaunchEnabled(event: H3Event) {
  const { cardSets, prelaunch } = useRuntimeConfig(event).public
  return Boolean(cardSets && prelaunch)
}

export async function hasPrelaunchAccess(event: H3Event) {
  if (!prelaunchEnabled(event)) return true
  if (!useRuntimeConfig(event).public.setsTwitchLogin) return false
  const session = await getUserSession(event).catch(() => null)
  return isSeasonAdmin(event, session?.user?.id)
}
