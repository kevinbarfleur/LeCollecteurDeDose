import { testAccount } from './support/accounts'
import { activeCards, cardName, orbsOf, query, resetPlayer } from './support/db'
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

/** Switches the Altar to the real ritual, whichever mode it opened in. */
async function enterLive(page: import('@playwright/test').Page) {
  const enter = page.getByRole('button', { name: w('altar.live.enter') })
  const live = page.getByText(w('altar.live.mode'))
  await expect(enter.or(live).first()).toBeVisible({ timeout: 45_000 })
  if (await enter.isVisible()) await enter.click()
  await expect(live).toBeVisible({ timeout: 15_000 })
}

async function setting(key: string) {
  return Number((await query('SELECT collector.setting($1) AS v', [key])).rows[0].v)
}

/**
 * Makes the player a Vaal Priest whose first card the Vaal has just destroyed: the card has left the
 * inventory and waits in the spiral (as tools/db/seed-reprieve.mjs does). The real roll is never
 * forced: the database is shared with the site.
 */
async function priestWithReprieve(orbs: number) {
  await resetPlayer(PLAYER.id, { login: PLAYER.login, orbs, cards: await oneCardPerTier(), ascendancy: 'vaal_priest' })
  const { rows: [card] } = await query<{ uid: number }>('SELECT uid FROM collector.inventory WHERE player_id=$1 ORDER BY uid LIMIT 1', [PLAYER.id])
  await query('DELETE FROM collector.inventory WHERE player_id=$1 AND uid=$2', [PLAYER.id, card.uid])
  const { rows: [reprieve] } = await query<{ id: string }>(`INSERT INTO collector.priest_reprieves(player_id,set_id,uid,foil,corruption_request,expires_at)
    SELECT $1, s.active_set, $2, false, gen_random_uuid(), now() + interval '10 minutes' FROM collector.season s WHERE s.singleton RETURNING id`,
  [PLAYER.id, card.uid])
  return { id: reprieve.id, uid: card.uid }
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
    // The header follows the reserve, and the Vaal shows at once among the latest ones (live test
    // of December 10, 2026: the header kept the old count and the list stayed empty).
    await expect(page.getByText(w('nav.values.orbs', { count: 4 }))).toBeAttached({ timeout: 15_000 })
    await expect(page.locator('.altar-chronicle').getByText(PLAYER.login)).toBeVisible({ timeout: 30_000 })
  })

  // Failures, injected on the way to the server. The player must never believe a Vaal happened when
  // it did not, nor the reverse, and must never see a wrong reserve.
  test('un refus du serveur garde les orbes et dit pourquoi', async ({ page, guard }) => {
    guard.allow(/status of 409/)
    await signIn(page, PLAYER, '/altar')
    await enterLive(page)
    await offerFirstCard(page)
    const reason = w('altar.errors.unavailable')
    await page.route('**/api/sets/corrupt', route => route.fulfill({
      status: 409, contentType: 'application/json', body: JSON.stringify({ statusCode: 409, statusMessage: reason }),
    }))
    await dragOrbOntoCard(page)
    await expect(page.getByText(reason)).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(w('altar.verdict.unconfirmed'))).toBeVisible()
    await expect(page.getByText(w('nav.values.orbs', { count: 5 }))).toBeAttached({ timeout: 15_000 })
    expect(await orbsOf(PLAYER.id)).toBe(5)
  })

  test('une coupure avant le serveur ne dépense rien et le dit', async ({ page, guard }) => {
    guard.allow(/Corruption could not finish|Failed to load resource|ERR_FAILED/)
    await signIn(page, PLAYER, '/altar')
    await enterLive(page)
    await offerFirstCard(page)
    await page.route('**/api/sets/corrupt', route => route.abort('failed'))
    await dragOrbOntoCard(page)
    await expect(page.getByText(w('altar.errors.lost'))).toBeVisible({ timeout: 15_000 })
    // The reserve is read again from the server: still 5, never 0.
    await expect(page.getByText(w('nav.values.orbs', { count: 5 }))).toBeAttached({ timeout: 30_000 })
    expect(await orbsOf(PLAYER.id)).toBe(5)
    const { rows: [{ n }] } = await query('SELECT count(*)::int AS n FROM collector.corruptions WHERE player_id=$1', [PLAYER.id])
    expect(n).toBe(0)
  })

  test("une réponse perdue après l'enregistrement montre la vraie réserve", async ({ page, guard }) => {
    guard.allow(/Corruption could not finish|Failed to load resource|ERR_FAILED/)
    await signIn(page, PLAYER, '/altar')
    await enterLive(page)
    await offerFirstCard(page)
    // The server records the Vaal; its answer never reaches the page.
    await page.route('**/api/sets/corrupt', async route => {
      await route.fetch()
      await route.abort('failed')
    })
    await dragOrbOntoCard(page)
    await expect(page.getByText(w('altar.errors.lost'))).toBeVisible({ timeout: 15_000 })
    await expect.poll(async () => (await query('SELECT count(*)::int AS n FROM collector.corruptions WHERE player_id=$1', [PLAYER.id])).rows[0].n,
      { timeout: 15_000, message: 'la Vaal est enregistrée côté serveur' }).toBe(1)
    expect(await orbsOf(PLAYER.id)).toBe(4)
    await expect(page.getByText(w('nav.values.orbs', { count: 4 }))).toBeAttached({ timeout: 30_000 })
  })

  test('le Vaal Priest sauve sa carte détruite, puis la revaale : elle seule passe sous l’orbe', async ({ page }) => {
    const reprieve = await priestWithReprieve(10)
    const cost = await setting('priest.redeem_cost')
    await signIn(page, PLAYER, '/altar')
    await enterLive(page)
    const dialog = page.getByRole('dialog', { name: await cardName(reprieve.uid) })
    await expect(dialog).toBeVisible({ timeout: 30_000 })
    await dialog.getByRole('button', { name: w('ascendancy.spiral.save', { cost }) }).click()
    await expect(dialog).toBeHidden({ timeout: 15_000 })
    const { rows: [saved] } = await query('SELECT redeemed_by IS NOT NULL AS saved FROM collector.priest_reprieves WHERE id=$1', [reprieve.id])
    expect(saved.saved, 'la carte est rachetée').toBe(true)
    expect(await orbsOf(PLAYER.id)).toBe(10 - cost)
    // The saved card is back on the Altar and is the only one offered: the orb goes onto it.
    await expect(page.locator('.altar-card')).toBeVisible({ timeout: 20_000 })
    await dragOrbOntoCard(page)
    await expect.poll(async () => (await query('SELECT revaaled_by IS NOT NULL AS done FROM collector.priest_reprieves WHERE id=$1', [reprieve.id])).rows[0].done,
      { timeout: 45_000, message: 'la nouvelle Vaal règle la carte retenue' }).toBe(true)
    const { rows: corruptions } = await query('SELECT uid FROM collector.corruptions WHERE player_id=$1', [PLAYER.id])
    expect(corruptions.map(row => row.uid)).toEqual([reprieve.uid])
    expect(await orbsOf(PLAYER.id)).toBe(10 - cost - 1)
  })

  test('le Vaal Priest laisse partir sa carte : rien n’est dépensé, la carte ne revient pas', async ({ page }) => {
    const reprieve = await priestWithReprieve(10)
    await signIn(page, PLAYER, '/altar')
    await enterLive(page)
    const dialog = page.getByRole('dialog', { name: await cardName(reprieve.uid) })
    await expect(dialog).toBeVisible({ timeout: 30_000 })
    await dialog.getByRole('button', { name: w('ascendancy.spiral.release') }).click()
    await expect(dialog).toBeHidden({ timeout: 15_000 })
    const { rows: [row] } = await query('SELECT released_at IS NOT NULL AS released, redeemed_by IS NULL AS kept FROM collector.priest_reprieves WHERE id=$1', [reprieve.id])
    expect(row).toEqual({ released: true, kept: true })
    expect(await orbsOf(PLAYER.id)).toBe(10)
    const { rows: [{ n }] } = await query('SELECT count(*)::int AS n FROM collector.inventory WHERE player_id=$1 AND uid=$2 AND quantity > 0', [PLAYER.id, reprieve.uid])
    expect(n, 'la carte ne revient pas').toBe(0)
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

// Every outcome, played for real: the build of the tests lets an account of the tests impose the
// roll (header x-test-outcome, server/api/sets/corrupt.post.ts). Each test checks the verdict the
// player reads and the exact move of the cards in the database.
type Stack = { uid: number, foil: boolean, quantity: number }
async function stacks(player: string) {
  const { rows } = await query<Stack>('SELECT uid, foil, quantity FROM collector.inventory WHERE player_id=$1', [player])
  return new Map(rows.map(row => [`${row.uid}:${row.foil}`, row.quantity]))
}
async function synthesisedOf(player: string, uid: number) {
  const { rows } = await query<{ quantity: number }>('SELECT quantity FROM collector.synthesised_inventory WHERE player_id=$1 AND uid=$2', [player, uid])
  return rows[0]?.quantity ?? 0
}
async function playForced(page: import('@playwright/test').Page, outcome: string) {
  await page.route('**/api/sets/corrupt', route => route.continue({ headers: { ...route.request().headers(), 'x-test-outcome': outcome } }))
  await signIn(page, PLAYER, '/altar')
  await enterLive(page)
  await offerFirstCard(page)
  await dragOrbOntoCard(page)
  await expect.poll(async () => (await query('SELECT count(*)::int AS n FROM collector.corruptions WHERE player_id=$1', [PLAYER.id])).rows[0].n,
    { timeout: 45_000, message: 'la Vaal est enregistrée' }).toBe(1)
  const { rows: [played] } = await query<{ uid: number, foil: boolean, outcome: string, result_uid: number | null }>(
    'SELECT uid, foil, outcome, result_uid FROM collector.corruptions WHERE player_id=$1', [PLAYER.id])
  expect(played.outcome).toBe(outcome)
  await expect(page.locator('.altar-verdict').getByText(w(`altar.verdict.${outcome}`), { exact: true })).toBeVisible({ timeout: 30_000 })
  expect(await orbsOf(PLAYER.id)).toBe(4)
  return played
}

test.describe("l'Autel, chaque issue d'une carte normale", () => {
  const copies = async () => (await oneCardPerTier()).map(([uid]) => [uid, false, 2] as [number, boolean, number])
  test.beforeEach(async () => {
    await resetPlayer(PLAYER.id, { login: PLAYER.login, orbs: 5, cards: await copies() })
  })
  const moves: Record<string, (uid: number) => Record<string, number>> = {
    nothing: uid => ({ [`${uid}:false`]: 2 }),
    foil: uid => ({ [`${uid}:false`]: 1, [`${uid}:true`]: 1 }),
    destroyed: uid => ({ [`${uid}:false`]: 1 }),
    duplicate: uid => ({ [`${uid}:false`]: 3 }),
  }
  for (const [outcome, expected] of Object.entries(moves)) {
    test(`${outcome} : le verdict et le Coffre disent la même chose`, async ({ page }) => {
      const played = await playForced(page, outcome)
      const after = await stacks(PLAYER.id)
      for (const [key, quantity] of Object.entries(expected(played.uid))) expect(after.get(key) ?? 0, key).toBe(quantity)
    })
  }
  test('transform : la carte devient une autre, une seule copie bouge', async ({ page }) => {
    const played = await playForced(page, 'transform')
    expect(played.result_uid).not.toBeNull()
    expect(played.result_uid).not.toBe(played.uid)
    const after = await stacks(PLAYER.id)
    expect(after.get(`${played.uid}:false`) ?? 0).toBe(1)
    expect(after.get(`${played.result_uid}:false`) ?? 0).toBeGreaterThanOrEqual(1)
  })
})

test.describe("l'Autel, chaque issue d'une carte foil", () => {
  const foils = async () => (await oneCardPerTier()).map(([uid]) => [uid, true, 2] as [number, boolean, number])
  test.beforeEach(async () => {
    await resetPlayer(PLAYER.id, { login: PLAYER.login, orbs: 5, cards: await foils() })
  })
  test('synthesised : une foil devient synthétisée', async ({ page }) => {
    const played = await playForced(page, 'synthesised')
    expect((await stacks(PLAYER.id)).get(`${played.uid}:true`) ?? 0).toBe(1)
    expect(await synthesisedOf(PLAYER.id, played.uid)).toBe(1)
  })
  test('lose_foil : une foil redevient standard', async ({ page }) => {
    const played = await playForced(page, 'lose_foil')
    const after = await stacks(PLAYER.id)
    expect(after.get(`${played.uid}:true`) ?? 0).toBe(1)
    expect(after.get(`${played.uid}:false`) ?? 0).toBe(1)
  })
  test('destroyed : une foil disparaît', async ({ page }) => {
    const played = await playForced(page, 'destroyed')
    expect((await stacks(PLAYER.id)).get(`${played.uid}:true`) ?? 0).toBe(1)
  })
})

// The corrupted rarity (db/neon/036, .suivre/tasks/task-040): a standard card the Altar leaves as it
// is three times in a row cracks after the first « rien », again after the second, and is corrupted by
// the third. It leaves the normal copies for a table of its own, is never offered to an orb again, and
// shows its finish in the Coffre.
test.describe("l'Autel, la carte corrompue", () => {
  test.beforeEach(async () => {
    await resetPlayer(PLAYER.id, { login: PLAYER.login, orbs: 5, cards: (await oneCardPerTier()).map(([uid]) => [uid, false, 2]) })
  })
  test('trois « rien » d’affilée : la carte se fissure, puis se corrompt pour de bon', async ({ page }) => {
    await page.route('**/api/sets/corrupt', route => route.continue({ headers: { ...route.request().headers(), 'x-test-outcome': 'nothing' } }))
    await signIn(page, PLAYER, '/altar')
    await enterLive(page)
    await offerFirstCard(page)
    const vaals = async () => (await query<{ n: number }>('SELECT count(*)::int AS n FROM collector.corruptions WHERE player_id=$1', [PLAYER.id])).rows[0]!.n
    const verdict = page.locator('.altar-verdict')
    await expect(page.locator('.altar-cracks__crack')).toHaveCount(0)
    for (let round = 1; round <= 2; round++) {
      await dragOrbOntoCard(page)
      await expect.poll(vaals, { timeout: 45_000, message: `la Vaal ${round} est enregistrée` }).toBe(round)
      await expect(verdict.getByText(w('altar.verdict.nothing'), { exact: true })).toBeVisible({ timeout: 30_000 })
      // The hint: one crack, then two; never a number
      await expect(page.locator('.altar-cracks__crack')).toHaveCount(round)
    }
    // The series is the card's: placed again after a reload, it still has its two cracks
    await page.reload()
    await enterLive(page)
    await offerFirstCard(page)
    await expect(page.locator('.altar-cracks__crack')).toHaveCount(2, { timeout: 15_000 })
    await dragOrbOntoCard(page)
    await expect.poll(vaals, { timeout: 45_000, message: 'la troisième Vaal est enregistrée' }).toBe(3)
    await expect(verdict.getByText(w('altar.verdict.corrupted'), { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.altar-card .game-card--finish-corrupted').first()).toBeVisible()
    await expect(page.locator('.altar-cracks__crack')).toHaveCount(0)
    await expect(page.getByText(w('altar.vaalOrbs.corruptedMessage'))).toBeVisible()

    // The database: the third Vaal kept the outcome « rien » (the site of before reads it so) and says it corrupted
    const { rows } = await query<{ uid: number, outcome: string, corrupted: boolean, streak: number | null }>(
      'SELECT uid, outcome, corrupted, streak FROM collector.corruptions WHERE player_id=$1 ORDER BY created_at', [PLAYER.id])
    expect(rows.map(row => [row.outcome, row.corrupted, row.streak])).toEqual([['nothing', false, 1], ['nothing', false, 2], ['nothing', true, 3]])
    const uid = rows[0]!.uid
    expect((await stacks(PLAYER.id)).get(`${uid}:false`) ?? 0).toBe(1)
    const { rows: [corrupted] } = await query<{ quantity: number }>('SELECT quantity FROM collector.corrupted_inventory WHERE player_id=$1 AND uid=$2', [PLAYER.id, uid])
    expect(corrupted?.quantity).toBe(1)
    const { rows: series } = await query('SELECT 1 FROM collector.vaal_streaks WHERE player_id=$1 AND uid=$2', [PLAYER.id, uid])
    expect(series).toHaveLength(0)
    expect(await orbsOf(PLAYER.id)).toBe(2)

    // The Coffre shows the corrupted copy, under its finish
    await page.goto(PLAYER.url('/collection'))
    await expect(page.locator('.game-card--finish-corrupted').first()).toBeVisible({ timeout: 45_000 })
  })
})
