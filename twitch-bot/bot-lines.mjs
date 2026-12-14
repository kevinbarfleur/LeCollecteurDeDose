// The lines of the bot that the admin edits (collector.ascendancy_lines, Admin › Répliques du bot):
// one is drawn at random for its kind and given its values. Without any line in the database, or if
// the database cannot answer, the bot says the default of the dictionary (bot.json).
import { format } from '../i18n/format.js'
import { wording } from './wording.mjs'

/** The kinds the admin edits and the values each line may use. Mirrors collector.bot_line_tokens (db/neon/024). */
export const botLineKinds = {
  karui_shield: ['username'],
  explorer_ward: ['username'],
  // Never the number of orbs in the chat (db/neon/039)
  no_balls_orbs: [],
  no_balls_gauge: ['level', 'points'],
  priest_claim: ['count', 'bonus'],
}

/** True when every {value} of the line is one its kind knows, and no brace is left over. */
export function validBotLine(kind, line) {
  const tokens = botLineKinds[kind]
  if (!tokens || typeof line !== 'string' || !line.trim() || Array.from(line.trim()).length > 260 || /[\x00-\x1f\x7f]/.test(line)) return false
  const used = [...line.matchAll(/\{([A-Za-z]+)\}/g)].map(match => match[1])
  return used.every(token => tokens.includes(token)) && !/[{}]/.test(line.replace(/\{[A-Za-z]+\}/g, ''))
}

/** A line of `kind` with its values, or the dictionary's `fallbackKey`. */
export async function botLine(db, kind, values, fallbackKey) {
  try {
    const { rows: [row] } = await db.query('SELECT line FROM collector.ascendancy_lines WHERE kind=$1 ORDER BY random() LIMIT 1', [kind])
    if (row?.line) return format(row.line, values)
  } catch { /* the default below */ }
  return wording(fallbackKey, values)
}
