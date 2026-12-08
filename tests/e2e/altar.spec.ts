import { testAccount } from './support/accounts'
import { activeCards, orbsOf, query, resetPlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The Altar of the season, as a player plays it: choose a card, switch to the real ritual, drag a
// Vaal Orb onto the card with the mouse, and read the verdict. The real ritual spends one orb and
// records its result; the trial spends nothing.

const PLAYER = testAccount(5)

/** One card of each tier, so that whatever tier the Altar opens on, there is a card to offer. */
async function oneCardPerTier() {
  const byTier = new Map<string, number>()
  for (const card of await activeCards()) if (!byTier.has(card.tier)) byTier.set(card.tier, card.uid)
  return [...byTier.values()].map(uid => [uid, false, 1] as [number, boolean, number])
}

async function offerFirstCard(page: import('@playwright/test').Page) {
  const select = page.getByRole('combobox', { name: w('altar.selector.chooseCard') })
  await expect(select).toBeEnabled({ timeout: 45_000 })
  await select.click()
  await page.getByRole('option').first().click()
  await expect(page.locator('.altar-card')).toBeVisible({ timeout: 15_000 })
}

/** Drags the first usable orb onto the card on the Altar, in small steps like a hand. */
async function dragOrbOntoCard(page: import('@playwright/test').Page) {
  const orb = page.locator('.vaal-orb:not(.vaal-orb--disabled)').first()
  await expect(orb).toBeVisible({ timeout: 15_000 })
  // The orbs drop into their box once the 3D Altar is built: wait until the first one lies still.
  let from = (await orb.boundingBox())!
  await expect.poll(async () => {
    const now = (await orb.boundingBox())!
    const still = Math.abs(now.x - from.x) < .5 && Math.abs(now.y - from.y) < .5
    from = now
    return still
  }, { timeout: 20_000, intervals: [400] }).toBe(true)
  const to = (await page.locator('.altar-card').boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  const steps = 24
  for (let step = 1; step <= steps; step++) {
    await page.mouse.move(
      from.x + from.width / 2 + (to.x + to.width / 2 - from.x - from.width / 2) * step / steps,
      from.y + from.height / 2 + (to.y + to.height / 2 - from.y - from.height / 2) * step / steps,
    )
    await page.waitForTimeout(16)
  }
  await page.mouse.up()
}

test.describe('l’Autel', () => {
  test.beforeEach(async () => {
    await resetPlayer(PLAYER.id, { login: PLAYER.login, orbs: 5, cards: await oneCardPerTier() })
  })

  test('un rituel réel consomme un orbe et enregistre son verdict', async ({ page }) => {
    await signIn(page, PLAYER, '/altar')
    // The Altar opens in one mode or the other: wait for either, then switch if needed.
    const enter = page.getByRole('button', { name: w('altar.live.enter') })
    const live = page.getByText(w('altar.live.mode'))
    await expect(enter.or(live).first()).toBeVisible({ timeout: 45_000 })
    if (await enter.isVisible()) await enter.click()
    await expect(live).toBeVisible({ timeout: 15_000 })
    await offerFirstCard(page)
    await dragOrbOntoCard(page)
    await expect.poll(async () => (await query('SELECT count(*)::int AS n FROM collector.corruptions WHERE player_id=$1', [PLAYER.id])).rows[0].n,
      { timeout: 45_000, message: 'le verdict est enregistré' }).toBe(1)
    expect(await orbsOf(PLAYER.id)).toBe(4)
  })

  test('un essai ne dépense rien et n’enregistre rien', async ({ page }) => {
    await signIn(page, PLAYER, '/altar')
    const back = page.getByRole('button', { name: w('altar.live.try') })
    const practice = page.getByText(w('altar.practice.mode'))
    await expect(back.or(practice).first()).toBeVisible({ timeout: 45_000 })
    if (await back.isVisible()) await back.click()
    await expect(practice).toBeVisible({ timeout: 15_000 })
    await offerFirstCard(page)
    await dragOrbOntoCard(page)
    // The trial plays its animation, then nothing is written.
    await page.waitForTimeout(8_000)
    const { rows: [{ n }] } = await query('SELECT count(*)::int AS n FROM collector.corruptions WHERE player_id=$1', [PLAYER.id])
    expect(n).toBe(0)
    expect(await orbsOf(PLAYER.id)).toBe(5)
  })
})
