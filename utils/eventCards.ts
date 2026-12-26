// The cards of the events (db/neon/041_event_gifts.sql): two versions of each, given (the offering) and
// Vaaled (the sacrifice). They live outside the sets: nothing draws, trades, vaals nor counts them.
import data from '~/catalog-data/event-cards.json'
import type { Card, EventFinish } from '~/types/card'

export type GiftChoice = 'keep' | 'vaal'
/** A gift a player opened, and what they chose. */
export type EventClaim = { gift: string, choice: GiftChoice }
export type EventCard = Card & { gift: string, event: EventFinish }

/** The events with an address of their own, /event/<slug>: its gift, and the picture its link shows. */
export const siteEvents: Record<string, { gift: string, name: string, picture: string }> = {
  'merry-vaalmas': { gift: 'merry-vaalmas-2026', name: 'Merry Vaalmas', picture: '/images/event/engraved/merry-vaalmas-share.jpg' },
}

export const eventCards = data as EventCard[]
export const eventCard = (gift: string, choice: GiftChoice) =>
  eventCards.find(card => card.gift === gift && card.event === (choice === 'vaal' ? 'sacrifice' : 'offering'))
/** The cards of these claims, one copy each. */
export const claimedCards = (claims: EventClaim[] = []) => claims.flatMap(({ gift, choice }) => {
  const card = eventCard(gift, choice)
  return card ? [{ ...card, instanceId: `${card.uid}-event` }] : []
})
