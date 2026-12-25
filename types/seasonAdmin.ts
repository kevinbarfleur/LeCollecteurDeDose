import type { SeasonSettings } from '~/server/utils/seasonSettings'

export type SeasonAdminAccount = {
  twitchId: string
  login: string | null
  role: 'owner' | 'configured' | 'admin' | 'player'
  grantedAt: string | null
  note: string
}

export type SeasonAdminRequest = {
  id: string
  scenario: string
  target_login: string | null
  status: string
  created_at: string
}

export type SeasonAdminBotSignal = {
  seen_at: string
  connected: boolean
  rehearsal: boolean
  events_available: boolean
  boosters_enabled: boolean
  vaals_enabled: boolean
  automatic_events_enabled?: boolean | null
  /** What the bot runs and listens to (db/neon/032) */
  version?: string | null
  connected_since?: string | null
  listeners?: Record<string, boolean> | null
}

/** Where the bot runs, from its lease (db/neon/035): the PC, and how long it has been silent. */
export type SeasonAdminBotHolder = {
  host: string
  version: string | null
  acquired_at: string
  /** Seconds since its last sign of life, by the database's clock (one every ten seconds). */
  silent_s: number
}

export type SeasonAdminSummary = {
  setId: string
  settings: SeasonSettings
  bot: SeasonAdminBotSignal | null
  events: { id: string; scenario: string; source: 'automatic' | 'manual'; summary: string; applied_at: string }[]
  requests: SeasonAdminRequest[]
  audit: { request_id: string; actor: string; action: string; created_at: string }[]
  backups: { id: string; created_at: string }[]
}

export type SeasonAdminMetrics = {
  activePlayers: number
  boosters: number
  rituals: number
  days: { day: string; packs: number }[]
  /** The new features of season 2 (db/neon/024). */
  season?: SeasonAdminPulse
}

export type SeasonAdminPulse = {
  temple: { live: { id: string; status: 'open' | 'closed'; openedAt: string; hostLogin: string | null; entries: number } | null; week: number }
  ascendancies: Record<string, number>
  market: { open: number; week: number }
  noBalls: { enabled: boolean; players: number }
}

export type GameSettingUnit = 'percent' | 'orbs' | 'points' | 'hours' | 'minutes' | 'days' | 'count'

/** One tunable number of the game, as stored in collector.game_settings. */
export type GameSetting = {
  key: string
  section: string
  label: string
  help: string
  unit: GameSettingUnit
  /** Settings of the same group are shares of one roll and always total 100. */
  totalGroup: string | null
  value: number
  defaultValue: number
  minimum: number
  maximum: number
  updatedAt: string | null
  updatedBy: string | null
  /** The login of that account, when the site knows it. */
  updatedByLogin?: string | null
}

/** The gifts of the events in the admin (db/neon/042). */
export type SeasonAdminGiftClaim = { playerId: string, login: string | null, choice: 'keep' | 'vaal', at: string, avatarUrl?: string | null }
export type SeasonAdminGift = {
  id: string, openedAt: string | null, closesAt: string, state: 'soon' | 'open' | 'paused' | 'over', claims: SeasonAdminGiftClaim[]
}
export type SeasonAdminGifts = { players: number, gifts: SeasonAdminGift[] }

/** The effects a pool line or a recipe can give (db/neon/015_gambler_explorer.sql). */
export type EffectKind = 'nothing' | 'orbs' | 'lose_orbs' | 'booster' | 'card' | 'foil_card' | 'duplicate'
  | 'destroy_duplicate' | 'destroy_card' | 'dull_card' | 'ward' | 'rune' | 'pool'
export type EffectParams = { tier?: 'T0' | 'T1' | 'T2' | 'T3', foil?: boolean, rune?: string, pool?: string }
export type EffectPoolEntry = {
  id: string, label: string, line: string, weight: number, effect: EffectKind, amount: number, params: EffectParams, valueOrbs: number
}
export type EffectPool = {
  id: string, label: string, help: string, stakeSetting: string | null, stake: number | null, expectation: number | null,
  entries: EffectPoolEntry[]
}
export type ExplorerRune = { id: string, name: string, help: string, enabled: boolean }
export type ExplorerRecipe = {
  id: string, name: string, help: string, line: string, enabled: boolean, effect: EffectKind, amount: number,
  params: EffectParams, runes: Record<string, number>
}
export type AscendancyContent = { pools: EffectPool[], runes: ExplorerRune[], recipes: ExplorerRecipe[] }
