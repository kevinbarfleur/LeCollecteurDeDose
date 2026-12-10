import { wording } from './wording.mjs'
import { botLine } from './bot-lines.mjs'
import { cleanChatMessage } from './chat-text.mjs'
import { openingLink } from './opening-link.mjs'
import { templeSite } from './season-temple.mjs'

// A taunt can follow an opening from No Balls II: the reservation enforces its delays. Its words
// are edited in the admin (kinds no_balls_orbs and no_balls_gauge).
export function noBallsTaunt(db, status) {
  if (status.orbs > 0) return botLine(db, 'no_balls_orbs', { count: status.orbs }, 'bot.noBalls.orbsWaiting')
  return botLine(db, 'no_balls_gauge', { level: 'I'.repeat(status.level), points: Math.floor(status.points) }, 'bot.noBalls.gauge')
}

// The reply ends with the link to the opening in the Coffre (after the taunt, if any): that is where
// the player sees each booster open and the cards that came out.
async function withTaunt(db, tags, reply) {
  const link = openingLink(templeSite, tags.id)
  const ending = link ? ' ' + wording('bot.boosters.see', { link }) : ''
  try {
    const { rows: [{ taunt }] } = await db.query('SELECT collector.reserve_no_balls_taunt($1,$2,$3) AS taunt',
      [tags.id, tags['user-id'], tags['room-id'] ?? 'channel'])
    return (taunt ? `${reply} ${await noBallsTaunt(db, taunt)}` : reply) + ending
  } catch {
    return reply + ending
  }
}

export async function claimDailyChatBoosters(db, names, tags, message) {
  if (cleanChatMessage(message).toLowerCase() !== '!boosters' || !tags.id || !tags['user-id'] || !tags.username) return

  const { rows } = await db.query('SELECT * FROM collector.open_packs($1,$2,$3,10)',
    [tags.id, tags['user-id'], tags.username])
  const prefix = '@' + tags.username + ' 📦 '
  if (!rows.length) return prefix + wording('bot.boosters.quotaUsed')
  if (rows.length === 5) {
    const custom = await db.query("SELECT uid,data->>'name' AS name FROM collector.card_descriptors WHERE uid=ANY($1)", [rows.map(row => row.uid)])
      .catch(error => { if (error.code === '42P01') return { rows: [] }; throw error })
    const overrides = new Map(custom.rows.map(row => [row.uid, row.name]))
    const cards = rows.map(row => (overrides.get(row.uid) ?? names.get(row.uid) ?? row.uid) + (row.foil ? ' ✨' : ''))
    return withTaunt(db, tags, prefix + wording('bot.boosters.oneOpened', { cards: cards.join(', ') }))
  }
  const shiny = rows.filter(row => row.foil).length
  const bonus = shiny ? wording('bot.boosters.foils', { count: shiny }) : ''
  return withTaunt(db, tags, prefix + wording('bot.boosters.opened', { packs: rows.length / 5, count: rows.length, foils: bonus }))
}
