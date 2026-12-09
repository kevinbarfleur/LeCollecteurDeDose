// What the server returns about ascendancies (db/neon/013 and 015). Spec: docs/ASCENDANCES.md.
import type { EffectKind, EffectParams } from '~/types/seasonAdmin'

export type AscendancyId = 'vaal_priest' | 'perandus_gambler' | 'karui_guardian' | 'kalguuran_explorer'

/** GET /api/sets/ascendancies (collector.ascendancy_state). */
export type AscendancyState = {
  registry: number
  registryNeeded: number
  visible: boolean
  current: AscendancyId | null
  changeCost: number
  ascendancies: { id: AscendancyId, feat: { value: number, target: number }, unlockedAt: string | null }[]
  shield: { boughtAt: string } | null
  shieldCost: number
  reprieve: { id: string, uid: number, foil: boolean, expiresAt: string, cost: number } | null
  orbs: number
  /** Game settings the page shows (added by the route). */
  priestBonus?: number
  reprieveMinutes?: number
  /** Vaal Priest: the price to save a destroyed card. */
  saveCost?: number
  /** Vaal Priest: the saved card, held for the Vaal: the only one that may be corrupted. */
  held?: { id: string, uid: number, foil: boolean, savedAt: string } | null
  /** Karui Guardian: when the last shield broke, and on what (collector.karui_last_break). */
  shieldBroken?: { at: string, by: string | null } | null
}

export type EffectOdds = { id: string, label: string, effect: EffectKind, amount: number, params: EffectParams, chance: number }

/** What one effect gave (collector.apply_effect). */
export type EffectResult = {
  id: string, label: string, line: string, effect: EffectKind, amount: number, params?: EffectParams,
  orbs?: number, cards?: { uid: number, foil: boolean }[], uid?: number, foil?: boolean, outcome?: string,
  ward?: string, rune?: string, missed?: boolean, warded?: boolean, then?: EffectResult,
}

/** GET /api/sets/gambler (collector.gambler_state). */
export type GamblerState = {
  current: boolean, stake: number, prizes: EffectOdds[], orbs: number,
  history: { requestId: string, result: { stake: number, prize: EffectResult, orbs: number }, createdAt: string }[]
}

/** GET /api/sets/explorer (collector.explorer_state). */
export type ExplorerState = {
  current: boolean, packCost: number, packSize: number, packOdds: EffectOdds[], orbs: number,
  runes: { id: string, name: string, help: string, enabled: boolean, quantity: number }[]
  recipes: {
    id: string, name: string, help: string, effect: EffectKind, amount: number, params: EffectParams,
    needsCard: boolean, odds: EffectOdds[] | null, runes: { rune: string, quantity: number }[], craftable: boolean
  }[]
  wards: { uid: number, foil: boolean, createdAt: string }[]
  history: { requestId: string, kind: 'rune_pack' | 'craft', result: unknown, createdAt: string }[]
}
