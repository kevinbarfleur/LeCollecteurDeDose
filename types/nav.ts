import type { AscendancyId } from '~/types/ascendancy'

/** What the top bar shows (GET /api/sets/nav, components/nav/AppNav.vue): the Temple's state for
 *  everyone, and for the signed-in player their orbs, their cards out of the set, their
 *  ascendancy, their No Balls level and what the chat still gives them today. */
export type NavState = {
  templeLive: boolean
  player: null | {
    orbs: number
    owned: number
    total: number
    ascendancy: AscendancyId | null
    noBalls: { enabled: boolean, level: number }
    /** What the chat still gives today (collector.daily_harvest, db/neon/040). */
    daily: DailyHarvest | null
  }
}

/** The day's harvest: the boosters and the orbs still to claim in the chat today (the Vaal Priest's
 *  first bonus included), whether each claim is open in the chat, and when the next day begins. */
export type DailyHarvest = {
  boosters: number
  orbs: number
  boostersOpen: boolean
  vaalsOpen: boolean
  resetAt: string
}
