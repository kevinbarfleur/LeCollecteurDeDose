// vue-i18n: the messages themselves are in i18n/locales/fr/*.json (docs/TEXTES.md).
// This file imports nothing: @nuxtjs/i18n also bundles it for the server, where a relative import
// does not resolve.

/** The French plural, the same as `frenchPlural` in i18n/format.js (the server, the bot, the tests). */
function frenchPlural(count: number, forms: number) {
  const n = Math.abs(count)
  if (forms === 2) return n <= 1 ? 0 : 1
  if (forms >= 3) return n === 0 ? 0 : n === 1 ? 1 : 2
  return 0
}

export default defineI18nConfig(() => ({
  legacy: false,
  locale: 'fr',
  fallbackLocale: 'fr',
  pluralRules: { fr: frenchPlural },
  // A missing key shows itself on the page; the check (npm run wording) finds it before.
  missingWarn: import.meta.dev,
  fallbackWarn: false,
}))
