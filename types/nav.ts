import type { AscendancyId } from '~/types/ascendancy'

/** What the top bar shows (GET /api/sets/nav, components/nav/AppNav.vue): the Temple's state for
 *  everyone, and for the signed-in player their orbs, their cards out of the set, their
 *  ascendancy and their No Balls level. */
export type NavState = {
  templeLive: boolean
  player: null | {
    orbs: number
    owned: number
    total: number
    ascendancy: AscendancyId | null
    noBalls: { enabled: boolean, level: number }
  }
}
