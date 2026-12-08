import type { AltarTestCard } from '~/types/altarTest'
import type { Card, CardTier } from '~/types/card'
import { resolveSeasonCard } from '~/utils/staticCardCatalog'

export default defineEventHandler(async event => {
  await requireSeasonAdmin(event)
  const { rows } = await seasonDb().query<{
    uid: number
    tier: CardTier
    setId: string
    setLabel: string
    weight: string
    descriptor: Card | null
  }>(`
    SELECT c.uid, c.tier, c.set_id AS "setId", s.label AS "setLabel", c.weight, d.data AS descriptor
    FROM collector.cards c
    JOIN collector.sets s ON s.id=c.set_id
    LEFT JOIN collector.card_descriptors d USING(uid)
    ORDER BY c.uid
  `)
  const cards: AltarTestCard[] = []
  for (const row of rows) {
    const card = resolveSeasonCard(row)
    if (!card) throw createError({ statusCode: 503, statusMessage: wording('seasonAdmin.errors.altarCatalogIncomplete') })
    cards.push({
      ...card,
      uid: row.uid,
      setId: row.setId,
      setLabel: row.setLabel,
      gameData: { ...card.gameData, weight: Number(row.weight) },
    })
  }
  return { cards }
})
