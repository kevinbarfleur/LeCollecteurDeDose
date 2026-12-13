// What the admin sees of the bot, in its box of the sidebar and on its tab (components/admin/bot/):
// one state worked out from three sources, each with what it knows best:
// - the bot of this PC, from the desktop app (composables/useDesktopBot.ts): starting, stopping, failed;
// - the lease of the bot holding the channel (db/neon/035): which PC, alive or silent;
// - what that bot last reported (collector.admin_bot_status): the chat, the database, the events.
import type { DesktopBotLine, DesktopBotSnapshot } from '~/composables/useDesktopBot'
import type { SeasonAdminBotHolder, SeasonAdminBotSignal } from '~/types/seasonAdmin'

export type BotViewState =
  | 'unconfigured' | 'stopped' | 'starting' | 'here' | 'reconnecting' | 'stopping' | 'failed'
  | 'elsewhere' | 'silent'
export type BotTone = 'ok' | 'busy' | 'off' | 'alarm' | 'away'
export type BotAction = 'start' | 'stop' | 'wait' | 'configure'
export type BotCheck = { key: 'chat' | 'base' | 'events', ok: boolean | null, value?: string }

export type BotView = {
  state: BotViewState
  tone: BotTone
  /** The one action this PC offers, if any (none on the website, none while another PC runs the bot) */
  action: BotAction | null
  /** The PC the bot runs on (or ran on, when silent) */
  host: string | null
  /** When the bot took the channel (the lease), for « depuis » */
  since: string | null
  /** Seconds since the last sign of life of the lease */
  silent: number | null
  /** What went wrong on this PC, said by its process */
  problem: string | null
  checks: BotCheck[]
}

// Three signs of life missed: the bot is gone (it gives one every ten seconds).
const ALIVE_S = 30
// Two missed while this PC runs it: it is taking its lock back.
const RETAKING_S = 20

const sameHost = (a?: string | null, b?: string | null) => Boolean(a && b && a.toLowerCase() === b.toLowerCase())

/**
 * What the last run of this PC's bot said went wrong: the first line it wrote on its error output
 * (the cause: a missing setting, an unreachable database), not the app's own line that the process
 * stopped. `from`: the last line before that run started.
 */
export function lastProblem(lines: readonly DesktopBotLine[], from = 0): string | null {
  // (Node's own notices, on the same output, say nothing of the bot)
  const run = lines.filter(line => line.id > from && !/^\(node:\d+\)|^\(Use `node --trace/.test(line.message))
  const said = run.find(line => line.level === 'warning') ?? run.findLast(line => line.level === 'error')
  return said ? said.message.replace(/^Bot handed over:\s*/, '') : null
}

export function botView(input: {
  desktop: { mode: 'app' | 'legacy' | 'web', snapshot: DesktopBotSnapshot | null, lines: readonly DesktopBotLine[], runFrom: number }
  holder: SeasonAdminBotHolder | null
  signal: SeasonAdminBotSignal | null
  now: number
}): BotView {
  const { desktop, holder, signal, now } = input
  const local = desktop.mode === 'app' ? desktop.snapshot : null
  const alive = Boolean(holder && holder.silent_s < ALIVE_S)
  const mine = Boolean(local && holder && sameHost(holder.host, local.host))
  // A bot without a lease (before 0.4.17) is seen from its last report, if recent (one every 30 s)
  const reported = Boolean(signal?.connected && now - Date.parse(signal.seen_at) < 100_000)
  const online = alive || (!holder && reported)
  const listeners = signal?.listeners ? Object.values(signal.listeners) : []
  // The checks read the bot's last report only while it is recent: an old one says nothing of now
  const checks: BotCheck[] = online && reported
    ? [
        { key: 'chat', ok: Boolean(signal?.connected) },
        { key: 'base', ok: listeners.length ? listeners.every(Boolean) : null, value: listeners.length ? `${listeners.filter(Boolean).length} / ${listeners.length}` : undefined },
        { key: 'events', ok: Boolean(signal?.events_available) },
      ]
    : [{ key: 'chat', ok: null }, { key: 'base', ok: null }, { key: 'events', ok: null }]
  const base = {
    host: holder?.host ?? null, since: holder?.acquired_at ?? null, silent: holder?.silent_s ?? null, problem: null, checks,
  }

  if (local) {
    if (local.phase === 'starting') return { ...base, state: 'starting', tone: 'busy', action: 'wait', checks: checks.map(check => ({ ...check, ok: null })) }
    if (local.phase === 'stopping') return { ...base, state: 'stopping', tone: 'busy', action: 'wait' }
    if (local.running) {
      const retaking = local.phase === 'reconnecting' || (mine && (holder?.silent_s ?? 0) >= RETAKING_S)
      // The PC's name as the bot wrote it in its lease (Windows gives it in capitals)
      return { ...base, host: mine ? base.host : base.host ?? local.host, state: retaking ? 'reconnecting' : 'here', tone: retaking ? 'busy' : 'ok', action: 'stop' }
    }
    if (!local.channel) return { ...base, state: 'unconfigured', tone: 'off', action: 'configure' }
    if (local.phase === 'failed') return { ...base, state: 'failed', tone: 'alarm', action: 'start', problem: lastProblem(desktop.lines, desktop.runFrom) }
  }
  if (alive) return { ...base, state: 'elsewhere', tone: mine ? 'ok' : 'away', action: null }
  if (holder && !alive && holder.silent_s < 15 * 60) return { ...base, state: 'silent', tone: 'alarm', action: local ? 'start' : null }
  if (!holder && reported) return { ...base, state: 'elsewhere', tone: 'away', action: null }
  return { ...base, state: 'stopped', tone: 'off', action: local ? 'start' : null }
}

/** A length of time as the admin reads it: « 12 s », « 38 min », « 2 h 14 ». */
export function botDuration(seconds: number): { key: 'seconds' | 'minutes' | 'hours', params: Record<string, string | number> } {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return { key: 'seconds', params: { count: s } }
  if (s < 3600) return { key: 'minutes', params: { count: Math.floor(s / 60) } }
  return { key: 'hours', params: { hours: Math.floor(s / 3600), minutes: String(Math.floor(s % 3600 / 60)).padStart(2, '0') } }
}
