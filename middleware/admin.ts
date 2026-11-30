export default defineNuxtRouteMiddleware(async () => {
  const { loggedIn, user } = useUserSession()
  if (!loggedIn.value || !user.value?.id) return navigateTo('/')

  if (useRuntimeConfig().public.cardSets) {
    const access = await useRequestFetch()('/api/sets/admin/access').catch(() => null)
    if (!access?.allowed) return abortNavigation(createError({ statusCode: 403, statusMessage: 'Administration réservée' }))
    return
  }

  const { checkIsAdmin } = useDataSource()
  if (!await checkIsAdmin(user.value.id)) return navigateTo('/')
})
