import pg from 'pg'
import { randomUUID } from 'node:crypto'
import { hostname, userInfo } from 'node:os'

/**
 * The database address as pg reads it today, said plainly: pg treats sslmode=require (and prefer,
 * verify-ca) as verify-full, and writes a security warning of six lines at each connection, which
 * filled the console of the desktop app. verify-full is what it does already.
 */
export function plainSslMode(connectionString) {
  const url = new URL(connectionString)
  if (['prefer', 'require', 'verify-ca'].includes(url.searchParams.get('sslmode') ?? '')) url.searchParams.set('sslmode', 'verify-full')
  return url.href
}

export function directBotConnection(connectionString) {
  const url = new URL(plainSslMode(connectionString))
  // Neon uses transaction pooling. An advisory lock must stay on the same connection.
  if (/^ep-[a-z0-9-]+-pooler\..+\.neon\.tech$/i.test(url.hostname)) {
    url.hostname = url.hostname.replace(/-pooler\./i, '.')
  }
  if (/-pooler(?:\.|$)/i.test(url.hostname)) {
    throw Object.assign(new Error('A direct Postgres connection is required for the bot lock'), { code: 'BOT_LOCK_NEEDS_DIRECT' })
  }
  return url.href
}

// How long to wait before each new try at the lock once its connection dropped: quick at first (a blip
// of the network), then every 30 seconds for as long as it takes (the PC woke from sleep, the Wi-Fi
// came back).
const RETRY_DELAYS = [2_000, 5_000, 10_000, 20_000, 30_000]
// The holder of the lock gives a sign of life this often; one silent this long is gone.
const HEARTBEAT_MS = 10_000
const SILENT_MS = 60_000
// A former run of the same PC is gone sooner: two signs of life missed. Not at once: two bots started
// from two terminals of one PC are both alive, and would close each other in turn.
const SEAT_SILENT_MS = 25_000

/**
 * Where this bot runs from: the PC (shown to the admins), and its seat, the PC, its Windows account and
 * whether it is the desktop app or a terminal. The desktop app runs one bot at a time on a PC: a lease
 * left by the same seat is a former run of this very bot, gone without a word.
 */
export function botSeat(kind = process.env.COLLECTEUR_BOT_ACTIVITY === '1' ? 'app' : 'terminal') {
  const host = (hostname() || 'pc').slice(0, 64)
  let account = ''
  try { account = userInfo().username } catch { /* no account name: the PC alone */ }
  return { host, seat: `${host}/${account}/${kind}`.slice(0, 120) }
}

// The lock: two keys, the bots of the season and the channel. Taking it writes the lease on the same
// statement, so that a lock held always has its lease (db/neon/035_bot_lease.sql).
const KEYS = "hashtext('collector:twitch-instance'), hashtext($1)"
const ACQUIRE = `WITH got AS (SELECT pg_try_advisory_lock(${KEYS}) AS acquired)
  INSERT INTO collector.bot_lease AS lease (channel, instance, seat, host, version, pid, backend_start, acquired_at, heartbeat_at)
  SELECT $1, $2, $3, $4, $5, pg_backend_pid(), (SELECT backend_start FROM pg_stat_activity WHERE pid = pg_backend_pid()),
    statement_timestamp(), statement_timestamp()
  FROM got WHERE got.acquired
  ON CONFLICT (channel) DO UPDATE SET instance = EXCLUDED.instance, seat = EXCLUDED.seat, host = EXCLUDED.host,
    version = EXCLUDED.version, pid = EXCLUDED.pid, backend_start = EXCLUDED.backend_start,
    acquired_at = EXCLUDED.acquired_at, heartbeat_at = EXCLUDED.heartbeat_at
  RETURNING pid, backend_start`
// A database without the lease (before migration 035): the lock alone, as before.
const ACQUIRE_LOCK_ONLY = `SELECT pg_try_advisory_lock(${KEYS}) AS acquired, pg_backend_pid() AS pid,
  (SELECT backend_start FROM pg_stat_activity WHERE pid = pg_backend_pid()) AS backend_start`
// The session holding the lock in this database (pg_locks shows the keys unsigned), and its lease.
const HOLDER = `SELECT l.pid, a.backend_start AS started, b.instance, b.seat, b.host, b.version, b.pid AS lease_pid,
    b.backend_start AS lease_start, b.acquired_at, (extract(epoch FROM statement_timestamp() - b.heartbeat_at) * 1000)::bigint AS silent_ms
  FROM pg_locks l
  LEFT JOIN pg_stat_activity a ON a.pid = l.pid
  LEFT JOIN collector.bot_lease b ON b.channel = $1
  WHERE l.locktype = 'advisory' AND l.granted AND l.objsubid = 2
    AND l.database = (SELECT oid FROM pg_database WHERE datname = current_database())
    AND l.classid::bigint = hashtext('collector:twitch-instance')::bigint & 4294967295
    AND l.objid::bigint = hashtext($1)::bigint & 4294967295`
const HOLDER_LOCK_ONLY = `SELECT l.pid, a.backend_start AS started FROM pg_locks l LEFT JOIN pg_stat_activity a ON a.pid = l.pid
  WHERE l.locktype = 'advisory' AND l.granted AND l.objsubid = 2
    AND l.database = (SELECT oid FROM pg_database WHERE datname = current_database())
    AND l.classid::bigint = hashtext('collector:twitch-instance')::bigint & 4294967295
    AND l.objid::bigint = hashtext($1)::bigint & 4294967295`
const BEAT = `UPDATE collector.bot_lease SET heartbeat_at = statement_timestamp()
  WHERE channel = $1 AND instance = $2 AND pid = pg_backend_pid()`
const RELEASE = 'DELETE FROM collector.bot_lease WHERE channel = $1 AND instance = $2'

const sameStart = (a, b) => !a || !b || new Date(a).getTime() === new Date(b).getTime()

/**
 * Who holds the lock, and what to do about it:
 * - 'own': a former session of this bot, cut off but still open on the server;
 * - 'seat': a former run of the same bot on this PC, silent for two signs of life (the PC slept, the
 *   app was killed during a network cut);
 * - 'silent': another bot, silent for a minute: gone;
 * - 'busy': another bot, alive (or one that writes no lease: an older version), which keeps the channel.
 * The first three are closed and the lock taken again.
 */
export function judgeHolder(holder, { instance, seat, sessions, silentMs = SILENT_MS, seatSilentMs = SEAT_SILENT_MS }) {
  const known = sessions.get(holder.pid)
  if (known !== undefined && sameStart(known, holder.started)) return 'own'
  const leased = holder.lease_pid === holder.pid && sameStart(holder.lease_start, holder.started)
  if (!leased) return 'busy'
  if (holder.instance === instance) return 'own'
  const silent = Number(holder.silent_ms)
  if (holder.seat === seat && silent >= seatSilentMs) return 'seat'
  if (silent >= silentMs) return 'silent'
  return 'busy'
}

const describe = holder => holder?.host ? {
  host: holder.host, version: holder.version ?? null, since: holder.acquired_at ? new Date(holder.acquired_at).toISOString() : null,
  silentMs: holder.silent_ms == null ? null : Number(holder.silent_ms),
} : null

/**
 * The bot's lock on its channel: one bot per channel, held by an advisory lock on a connection of its
 * own, with its lease (db/neon/035_bot_lease.sql). When that connection drops (the network, the PC
 * asleep, Neon closing it), the lock is gone with it or left with a session the server still keeps: the
 * bot stays in the chat without acting (`owns()` is false) and takes the lock back on a new connection.
 * It only gives up (`onLost`) when another bot, alive, holds the channel.
 *
 * Until December 12, 2026 any drop stopped the bot for good. On December 13 at 2:15 the retake found
 * the lock still held by the bot's own former session (the server had not seen the cut) and stopped
 * the bot. The lease now tells whose session holds the lock and whether it still lives.
 *
 * `events` (optional) hears what happens: dropped(code), retrying(code, attempt), retaken(attempts),
 * and cleared({ reason, host, ... }) when a former session or a silent bot was closed to free the lock.
 */
export async function acquireSeasonBotInstance(connectionString, channel, onLost, events = {}, {
  delays = RETRY_DELAYS, heartbeatMs = HEARTBEAT_MS, silentMs = SILENT_MS, seatSilentMs = SEAT_SILENT_MS, createClient, version = null, place = botSeat(),
} = {}) {
  const login = channel.trim().toLowerCase().replace(/^#/, '')
  if (!/^[a-z0-9_]{1,25}$/.test(login)) throw new Error('Invalid Twitch channel')
  const make = createClient ?? (() => new pg.Client({
    connectionString: directBotConnection(connectionString),
    application_name: 'collecteur:twitch-instance',
    connectionTimeoutMillis: 10_000,
    query_timeout: 7_000,
    keepAlive: true,
  }))
  const instance = randomUUID()
  const { host, seat } = place
  // The server's sessions that held the lock for this bot (number, start): a lock held by one is its own.
  const sessions = new Map()
  // Whether the database has the lease (migration 035); without it, the lock alone.
  let leases = true
  let client
  let owned = false
  let closing = false
  let retaking = false
  let listeners
  let beat
  let beating
  // Why the last check failed, for the journal when it is what closed the connection
  let failure

  async function acquire(connection) {
    if (leases) {
      try {
        const { rows: [row] } = await connection.query(ACQUIRE, [login, instance, seat, host, version])
        if (!row) return false
        sessions.set(row.pid, row.backend_start)
        return true
      } catch (error) {
        if (error.code !== '42P01') throw error
        // The statement that failed may have taken the lock: it is the session's, taken again below.
        leases = false
      }
    }
    const { rows: [row] } = await connection.query(ACQUIRE_LOCK_ONLY, [login])
    if (row.acquired) sessions.set(row.pid, row.backend_start)
    return row.acquired
  }

  const holderOf = connection => connection.query(leases ? HOLDER : HOLDER_LOCK_ONLY, [login]).then(({ rows }) => rows[0])

  /**
   * A new connection that holds the lock, or an error: BOT_ALREADY_RUNNING (with `holder`) when another
   * bot, alive, has the channel.
   */
  async function take() {
    const next = make()
    try {
      await next.connect()
      for (let round = 0; round < 3; round++) {
        if (await acquire(next)) return next
        const holder = await holderOf(next)
        // Let go in between: the lock again
        if (!holder) continue
        const verdict = judgeHolder(holder, { instance, seat, sessions, silentMs, seatSilentMs })
        if (verdict === 'busy') {
          throw Object.assign(new Error('A bot is already connected for this channel'), { code: 'BOT_ALREADY_RUNNING', holder: describe(holder) })
        }
        // Closed, waiting up to five seconds for it to go (allowed on the sessions of one's own role)
        // (false when another bot closed it first: the lock is looked at again all the same)
        const { rows: [ended] } = await next.query('SELECT pg_terminate_backend($1, 5000) AS closed', [holder.pid])
        sessions.delete(holder.pid)
        if (ended?.closed) events.cleared?.({ reason: verdict, pid: holder.pid, ...describe(holder) })
      }
      throw Object.assign(new Error('The bot lock keeps being taken by another session'), { code: 'BOT_LOCK_CONTENDED' })
    } catch (error) {
      await next.end().catch(() => {})
      throw error
    }
  }

  function watch(current) {
    const drop = error => {
      if (current !== client || !owned || closing) return
      owned = false
      stopBeating()
      void current.end().catch(() => {})
      events.dropped?.(error?.code ?? failure ?? error?.name ?? 'closed')
      failure = undefined
      void retake()
    }
    current.on('error', drop)
    current.on('end', () => drop())
    current.on('notification', ({ channel, payload }) => {
      if (current !== client || !owned || closing || !listeners) return
      const { onRequest, onTemple, onSettings, onOpening } = listeners
      if (channel === 'collector_manual_event' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(payload)) onRequest(payload)
      if (channel === 'collector_temple' && onTemple) onTemple(payload)
      if (channel === 'collector_settings' && onSettings) onSettings()
      if (channel === 'collector_opening' && onOpening) onOpening(payload)
    })
  }

  // The web server only dispatches if a compatible bot is listening in this database.
  const listen = current => current.query(`BEGIN;
    LISTEN collector_manual_event;
    LISTEN collector_temple;
    LISTEN collector_settings;
    LISTEN collector_opening;
    SELECT pg_advisory_lock(hashtext('collector:manual-event-listener'));
    COMMIT`)

  /**
   * The sign of life, on the lock's own connection: true while the bot holds its channel. A lease that is
   * gone (removed by hand) is written again: the lock is still this bot's. A connection that no longer
   * answers is as good as dropped: closing it starts the retake.
   */
  async function heartbeat() {
    if (!owned || closing) return false
    const current = client
    try {
      if (leases) {
        const { rowCount } = await current.query(BEAT, [login, instance])
        if (rowCount === 0 && owned && current === client) await acquire(current)
      } else {
        await current.query('SELECT 1')
      }
      return owned && !closing && current === client
    } catch (error) {
      if (current !== client) return false
      // A late answer says so ("slow"), not "closed": the journal tells it from a cut connection.
      failure = error?.code ?? (/timeout/i.test(error?.message ?? '') ? 'slow' : error?.name ?? 'check')
      void current.end().catch(() => {})
      return false
    }
  }

  function startBeating() {
    stopBeating()
    beat = setInterval(() => {
      if (beating) return
      beating = heartbeat().finally(() => { beating = undefined })
    }, heartbeatMs)
    beat.unref?.()
  }
  function stopBeating() {
    clearInterval(beat)
    beat = undefined
  }

  async function retake() {
    if (retaking || closing) return
    retaking = true
    try {
      for (let attempt = 1; !closing; attempt++) {
        await new Promise(resolve => setTimeout(resolve, delays[Math.min(attempt, delays.length) - 1]))
        if (closing) return
        try {
          const next = await take()
          if (closing) { await next.end().catch(() => {}); return }
          client = next
          watch(next)
          // Listening fails when a former session still holds the listeners' lock: the new connection is
          // closed with its lock, or it would block the next try.
          if (listeners) await listen(next).catch(async error => { await next.end().catch(() => {}); throw error })
          owned = true
          startBeating()
          events.retaken?.(attempt)
          return
        } catch (error) {
          // Another bot, alive, took the channel while this one was cut off: it is the one that stays.
          if (error.code === 'BOT_ALREADY_RUNNING') { onLost(error.holder ?? null); return }
          events.retrying?.(error.code ?? error.name, attempt)
        }
      }
    } finally {
      retaking = false
    }
  }

  client = await take()
  watch(client)
  owned = true
  startBeating()

  return {
    /** This run of the bot, and where it runs from (for the journal). */
    instance, host,
    async listenForEvents(onRequest, onTemple, onSettings, onOpening) {
      listeners = { onRequest, onTemple, onSettings, onOpening }
      await listen(client)
    },
    /** Whether the bot holds its channel right now, without asking the server: what gates its actions. */
    owns: () => owned && !closing,
    /** Whether the bot holds its channel, asked to the server (a sign of life). */
    check: heartbeat,
    async close() {
      if (closing) return
      closing = true
      const held = owned
      owned = false
      stopBeating()
      await beating?.catch(() => {})
      // Let go of the lease first: the admins see the bot stopped at once, and another may start.
      if (held && leases) await client.query(RELEASE, [login, instance]).catch(() => {})
      await client.end()
    },
  }
}
