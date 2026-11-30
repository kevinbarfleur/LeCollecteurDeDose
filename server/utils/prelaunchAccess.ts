import type { H3Event } from 'h3'

const ownerTwitchId = '263566677'

export function prelaunchEnabled(event: H3Event) {
  const { cardSets, prelaunch } = useRuntimeConfig(event).public
  return Boolean(cardSets && prelaunch)
}

export async function hasPrelaunchAccess(event: H3Event) {
  if (!prelaunchEnabled(event)) return true
  if (!useRuntimeConfig(event).public.setsTwitchLogin) return false
  const session = await getUserSession(event).catch(() => null)
  return session?.user?.id === ownerTwitchId
}
