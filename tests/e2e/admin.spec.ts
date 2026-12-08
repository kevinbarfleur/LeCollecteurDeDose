import { ADMIN } from './support/accounts'
import { query } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The administration of the season, used by an admin (not the owner): every number of the game is
// changed from the Équilibrage tab, saved, and read back from the database; the value is restored
// whatever happens.

const SETTING = 'karui.shield_cost'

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
    const field = page.getByRole('spinbutton', { name: w('adminBalance.settings.karui.shield_cost.label') })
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
  for (const key of ['players', 'events', 'lines', 'balance', 'system', 'backups', 'admins', 'audit']) {
    await expect(page.getByRole('link', { name: w(`seasonAdmin.nav.views.${key}.label`) }).first()).toBeVisible({ timeout: 30_000 })
  }
})
