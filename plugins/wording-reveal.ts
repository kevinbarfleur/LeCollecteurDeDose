// Development (and the build of the end-to-end tests) only: shows each text's key in place of the text, to find which entry of the
// dictionary (i18n/locales/fr/*.json) a wording comes from.
//   ?textes=cles     turns it on (kept in a cookie, across pages)
//   ?textes=normal   turns it off
//   Alt + Maj + K    toggles it from any page
export default defineNuxtPlugin({
  name: 'wording-reveal',
  dependsOn: ['i18n:plugin'],
  setup(nuxtApp) {
    if (!import.meta.dev && !import.meta.e2e) return
    const mode = useCookie<string | null>('textes', { sameSite: 'lax', path: '/' })
    const asked = useRequestURL().searchParams.get('textes')
    if (asked === 'cles' || asked === 'normal') mode.value = asked === 'cles' ? 'cles' : null
    if (mode.value === 'cles') {
      // The instance is created for each request: the mode never reaches another visitor's page.
      const i18n = nuxtApp.$i18n as { setPostTranslationHandler: (handler: (text: unknown, key: string) => unknown) => void }
      // <i18n-t> translates into a list of nodes, t() into a string: answer in the same shape.
      i18n.setPostTranslationHandler((text, key) => Array.isArray(text) ? [`⟦${key}⟧`] : `⟦${key}⟧`)
    }
    if (import.meta.client) {
      window.addEventListener('keydown', event => {
        if (!event.altKey || !event.shiftKey || event.code !== 'KeyK') return
        mode.value = mode.value === 'cles' ? null : 'cles'
        // The cookie is written once the page has its value: reload after it.
        setTimeout(() => location.reload(), 50)
      })
    }
  },
})
