// The bot's own answers in the chat, from the dictionary of the site (i18n/locales/fr/bot.json,
// docs/TEXTES.md). The lines the admin edits (Temple, ascendancies, events) live in the database.
// Imported as a module so that the desktop bot (desktop/scripts/prepare.mjs, esbuild) carries it.
import bot from '../i18n/locales/fr/bot.json' with { type: 'json' }
import { format, lookup } from '../i18n/format.js'

/** The text of `key` (`bot.vaals.claimed`) with its values. */
export function wording(key, values) {
  const message = lookup(bot, key)
  if (message === undefined) throw Error(`Missing wording: ${key}`)
  return format(message, values)
}
