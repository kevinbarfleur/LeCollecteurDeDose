import { wording } from './wording.mjs'

export async function claimChatVaals(db, tags, message) {
  if (message.trim().toLowerCase() !== '!vaals' || !tags.id || !tags['user-id'] || !tags.username) return
  const { rows: [claim] } = await db.query(
    'SELECT * FROM collector.claim_vaals($1,$2,$3,5)',
    ['chat:' + tags.id, tags['user-id'], tags.username],
  )
  return claim.batches
    ? `@${tags.username} ` + wording('bot.vaals.claimed', { count: claim.batches * 5, balance: claim.balance })
    : `@${tags.username} ` + wording('bot.vaals.quotaUsed')
}
