import { wording } from './wording.mjs'
import { botLine } from './bot-lines.mjs'
import { cleanChatMessage } from './chat-text.mjs'

export async function claimChatVaals(db, tags, message) {
  if (cleanChatMessage(message).toLowerCase() !== '!vaals' || !tags.id || !tags['user-id'] || !tags.username) return
  const event = 'chat:' + tags.id
  const { rows: [claim] } = await db.query(
    'SELECT * FROM collector.claim_vaals($1,$2,$3,5)',
    [event, tags['user-id'], tags.username],
  )
  if (!claim.batches) return `@${tags.username} ` + wording('bot.vaals.quotaUsed')
  // The Vaal Priest's bonus of the first claim of the day is recorded on the claim (migration 021).
  const { rows: [recorded] } = await db.query('SELECT bonus FROM collector.vaal_claims WHERE event_id=$1', [event])
  // The reserve is the player's own: the chat is not told it (decision of December 13, 2026)
  const values = { count: claim.batches * 5, bonus: recorded?.bonus ?? 0 }
  // The Priest's answer is edited in the admin (kind priest_claim).
  if (values.bonus > 0) return `@${tags.username} ` + await botLine(db, 'priest_claim', values, 'bot.vaals.claimedPriest')
  return `@${tags.username} ` + wording('bot.vaals.claimed', values)
}
