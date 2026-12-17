import { wording } from './wording.mjs'
import { boostersReady, withTaunt } from './chat-boosters.mjs'
import { claimVaalsLine } from './chat-vaals.mjs'

/**
 * !loot: the day's orbs and boosters in one command (December 16, 2026). !vaals and !boosters stay.
 *
 * The reply is made of their own sentences, word for word, in the order a player reads them: the
 * orbs first (« reçoit 25 orbes de Vaal. », or the Vaal Priest's line edited in the admin), then the
 * boosters with their link, then No Balls' taunt when one is due, as after !boosters. What was
 * already taken today is said in a few words; a claim closed in the admin is left out silently.
 * Each claim keeps its own record (the opening under the message id, the orbs under chat:<id>), so
 * a message delivered twice is paid once, and !loot after !vaals only opens the boosters.
 */
export async function claimChatLoot(db, tags, settings) {
  const prefix = '@' + tags.username + ' '
  if (!settings.vaals && !settings.boosters) return prefix + wording('bot.commands.lootOff')

  const orbs = settings.vaals ? await claimVaalsLine(db, tags) : undefined
  let packs = 0
  if (settings.boosters) {
    const { rows } = await db.query('SELECT * FROM collector.open_packs($1,$2,$3,10)', [tags.id, tags['user-id'], tags.username])
    packs = rows.length / 5
  }

  // Nothing left of what is open: one sentence, the one of the command alone when only one is open
  if (!orbs && !packs) {
    if (!settings.boosters) return prefix + wording('bot.vaals.quotaUsed')
    if (!settings.vaals) return prefix + wording('bot.boosters.quotaUsed')
    return prefix + wording('bot.loot.allTaken')
  }
  const parts = []
  if (orbs) parts.push(orbs)
  else if (settings.vaals) parts.push(wording('bot.loot.orbsTaken'))
  if (packs) parts.push('📦 ' + boostersReady(packs, tags.id))
  else if (settings.boosters) parts.push(wording('bot.loot.boostersTaken'))
  const reply = prefix + parts.join(' ')
  // The taunt follows an opening, as after !boosters
  return packs ? withTaunt(db, tags, reply) : reply
}
