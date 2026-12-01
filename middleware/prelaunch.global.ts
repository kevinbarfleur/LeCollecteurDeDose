export default defineNuxtRouteMiddleware(async to => {
  const { cardSets, prelaunch } = useRuntimeConfig().public
  if ((!cardSets || !prelaunch) && to.path === '/bientot') {
    return navigateTo('/', { replace: true })
  }
  if (import.meta.server || !cardSets || !prelaunch || to.path === '/bientot') return
  // The admin route already applies the same prelaunch policy in its own middleware.
  if (to.path === '/admin') return

  const permission = await $fetch<{ allowed: boolean }>('/api/sets/prelaunch')
    .catch(() => ({ allowed: false }))
  if (!permission.allowed) {
    return navigateTo('/bientot', { replace: true })
  }
})
