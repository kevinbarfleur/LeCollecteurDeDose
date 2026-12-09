import { testAccount } from './support/accounts'
import { activeSet, orbsOf, query, resetPlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w, wPattern } from './support/wording'

// The Labyrinth of the ascendancies (docs/ASCENDANCES.md), as a player goes through it: the gate
// of the registry, the hall of the four doors, the crown, then each power behind its door.
// The scenes are 3D: the inscriptions under the doors and the docks are the page's own buttons.

const NEWCOMER = testAccount(2)
const GUARDIAN = testAccount(3)
const GAMBLER = testAccount(4)
const EXPLORER = testAccount(4)
const ALL = ['vaal_priest', 'perandus_gambler', 'kalguuran_explorer', 'karui_guardian']

const doorPlaque = (page: import('@playwright/test').Page, nameKey: string) =>
  page.locator('.maze__plaque').filter({ hasText: w(nameKey) })

test.describe('le Labyrinthe sans WebGL', () => {
  test('montre les quatre portes en 2D, et la couronne se prend quand même', async ({ page }) => {
    await resetPlayer(NEWCOMER.id, { login: NEWCOMER.login, orbs: 30, registry: .3, unlocked: ALL })
    await signIn(page, NEWCOMER, '/ascendances?webgl=0')
    await expect(page.locator('.lab-stage')).toHaveCount(0)
    const door = page.locator('.door').filter({ hasText: w('ascendancy.list.karuiGuardian.name') })
    await door.getByRole('button', { name: w('ascendancy.hall.chooseFree') }).click()
    await page.getByRole('dialog').getByRole('button', { name: w('ascendancy.hall.take') }).click()
    await expect(page.locator('.hall__power-title')).toContainText(w('ascendancy.list.karuiGuardian.name'), { timeout: 20_000 })
    await expect(page.locator('.power--flat .power__dock')).toBeVisible()
  })
})

test.describe('la porte du Labyrinthe', () => {
  test('reste fermée sous le seuil du registre', async ({ page }) => {
    await resetPlayer(NEWCOMER.id, { login: NEWCOMER.login, orbs: 30, registry: .02 })
    await signIn(page, NEWCOMER, '/ascendances')
    await expect(page.getByText(w('ascendancy.gate.title'))).toBeVisible()
    await page.getByRole('link', { name: w('ascendancy.maze.toCollection') }).click()
    await expect(page).toHaveURL(/\/collection/)
  })

  test('le premier choix est gratuit et met la couronne', async ({ page }) => {
    await resetPlayer(NEWCOMER.id, { login: NEWCOMER.login, orbs: 30, registry: .3, unlocked: ALL })
    await signIn(page, NEWCOMER, '/ascendances')
    const plaque = doorPlaque(page, 'ascendancy.list.karuiGuardian.name')
    await expect(plaque).toBeVisible({ timeout: 45_000 })
    // A click on the inscription is a click on its door: the camera goes through, the crown asks.
    await plaque.click()
    const crown = page.getByRole('dialog')
    await expect(crown).toBeVisible({ timeout: 30_000 })
    await expect(crown.getByText(w('ascendancy.crown.free'), { exact: true })).toBeVisible()
    const before = await orbsOf(NEWCOMER.id)
    await crown.getByRole('button', { name: w('ascendancy.crown.confirmTake') }).click()
    await expect(page.locator('.maze__crest h1')).toHaveText(w('ascendancy.list.karuiGuardian.name'), { timeout: 45_000 })
    const { rows: [worn] } = await query('SELECT ascendancy FROM collector.player_ascendancies WHERE player_id=$1 AND set_id=$2', [NEWCOMER.id, await activeSet()])
    expect(worn?.ascendancy).toBe('karui_guardian')
    expect(await orbsOf(NEWCOMER.id), 'le premier choix ne coûte rien').toBe(before)
  })

  test('« Pas encore » referme la couronne sans rien changer', async ({ page }) => {
    await resetPlayer(NEWCOMER.id, { login: NEWCOMER.login, orbs: 30, registry: .3, unlocked: ALL })
    await signIn(page, NEWCOMER, '/ascendances')
    const plaque = doorPlaque(page, 'ascendancy.list.vaalPriest.name')
    await expect(plaque).toBeVisible({ timeout: 45_000 })
    // A click on the inscription is a click on its door: the camera goes through, the crown asks.
    await plaque.click()
    const crown = page.getByRole('dialog')
    await expect(crown).toBeVisible({ timeout: 30_000 })
    await crown.getByRole('button', { name: w('ascendancy.crown.notYet') }).click()
    await expect(crown).toBeHidden()
    await expect(doorPlaque(page, 'ascendancy.list.vaalPriest.name')).toBeVisible({ timeout: 30_000 })
    const { rowCount } = await query('SELECT 1 FROM collector.player_ascendancies WHERE player_id=$1', [NEWCOMER.id])
    expect(rowCount).toBe(0)
  })
})

test.describe('les pouvoirs', () => {
  test('Karui Guardian : lever le bouclier le paie une fois et le garde levé', async ({ page }) => {
    await resetPlayer(GUARDIAN.id, { login: GUARDIAN.login, orbs: 30, registry: .3, ascendancy: 'karui_guardian' })
    await signIn(page, GUARDIAN, '/ascendances')
    const raise = page.getByRole('button', { name: w('ascendancy.power.hint.raise', { cost: 10 }) })
    await expect(raise).toBeVisible({ timeout: 45_000 })
    const before = await orbsOf(GUARDIAN.id)
    await raise.click()
    await expect(page.locator('.power__prize')).toHaveText(w('ascendancy.karui.raised'), { timeout: 30_000 })
    await expect(raise).toBeHidden()
    const { rows } = await query('SELECT 1 FROM collector.karui_shields WHERE player_id=$1 AND consumed_at IS NULL', [GUARDIAN.id])
    expect(rows).toHaveLength(1)
    expect(await orbsOf(GUARDIAN.id)).toBe(before - 10)
    // Back on the page: the shield is up at once, no second purchase offered.
    await page.reload()
    await expect(page.locator('.power__prize')).toHaveText(w('ascendancy.karui.raised'), { timeout: 45_000 })
    await expect(raise).toBeHidden()
  })

  test('Karui Guardian : un bouclier brisé en son absence se brise une fois sous ses yeux', async ({ page }) => {
    await resetPlayer(GUARDIAN.id, { login: GUARDIAN.login, orbs: 30, registry: .3, ascendancy: 'karui_guardian' })
    // The shield broke at the Altar while the player was elsewhere.
    await query(`INSERT INTO collector.karui_shields(request_id,player_id,set_id,bought_at,consumed_at,consumed_by)
      VALUES (gen_random_uuid(),$1,$2,now() - interval '1 day',now() - interval '1 hour','altar:e2e')`, [GUARDIAN.id, await activeSet()])
    const { rows: [{ at }] } = await query("SELECT collector.karui_last_break($1)->>'at' AS at", [GUARDIAN.id])
    await signIn(page, GUARDIAN, '/ascendances')
    const raise = page.getByRole('button', { name: w('ascendancy.power.hint.raise', { cost: 10 }) })
    await expect(raise).toBeVisible({ timeout: 45_000 })
    // Once the camera has arrived, the shield stands, then shatters; the hand waits for it.
    await expect.poll(() => page.evaluate(() => localStorage.getItem('collecteur:karui-break-seen')), { timeout: 45_000 }).toBe(at)
    await expect(raise).toBeEnabled({ timeout: 30_000 })
    // Back on the page: nothing replays (a shattering would hold the hand), the shield can be raised.
    await page.reload()
    await expect(raise).toBeEnabled({ timeout: 45_000 })
    await page.waitForTimeout(3000)
    await expect(raise).toBeEnabled()
    expect(await page.evaluate(() => localStorage.getItem('collecteur:karui-break-seen'))).toBe(at)
  })

  test('Perandus Gambler : une partie prend la mise et dit son gain', async ({ page }) => {
    await resetPlayer(GAMBLER.id, { login: GAMBLER.login, orbs: 30, registry: .3, ascendancy: 'perandus_gambler' })
    await signIn(page, GAMBLER, '/ascendances')
    const lever = page.getByRole('button', { name: wPattern('ascendancy.power.lever') })
    await expect(lever).toBeEnabled({ timeout: 45_000 })
    await lever.click()
    await expect(page.getByText(w('ascendancy.power.spoken'))).toBeVisible({ timeout: 45_000 })
    const { rows } = await query("SELECT cost FROM collector.ascendancy_actions WHERE player_id=$1 AND kind='gamble'", [GAMBLER.id])
    expect(rows).toHaveLength(1)
  })

  test('Kalguuran Explorer : le livre s’ouvre avec ses recettes', async ({ page }) => {
    await resetPlayer(EXPLORER.id, { login: EXPLORER.login, orbs: 30, registry: .3, ascendancy: 'kalguuran_explorer' })
    await signIn(page, EXPLORER, '/ascendances')
    await expect(page.locator('.power__side').first()).toBeVisible({ timeout: 45_000 })
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('changer d’ascendance coûte le prix affiché', async ({ page }) => {
    await resetPlayer(GUARDIAN.id, { login: GUARDIAN.login, orbs: 200, registry: .3, ascendancy: 'karui_guardian', unlocked: ALL })
    await signIn(page, GUARDIAN, '/ascendances')
    await page.getByRole('button', { name: w('ascendancy.crown.change') }).click({ timeout: 45_000 })
    const plaque = doorPlaque(page, 'ascendancy.list.perandusGambler.name')
    await expect(plaque).toBeVisible({ timeout: 45_000 })
    // A click on the inscription is a click on its door: the camera goes through, the crown asks.
    await plaque.click()
    const crown = page.getByRole('dialog')
    await expect(crown).toBeVisible({ timeout: 30_000 })
    const before = await orbsOf(GUARDIAN.id)
    const { rows: [{ value: cost }] } = await query("SELECT value::int AS value FROM collector.game_settings WHERE key='ascendancy.change_cost'")
    await crown.getByRole('button', { name: w('ascendancy.crown.confirmChange', { cost }) }).click()
    await expect(page.locator('.maze__crest h1')).toHaveText(w('ascendancy.list.perandusGambler.name'), { timeout: 45_000 })
    expect(await orbsOf(GUARDIAN.id)).toBe(before - cost)
  })
})
