import { isSeasonAltarAdmin } from '~/server/utils/seasonAltarAdmin'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin) return { canForce: false }
  const { user } = await getUserSession(event)
  return { canForce: Boolean(user?.id && await isSeasonAltarAdmin(event, user.id)) }
})
