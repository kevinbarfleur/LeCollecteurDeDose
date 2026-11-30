import type { CardTier } from '~/types/card'
import { seasonCards } from '~/utils/staticCardCatalog'

export default defineEventHandler(async event => {
  if (!useRuntimeConfig(event).public.cardSets) throw createError({ statusCode: 404 })
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const tiers: Record<CardTier, number> = { T0: 0, T1: 0, T2: 0, T3: 0 }
  if (!process.env.DATABASE_URL) {
    for (const card of seasonCards) tiers[card.tier]++
    return tiers
  }
  const { rows } = await seasonDb().query<{ tier: CardTier, total: number }>(
    'SELECT c.tier, count(*)::int AS total FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id WHERE s.shared OR s.id=(SELECT active_set FROM collector.season WHERE singleton) GROUP BY c.tier',
  )
  for (const row of rows) tiers[row.tier] = row.total
  return tiers
})
