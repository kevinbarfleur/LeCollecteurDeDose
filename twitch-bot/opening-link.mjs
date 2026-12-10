// The link the bot gives after an opening: it leads to the player's Coffre, where that opening's
// boosters open one after the other. An opening is known by its event: the chat message's id (a
// UUID) for !boosters, `reward:<UUID>` for a channel-points purchase. Both fold into a short code
// (23 characters) so that the link stays short in the chat; the site unfolds it (server/api/sets/openings).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** The short code of an opening's event, or null for an event that is not a Twitch UUID. */
export function openingCode(eventId) {
  const id = String(eventId ?? '').toLowerCase()
  const [kind, uuid] = id.startsWith('reward:') ? ['r', id.slice(7)] : ['c', id]
  if (!UUID.test(uuid)) return null
  return kind + Buffer.from(uuid.replace(/-/g, ''), 'hex').toString('base64url')
}

/** The event of a short code, or null when the code is not one. */
export function openingEvent(code) {
  const match = /^([cr])([A-Za-z0-9_-]{22})$/.exec(String(code ?? ''))
  if (!match) return null
  const hex = Buffer.from(match[2], 'base64url').toString('hex')
  if (hex.length !== 32) return null
  const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  return match[1] === 'r' ? `reward:${uuid}` : uuid
}

/** The link to an opening on the site, or null when its event cannot be linked. */
export function openingLink(site, eventId) {
  const code = openingCode(eventId)
  return code ? `${String(site).replace(/\/$/, '')}/o/${code}` : null
}
