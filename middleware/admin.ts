export default defineNuxtRouteMiddleware(async (to, from) => {
  const { cardSets, prelaunch } = useRuntimeConfig().public
  const { loggedIn, user } = useUserSession()
  const twitchId = user.value?.id
  const entrance = cardSets && prelaunch ? '/bientot' : '/'
  if (!loggedIn.value || !twitchId) return navigateTo(entrance)

  if (cardSets) {
    const { t } = useNuxtApp().$i18n
    const grant = useState<{ twitchId: string; checkedAt: number } | null>('season-admin-grant', () => null)
    const fetch = useRequestFetch()
    const check = () => fetch<{ allowed: boolean }>('/api/sets/admin/access', { retry: 0 }).catch(error =>
      error?.statusCode === 401 || error?.statusCode === 403 ? { allowed: false } : null,
    )

    if (import.meta.client && grant.value?.twitchId === twitchId) {
      const { isHydrating, payload } = useNuxtApp()
      if (isHydrating && payload.serverRendered) return
      if (to.path === '/admin' && from.path === to.path) {
        const checkedAt = Date.now()
        if (checkedAt - grant.value.checkedAt >= 30_000) {
          grant.value = { twitchId, checkedAt }
          const router = useRouter()
          // Each API remains authorized on the server. A slow recheck cannot hold up tab changes.
          void check().then(access => {
            if (access?.allowed !== false || grant.value?.checkedAt !== checkedAt || user.value?.id !== twitchId) return
            grant.value = null
            if (router.currentRoute.value.path === '/admin') void router.replace(entrance)
          })
        }
        return
      }
    }

    const access = await check()
    if (!access?.allowed) {
      grant.value = null
      if (prelaunch) return navigateTo('/bientot', { replace: true })
      return abortNavigation(createError({ statusCode: 403, statusMessage: t('seasonAdmin.errors.forbidden') }))
    }
    grant.value = { twitchId, checkedAt: Date.now() }
    return
  }

  const { checkIsAdmin } = useDataSource()
  if (!await checkIsAdmin(twitchId)) return navigateTo('/')
})
