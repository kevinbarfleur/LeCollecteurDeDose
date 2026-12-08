import type { Card, CardTier } from '~/types/card'

// The marketplace as the signed-in player sees it, with the descriptors of every card it shows.
export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id) throw createError({ statusCode: 401 })
  const db = seasonDb()
  const { rows: [{ market }] } = await db.query<{ market: {
    offers: Array<{ uid: number, matches: number[] }>, mine: Array<{ uid: number, partnerUid: number | null }>, duplicates: Array<{ uid: number }>,
  } }>('SELECT collector.trade_market($1) AS market', [user.id])
  const uids = new Set<number>()
  for (const offer of market.offers) [offer.uid, ...offer.matches].forEach(uid => uids.add(uid))
  for (const offer of market.mine) [offer.uid, offer.partnerUid].forEach(uid => uid && uids.add(uid))
  for (const duplicate of market.duplicates) uids.add(duplicate.uid)
  const { rows: cards } = await db.query<{ uid: number, tier: CardTier, descriptor: Card | null }>(
    'SELECT c.uid,c.tier,d.data AS descriptor FROM collector.cards c LEFT JOIN collector.card_descriptors d USING(uid) WHERE c.uid=ANY($1)',
    [[...uids]])
  return { ...market, cards }
})
