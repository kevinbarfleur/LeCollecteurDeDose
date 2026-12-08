import { READER } from './support/accounts'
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
