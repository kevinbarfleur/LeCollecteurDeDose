import { READER, testAccount } from './support/accounts'
import { query, resetPlayer } from './support/db'
import { anonymousUrl, expect, signIn, test } from './support/fixtures'
import { w, wPattern } from './support/wording'

// The top bar and the Guide (components/nav/AppNav.vue, pages/guide/[[page]].vue): « Jouer » lets
// down its three places, the account opens on the emblem, every page of the Guide opens.

const GUIDE = ['', 'chat', 'boosters', 'events', 'tiers', 'finishes', 'vault', 'vaal', 'outcomes', 'no-balls', 'temple', 'verdicts', 'labyrinth', 'ladder']

test('« Jouer » descend l’Autel, le Temple et le Labyrinthe', async ({ page }) => {
  await page.goto(anonymousUrl('/ladder'))
  const play = page.getByRole('button', { name: w('nav.play') })
  await play.click()
  await expect(play).toHaveAttribute('aria-expanded', 'true')
  const places = page.getByRole('group', { name: w('nav.places.label') })
  for (const place of ['altar', 'temple', 'labyrinth']) {
    await expect(places.getByRole('link', { name: new RegExp(w(`nav.places.${place}.name`)) })).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await expect(places).toHaveCount(0)
  await play.click()
  await places.getByRole('link', { name: new RegExp(w('nav.places.temple.name')) }).click()
  await expect(page).toHaveURL(/\/temple/)
  await expect(places).toHaveCount(0)
})

test('« Jouer » s’ouvre au survol, se referme en partant et au changement de page', async ({ page }) => {
  await page.goto(anonymousUrl('/ladder'))
  const play = page.getByRole('button', { name: w('nav.play') })
  const places = page.getByRole('group', { name: w('nav.places.label') })
  const windows = places.getByRole('link')
  await play.hover()
  await expect(windows.first()).toBeVisible()
  // Down to the windows, across the cornice: it stays open.
  const temple = places.getByRole('link', { name: new RegExp(w('nav.places.temple.name')) })
  await temple.hover()
  await expect(windows.first()).toBeVisible()
  // Away: it closes.
  await page.mouse.move(5, 880, { steps: 5 })
  await expect(places).toHaveCount(0)
  // Opened, then another page: closed there.
  await play.click()
  await expect(windows.first()).toBeVisible()
  await page.getByRole('navigation', { name: w('nav.label') }).getByRole('link', { name: w('nav.guide') }).click()
  await expect(page).toHaveURL(anonymousUrl('/guide'))
  await page.mouse.move(700, 800)
  await expect(places).toHaveCount(0)
})

test('le compte s’ouvre sur l’emblème, avec les valeurs du joueur', async ({ page }) => {
  await signIn(page, READER, '/ladder')
  await expect(page.getByText(wPattern('nav.values.cards')).first()).toBeAttached({ timeout: 30_000 })
  await page.getByRole('button', { name: w('nav.account.open') }).click()
  const account = page.locator('#nav-account')
  await expect(account.getByRole('link', { name: w('nav.account.vault') })).toBeVisible()
  await account.getByRole('link', { name: w('nav.account.vault') }).click()
  await expect(page).toHaveURL(/\/collection/)
})

test('l’ancienne page « À propos » mène au Guide', async ({ page }) => {
  await page.goto(anonymousUrl('/about'))
  await expect(page).toHaveURL(anonymousUrl('/guide'))
})

for (const slug of GUIDE) {
  test(`le Guide ouvre ${slug || 'son accueil'}`, async ({ page }) => {
    const response = await page.goto(anonymousUrl(`/guide${slug ? `/${slug}` : ''}`))
    expect(response?.status()).toBeLessThan(400)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })
}

test('le Guide cherche dans toutes ses pages', async ({ page }) => {
  await page.goto(anonymousUrl('/guide'))
  await page.getByRole('searchbox', { name: w('guide.ui.searchLabel') }).fill('jauge')
  const result = page.getByRole('link', { name: new RegExp(w('guide.pages.noBalls.title')) })
  await expect(result).toBeVisible()
  await result.click()
  await expect(page).toHaveURL(anonymousUrl('/guide/no-balls'))
})

test('le Guide ne donne aucun taux', async ({ page }) => {
  for (const slug of ['outcomes', 'vaal', 'events', 'no-balls']) {
    await page.goto(anonymousUrl(`/guide/${slug}`))
    await expect(page.locator('article')).not.toContainText(/\d+\s?%/)
  }
})

// The day's harvest in the top bar (components/nav/DailyHarvest.vue, collector.daily_harvest): a seal
// lit while the chat still gives boosters or orbs today, quiet once !loot (or !boosters and !vaals)
// took everything, read again when the player comes back to the tab.
const HARVESTER = testAccount(14)

test.describe('la récolte du jour', () => {
  test('le sceau dit ce que le chat donne encore, puis s’éteint une fois tout pris', async ({ page }) => {
    await resetPlayer(HARVESTER.id, { login: HARVESTER.login, registry: .3 })
    const { rows: [{ day }] } = await query<{ day: { boostersOpen: boolean, vaalsOpen: boolean } }>('SELECT collector.daily_harvest($1) AS day', [HARVESTER.id])
    test.skip(!day.boostersOpen || !day.vaalsOpen, 'the chat claims are closed on this database')
    await signIn(page, HARVESTER, '/collection')
    const harvest = page.locator('.nav__account .harvest')
    await expect(harvest).toHaveClass(/is-waiting/, { timeout: 45_000 })
    await harvest.getByRole('button').click()
    const panel = page.getByRole('dialog', { name: w('nav.harvest.title') })
    await expect(panel).toContainText(w('nav.harvest.boostersLeft', { count: 10 }))
    await expect(panel).toContainText(w('nav.harvest.orbsLeft', { count: 25 }))
    await expect(panel).toContainText(w('nav.harvest.command'))

    // !loot in the chat, as the bot records it: the orbs, then the boosters
    await query("SELECT * FROM collector.claim_vaals('chat:' || gen_random_uuid(), $1, $2, 5)", [HARVESTER.id, HARVESTER.login])
    await query('SELECT * FROM collector.open_packs(gen_random_uuid()::text, $1, $2, 10)', [HARVESTER.id, HARVESTER.login])
    // Back on the tab, the bar reads the harvest again
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(harvest).not.toHaveClass(/is-waiting/, { timeout: 15_000 })
    await expect(panel).toContainText(w('nav.harvest.boostersTaken'))
    await expect(panel).toContainText(w('nav.harvest.orbsTaken'))
    await expect(panel).toContainText(wPattern('nav.harvest.next'))
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
  })
})
