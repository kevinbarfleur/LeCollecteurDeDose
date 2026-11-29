import snapshot from '~/catalog-data/cards.json'
import type { Card } from '~/types/card'

export type SetCard = Card & { setId: 'poe1' | 'poe2' | 'community' }
export const setCards = snapshot as SetCard[]
export const cardByUid = new Map(setCards.map(card => [card.uid, card]))
export const legacyCards = setCards.filter(card => card.setId !== 'poe2')
