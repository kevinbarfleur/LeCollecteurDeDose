// What the bot does, in the operations log (db/neon/032_ops_log.sql), read in the admin's bot tab:
// its start, its connection to Twitch, each command with its reply and duration, each announcement,
// each event an admin ran, each error with its code. A line that cannot be written is dropped: the
// log never stops the bot. Never a token, a password or a database address in a line.

/** The version of the desktop app the bot ships in (desktop/scripts/prepare.mjs), or "dev". */
// eslint-disable-next-line no-undef
export const botVersion = typeof __COLLECTEUR_BOT_VERSION__ === 'string' ? __COLLECTEUR_BOT_VERSION__ : 'dev'

const SECRET = /(postgres(?:ql)?:\/\/[^\s"']+|oauth:[^\s"']+|bearer\s+[^\s"']+|password=[^\s"']+)/gi
export const cleanLog = text => String(text).replace(SECRET, '[masqué]')
/** Every text of a context, masked one by one. */
const cleanDeep = value => typeof value === 'string' ? cleanLog(value)
  : Array.isArray(value) ? value.map(cleanDeep)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, cleanDeep(inner)])) : value

/** The row written for a line, bounded as the table requires. */
export function opsLogRow({ level = 'info', source, actor = null, message, durationMs = null, requestId = null, signature = null, context = null }) {
  let ctx = context ? cleanDeep(JSON.parse(JSON.stringify(context))) : null
  if (ctx && JSON.stringify(ctx).length > 6000) ctx = { truncated: true }
  return [
    level, source, actor ? String(actor).slice(0, 40) : null, cleanLog(message).slice(0, 500) || '-',
    durationMs == null ? null : Math.max(0, Math.round(durationMs)), requestId ? String(requestId).slice(0, 80) : null,
    signature ? String(signature).slice(0, 120) : null, ctx,
  ]
}

export function createOpsLog(pool) {
  const sent = []
  const log = line => {
    const row = opsLogRow(line)
    return pool.query(`INSERT INTO collector.ops_log (origin,level,source,actor,message,duration_ms,request_id,signature,context)
      VALUES ('bot',$1,$2,$3,$4,$5,$6,$7,$8)`, row).catch(() => {})
  }
  return {
    log,
    info: line => log({ ...line, level: 'info' }),
    warn: line => log({ ...line, level: 'warn' }),
    error: line => log({ ...line, level: 'error' }),
    /** A message went to the chat: counted for the rate Twitch allows (30 seconds). */
    sent() { sent.push(Date.now()) },
    messages30s() {
      const since = Date.now() - 30_000
      while (sent.length && sent[0] < since) sent.shift()
      return sent.length
    },
    /** Lines older than 30 days go. */
    purge: () => pool.query('SELECT collector.ops_log_purge()').catch(() => {}),
  }
}

/** The short name of an error, for its signature: its SQL or network code, else its kind. */
export const errorCode = error => error?.code ?? error?.name ?? 'Error'
