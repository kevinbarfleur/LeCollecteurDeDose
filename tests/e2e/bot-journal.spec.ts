import { randomUUID } from 'node:crypto'
import { ADMIN } from './support/accounts'
import { query, resetPlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The admin's bot tab reads the operations log (db/neon/032): a real operation of the site lands in
// it with its player, and the bot's lines (written here as the bot writes them) can be filtered by
// level, opened, followed along their operation, and isolated by it.

const REQUEST = `e2e-journal-${randomUUID().slice(0, 8)}`
const botLine = (level: string, source: string, message: string, extra: { signature?: string, context?: object } = {}) =>
  query(`INSERT INTO collector.ops_log (origin,level,source,actor,message,duration_ms,request_id,signature,context)
    VALUES ('bot',$1,$2,'e2e_journal',$3,42,$4,$5,$6)`, [level, source, message, REQUEST, extra.signature ?? null, extra.context ?? null])

test.afterAll(async () => { await query('DELETE FROM collector.ops_log WHERE request_id=$1', [REQUEST]) })

test('le journal du bot montre les opérations, les filtre et suit une requête', async ({ page, guard }) => {
  test.setTimeout(120_000)
  // The refused request below is the point: its 404 is expected
  guard.allow(/status of 404/)
  await resetPlayer(ADMIN.id, { login: ADMIN.login, orbs: 30, registry: .3, admin: true })
  await botLine('info', 'boosters', `!boosters reçu ${REQUEST}`)
  await botLine('error', 'twitch', `réponse non envoyée ${REQUEST}`, { signature: 'Twitch · réponse · e2e', context: { code: 'e2e', command: 'boosters' } })

  await signIn(page, ADMIN, '/admin?tab=bot')
  await expect(page.getByRole('link', { name: w('seasonAdmin.nav.views.bot.label'), exact: true }).first()).toBeVisible({ timeout: 30_000 })

  // A real operation of the site, as the admin: it lands in the log with its player
  const response = await page.evaluate(async () => (await fetch('/api/sets/openings/cAAAAAAAAAAAAAAAAAAAAAA/reveal', { method: 'POST' })).status)
  expect(response).toBe(200)
  await expect.poll(async () => (await query<{ n: number }>(
    "SELECT count(*)::int AS n FROM collector.ops_log WHERE origin='site' AND source='openings' AND actor=$1 AND at > now() - interval '1 minute'", [ADMIN.login])).rows[0].n,
  { timeout: 15_000 }).toBeGreaterThan(0)
  // A refused one too, once: a request that throws never reaches afterResponse (live check of December 10)
  const refused = await page.evaluate(async () => (await fetch('/api/sets/openings/pas-un-code/reveal', { method: 'POST' })).status)
  expect(refused).toBe(404)
  await expect.poll(async () => (await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM collector.ops_log WHERE origin='site' AND level='warn' AND actor=$1
      AND message LIKE 'POST /api/sets/openings/pas-un-code/reveal · 404%' AND at > now() - interval '1 minute'`, [ADMIN.login])).rows[0].n,
  { timeout: 15_000 }).toBe(1)

  // The bot's lines, filtered by level
  const journal = page.locator('.bot-journal__log')
  await expect(journal.getByText(`!boosters reçu ${REQUEST}`)).toBeVisible({ timeout: 30_000 })
  await journal.getByRole('radio', { name: new RegExp(`^${w('seasonAdmin.botJournal.levels.error')}`) }).click()
  await expect(journal.getByText(`réponse non envoyée ${REQUEST}`)).toBeVisible({ timeout: 15_000 })
  await expect(journal.getByText(`!boosters reçu ${REQUEST}`)).toHaveCount(0)

  // Opened: its facts, its context, and the timeline of its request
  await journal.getByText(`réponse non envoyée ${REQUEST}`).click()
  const detail = page.locator('.bot-journal__detail')
  await expect(detail.getByRole('heading', { name: `réponse non envoyée ${REQUEST}` })).toBeVisible()
  await expect(detail.getByText(REQUEST, { exact: true })).toBeVisible()
  await expect(detail.locator('.bot-journal__steps li')).toHaveCount(2)

  // Isolated by its request: both lines, whatever their level
  await detail.getByRole('button', { name: w('seasonAdmin.botJournal.sameRequest') }).click()
  await expect(journal.locator('.bot-journal__row')).toHaveCount(2, { timeout: 15_000 })

  // The error of the day, by kind
  await expect(page.getByText('Twitch · réponse · e2e')).toBeVisible()
})
