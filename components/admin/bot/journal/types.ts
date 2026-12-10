// The bot's journal as the admin reads it (components/admin/bot/journal/SeasonBotJournal.vue), from the
// operations log (db/neon/032_ops_log.sql, server/utils/botJournal.ts).

export type BotLogLevel = 'info' | 'warn' | 'error'

export type BotLogEntry = {
  id: string
  at: string
  origin: 'bot' | 'site'
  level: BotLogLevel
  /** boosters, vaals, rewards, temple, openings, events, twitch, bot (the bot); vaals, temple, market, openings, ascendancies, admin, site (the site) */
  source: string
  actor: string | null
  message: string
  durationMs: number | null
  requestId: string | null
  signature: string | null
  context: Record<string, unknown> | null
}

/** What the bot reports of itself at each check (collector.admin_bot_status). */
export type BotHealth = {
  seenAt: string
  connected: boolean
  rehearsal: boolean
  version: string | null
  connectedSince: string | null
  listeners: Record<string, boolean> | null
  messages30s: number | null
  errors24h: number
}

export type BotErrorGroup = { signature: string, cause: string, count: number, lastAt: string | null }

export type BotJournal = {
  period: string
  counts: { all: number, info: number, warn: number, error: number }
  entries: BotLogEntry[]
  activity: { minute: string, info: number, warn: number, error: number }[]
  errors: BotErrorGroup[]
  health: BotHealth | null
}
