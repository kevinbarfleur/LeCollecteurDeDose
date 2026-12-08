import { readdirSync, readFileSync } from 'node:fs'
import { format, lookup } from '../../../i18n/format.js'

// The texts of the site, read from the dictionary (i18n/locales/fr/*.json), so that a test finds a
// button by the text people see without repeating it: a wording changed in the dictionary changes
// in the tests too.

const folder = new URL('../../../i18n/locales/fr/', import.meta.url)
const dictionary: Record<string, unknown> = {}
for (const file of readdirSync(folder).filter(name => name.endsWith('.json'))) {
  Object.assign(dictionary, JSON.parse(readFileSync(new URL(file, folder), 'utf8')))
}

export function message(key: string) {
  const text = lookup(dictionary, key)
  if (text === undefined) throw Error(`Texte introuvable dans le dictionnaire : ${key}`)
  return text
}

/** The text people see for `key`, with its values. */
export const w = (key: string, values: Record<string, string | number> = {}) => format(message(key), values)

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A pattern for `key` whatever its values: `Il te reste {count} orbes` matches any count. */
export function wPattern(key: string) {
  const forms = message(key).split(/\s*\|\s*/)
  return new RegExp(forms.map(form => form.split(/\{\s*(?:'[^']*'|\w+)\s*\}/).map(escape).join('.+?')).join('|'))
}
