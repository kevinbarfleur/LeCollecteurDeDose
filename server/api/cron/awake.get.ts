/**
 * Called once a day by Vercel (nuxt.config.ts, nitro.vercel.config.crons). The Free plan of Supabase
 * pauses a project that receives too few queries over seven days: « a few user requests to the
 * database each day » keep it awake (https://supabase.com/docs/guides/platform/free-project-pausing,
 * read on December 23, 2026). A few small reads, as a page would make: nothing is written, no player
 * sees it. It comes from outside the database on purpose: a task of the database's own sleeps with it.
 */
const READS = [
  'SELECT active_set FROM collector.season WHERE singleton',
  'SELECT maintenance FROM collector.admin_settings WHERE singleton',
  'SELECT number FROM collector.seasons ORDER BY number DESC LIMIT 1',
  "SELECT count(*) FROM collector.temples WHERE status IN ('open','closed')",
  'SELECT count(*) FROM collector.sets',
]

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const db = seasonDb()
  for (const sql of READS) await db.query(sql)
  return { awake: true, reads: READS.length }
})