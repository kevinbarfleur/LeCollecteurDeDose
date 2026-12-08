// The reading of the dictionary outside the pages: the server (server/utils/wording.ts), the Twitch
// bot (twitch-bot/wording.mjs) and the end-to-end tests. The same syntax as vue-i18n on the pages:
// `{name}` for a value, `{'@'}` for a literal character, forms separated by `|` chosen by `count`.
// Plain JavaScript, so that the bot runs it as is (docs/TEXTES.md).

/**
 * The French plural. Two forms are singular | plural (0 and 1 are singular in French); three forms
 * are none | one | several. The pages use it too (i18n/i18n.config.ts).
 */
export function frenchPlural(count, forms) {
  const n = Math.abs(count)
  if (forms === 2) return n <= 1 ? 0 : 1
  if (forms >= 3) return n === 0 ? 0 : n === 1 ? 1 : 2
  return 0
}

/** The message of `key` (`temple.door.close`) in `dictionary`, or undefined. */
export function lookup(dictionary, key) {
  let node = dictionary
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return undefined
    node = node[part]
  }
  return typeof node === 'string' ? node : undefined
}

/** A message with its values. */
export function format(message, values = {}) {
  const forms = message.split(/\s*\|\s*/)
  const chosen = forms.length > 1 && typeof values.count === 'number' ? forms[frenchPlural(values.count, forms.length)] : forms[0]
  return chosen.replace(/\{\s*(?:'([^']*)'|(\w+))\s*\}/g, (_all, literal, name) =>
    literal ?? (name !== undefined && values[name] !== undefined ? String(values[name]) : `{${name}}`))
}
