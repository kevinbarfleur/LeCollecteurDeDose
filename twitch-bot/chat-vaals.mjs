import { wording } from './wording.mjs'

export async function claimChatVaals(db, tags, message) {
  if (message.trim().toLowerCase() !== '!vaals' || !tags.id || !tags['user-id'] || !tags.username) return
  const event = 'chat:' + tags.id
  const { rows: [claim] } = await db.query(
    'SELECT * FROM collector.claim_vaals($1,$2,$3,5)',
    [event, tags['user-id'], tags.username],
  )
  if (!claim.batches) return `@${tags.username} ` + wording('bot.vaals.quotaUsed')
  // The Vaal Priest's bonus of the first claim of the day is recorded on the claim (migration 021).
  const { rows: [recorded] } = await db.query('SELECT bonus FROM collector.vaal_claims WHERE event_id=$1', [event])
  const values = { count: claim.batches * 5, balance: claim.balance, bonus: recorded?.bonus ?? 0 }
  return `@${tags.username} ` + wording(values.bonus > 0 ? 'bot.vaals.claimedPriest' : 'bot.vaals.claimed', values)
}
