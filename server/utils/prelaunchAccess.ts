import type { H3Event } from 'h3'

import { isSeasonAdmin, seasonTwitchIdPattern } from '~/server/utils/seasonAdmin'

export function prelaunchEnabled(event: H3Event) {
  const { cardSets, prelaunch } = useRuntimeConfig(event).public
  return Boolean(cardSets && prelaunch)
}

// A beta tester (collector.prelaunch_testers, migration 027) enters before the opening as a player.
async function isPrelaunchTester(twitchId: string) {
  if (!seasonTwitchIdPattern.test(twitchId)) return false
  return seasonDb().query('SELECT 1 FROM collector.prelaunch_testers WHERE twitch_id=$1', [twitchId])
    .then(result => result.rowCount === 1)
    .catch(() => false)
}

export async function hasPrelaunchAccess(event: H3Event) {
  if (!prelaunchEnabled(event)) return true
  if (!useRuntimeConfig(event).public.setsTwitchLogin) return false
  const session = await getUserSession(event).catch(() => null)
  const twitchId = session?.user?.id
  if (!twitchId) return false
  return await isSeasonAdmin(event, twitchId) || await isPrelaunchTester(twitchId)
}
