import { REGISTRY_DEFAULT_SET, registryEditions } from '~/utils/registryEditions'

export default defineNuxtRouteMiddleware(to => {
  const { cardSets, setsTwitchLogin } = useRuntimeConfig().public
  if (!cardSets) return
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
  const section = to.path.split('/')[1]
  if (section === 'admin' && to.path !== '/admin') return navigateTo({
    path: '/admin', query: { tab: 'system' },
  }, { replace: true })
  if (section === 'replay' ||
      (setsTwitchLogin && ['atelier-detail', 'charte'].includes(section))) {
    // The words people read come from error.vue, by status code.
    return abortNavigation(createError({ statusCode: 404, statusMessage: 'Page not found' })) // wording-ignore
  }
})
