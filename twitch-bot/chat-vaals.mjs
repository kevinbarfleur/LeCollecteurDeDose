export async function claimChatVaals(db, tags, message) {
  if (message.trim().toLowerCase() !== '!vaals' || !tags.id || !tags['user-id'] || !tags.username) return
  const { rows: [claim] } = await db.query(
    'SELECT * FROM collector.claim_vaals($1,$2,$3,5)',
    ['chat:' + tags.id, tags['user-id'], tags.username],
  )
  return claim.batches
    ? `@${tags.username} reçoit ${claim.batches * 5} orbes de Vaal. Réserve : ${claim.balance}.`
    : `@${tags.username} Ton quota d’orbes est épuisé. Prochain lot à minuit (heure de Paris).`
}
