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

  async function report({ connected, rehearsal, events, boosters, vaals, automatic }) {
    await pool.query(`
      INSERT INTO collector.admin_bot_status
        (singleton,connected,rehearsal,events_available,boosters_enabled,vaals_enabled,automatic_events_enabled)
      VALUES (true,$1,$2,$3,$4,$5,$6)
      ON CONFLICT (singleton) DO UPDATE SET seen_at=statement_timestamp(),
        connected=EXCLUDED.connected,rehearsal=EXCLUDED.rehearsal,events_available=EXCLUDED.events_available,
        boosters_enabled=EXCLUDED.boosters_enabled,vaals_enabled=EXCLUDED.vaals_enabled,
        automatic_events_enabled=EXCLUDED.automatic_events_enabled
    `, [connected, rehearsal, events, boosters, vaals, automatic])
  }

  async function drain(run) {
    await pool.query("UPDATE collector.admin_event_requests SET status='expired', finished_at=statement_timestamp() WHERE status='queued' AND created_at <= now() - interval '2 minutes'")
    if (!run) return
    const { rows } = await pool.query("SELECT id,scenario,target_login FROM collector.admin_event_requests WHERE status='queued' ORDER BY created_at,id LIMIT 10")
    for (const request of rows) {
      const id = 'web:' + request.id
      let failure = false
      try {
        await run({ id, scenario: request.scenario, target: request.target_login ?? undefined })
      } catch {
        failure = true
      }
      // An announcement can fail after commit. The event ledger is authoritative.
      const applied = await pool.query('SELECT 1 FROM collector.chat_events WHERE id=$1', [id])
      const status = applied.rowCount ? 'applied' : failure ? 'failed' : 'skipped'
      await pool.query("UPDATE collector.admin_event_requests SET status=$2, finished_at=statement_timestamp() WHERE id=$1 AND status='queued'", [request.id, status])
    }
  }

  return { settings, report, drain }
}
