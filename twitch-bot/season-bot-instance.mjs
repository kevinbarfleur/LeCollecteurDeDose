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

export async function acquireSeasonBotInstance(connectionString, channel, onLost) {
  const login = channel.trim().toLowerCase().replace(/^#/, '')
  if (!/^[a-z0-9_]{1,25}$/.test(login)) throw new Error('Invalid Twitch channel')
  const client = new pg.Client({
    connectionString: directBotConnection(connectionString),
    application_name: 'collecteur:twitch-instance',
    connectionTimeoutMillis: 10_000,
    query_timeout: 7_000,
    keepAlive: true,
  })
  let owned = false
  let closing = false
  function lose() {
    if (!owned || closing) return
    owned = false
    onLost()
  }
  client.on('error', lose)
  client.on('end', lose)
  try {
    await client.connect()
    const { rows: [result] } = await client.query(
      "SELECT pg_try_advisory_lock(hashtext('collector:twitch-instance'),hashtext($1)) AS acquired", [login],
    )
    if (!result.acquired) {
      throw Object.assign(new Error('A bot is already connected for this channel'), { code: 'BOT_ALREADY_RUNNING' })
    }
    owned = true
  } catch (error) {
    await client.end().catch(() => {})
    throw error
  }

  return {
    async listenForEvents(onRequest, onTemple, onSettings, onOpening) {
      client.on('notification', ({ channel, payload }) => {
        if (owned && !closing && channel === 'collector_manual_event' &&
          /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(payload)) onRequest(payload)
        if (owned && !closing && channel === 'collector_temple' && onTemple) onTemple(payload)
        if (owned && !closing && channel === 'collector_settings' && onSettings) onSettings()
        if (owned && !closing && channel === 'collector_opening' && onOpening) onOpening(payload)
      })
      // The web server only dispatches if a compatible bot is listening in this database.
      await client.query(`BEGIN;
        LISTEN collector_manual_event;
        LISTEN collector_temple;
        LISTEN collector_settings;
        LISTEN collector_opening;
        SELECT pg_advisory_lock(hashtext('collector:manual-event-listener'));
        COMMIT`)
    },
    async check() {
      if (!owned || closing) return false
      try {
        await client.query('SELECT 1')
        return owned && !closing
      } catch {
        lose()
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
