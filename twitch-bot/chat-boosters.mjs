import { wording } from './wording.mjs'
import { botLine } from './bot-lines.mjs'
import { cleanChatMessage } from './chat-text.mjs'
import { openingLink } from './opening-link.mjs'
import { templeSite } from './season-temple.mjs'

// A taunt can follow an opening from No Balls II: the reservation enforces its delays. Its words
// are edited in the admin (kinds no_balls_orbs and no_balls_gauge).
export function noBallsTaunt(db, status) {
  // The chat never hears how many orbs a player keeps (decision of December 14, 2026)
  if (status.orbs > 0) return botLine(db, 'no_balls_orbs', {}, 'bot.noBalls.orbsWaiting')
  return botLine(db, 'no_balls_gauge', { level: 'I'.repeat(status.level), points: Math.floor(status.points) }, 'bot.noBalls.gauge')
}

/**
 * What the bot says when it gives boosters: how many wait, and the link to open them on the site. It
 * never says what came out: the player discovers it there, and the chat hears of a T0 only once they
 * saw it (opening-reactions.mjs). Without a link (an event it cannot fold), the Coffre.
 */
export function boostersReady(packs, eventId, reward = false) {
  const link = openingLink(templeSite, eventId)
  const key = reward ? (link ? 'rewardReady' : 'rewardReadyInVault') : (link ? 'ready' : 'readyInVault')
  return wording(`bot.boosters.${key}`, { count: packs, link })
}

// A No Balls taunt, if one is due, comes after the line (after !boosters, and !loot when it opens some).
export async function withTaunt(db, tags, reply) {
  try {
    const { rows: [{ taunt }] } = await db.query('SELECT collector.reserve_no_balls_taunt($1,$2,$3) AS taunt',
      [tags.id, tags['user-id'], tags['room-id'] ?? 'channel'])
    return taunt ? `${reply} ${await noBallsTaunt(db, taunt)}` : reply
  } catch {
    return reply
  }
}

export async function claimDailyChatBoosters(db, tags, message) {
  if (cleanChatMessage(message).toLowerCase() !== '!boosters' || !tags.id || !tags['user-id'] || !tags.username) return

  const { rows } = await db.query('SELECT * FROM collector.open_packs($1,$2,$3,10)',
    [tags.id, tags['user-id'], tags.username])
  const prefix = '@' + tags.username + ' 📦 '
  if (!rows.length) return prefix + wording('bot.boosters.quotaUsed')
  return withTaunt(db, tags, prefix + boostersReady(rows.length / 5, tags.id))
}
