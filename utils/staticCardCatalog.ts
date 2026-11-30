import snapshot from '~/catalog-data/cards.json'
import type { Card, CardTier } from '~/types/card'
import { REGISTRY_DEFAULT_SET } from '~/utils/registryEditions'

export type SetCard = Card & { setId: 'poe1' | 'poe2' | 'community' }
export const setCards = snapshot as SetCard[]
export const cardByUid = new Map(setCards.map(card => [card.uid, card]))
export const legacyCards = setCards.filter(card => card.setId !== 'poe2')
export const seasonCards = setCards.filter(card => card.setId === REGISTRY_DEFAULT_SET || card.setId === 'community')

export function resolveSeasonCard(row: { uid: number; tier: CardTier; descriptor?: Card | null }) {
  const descriptor = row.descriptor ?? cardByUid.get(row.uid)
  return descriptor ? { ...descriptor, tier: row.tier } : undefined
}
