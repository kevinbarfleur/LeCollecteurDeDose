// The Registre now lives in the Coffre (the « Cartes manquantes » switch), and « À propos » became
// the Guide: the old links, shared in chat or bookmarked, keep working.
export default defineNuxtRouteMiddleware(to => {
  if (to.path === '/catalogue') return navigateTo({ path: '/collection', hash: to.hash }, { redirectCode: 301, replace: true })
  if (to.path === '/about') return navigateTo({ path: '/guide', hash: to.hash }, { redirectCode: 301, replace: true })
})
