export default defineNuxtRouteMiddleware(to => {
  const { cardSets, setsTwitchLogin } = useRuntimeConfig().public
  if (!cardSets || to.path === '/catalogue' || to.path.startsWith('/auth/')) return
  if (!setsTwitchLogin && ['/atelier-detail', '/charte'].includes(to.path)) return
  return navigateTo('/catalogue', { replace: true })
})
