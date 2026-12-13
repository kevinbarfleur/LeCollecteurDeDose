import pg from 'pg'

export function directBotConnection(connectionString) {
  const url = new URL(connectionString)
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

/**
 * The bot's lock on its channel: one bot per channel, held by an advisory lock on a connection of its
 * own. When that connection drops (the network, the PC asleep, Neon closing it), the lock is gone with
 * it: the bot stays in the chat and takes it back on a new connection. It only gives up (`onLost`)
 * when another bot took the channel in the meantime.
 *
 * Until December 12, 2026 any drop stopped the bot for good: it went quiet at 9:10 that morning and
 * stayed so until restarted by hand, with no cause written down.
 *
 * A cut network leaves the bot's old session alive on the server for a while: the server has not seen
 * the cut, and that session still holds the lock. On December 13 at 2:15 the connection was reset, the
 * retake two seconds later found the lock taken by that very session, took it for another bot, and
 * stopped the bot. The bot now keeps the server's number of every session that held its lock: a lock
 * held by one of them is its own, and that session is closed (`pg_terminate_backend`, allowed on the
 * sessions of one's own role) before taking the lock again.
 *
 * `events` (optional) hears what happens: dropped(code), retaken(attempts), retrying(code, attempt)
 * when a try fails, and cleared(pid) when the bot's own former session was closed to free its lock.
 */
export async function acquireSeasonBotInstance(connectionString, channel, onLost, events = {}, { delays = RETRY_DELAYS, createClient } = {}) {
  const login = channel.trim().toLowerCase().replace(/^#/, '')
  if (!/^[a-z0-9_]{1,25}$/.test(login)) throw new Error('Invalid Twitch channel')
  const make = createClient ?? (() => new pg.Client({
    connectionString: directBotConnection(connectionString),
    application_name: 'collecteur:twitch-instance',
    connectionTimeoutMillis: 10_000,
    query_timeout: 7_000,
    keepAlive: true,
  }))
  let client
  let owned = false
  let closing = false
  let retaking = false
  let listeners
  // Why the last check failed, for the journal when it is what closed the connection
  let failure
  // The server's numbers of the sessions that held the lock for this bot: a lock held by one of them is
  // this bot's own, left behind by a cut connection.
  const sessions = new Set()

  const tryLock = connection => connection.query(
    "SELECT pg_try_advisory_lock(hashtext('collector:twitch-instance'),hashtext($1)) AS acquired, pg_backend_pid() AS pid", [login],
  ).then(({ rows: [result] }) => result)
  // Who holds the lock: the session of the two-key advisory lock (pg_locks shows the keys unsigned).
  const holderOf = connection => connection.query(`SELECT pid FROM pg_locks
    WHERE locktype = 'advisory' AND granted AND objsubid = 2
      AND classid::bigint = hashtext('collector:twitch-instance')::bigint & 4294967295
      AND objid::bigint = hashtext($1)::bigint & 4294967295`, [login]).then(({ rows }) => rows[0]?.pid)

  /** A new connection that holds the lock, or an error (code BOT_ALREADY_RUNNING when another bot has it). */
  async function take() {
    const next = make()
    try {
      await next.connect()
      let result = await tryLock(next)
      if (!result.acquired) {
        const holder = await holderOf(next).catch(() => undefined)
        if (holder != null && sessions.has(holder)) {
          // This bot's own session, cut off: closed (waiting up to 5 s for it to go), then the lock again.
          await next.query('SELECT pg_terminate_backend($1, 5000)', [holder])
          result = await tryLock(next)
          if (!result.acquired) throw Object.assign(new Error('The bot\'s former session still holds its lock'), { code: 'BOT_LOCK_LEFT_BEHIND' })
          events.cleared?.(holder)
        } else {
          throw Object.assign(new Error('A bot is already connected for this channel'), { code: 'BOT_ALREADY_RUNNING' })
        }
      }
      sessions.add(result.pid)
      return next
    } catch (error) {
      await next.end().catch(() => {})
      throw error
    }
  }

  function watch(current) {
    const drop = error => {
      if (current !== client || !owned || closing) return
      owned = false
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
          // Listening fails when the former session still holds the listeners' lock: the new connection
          // is closed with its lock, or it would block the next try.
          client = next
          watch(next)
          if (listeners) await listen(next).catch(async error => { await next.end().catch(() => {}); throw error })
          owned = true
          events.retaken?.(attempt)
          return
        } catch (error) {
          // Another bot took the channel while this one was cut off: it is the one that stays.
          if (error.code === 'BOT_ALREADY_RUNNING') { onLost(); return }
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

  return {
    async listenForEvents(onRequest, onTemple, onSettings, onOpening) {
      listeners = { onRequest, onTemple, onSettings, onOpening }
      await listen(client)
    },
    /** Whether the bot holds its channel right now (false while it takes the lock back). */
    async check() {
      if (!owned || closing) return false
      try {
        await client.query('SELECT 1')
        return owned && !closing
      } catch (error) {
        // A connection that no longer answers is as good as dropped: closing it starts the retake.
        // A late answer says so ("slow"), not "closed": the journal tells it from a cut connection.
        failure = error?.code ?? (/timeout/i.test(error?.message ?? '') ? 'slow' : error?.name ?? 'check')
        void client.end().catch(() => {})
        return false
      }
    },
    async close() {
      if (closing) return
      closing = true
      owned = false
      await client.end()
    },
  }
}
