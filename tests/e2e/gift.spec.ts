import { ADMIN, READER, testAccount } from './support/accounts'
import { activeCards, query, resetPlayer, wipePlayer } from './support/db'
import { anonymousUrl, expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The gift of an event (db/neon/041): it comes to a player signed in, stays until they choose, and its
// card goes first in their Coffre and on their stele without counting anywhere. Only the accounts of
// this file see it, as its testers: the other scenarios, run at the same time, never do.

const GIFT = 'merry-vaalmas-2026'
const DARING = testAccount(16)
const CAREFUL = testAccount(17)
let before: { closes_at: Date, testers: string[] }

test.describe.configure({ mode: 'serial' })
test.beforeAll(async () => {
  const { rows: [row] } = await query<typeof before>('SELECT closes_at,testers FROM collector.event_gifts WHERE id=$1', [GIFT])
  before = row!
  await query("UPDATE collector.event_gifts SET testers=$2, closes_at=now()+interval '1 day' WHERE id=$1", [GIFT, [DARING.id, CAREFUL.id]])
  const [card] = await activeCards()
  for (const account of [DARING, CAREFUL]) await resetPlayer(account.id, { login: account.login, cards: [[card!.uid, true, 1]] })
})
test.afterAll(async () => {
  await query('UPDATE collector.event_gifts SET testers=$2, closes_at=$3 WHERE id=$1', [GIFT, before.testers, before.closes_at])
  for (const account of [DARING, CAREFUL]) await wipePlayer(account.id)
})

const screenOf = (page: import('@playwright/test').Page) => page.getByRole('dialog', { name: w('gift.title') })
const choiceOf = async (id: string) => (await query<{ choice: string }>('SELECT choice FROM collector.event_gift_claims WHERE player_id=$1', [id])).rows[0]?.choice

test('ni un visiteur ni un joueur sans cadeau ne voient l\'écran, ni la page de l\'event avant son lancement', async ({ page, guard }) => {
  guard.allow(/404/)
  expect((await page.goto(anonymousUrl('/event/merry-vaalmas')))!.status()).toBe(404)
  await page.goto(anonymousUrl('/collection'))
  await expect(page.getByText(w('collection.auth.title'))).toBeVisible()
  await expect(page.locator('.gift')).toHaveCount(0)
  const answered = page.waitForResponse(response => response.url().endsWith('/api/sets/gift'))
  await signIn(page, READER, '/collection')
  expect(await (await answered).json()).toEqual({ gift: null })
  await expect(page.locator('.gift')).toHaveCount(0)
})

test('vaaler donne l\'autre version, première du Coffre et de la stèle, sans compter nulle part', async ({ page }) => {
  await signIn(page, DARING, '/collection')
  await expect(screenOf(page)).toBeVisible({ timeout: 30_000 })
  // Left without choosing, it is there again at the next visit
  await page.reload()
  await expect(screenOf(page)).toBeVisible({ timeout: 30_000 })
  expect(await choiceOf(DARING.id)).toBeUndefined()

  // A phone on its side: both choices stay whole in the screen, which does not scroll
  await page.setViewportSize({ width: 664, height: 390 })
  for (const name of [w('gift.keep.button'), w('gift.vaal.button')]) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1280, height: 720 })

  // By the keyboard, which stays in the screen once the choice's button is gone
  await page.getByRole('button', { name: w('gift.vaal.button') }).press('Enter')
  await expect(page.locator('.gift')).toBeFocused()
  await expect(page.getByRole('dialog', { name: w('gift.vaaled.title') })).toBeVisible({ timeout: 15_000 })
  expect(await choiceOf(DARING.id)).toBe('vaal')
  await page.getByRole('button', { name: w('gift.toVault') }).click()
  await expect(page.locator('.gift')).toHaveCount(0)

  // First of the grid, first of the rarities, and out of the count of the Registry
  await expect(page.locator('.card-window .game-card').first()).toHaveClass(/game-card--finish-sacrifice/, { timeout: 30_000 })
  await expect(page.getByRole('tab').nth(1)).toContainText(w('cards.eventShort'))
  await expect(page.locator('.vault-tiers li').first()).toContainText(w('cards.eventShort'))
  await expect(page.locator('.vault-ledger dd').first()).toHaveText('1')
  await page.getByRole('tab').nth(1).click()
  await expect(page.locator('.card-window .game-card')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.card-window .game-card').first()).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.gift')).toHaveCount(0)

  await page.goto(DARING.url(`/ladder/${DARING.login}`))
  await expect(page.locator('.case__item')).toHaveCount(2)
  await expect(page.locator('.case__item').first()).toContainText(w('cards.finishes.sacrifice.name'))
  await expect(page.locator('.tiers li').first()).toContainText(w('cards.eventShort'))
  await page.goto(DARING.url(`/ladder/${DARING.login}/coffre`))
  await expect(page.locator('.game-card').first()).toHaveClass(/game-card--finish-sacrifice/, { timeout: 30_000 })
})

test('un booster à ouvrir passe avant, et prendre la carte donne la version offerte', async ({ page, guard }) => {
  guard.allow(/404/)
  await signIn(page, CAREFUL, '/ouverture/introuvable')
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('.gift')).toHaveCount(0)
  await page.getByRole('link', { name: w('collection.opening.toVault') }).click()
  await expect(screenOf(page)).toBeVisible({ timeout: 30_000 })

  // The address to share: its own picture, the gift over it, then the Coffre and nothing else
  await page.goto(CAREFUL.url('/merry-vaalmas'))
  await expect(page).toHaveURL(/\/event\/merry-vaalmas$/)
  const picture = await page.locator('meta[property="og:image"]').getAttribute('content')
  expect(picture).toMatch(/^http.*-share\.jpg$/)
  expect((await page.request.get(anonymousUrl(new URL(picture!).pathname))).status()).toBe(200)
  await expect(screenOf(page)).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: w('gift.keep.button') }).click()
  await expect(page.getByRole('dialog', { name: w('gift.kept.title') })).toBeVisible({ timeout: 15_000 })
  expect(await choiceOf(CAREFUL.id)).toBe('keep')
  await page.getByRole('button', { name: w('gift.toVault') }).click()
  await expect(page.locator('.card-window .game-card').first()).toHaveClass(/game-card--finish-offering/, { timeout: 30_000 })
  await expect(page).toHaveURL(/\/collection$/)
  // The gift chosen, the shared address leads to the Coffre
  await page.goto(CAREFUL.url('/event/merry-vaalmas'))
  await expect(page).toHaveURL(/\/collection$/)
  await expect(page.locator('.gift')).toHaveCount(0)
})

// A gift of its own, which the site has no card for: launched for real, it shows to nobody, so that the
// scenarios run at the same time see nothing of it.
test.describe('les cadeaux dans l’administration', () => {
  const SHOWN = 'e2e-gift'
  const wipe = async () => {
    await query('DELETE FROM collector.event_gift_claims WHERE gift_id=$1', [SHOWN])
    await query('DELETE FROM collector.event_gifts WHERE id=$1', [SHOWN])
    await query("DELETE FROM collector.admin_audit WHERE action='event_gift' AND payload->>'gift'=$1", [SHOWN])
  }
  test.beforeAll(async () => {
    await wipe()
    await query("INSERT INTO collector.event_gifts(id,opened_at,closes_at) VALUES ($1,now()-interval '1 hour',now()+interval '3 days')", [SHOWN])
    await query("INSERT INTO collector.event_gift_claims(gift_id,player_id,choice) VALUES ($1,$2,'vaal'),($1,$3,'keep')", [SHOWN, DARING.id, CAREFUL.id])
  })
  test.afterAll(wipe)

  test('l’admin voit qui a gardé et qui a vaalé, ferme le cadeau puis le rouvre', async ({ page }) => {
    const paused = async () => (await query<{ paused: boolean }>('SELECT paused_at IS NOT NULL AS paused FROM collector.event_gifts WHERE id=$1', [SHOWN])).rows[0]!.paused
    await signIn(page, ADMIN, '/admin?tab=gifts')
    const panel = page.getByRole('region', { name: SHOWN, exact: true })
    await expect(panel).toBeVisible({ timeout: 30_000 })
    for (const choice of ['keep', 'vaal']) await expect(panel.getByRole('region', { name: w(`seasonAdmin.gifts.choice.${choice}`) })).toContainText('1')
    await expect(panel.getByRole('list', { name: w('seasonAdmin.gifts.camp.vaal') })).toContainText(DARING.login)
    await expect(panel.getByRole('list', { name: w('seasonAdmin.gifts.camp.keep') })).toContainText(CAREFUL.login)

    // Both versions of a card of the site open in large, as in the Coffre
    const cards = page.getByRole('region', { name: 'Merry Vaalmas', exact: true })
    for (const [choice, finish] of [['keep', 'offering'], ['vaal', 'sacrifice']] as const) {
      await cards.getByRole('region', { name: w(`seasonAdmin.gifts.choice.${choice}`) }).getByRole('button', { name: 'Merry Vaalmas' }).click()
      await expect(page.locator(`.floating-stage .game-card--finish-${finish}`)).toBeVisible()
      await page.waitForTimeout(1500)
      await page.keyboard.press('Escape')
      await expect(page.locator('.floating-stage')).toHaveCount(0)
    }

    for (const [words, state] of [['close', 'paused'], ['reopen', 'open']] as const) {
      const action = w(`seasonAdmin.gifts.${words}.action`)
      await panel.getByRole('button', { name: action }).click()
      await page.getByRole('dialog').getByRole('button', { name: action }).click()
      await expect(panel).toContainText(w(`seasonAdmin.gifts.state.${state}`), { timeout: 15_000 })
      expect(await paused()).toBe(state === 'paused')
    }
  })
})
