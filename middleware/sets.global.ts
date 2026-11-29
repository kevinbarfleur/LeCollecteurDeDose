export default defineNuxtRouteMiddleware(to => {
  if (useRuntimeConfig().public.cardSets && to.path !== '/catalogue' && !to.path.startsWith('/auth/')) {
    return navigateTo('/catalogue', { replace: true })
  }
})
