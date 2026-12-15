import { testAccount } from './support/accounts'
import { activeSet, cardName, orbsOf, query, resetPlayer } from './support/db'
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

const setting = async (key: string) => (await query<{ value: number }>('SELECT value::int AS value FROM collector.game_settings WHERE key=$1', [key])).rows[0].value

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
    // The Coffre is what shows, not the Labyrinth: the page is kept alive, and its maze (teleported to
    // the body) once stayed over the next page (live bug of December 10, 2026).
    await expect(page.locator('.maze')).toBeHidden()
    await expect(page.locator('.page-container')).toBeVisible()

    // Back and forth through the menu, as a player goes: the Labyrinth comes back, then leaves again.
    await page.goBack()
    await expect(page).toHaveURL(/\/ascendances/)
    await expect(page.getByText(w('ascendancy.gate.title'))).toBeVisible()
    await page.locator('header a[href="/collection"]').first().click()
    await expect(page).toHaveURL(/\/collection/)
    await expect(page.locator('.maze')).toBeHidden()
    await expect(page.locator('.page-container')).toBeVisible()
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
    const cost = await setting('karui.shield_cost')
    const raise = page.getByRole('button', { name: w('ascendancy.power.hint.raise', { cost }) })
    await expect(raise).toBeVisible({ timeout: 45_000 })
    const before = await orbsOf(GUARDIAN.id)
    await raise.click()
    await expect(page.locator('.power__prize')).toHaveText(w('ascendancy.karui.raised'), { timeout: 30_000 })
    await expect(raise).toBeHidden()
    const { rows } = await query('SELECT 1 FROM collector.karui_shields WHERE player_id=$1 AND consumed_at IS NULL', [GUARDIAN.id])
    expect(rows).toHaveLength(1)
    expect(await orbsOf(GUARDIAN.id)).toBe(before - cost)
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
    const cost = await setting('karui.shield_cost')
    const raise = page.getByRole('button', { name: w('ascendancy.power.hint.raise', { cost }) })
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

  // Each kind of prize, imposed for real in the build of the tests (header x-test-entry,
  // server/utils/testOverride.ts): what the machine shows and what the database counts agree.
  const cardsOf = async (player: string) => (await query<{ n: number }>(
    'SELECT COALESCE(sum(quantity),0)::int AS n FROM collector.inventory WHERE player_id=$1', [player])).rows[0].n
  const prizes: Array<[string, (stake: number) => number, number]> = [
    // [entry, orbs after a spin from 30, change in the number of cards]
    ['orbs_10', stake => 30 - stake + 10, 0],
    ['lose_3', stake => 30 - stake - 3, 0],
    ['nothing', stake => 30 - stake, 0],
    ['burn_card', stake => 30 - stake, -1],
  ]
  for (const [entry, orbs, cards] of prizes) {
    test(`Perandus Gambler : le lot ${entry} dit ce qu'il donne, et le Coffre le compte`, async ({ page }) => {
      await resetPlayer(GAMBLER.id, { login: GAMBLER.login, orbs: 30, registry: .3, ascendancy: 'perandus_gambler' })
      const { rows: [{ label }] } = await query<{ label: string }>("SELECT label FROM collector.effect_pool_entries WHERE pool_id='gambler' AND id=$1", [entry])
      const stake = await setting('gambler.stake')
      const before = await cardsOf(GAMBLER.id)
      await page.route('**/api/sets/gambler', route => route.continue({ headers: { ...route.request().headers(), 'x-test-entry': entry } }))
      await signIn(page, GAMBLER, '/ascendances')
      const lever = page.getByRole('button', { name: wPattern('ascendancy.power.lever') })
      await expect(lever).toBeEnabled({ timeout: 45_000 })
      await lever.click()
      await expect(page.locator('.power__reveal-title')).toHaveText(label, { timeout: 45_000 })
      expect(await orbsOf(GAMBLER.id)).toBe(orbs(stake))
      expect(await cardsOf(GAMBLER.id)).toBe(before + cards)
    })
  }

  // What a prize gave is said and shown: the card drawn, the one made foil, the cards of a booster,
  // the one destroyed. They once said « 1 carte dans ton Coffre » without naming it, and the top bar
  // kept the orbs of the arrival until the page was reloaded (December 15, 2026).
  /** The cards the last action of the account gave or touched, from what the database recorded. */
  async function touched(player: string) {
    const { rows: [{ result }] } = await query<{ result: { prize?: Record<string, any>, effect?: Record<string, any> } }>(
      'SELECT result FROM collector.ascendancy_actions WHERE player_id=$1 ORDER BY created_at DESC LIMIT 1', [player])
    let effect = result.prize ?? result.effect!
    while (effect.then) effect = effect.then
    return (effect.cards ?? (effect.uid ? [{ uid: effect.uid }] : [])) as Array<{ uid: number }>
  }
  const shownPrizes: Array<[string, number]> = [['card', 1], ['foil', 1], ['burn_card', 1], ['booster', 5]]
  for (const [entry, count] of shownPrizes) {
    test(`Perandus Gambler : le lot ${entry} nomme et montre ses cartes, et la barre du haut suit les orbes`, async ({ page }) => {
      await resetPlayer(GAMBLER.id, { login: GAMBLER.login, orbs: 30, registry: .3, ascendancy: 'perandus_gambler' })
      await page.route('**/api/sets/gambler', route => route.continue({ headers: { ...route.request().headers(), 'x-test-entry': entry } }))
      await signIn(page, GAMBLER, '/ascendances')
      const lever = page.getByRole('button', { name: wPattern('ascendancy.power.lever') })
      await expect(lever).toBeEnabled({ timeout: 45_000 })
      await lever.click()
      await expect(page.locator('.power__reveal-title')).toBeVisible({ timeout: 45_000 })
      const cards = await touched(GAMBLER.id)
      expect(cards).toHaveLength(count)
      await expect(page.locator('.power__reveal .power__cards .game-card')).toHaveCount(count)
      if (count === 1) await expect(page.locator('.power__reveal-gain')).toContainText(await cardName(cards[0].uid))
      await expect(page.locator('.nav__value b').first()).toHaveText(String(await orbsOf(GAMBLER.id)), { timeout: 15_000 })
    })
  }

  test('Perandus Gambler : une coupure ne fait jamais croire au gain, et la relance ne paie qu’une fois', async ({ page, guard }) => {
    guard.allow(/Failed to load resource|ERR_FAILED/)
    await resetPlayer(GAMBLER.id, { login: GAMBLER.login, orbs: 30, registry: .3, ascendancy: 'perandus_gambler' })
    const stake = await setting('gambler.stake')
    // The first spin is recorded, its answer lost; the second is let through.
    let first = true
    await page.route('**/api/sets/gambler', async route => {
      if (route.request().method() !== 'POST' || !first) return route.continue({ headers: { ...route.request().headers(), 'x-test-entry': 'orbs_10' } })
      first = false
      await route.fetch({ headers: { ...route.request().headers(), 'x-test-entry': 'orbs_10' } })
      await route.abort('failed')
    })
    await signIn(page, GAMBLER, '/ascendances')
    const lever = page.getByRole('button', { name: wPattern('ascendancy.power.lever') })
    await expect(lever).toBeEnabled({ timeout: 45_000 })
    await lever.click()
    await expect(page.getByText(w('ascendancy.power.failed.spin'))).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.power__reveal-title')).toHaveCount(0)
    // The same spin again: the database answers the recorded one, nothing is paid twice.
    await expect(lever).toBeEnabled({ timeout: 30_000 })
    await lever.click()
    await expect(page.locator('.power__reveal-title')).toBeVisible({ timeout: 45_000 })
    expect(await orbsOf(GAMBLER.id)).toBe(30 - stake + 10)
    const { rows } = await query("SELECT 1 FROM collector.ascendancy_actions WHERE player_id=$1 AND kind='gamble'", [GAMBLER.id])
    expect(rows).toHaveLength(1)
  })

  test('Kalguuran Explorer : le livre s’ouvre avec ses recettes', async ({ page }) => {
    await resetPlayer(EXPLORER.id, { login: EXPLORER.login, orbs: 30, registry: .3, ascendancy: 'kalguuran_explorer' })
    await signIn(page, EXPLORER, '/ascendances')
    await expect(page.locator('.power__side').first()).toBeVisible({ timeout: 45_000 })
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  // The Explorer's recipes, for real: the runes are spent once, the effect is the one the book says.
  const runesOf = async (player: string) => Object.fromEntries((await query<{ rune_id: string, quantity: number }>(
    'SELECT rune_id, quantity FROM collector.rune_inventory WHERE player_id=$1', [player])).rows.map(row => [row.rune_id, row.quantity]))
  async function explorerWith(runes: Record<string, number>) {
    await resetPlayer(EXPLORER.id, { login: EXPLORER.login, orbs: 30, registry: .3, ascendancy: 'kalguuran_explorer' })
    for (const [rune, quantity] of Object.entries(runes)) {
      await query('INSERT INTO collector.rune_inventory(player_id, rune_id, quantity) VALUES ($1,$2,$3)', [EXPLORER.id, rune, quantity])
    }
  }
  const recipe = (page: import('@playwright/test').Page, name: string) => page.locator('.power__recipe').filter({ hasText: name })

  test('Kalguuran Explorer : la Tempête runique imposée sur une perte dépense ses runes et retire les orbes', async ({ page }) => {
    await explorerWith({ mist: 2, iron: 1 })
    const { rows: [{ name }] } = await query<{ name: string }>("SELECT name FROM collector.explorer_recipes WHERE id='storm'")
    await page.route('**/api/sets/explorer', route => route.continue({ headers: { ...route.request().headers(), 'x-test-entry': 'lose_orbs' } }))
    await signIn(page, EXPLORER, '/ascendances')
    const engrave = recipe(page, name).getByRole('button', { name: w('ascendancy.book.engrave') })
    await expect(engrave).toBeEnabled({ timeout: 45_000 })
    await engrave.click()
    await expect(page.locator('.power__reveal-title')).toHaveText(name, { timeout: 45_000 })
    expect(await orbsOf(EXPLORER.id)).toBe(25)
    expect((await runesOf(EXPLORER.id)).mist ?? 0).toBe(0)
  })

  test('Kalguuran Explorer : le Sceau de garde garde la carte choisie', async ({ page }) => {
    await explorerWith({ ward: 2, iron: 1 })
    const { rows: [{ name }] } = await query<{ name: string }>("SELECT name FROM collector.explorer_recipes WHERE id='ward'")
    await signIn(page, EXPLORER, '/ascendances')
    const card = recipe(page, name)
    const select = card.getByRole('combobox')
    await expect(select).toBeVisible({ timeout: 45_000 })
    await select.click()
    await page.getByRole('option').first().click()
    await card.getByRole('button', { name: w('ascendancy.book.engrave') }).click()
    await expect(page.locator('.power__reveal-title')).toHaveText(name, { timeout: 45_000 })
    const { rows } = await query('SELECT uid FROM collector.card_wards WHERE player_id=$1', [EXPLORER.id])
    expect(rows).toHaveLength(1)
    const left = await runesOf(EXPLORER.id)
    expect([left.ward ?? 0, left.iron ?? 0], 'les runes de la recette sont parties').toEqual([0, 0])
  })

  test('Kalguuran Explorer sans WebGL : un paquet s’achète au bouton et donne ses runes', async ({ page }) => {
    await explorerWith({})
    const [{ value: cost }, { value: size }] = [{ value: await setting('explorer.pack_cost') }, { value: await setting('explorer.pack_size') }]
    // Every rune of the pack imposed: the rarest, so that the count is exact.
    await page.route('**/api/sets/explorer', route => route.continue({ headers: { ...route.request().headers(), 'x-test-entry': 'fate' } }))
    await signIn(page, EXPLORER, '/ascendances?webgl=0')
    const buy = page.getByRole('button', { name: w('ascendancy.book.buyPack') })
    await expect(buy).toBeEnabled({ timeout: 45_000 })
    await buy.click()
    await expect(page.locator('.power__reveal-title')).toBeVisible({ timeout: 45_000 })
    expect(await orbsOf(EXPLORER.id)).toBe(30 - cost)
    expect((await runesOf(EXPLORER.id)).fate).toBe(size)
  })

  test('Kalguuran Explorer : le Pacte d’Aldur montre et nomme la T0 qu’il donne', async ({ page }) => {
    const { rows: runes } = await query<{ rune_id: string, quantity: number }>("SELECT rune_id, quantity FROM collector.explorer_recipe_runes WHERE recipe_id='pact'")
    await explorerWith(Object.fromEntries(runes.map(rune => [rune.rune_id, rune.quantity])))
    const { rows: [{ name }] } = await query<{ name: string }>("SELECT name FROM collector.explorer_recipes WHERE id='pact'")
    await signIn(page, EXPLORER, '/ascendances')
    const engrave = recipe(page, name).getByRole('button', { name: w('ascendancy.book.engrave') })
    await expect(engrave).toBeEnabled({ timeout: 45_000 })
    await engrave.click()
    await expect(page.locator('.power__reveal-title')).toHaveText(name, { timeout: 45_000 })
    const [card] = await touched(EXPLORER.id)
    const { rows: [{ tier }] } = await query<{ tier: string }>('SELECT tier FROM collector.cards WHERE uid=$1', [card.uid])
    expect(tier).toBe('T0')
    const title = await cardName(card.uid)
    await expect(page.locator('.power__reveal-gain')).toContainText(title)
    const shown = page.locator('.power__reveal .power__cards .game-card')
    await expect(shown).toHaveCount(1)
    await expect(shown.locator('.game-card__name-text')).toHaveText(title)
    // The card opens like in the Coffre, to be looked at
    await shown.click()
    await expect(page.locator('.floating-stage .game-card')).toBeVisible({ timeout: 15_000 })
  })

  test('Kalguuran Explorer : une recette sans assez de runes ne se fabrique pas', async ({ page }) => {
    await explorerWith({ mist: 1 })
    const { rows: [{ name }] } = await query<{ name: string }>("SELECT name FROM collector.explorer_recipes WHERE id='storm'")
    await signIn(page, EXPLORER, '/ascendances')
    await expect(recipe(page, name).getByRole('button', { name: w('ascendancy.book.engrave') })).toBeDisabled({ timeout: 45_000 })
  })

  test('Kalguuran Explorer : une recette refusée par le serveur le dit et ne retire rien', async ({ page, guard }) => {
    guard.allow(/status of 409/)
    await explorerWith({ mist: 2, iron: 1 })
    const { rows: [{ name }] } = await query<{ name: string }>("SELECT name FROM collector.explorer_recipes WHERE id='storm'")
    const reason = w('ascendancy.errors.explorer.runes')
    await page.route('**/api/sets/explorer', route => route.request().method() === 'POST'
      ? route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ statusCode: 409, statusMessage: reason }) })
      : route.continue())
    await signIn(page, EXPLORER, '/ascendances')
    const engrave = recipe(page, name).getByRole('button', { name: w('ascendancy.book.engrave') })
    await expect(engrave).toBeEnabled({ timeout: 45_000 })
    await engrave.click()
    await expect(page.getByText(reason)).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.power__reveal-title')).toHaveCount(0)
    expect(await orbsOf(EXPLORER.id)).toBe(30)
    expect((await runesOf(EXPLORER.id)).mist).toBe(2)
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
