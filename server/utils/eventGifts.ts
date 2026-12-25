import type { H3Event } from 'h3'
import type { Pool } from 'pg'
import type { EventClaim } from '~/utils/eventCards'

/** The event cards of a player, the latest first (db/neon/041_event_gifts.sql). */
export async function eventClaims(db: Pool, playerId: string): Promise<EventClaim[]> {
  try {
    const { rows } = await db.query<EventClaim>(
      'SELECT gift_id AS gift,choice FROM collector.event_gift_claims WHERE player_id=$1 ORDER BY claimed_at DESC', [playerId])
    return rows
  } catch (error) {
    // The site deployed before its migration: no gift yet, and the Coffre must open all the same
    if ((error as { code?: string }).code === '42P01') return []
    throw error
  }
}

/** The player signed in, where the gifts live; no one else is ever offered one. */
export async function giftPlayer(event: H3Event) {
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar || !process.env.DATABASE_URL) throw createError({ statusCode: 404 })
  const playerId = (await getUserSession(event)).user?.id
  if (!playerId) throw createError({ statusCode: 401 })
  return String(playerId)
}
