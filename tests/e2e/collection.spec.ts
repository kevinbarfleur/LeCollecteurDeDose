import { READER } from './support/accounts'
import { activeCards, cardName } from './support/db'
import { anonymousUrl, expect, signIn, test } from './support/fixtures'
import { w, wPattern } from './support/wording'

// The Coffre (a player's cards) and the Registre (every card of the season): what a player sees,
// how they search. The reader account owns the first 30 % of the active set (global setup).

const cardTitles = (page: import('@playwright/test').Page) => page.locator('.game-card__name-text')

test.describe('le Coffre', () => {
  test('un visiteur est invité à se connecter', async ({ page }) => {
    await page.goto(anonymousUrl('/collection'))
    await expect(page.getByText(w('collection.auth.title'))).toBeVisible()
  })

  test('un joueur voit ses cartes et les retrouve par leur nom', async ({ page }) => {
    const [first] = await activeCards()
    const name = await cardName(first.uid)
    await signIn(page, READER, '/collection')
    await expect(cardTitles(page).first()).toBeVisible({ timeout: 30_000 })
    const search = page.getByPlaceholder(w('catalogue.search.placeholder'))
    await search.fill(name)
    await expect(cardTitles(page).filter({ hasText: name }).first()).toBeVisible()
    await search.fill('zzzz introuvable zzzz')
    await expect(cardTitles(page)).toHaveCount(0)
  })
})

test.describe('le Registre', () => {
  const countOf = (page: import('@playwright/test').Page) => {
    const count = page.getByText(wPattern('collection.filters.resultCount'))
    return async () => Number((await count.textContent())?.replace(/\s/g, '').match(/\d+/)?.[0] ?? NaN)
  }

  // A visitor sees the backs of the cards: their faces, and names, are for the players.
  test('montre toute la saison à un visiteur', async ({ page }) => {
    const cards = await activeCards()
    await page.goto(anonymousUrl('/catalogue'))
    // The count reads 0 until the cards have loaded.
    await expect.poll(countOf(page), { timeout: 30_000 }).toBeGreaterThanOrEqual(cards.length)
  })

  test('un joueur y retrouve une carte par son nom', async ({ page }) => {
    const cards = await activeCards()
    const name = await cardName(cards[0].uid)
    await signIn(page, READER, '/catalogue')
    const shown = countOf(page)
    await expect.poll(shown, { timeout: 30_000 }).toBeGreaterThanOrEqual(cards.length)
    const total = await shown()
    await page.getByPlaceholder(w('catalogue.search.placeholder')).fill(name)
    await expect.poll(shown, { message: 'la recherche réduit le registre' }).toBeLessThan(total)
    expect(await shown()).toBeGreaterThan(0)
    await expect(cardTitles(page).filter({ hasText: name }).first()).toBeVisible()
  })
})
