// Writes a line of the operations log (db/neon/032_ops_log.sql), read in the admin's bot tab. Never
// throws: a log that cannot be written must not break the operation it describes. Never a token, a
// password or a database address in the message or the context.
export type OpsLogLine = {
  level: 'info' | 'warn' | 'error'
  source: string
  actor?: string | null
  message: string
  durationMs?: number | null
  requestId?: string | null
  signature?: string | null
  context?: Record<string, unknown> | null
}

const SECRET = /(postgres(?:ql)?:\/\/[^\s"']+|oauth:[^\s"']+|bearer\s+[^\s"']+|password=[^\s"']+)/gi
const clean = (text: string) => text.replace(SECRET, '[masqué]')
const cleanDeep = (value: unknown): unknown => typeof value === 'string' ? clean(value)
  : Array.isArray(value) ? value.map(cleanDeep)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, cleanDeep(inner)])) : value

export async function writeOpsLog(line: OpsLogLine) {
  try {
    const context = line.context ? cleanDeep(JSON.parse(JSON.stringify(line.context))) : null
    const size = context ? JSON.stringify(context).length : 0
    await seasonDb().query(`INSERT INTO collector.ops_log (origin,level,source,actor,message,duration_ms,request_id,signature,context)
      VALUES ('site',$1,$2,$3,$4,$5,$6,$7,$8)`, [
      line.level, line.source, line.actor?.slice(0, 40) ?? null, clean(line.message).slice(0, 500) || '-',
      line.durationMs == null ? null : Math.max(0, Math.round(line.durationMs)), line.requestId?.slice(0, 80) ?? null,
      line.signature?.slice(0, 120) ?? null, size > 6000 ? { truncated: true } : context,
    ])
  } catch (error) {
    console.warn('Operations log unavailable:', (error as { code?: string }).code ?? (error as Error).name)
  }
}
