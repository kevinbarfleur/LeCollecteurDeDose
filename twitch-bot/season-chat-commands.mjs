import { claimDailyChatBoosters } from './chat-boosters.mjs'
import { claimChatVaals } from './chat-vaals.mjs'
import { claimChatLoot } from './chat-loot.mjs'
import { wording } from './wording.mjs'
import { cleanChatMessage } from './chat-text.mjs'

// The chat claims, nothing else: a player reads their Coffre, the ladder or the Altar on the site,
// so the bot never fills the chat with information. The singular is a typo of the claim, never
// another command: one letter must not change what a player gets.
// !loot takes both at once (chat-loot.mjs); !boosters and !vaals stay for those who want one.
const commands = new Map([['loot', 'loot'], ['boosters', 'boosters'], ['booster', 'boosters'], ['vaals', 'vaals'], ['vaal', 'vaals']])

export function parseSeasonCommand(message) {
  const match = /^!([a-z]+)(?:\s+(.+))?$/i.exec(cleanChatMessage(message))
  const name = match && commands.get(match[1].toLowerCase())
  if (name) return { name, args: match[2]?.trim() ?? '' }
}

async function answer(db, names, tags, { name, args }, settings) {
  const prefix = '@' + tags.username + ' '
  if (name === 'boosters') {
    if (!settings.boosters) return prefix + wording('bot.commands.boostersOff')
    if (args && args.toLowerCase() !== 'all') return prefix + wording('bot.commands.boostersUsage')
    return claimDailyChatBoosters(db, tags, '!boosters')
  }
  if (name === 'loot') {
    if (args) return prefix + wording('bot.commands.lootUsage')
    return claimChatLoot(db, tags, settings)
  }
  if (name === 'vaals') {
    if (!settings.vaals) return prefix + wording('bot.commands.vaalsOff')
    if (args) return prefix + wording('bot.commands.vaalsUsage')
    return claimChatVaals(db, tags, '!vaals')
  }
}

export async function runSeasonChatCommand(pool, names, tags, command, settings) {
  if (!/^[\w-]{1,128}$/.test(tags.id ?? '') || !/^\d+$/.test(tags['user-id'] ?? '') || !/^[a-z\d_]{1,25}$/i.test(tags.username ?? '')) return
  if (settings.maintenance) return
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const receipt = await db.query(`
      INSERT INTO collector.chat_command_receipts(message_id)
      SELECT $1 WHERE CASE $2
        WHEN 'boosters' THEN NOT EXISTS (SELECT 1 FROM collector.openings WHERE event_id=$1)
        WHEN 'vaals' THEN NOT EXISTS (SELECT 1 FROM collector.vaal_claims WHERE event_id='chat:' || $1)
        WHEN 'loot' THEN NOT EXISTS (SELECT 1 FROM collector.openings WHERE event_id=$1)
          AND NOT EXISTS (SELECT 1 FROM collector.vaal_claims WHERE event_id='chat:' || $1)
        ELSE true
      END ON CONFLICT DO NOTHING
    `, [tags.id, command.name])
    let reply
    if (receipt.rowCount) reply = await answer(db, names, tags, command, settings)
    await db.query('COMMIT')
    return reply
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    db.release()
  }
}
