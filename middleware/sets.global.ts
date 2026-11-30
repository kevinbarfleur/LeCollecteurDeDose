import { REGISTRY_DEFAULT_SET, registryEditions } from '~/utils/registryEditions'

export default defineNuxtRouteMiddleware(to => {
  const { cardSets, setsTwitchLogin } = useRuntimeConfig().public
  if (!cardSets || to.path.startsWith('/auth/')) return
  if (to.path === '/catalogue') {
    if (registryEditions.some(edition => edition.disabled && edition.value === to.query.set)) {
      return navigateTo({
        path: to.path,
        query: { ...to.query, set: REGISTRY_DEFAULT_SET },
        hash: to.hash,
      }, { replace: true })
    }
    return
  }
  if (!setsTwitchLogin && ['/atelier-detail', '/charte'].includes(to.path)) return
  return navigateTo('/catalogue', { replace: true })
})
