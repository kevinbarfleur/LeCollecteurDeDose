export function createSeasonAdminRuntime(pool) {
  let cached
  let expires = 0

  async function settings(refresh = false) {
    if (!refresh && Date.now() < expires) return cached
    try {
      const { rows } = await pool.query('SELECT chat_boosters,chat_vaals,chat_events,maintenance FROM collector.admin_settings WHERE singleton')
      cached = rows[0]
    } catch (error) {
      if (error.code !== '42P01') throw error
      cached = undefined
    }
    expires = Date.now() + 30_000
    return cached
  }

  async function report({ connected, rehearsal, events, boosters, vaals, automatic, version = null, connectedSince = null, listeners = null, messages30s = null }) {
    await pool.query(`
      INSERT INTO collector.admin_bot_status
        (singleton,connected,rehearsal,events_available,boosters_enabled,vaals_enabled,automatic_events_enabled)
      VALUES (true,$1,$2,$3,$4,$5,$6)
      ON CONFLICT (singleton) DO UPDATE SET seen_at=statement_timestamp(),
        connected=EXCLUDED.connected,rehearsal=EXCLUDED.rehearsal,events_available=EXCLUDED.events_available,
        boosters_enabled=EXCLUDED.boosters_enabled,vaals_enabled=EXCLUDED.vaals_enabled,
        automatic_events_enabled=EXCLUDED.automatic_events_enabled
    `, [connected, rehearsal, events, boosters, vaals, automatic])
    // What the bot runs and listens to (db/neon/032); a database before that migration has no columns for it
    await pool.query(`UPDATE collector.admin_bot_status SET version=$1, connected_since=$2, listeners=$3, messages_30s=$4 WHERE singleton`,
      [version, connectedSince, listeners, messages30s]).catch(error => { if (error.code !== '42703') throw error })
  }

  async function expireRequests() {
    await pool.query(`UPDATE collector.admin_event_requests r SET status=CASE
        WHEN EXISTS (SELECT 1 FROM collector.chat_events WHERE id='web:' || r.id) THEN 'applied' ELSE 'expired' END,
        finished_at=statement_timestamp()
      WHERE status='queued' AND created_at <= now() - interval '2 minutes'`)
  }

  async function dispatch(requestId, run) {
    const { rows: [request] } = await pool.query(`SELECT id,scenario,target_login,
        EXISTS (SELECT 1 FROM collector.chat_events WHERE id='web:' || r.id) AS already_applied
      FROM collector.admin_event_requests r
      WHERE id=$1 AND status='queued' AND created_at > now() - interval '2 minutes'`, [requestId])
    if (request) {
      const id = 'web:' + request.id
      let failure = false
      try {
        if (!request.already_applied) await run({ id, scenario: request.scenario, target: request.target_login ?? undefined })
      } catch {
        failure = true
      }
      // An announcement can fail after commit. The event ledger is authoritative.
      const applied = await pool.query('SELECT 1 FROM collector.chat_events WHERE id=$1', [id])
      const status = applied.rowCount ? 'applied' : failure ? 'failed' : 'skipped'
      await pool.query("UPDATE collector.admin_event_requests SET status=$2, finished_at=statement_timestamp() WHERE id=$1 AND status='queued'", [request.id, status])
      return { status, scenario: request.scenario, target: request.target_login ?? null }
    }
  }

  return { settings, report, expireRequests, dispatch }
}
