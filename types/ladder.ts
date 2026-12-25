// The ladder of the seasons and the steles of the exiles (sprint-001).
import type { AscendancyId } from '~/types/ascendancy'
import type { CardTier, EventFinish } from '~/types/card'
import type { LadderGlobalStats, LadderPlayer } from '~/composables/useLadder'

export type { LadderGlobalStats }

export interface SeasonInfo {
  number: number
  name: string
  setId: string
  archived: boolean
  startedOn: string | null
  endedOn: string | null
}

/** A line of the Panthéon: the measures of the ladder, and what the exile wears this season. */
export interface LadderExile extends LadderPlayer {
  ascendancy: AscendancyId | null
  /** The level of No Balls, 0 to 3 (0 in a closed season, and while the gauge is off) */
  noBalls: number
  /** False for a season-1 name that leads to no account today */
  linked: boolean
}

export interface SeasonLadder {
  season: SeasonInfo
  seasons: SeasonInfo[]
  players: LadderExile[]
  globalStats: LadderGlobalStats
  tierTotals: Record<CardTier, number>
}

/** A card of a stele's case: its finish says why it is there. */
export interface SteleCard { uid: number, foil: boolean, synthesised: boolean, corrupted: boolean, event?: EventFinish }

/** What a stele shows of one season. */
export interface SteleSeason {
  number: number
  name: string
  archived: boolean
  /** The name the exile had in that season */
  login: string
  rank: number
  players: number
  completion: number
  owned: number
  total: number
  tiers: Record<CardTier, { owned: number, total: number }>
  foils: number
  synthesised: number
  corrupted: number
  copies: number
  ascendancy: AscendancyId | null
  noBalls: number
  vitrine: SteleCard[]
  feats: { vaals: number, synthesised: number, corrupted: number, trades: number | null, temples: number | null, boosters: number, copies: number }
}

export interface Stele {
  login: string
  /** False for a season-1 name that leads to no account today */
  linked: boolean
  /** The seasons the exile played, oldest first */
  seasons: SteleSeason[]
  /** The season shown */
  shown: number
}
