import type { H3Event } from 'h3'
import type { QueryResultRow } from 'pg'

// The build of the end-to-end tests only (`import.meta.e2e`, compiled out of the deployed site): an
// account of the tests may impose a draw with a header, so that a test plays each outcome for real
// and checks it on screen and in the database (docs/TESTS.md). The value goes to a setting of the
// database for the length of the transaction; the SQL reads it (migrations 029, 030).
const overrides = {
  outcome: { header: 'x-test-outcome', setting: 'collector.test_outcome' },
  entry: { header: 'x-test-entry', setting: 'collector.test_entry' },
} as const

/** `text` on the season database, with the draw a test imposes when there is one. */
export async function seasonQueryWithTestDraw<T extends QueryResultRow>(
  event: H3Event, userId: string, draw: keyof typeof overrides, text: string, values: unknown[],
) {
  const db = seasonDb()
  const { header, setting } = overrides[draw]
  const imposed = import.meta.e2e && /^9000001\d\d$/.test(userId) ? String(getHeader(event, header) ?? '').slice(0, 40) : ''
  if (!imposed) return db.query<T>(text, values)
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT set_config($1, $2, true)', [setting, imposed])
    const result = await client.query<T>(text, values)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}
