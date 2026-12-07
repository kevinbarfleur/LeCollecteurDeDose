import type { H3Event } from 'h3'
import type { Card, CardTier } from '~/types/card'

export const templeIdPattern = /^[a-z0-9]{10}$/
export const uuidPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

/** The Temple plays with real cards: it needs the live season and a Twitch login. */
export function requireTempleSeason(event: H3Event) {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar) throw createError({ statusCode: 404 })
}

export function requireSameOrigin(event: H3Event) {
  if (getHeader(event, 'origin') !== getRequestURL(event).origin) throw createError({ statusCode: 403 })
}

const messages: Record<string, string> = {
  'The Altar is closed': 'L’Autel est fermé : impossible d’ouvrir le Temple.',
  'A Temple session is already live': 'Une session du Temple est déjà en cours.',
  'Unknown Temple session': 'Cette session du Temple n’existe pas.',
  'The doors of the Temple are closed': 'Les portes du Temple sont fermées.',
  'Card unavailable for the Temple': 'Cette carte n’est plus disponible dans ton coffre.',
  'Card unavailable for escrow': 'Cette carte n’est plus disponible dans ton coffre.',
  'Card unavailable for corruption': 'Cette carte n’est plus disponible dans ton coffre.',
  'The Temple cannot be closed': 'Les portes ne peuvent plus être fermées.',
  'The Temple cannot be cancelled': 'Le sacrifice a déjà eu lieu : la session ne peut plus être annulée.',
  'Close the doors before the sacrifice': 'Ferme les portes avant le sacrifice.',
  'No Vaal Orb available': 'Il te faut une orbe de Vaal pour le sacrifice.',
  'The Temple is already resolved': 'Le verdict a déjà été rendu.',
}

/** Turns a refusal of the database into a readable message; anything else is rethrown. */
export function templeError(error: unknown): never {
  const { code, message = '' } = error as { code?: string, message?: string }
  if (code && ['P0001', 'P0002', 'P0003', '22023'].includes(code)) {
    throw createError({ statusCode: 409, statusMessage: messages[message] ?? 'Action refusée par le Temple.' })
  }
  throw error
}

type Entry = { playerId: string, login: string, uid: number, foil: boolean, status: string, outcome: string | null, resultUid: number | null, placedAt: string }
type Host = { playerId: string, login: string, uid: number, foil: boolean, outcome: string, resultUid: number | null }
export type TempleView = {
  id: string, status: 'open' | 'closed' | 'resolved' | 'cancelled', version: number, setId: string,
  openedAt: string, closedAt: string | null, resolvedAt: string | null, openedBy: string | null, host: Host | null, entries: Entry[],
}

/** The session with the descriptors of every card it shows, so the page can draw them. */
export async function readTemple(id: string, db: { query: ReturnType<typeof seasonDb>['query'] } = seasonDb()) {
  const { rows: [{ view }] } = await db.query<{ view: TempleView | null }>('SELECT collector.temple_view($1) AS view', [id])
  if (!view) return null
  const uids = new Set<number>()
  for (const entry of view.entries) {
    uids.add(entry.uid)
    if (entry.resultUid) uids.add(entry.resultUid)
  }
  if (view.host) {
    uids.add(view.host.uid)
    if (view.host.resultUid) uids.add(view.host.resultUid)
  }
  const { rows } = await db.query<{ uid: number, tier: CardTier, descriptor: Card | null }>(
    'SELECT c.uid,c.tier,d.data AS descriptor FROM collector.cards c LEFT JOIN collector.card_descriptors d USING(uid) WHERE c.uid=ANY($1)',
    [[...uids]])
  return { ...view, cards: rows }
}
