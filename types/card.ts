export type CardTier = 'T0' | 'T1' | 'T2' | 'T3'

/** A finish rarer than foil: its look is in assets/css/card-finishes.css. */
export type CardFinish = 'corrupted' | EventFinish

/** The rarity of the events: a carved niche around the relic, its channels filling. Gold as given (the
 *  offering), blood once vaaled (the sacrifice). */
export type EventFinish = 'offering' | 'sacrifice'
export const isEventFinish = (finish?: CardFinish): finish is EventFinish => finish === 'offering' || finish === 'sacrifice'

export type CardRarity = 'Unique' | 'Rare' | 'Magic' | 'Normal'

// Card variations (extensible for future variations)
export type CardVariation = 'standard' | 'foil' | 'synthesised' | 'corrupted'

// Configuration for card variations - lower priority = rarer
export interface VariationConfig {
  priority: number
  label: string
}

export const VARIATION_CONFIG: Record<CardVariation, VariationConfig> = {
  synthesised: { priority: 0, label: 'Synthesised' }, // Rarest - only from Vaal orb on foil
  // A normal card the Altar left as it is too many times in a row (db/neon/036)
  corrupted: { priority: 1, label: 'Corrupted' },
  foil: { priority: 2, label: 'Foil' },
  standard: { priority: 3, label: 'Standard' }
}

export interface CardGameData {
  weight: number
  img: string
  foilImg?: string  // Optional foil image URL from POE wiki
}

export interface Card {
  uid: number
  instanceId?: string
  id: string
  name: string
  itemClass: string
  rarity: CardRarity
  tier: CardTier
  flavourText: string | null  // Can be null in POE wiki data
  wikiUrl: string
  gameData: CardGameData
  weight?: number
  foil?: boolean  // true if foil variant
  synthesised?: boolean  // true if synthesised variant (obtained by Vaal orb on foil)
  event?: EventFinish  // a card of an event (utils/eventCards.ts): a rarity of its own, before the T0, whatever its tier says
  corrupted?: boolean  // true if corrupted: a normal card the Altar left as it is too many times in a row, for good
  /** The « rien » in a row the Altar gave this player's normal copies (0 to the threshold), for its hint */
  vaalStreak?: number
  variation?: CardVariation  // DEPRECATED: use foil/synthesised instead - kept for backwards compatibility
  relevanceScore?: number  // Optional score from POE wiki data
  isLimited?: boolean  // true if card has limited information (no name, img, wikiUrl) - for non-owned cards in catalogue
  reserved?: boolean  // this copy is set aside: on the stall of the Marché, or placed at the Temple
  warded?: boolean  // this copy is under an Explorer's ward: it survives its next destruction
}

// Helper function to check if a card is foil (supports both formats)
export function isCardFoil(card: Card): boolean {
  return card.foil === true || card.variation === 'foil'
}

// Helper function to check if a card is synthesised
export function isCardSynthesised(card: Card): boolean {
  return card.synthesised === true || card.variation === 'synthesised'
}

/** A corrupted card (db/neon/036): final, like a synthesised one. */
export function isCardCorrupted(card: Card): boolean {
  return card.corrupted === true || card.variation === 'corrupted'
}

/** A card the Altar never takes again: synthesised or corrupted. */
export function isCardFinal(card: Card): boolean {
  return isCardSynthesised(card) || isCardCorrupted(card)
}

// Helper function to get the variation of a card
export function getCardVariation(card: Card): CardVariation {
  if (isCardSynthesised(card)) return 'synthesised'
  if (isCardCorrupted(card)) return 'corrupted'
  if (isCardFoil(card)) return 'foil'
  return 'standard'
}

export interface UserCollection {
  username: string
  twitchId: string
  cards: Card[]
  totalValue?: number
}

// Helper type for tier styling
export interface TierConfig {
  color: string
  glowColor: string
  label: string
}

// Import colors from centralized source
import { TIER_COLORS } from '~/constants/colors'

// "Glyphes Éteints" palette - Dark, runic aesthetic
// Colors are imported from constants/colors.ts for consistency
export const TIER_CONFIG: Record<CardTier, TierConfig> = {
  T0: {
    color: TIER_COLORS.T0.bg,
    glowColor: TIER_COLORS.T0.primary,
    label: 'T0'
  },
  T1: {
    color: TIER_COLORS.T1.bg,
    glowColor: TIER_COLORS.T1.primary,
    label: 'T1'
  },
  T2: {
    color: TIER_COLORS.T2.bg,
    glowColor: TIER_COLORS.T2.primary,
    label: 'T2'
  },
  T3: {
    color: TIER_COLORS.T3.bg,
    glowColor: TIER_COLORS.T3.primary,
    label: 'T3'
  }
}

