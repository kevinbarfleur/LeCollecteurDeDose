import { READER, testAccount } from './support/accounts'
import { activeCards, cardName, query, resetPlayer } from './support/db'
import { anonymousUrl, expect, signIn, test } from './support/fixtures'
import { w, wPattern } from './support/wording'

// The Coffre: a player's cards, how they search them, and the cards they miss, shown in their
// place as empty slots with a hint (the Registre of before). The reader account owns the first
// 30 % of the active set (global setup).

const cardTitles = (page: import('@playwright/test').Page) => page.locator('.game-card__name-text')
const countOf = (page: import('@playwright/test').Page) => {
  const count = page.getByText(wPattern('collection.filters.resultCount'))
  return async () => Number((await count.textContent())?.replace(/\s/g, '').match(/\d+/)?.[0] ?? NaN)
}

test.describe('le Coffre', () => {
  test('un visiteur est invité à se connecter', async ({ page }) => {
    await page.goto(anonymousUrl('/collection'))
    await expect(page.getByText(w('collection.auth.title'))).toBeVisible()
  })

  test('l’ancien Registre mène au Coffre', async ({ page }) => {
    await page.goto(anonymousUrl('/catalogue'))
    await expect(page).toHaveURL(anonymousUrl('/collection'))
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

  test('les cartes manquantes prennent leur place, sans leur nom, avec un indice', async ({ page }) => {
    const cards = await activeCards()
    await signIn(page, READER, '/collection')
    await expect(cardTitles(page).first()).toBeVisible({ timeout: 30_000 })
    const shown = countOf(page)
    const owned = await shown()
    expect(owned).toBeLessThan(cards.length)

    await page.getByText(w('collection.filters.showMissing')).click()
    await expect.poll(shown).toBeGreaterThanOrEqual(cards.length)
    const slots = page.getByRole('button', { name: wPattern('collection.missing.slotLabel') })
    await expect(slots.first()).toBeVisible()
    // A missing card shows neither its name nor its art: its place holds no card at all.
    const place = page.getByRole('listitem').filter({ has: slots.first() })
    await expect(place.locator('.game-card, img')).toHaveCount(0)
    await slots.first().click()
    await expect(page.getByText(w('collection.missing.kicker'))).toBeVisible()
    await expect(slots.first()).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(page.getByText(w('collection.missing.kicker'))).toHaveCount(0)

    // Off again: only the player's cards.
    await page.getByText(w('collection.filters.showMissing')).click()
    await expect.poll(shown).toBe(owned)
  })
})

// A corrupted card's art goes through its shader, on a canvas that takes the place of its image. Its
// drawing waits for the card to be on screen: the canvas was asked, hidden until its image was ready,
// and on some arrivals (two in eight) the browser never said it appeared, so every corrupted card of
// the page stayed blank until opened (December 14, 2026).
const CORRUPTED = testAccount(13)

/** How many corrupted cards on screen show a blank art, out of how many. */
function blankArts(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const shown = [...document.querySelectorAll<HTMLElement>('.game-card--finish-corrupted')].filter(card => {
      const box = card.getBoundingClientRect()
      return !card.closest('.floating-stage') && box.bottom > 0 && box.top < innerHeight
    })
    const blank = shown.filter(card => {
      const canvas = card.querySelector<HTMLCanvasElement>('canvas.finish-art')
      if (!canvas?.width || getComputedStyle(canvas).display === 'none') return true
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      for (let i = 3; i < data.length; i += 4 * 97) if (data[i] > 0) return false
      return true
    })
    return `${blank.length}/${shown.length}`
  })
}

test.describe('les cartes corrompues', () => {
  test('leur illustration est dessinée à chaque arrivée sur le Coffre, sans les ouvrir', async ({ page }) => {
    test.setTimeout(180_000)
    const cards = await activeCards()
    await resetPlayer(CORRUPTED.id, { login: CORRUPTED.login, registry: 0.3 })
    for (const card of cards.slice(0, 12)) {
      await query('INSERT INTO collector.corrupted_inventory(player_id, uid, quantity) VALUES ($1,$2,1)', [CORRUPTED.id, card.uid])
    }
    await signIn(page, CORRUPTED, '/')
    for (const path of ['/collection', '/collection', '/collection', '/collection', `/ladder/${CORRUPTED.login}/coffre`, `/ladder/${CORRUPTED.login}/coffre`]) {
      await page.goto(CORRUPTED.url(path))
      await expect(page.locator('.game-card--finish-corrupted').first()).toBeVisible({ timeout: 45_000 })
      await expect.poll(() => blankArts(page), { timeout: 10_000, message: path }).toMatch(/^0\/[1-9]/)
    }
  })
})
