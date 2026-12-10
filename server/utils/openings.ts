import type { H3Event } from 'h3'
import type { Card, CardTier } from '~/types/card'
import { openingCode, openingEvent } from '~/twitch-bot/opening-link.mjs'

// The boosters a player opened (from the chat or with channel points), as the Coffre replays them:
// each opening is known to the site by the short code of the bot's link (twitch-bot/opening-link.mjs).
// A player sees only their own openings.

export type OpeningCard = { uid: number, foil: boolean, tier: CardTier, descriptor: Card | null }
export type Opening = { code: string, openedAt: string, packs: OpeningCard[][] }
export type OpeningSummary = { code: string, openedAt: string, packs: number, foils: number, best: CardTier }

/** The signed-in player of a season with live openings, or a refusal. */
export async function openingsPlayer(event: H3Event) {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin) throw createError({ statusCode: 404, statusMessage: wording('common.errors.request.unavailable') })
  const { user } = await requireUserSession(event)
  if (!user?.id) throw createError({ statusCode: 401, statusMessage: wording('common.errors.request.session') })
  return user.id as string
}

/** One opening of the player, its cards booster by booster; null when it is not theirs. */
export async function playerOpening(playerId: string, code: string): Promise<Opening | null> {
  const eventId = openingEvent(code)
  if (!eventId) return null
  const { rows } = await seasonDb().query<{ opened_at: Date, pack: number, uid: number, foil: boolean, tier: CardTier, descriptor: Card | null }>(`
    SELECT o.opened_at, d.pack, d.uid, d.foil, c.tier, cd.data AS descriptor
    FROM collector.openings o
    JOIN collector.draws d USING(event_id)
    JOIN collector.cards c ON c.uid=d.uid
    LEFT JOIN collector.card_descriptors cd ON cd.uid=d.uid
    WHERE o.event_id=$1 AND o.player_id=$2
    ORDER BY d.pack, d.slot`, [eventId, playerId])
  if (!rows.length) return null
  const packs = new Map<number, OpeningCard[]>()
  for (const { pack, uid, foil, tier, descriptor } of rows) {
    if (!packs.has(pack)) packs.set(pack, [])
    packs.get(pack)!.push({ uid, foil, tier, descriptor })
  }
  return { code, openedAt: rows[0].opened_at.toISOString(), packs: [...packs.values()] }
}

/** The player's latest openings, newest first, with what stands out in each. */
export async function playerOpenings(playerId: string, limit = 20): Promise<OpeningSummary[]> {
  const { rows } = await seasonDb().query<{ event_id: string, opened_at: Date, packs: number, foils: number, best: CardTier }>(`
    SELECT o.event_id, o.opened_at, o.packs,
      count(*) FILTER (WHERE d.foil)::integer AS foils, min(c.tier) AS best
    FROM collector.openings o
    JOIN collector.draws d USING(event_id)
    JOIN collector.cards c ON c.uid=d.uid
    WHERE o.player_id=$1 AND o.packs > 0
    GROUP BY o.event_id
    ORDER BY o.opened_at DESC
    LIMIT $2`, [playerId, limit])
  return rows.flatMap(row => {
    const code = openingCode(row.event_id)
    return code ? [{ code, openedAt: row.opened_at.toISOString(), packs: row.packs, foils: row.foils, best: row.best }] : []
  })
}
