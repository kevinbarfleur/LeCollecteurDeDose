import { dictionary } from '../../i18n/dictionary'
import { format, lookup, type WordingValues } from '../../i18n/format.js'

// The texts the server sends to people (messages of refusal, mostly), from the same dictionary as
// the pages (i18n/locales/fr/*.json, docs/TEXTES.md), with the same syntax.

export type { WordingValues }

/** The text of `key`, with its values. An unknown key gives the key itself, as on the pages. */
export function wording(key: string, values?: WordingValues) {
  const message = lookup(dictionary, key)
  if (message === undefined) {
    if (import.meta.dev) console.warn(`[wording] clé introuvable : ${key}`)
    return key
  }
  return format(message, values)
}

/** The text of `key` if the dictionary has it; for codes from the database that may be unknown. */
export function wordingOrNull(key: string, values?: WordingValues) {
  const message = lookup(dictionary, key)
  return message === undefined ? null : format(message, values)
}
