import type pg from 'pg'
import type { BotJournal, BotLogEntry } from '~/components/admin/bot/journal/types'

// The admin's bot tab (components/admin/bot/journal/SeasonBotJournal.vue): the bot's health, then
// the operations log (db/neon/032), filtered, with its activity and the errors of the day by kind.

const PERIODS = { hour: 3600, day: 86_400, week: 604_800 } as const
export type BotJournalQuery = { period?: string, level?: string, source?: string, search?: string, before?: string }

type Row = { id: string, at: Date, origin: 'bot' | 'site', level: BotLogEntry['level'], source: string, actor: string | null,
  message: string, duration_ms: number | null, request_id: string | null, signature: string | null, context: Record<string, unknown> | null }
const entry = (row: Row): BotLogEntry => ({
  id: row.id, at: row.at.toISOString(), origin: row.origin, level: row.level, source: row.source, actor: row.actor,
  message: row.message, durationMs: row.duration_ms, requestId: row.request_id, signature: row.signature, context: row.context,
})

export async function readBotJournal(db: pg.Pool, query: BotJournalQuery): Promise<BotJournal> {
  const period = query.period && query.period in PERIODS ? query.period as keyof typeof PERIODS : 'hour'
  const seconds = PERIODS[period]
  const level = ['info', 'warn', 'error'].includes(query.level ?? '') ? query.level! : null
  const source = /^[a-z_]{1,24}$/.test(query.source ?? '') ? query.source! : null
  const search = (query.search ?? '').trim().replace(/^@/, '').slice(0, 80) || null
  const before = /^\d{1,18}$/.test(query.before ?? '') ? query.before! : null
  // The filters every count shares (the level apart, so that each level keeps its count)
  const where = `at > now() - make_interval(secs => $1) AND ($2::text IS NULL OR source=$2)
    AND ($3::text IS NULL OR actor ILIKE '%'||$3||'%' OR message ILIKE '%'||$3||'%' OR request_id=$3)`
  const params = [seconds, source, search]
  const [lines, levels, buckets, errors, status] = await Promise.all([
    db.query<Row>(`SELECT id::text,at,origin,level,source,actor,message,duration_ms,request_id,signature,context FROM collector.ops_log
      WHERE ${where} AND ($4::text IS NULL OR level=$4) AND ($5::bigint IS NULL OR id < $5) ORDER BY id DESC LIMIT 100`, [...params, level, before]),
    db.query<{ level: string, n: number }>(`SELECT level, count(*)::integer AS n FROM collector.ops_log WHERE ${where} GROUP BY level`, params),
    // Sixty bars over the period
    db.query<{ bucket: number, level: string, n: number }>(`SELECT floor(extract(epoch FROM at - (now() - make_interval(secs => $1))) / ($1 / 60.0))::integer AS bucket,
      level, count(*)::integer AS n FROM collector.ops_log WHERE ${where} GROUP BY 1,2`, params),
    db.query<{ signature: string, cause: string, n: number, last: Date }>(`SELECT coalesce(signature, source||' · '||left(message, 60)) AS signature,
      (array_agg(message ORDER BY at DESC))[1] AS cause, count(*)::integer AS n, max(at) AS last
      FROM collector.ops_log WHERE level='error' AND at > now() - interval '24 hours' GROUP BY 1 ORDER BY max(at) DESC LIMIT 12`),
    db.query(`SELECT seen_at, connected, rehearsal, version, connected_since, listeners, messages_30s FROM collector.admin_bot_status WHERE singleton`)
      .catch(() => ({ rows: [] as Record<string, unknown>[] })),
  ])
  const counts = { info: 0, warn: 0, error: 0 } as Record<string, number>
  for (const row of levels.rows) counts[row.level] = row.n
  const start = Date.now() - seconds * 1000
  const minute = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
  const activity = Array.from({ length: 60 }, (_, index) => ({ minute: minute.format(start + index * seconds * 1000 / 60), info: 0, warn: 0, error: 0 }))
  for (const row of buckets.rows) {
    const bar = activity[Math.min(59, Math.max(0, row.bucket))]
    if (bar) bar[row.level as 'info' | 'warn' | 'error'] += row.n
  }
  const bot = status.rows[0] as { seen_at: Date, connected: boolean, rehearsal: boolean, version: string | null, connected_since: Date | null, listeners: Record<string, boolean> | null, messages_30s: number | null } | undefined
  return {
    period,
    counts: { all: counts.info! + counts.warn! + counts.error!, info: counts.info!, warn: counts.warn!, error: counts.error! },
    entries: lines.rows.map(entry),
    activity,
    errors: errors.rows.map(row => ({ signature: row.signature, cause: row.cause, count: row.n, lastAt: row.last.toISOString() })),
    health: bot ? {
      seenAt: bot.seen_at.toISOString(), connected: bot.connected, rehearsal: bot.rehearsal, version: bot.version,
      connectedSince: bot.connected_since?.toISOString() ?? null, listeners: bot.listeners, messages30s: bot.messages_30s,
      errors24h: errors.rows.reduce((total, row) => total + row.n, 0),
    } : null,
  }
}

/** Every line of one operation, in order: its timeline across the chat, the site and the database. */
export async function readBotRequest(db: pg.Pool, requestId: string) {
  if (!/^[\w:.-]{1,80}$/.test(requestId)) return []
  const { rows } = await db.query<Row>(`SELECT id::text,at,origin,level,source,actor,message,duration_ms,request_id,signature,context
    FROM collector.ops_log WHERE request_id=$1 ORDER BY at, id LIMIT 50`, [requestId])
  return rows.map(entry)
}
