export async function claimChatVaals(db, tags, message) {
  const match = /^!vaals(?:\s+([1-5]|all))?$/i.exec(message.trim())
  if (!match || !tags.id || !tags['user-id'] || !tags.username) return
  const requested = match[1]?.toLowerCase() === 'all' ? 5 : Number(match[1] ?? 1)
  const { rows: [claim] } = await db.query(
    'SELECT * FROM collector.claim_vaals($1,$2,$3,$4)',
    ['chat:' + tags.id, tags['user-id'], tags.username, requested],
  )
  return claim.batches
    ? `@${tags.username} reçoit ${claim.batches * 5} orbes de Vaal. Réserve : ${claim.balance}.`
    : `@${tags.username} Ton quota d’orbes est épuisé. Prochain lot à minuit (heure de Paris).`
}
