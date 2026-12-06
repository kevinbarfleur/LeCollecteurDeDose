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
}
