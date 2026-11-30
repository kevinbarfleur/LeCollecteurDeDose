import { isSeasonAdmin } from '~/server/utils/seasonAdmin'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin) return { allowed: false }
  const { user } = await getUserSession(event)
  return { allowed: await isSeasonAdmin(event, user?.id) }
})
