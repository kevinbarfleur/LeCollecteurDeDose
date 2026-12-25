import { ADMIN } from './support/accounts'
import { db, query, resetPlayer, wipePlayer } from './support/db'
import { openingMessage } from '../../twitch-bot/opening-reactions.mjs'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The administration of the season, used by an admin (not the owner): every number of the game is
// changed from the Équilibrage tab, saved, and read back from the database; the value is restored
// whatever happens.

// A number no other scenario reads (they run side by side): changing it cannot disturb them.
const SETTING = 'priest.daily_bonus'

test.describe('l’équilibrage', () => {
  let original: number

  test.beforeAll(async () => {
    original = (await query<{ value: number }>('SELECT value::float8 AS value FROM collector.game_settings WHERE key=$1', [SETTING])).rows[0].value
  })
  test.afterAll(async () => {
    await query('UPDATE collector.game_settings SET value=$2 WHERE key=$1', [SETTING, original])
  })

  test('un réglage modifié est enregistré, puis annulable avant d’enregistrer', async ({ page }) => {
    await signIn(page, ADMIN, '/admin?tab=balance')
    await page.getByRole('tab', { name: w('adminBalance.sections.ascendancies') }).click()
    const field = page.getByRole('spinbutton', { name: w('adminBalance.settings.priest.daily_bonus.label') })
    await expect(field).toHaveValue(String(original), { timeout: 30_000 })

    // A change can be dropped before saving.
    await field.fill(String(original + 1))
    await page.getByRole('button', { name: w('adminBalance.cancel') }).click()
    await expect(field).toHaveValue(String(original))

    // Saved, it reaches the database.
    const next = original === 99 ? 98 : original + 1
    await field.fill(String(next))
    await page.getByRole('button', { name: w('adminBalance.save') }).click()
    await expect(page.getByText(w('adminBalance.saved', { count: 1 }))).toBeVisible({ timeout: 15_000 })
    const { rows: [saved] } = await query<{ value: number }>('SELECT value::float8 AS value FROM collector.game_settings WHERE key=$1', [SETTING])
    expect(saved.value).toBe(next)
  })
})

test('chaque onglet de l’administration se nomme dans la navigation', async ({ page }) => {
  await signIn(page, ADMIN, '/admin')
  for (const key of ['players', 'temple', 'market', 'gifts', 'events', 'lines', 'balance', 'system', 'backups', 'admins', 'audit']) {
    await expect(page.getByRole('link', { name: w(`seasonAdmin.nav.views.${key}.label`) }).first()).toBeVisible({ timeout: 30_000 })
  }
})

// Season 2 in the administration (task-034): the sheet of a player, the bot's new lines and the
// overview. The player looked at never signs in: they exist in the database only.
test.describe('la saison 2 dans l’administration', () => {
  // Outside the accounts that sign in (900000101 to 110), so that no other scenario resets it meanwhile.
  const SHEET = { id: '900000120', login: 'e2e_fiche' }
  const KIND = 'no_balls_gauge'
  let lines: string[] = []

  test.beforeAll(async () => {
    lines = (await query<{ line: string }>('SELECT line FROM collector.ascendancy_lines WHERE kind=$1 ORDER BY line', [KIND])).rows.map(row => row.line)
  })
  test.afterAll(async () => {
    await wipePlayer(SHEET.id)
    await query('DELETE FROM collector.ascendancy_lines WHERE kind=$1', [KIND])
    for (const line of lines) await query('INSERT INTO collector.ascendancy_lines(kind,line) VALUES ($1,$2)', [KIND, line])
  })

  test('la fiche d’un joueur montre ses pouvoirs, et l’admin lève puis retire un bouclier', async ({ page }) => {
    await resetPlayer(SHEET.id, { login: SHEET.login, registry: .3, ascendancy: 'karui_guardian' })
    await signIn(page, ADMIN, '/admin?tab=players')
    await page.locator('#admin-player-query').fill(SHEET.login)
    await page.getByRole('button', { name: w('seasonAdmin.players.search.submit') }).click()
    await expect(page.getByRole('heading', { name: w('seasonAdmin.players.sheet.ascendancy.title') })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(w('seasonAdmin.players.sheet.ascendancy.worn'), { exact: true })).toBeVisible()

    const shields = async () => (await query<{ count: number }>(
      'SELECT count(*)::int AS count FROM collector.karui_shields WHERE player_id=$1 AND consumed_at IS NULL', [SHEET.id])).rows[0].count
    await page.getByRole('button', { name: w('seasonAdmin.players.sheet.powers.shieldGive') }).click()
    await expect(page.getByRole('button', { name: w('seasonAdmin.players.sheet.powers.shieldRemove') })).toBeVisible()
    expect(await shields()).toBe(1)
    await page.getByRole('button', { name: w('seasonAdmin.players.sheet.powers.shieldRemove') }).click()
    await expect(page.getByRole('button', { name: w('seasonAdmin.players.sheet.powers.shieldGive') })).toBeVisible()
    expect(await shields()).toBe(0)
  })

  test('les répliques de No Balls se modifient depuis l’admin', async ({ page }) => {
    await signIn(page, ADMIN, '/admin?tab=lines')
    const field = page.getByRole('textbox', { name: w('adminEvents.lines.kinds.noBallsGauge.title') })
    await expect(field).toBeVisible({ timeout: 30_000 })
    const panel = page.locator('.admin-panel').filter({ has: field })

    // A value of another kind is refused before saving.
    await field.fill('No Balls {username}')
    await expect(panel.getByText(w('adminEvents.lines.temple.invalid'))).toBeVisible()
    await expect(panel.getByRole('button', { name: w('adminEvents.lines.save') })).toBeDisabled()

    await field.fill('Jauge {level}, {points} points.\nToujours rien, {level}.')
    await panel.getByRole('button', { name: w('adminEvents.lines.save') }).click()
    await expect(page.getByText(w('adminEvents.lines.saved'))).toBeVisible()
    const saved = (await query<{ line: string }>('SELECT line FROM collector.ascendancy_lines WHERE kind=$1 ORDER BY line', [KIND])).rows.map(row => row.line)
    expect(saved).toEqual(['Jauge {level}, {points} points.', 'Toujours rien, {level}.'])
  })

  test('les réactions du bot aux T0 des ouvertures se modifient depuis l’admin', async ({ page }) => {
    await query("DELETE FROM collector.admin_event_messages WHERE scenario='openings' AND slot='jackpot'")
    try {
      await signIn(page, ADMIN, '/admin?tab=lines')
      const field = page.getByRole('textbox', { name: 'Une T0', exact: true })
      await expect(field).toBeVisible({ timeout: 30_000 })
      const item = page.locator('.season-lines__item').filter({ has: field })

      // {count} belongs to the case of several T0, not to this one.
      await field.fill('{count} T0 !')
      await expect(item.getByText(w('adminEvents.lines.temple.invalid'))).toBeVisible()
      await expect(item.getByRole('button', { name: w('adminEvents.lines.save') })).toBeDisabled()

      await field.fill('@{login} tient {card} !')
      await expect(item.locator('.season-lines__preview')).toContainText('@Exile tient Mageblood !')
      await item.getByRole('button', { name: w('adminEvents.lines.save') }).click()
      await expect(page.getByText(w('adminEvents.lines.saved'))).toBeVisible()
      const saved = await query<{ variants: string[] }>("SELECT variants FROM collector.admin_event_messages WHERE scenario='openings' AND slot='jackpot'")
      expect(saved.rows[0]?.variants).toEqual(['@{login} tient {card} !'])

      // Back to the defaults
      await item.getByRole('button', { name: w('adminEvents.lines.resetDefault') }).click()
      await expect.poll(async () => (await query("SELECT 1 FROM collector.admin_event_messages WHERE scenario='openings' AND slot='jackpot'")).rowCount).toBe(0)
    } finally {
      await query("DELETE FROM collector.admin_event_messages WHERE scenario='openings' AND slot='jackpot'")
    }
  })

  test('l’admin fait dire au bot une réaction à une T0, pour l’entendre en live', async ({ page }) => {
    // This test stands for the bot: it listens, holding the lock a running bot holds (unless a bot of
    // the development base already holds it).
    const bot = await db().connect()
    const heard: string[] = []
    bot.on('notification', ({ channel, payload }) => { if (channel === 'collector_opening' && payload) heard.push(payload) })
    await bot.query('LISTEN collector_opening')
    const { rows: [{ locked }] } = await bot.query("SELECT pg_try_advisory_lock(hashtext('collector:manual-event-listener')) AS locked")
    try {
      await signIn(page, ADMIN, '/admin?tab=lines')
      const field = page.getByRole('textbox', { name: 'Une T0 foil', exact: true })
      await expect(field).toBeVisible({ timeout: 30_000 })
      const item = page.locator('.season-lines__item').filter({ has: field })
      await item.getByRole('button', { name: w('adminEvents.lines.openings.test') }).click()
      await expect(item.getByText(w('adminEvents.lines.openings.testSent'))).toBeVisible()

      await expect.poll(() => heard.length, { timeout: 15_000 }).toBe(1)
      const notice = JSON.parse(heard[0]!)
      expect(notice.test).toBe(true)
      expect(notice.cards).toHaveLength(1)
      expect(notice.cards[0].foil).toBe(true)
      const line = openingMessage(notice, new Map(), () => 0)
      expect(line).toContain(`@${notice.login}`)
      expect(line).toContain(notice.cards[0].name)
    } finally {
      if (locked) await bot.query("SELECT pg_advisory_unlock(hashtext('collector:manual-event-listener'))")
      await bot.query('UNLISTEN collector_opening')
      bot.release()
    }
  })

  test('la vue d’ensemble montre le Temple, le Marché, No Balls et les ascendances', async ({ page }) => {
    await signIn(page, ADMIN, '/admin')
    const pulse = page.locator('.admin-pulse')
    await expect(pulse.getByRole('heading', { name: w('seasonAdmin.overview.pulse.title') })).toBeVisible({ timeout: 30_000 })
    for (const key of ['temple', 'market', 'noBalls', 'ascendancies']) {
      await expect(pulse.getByText(w(`seasonAdmin.overview.pulse.${key}`), { exact: true })).toBeVisible()
    }
    await pulse.getByRole('link', { name: w('seasonAdmin.overview.pulse.market') }).click()
    await expect(page).toHaveURL(/tab=market/)
    await expect(page.getByRole('heading', { name: w('seasonAdmin.market.offers.title') })).toBeVisible({ timeout: 30_000 })
  })
})
