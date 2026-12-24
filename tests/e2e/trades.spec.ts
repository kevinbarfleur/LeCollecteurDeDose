import { randomUUID } from 'node:crypto'
import { ADMIN, testAccount } from './support/accounts'
import { activeCards, cardName, query, resetPlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The Marché (docs/ECHANGES.md): a player takes the offer of another with a duplicate of the same
// tier. The seller never signs in: their offer is put up in the database.

const BUYER = testAccount(9)
const SELLER = { id: '900000100', login: 'e2e_vendeur' }

const quantityOf = async (player: string, uid: number) => (await query<{ quantity: number }>(
  'SELECT quantity FROM collector.inventory WHERE player_id=$1 AND uid=$2 AND NOT foil', [player, uid])).rows[0]?.quantity ?? 0

test('un joueur prend une offre avec un doublon du même rang', async ({ page }) => {
  // Both own the first 30 % of the set (enough registry); the two cards traded come after it.
  const cards = await activeCards()
  const rest = cards.slice(Math.ceil(cards.length * .3))
  const tier = rest[0]!.tier
  const [offered, given] = rest.filter(card => card.tier === tier)
  await resetPlayer(SELLER.id, { login: SELLER.login, registry: .3, cards: [[offered!.uid, false, 2]] })
  await resetPlayer(BUYER.id, { login: BUYER.login, registry: .3, cards: [[given!.uid, false, 2]] })
  await query('SELECT collector.trade_offer_create($1,$2,$3)', [SELLER.id, randomUUID(), offered!.uid])

  await signIn(page, BUYER, '/trades')
  // The ticket of the card received (a card's name may also be among another ticket's choices)
  const offer = page.locator('.trades__item').filter({ has: page.locator('.ticket__name', { hasText: await cardName(offered!.uid) }) }).filter({ hasText: SELLER.login })
  // The duplicate is picked in the ticket itself, then the balance shows both cards before the trade
  await offer.locator('.trades__choice').first().click()
  await offer.getByRole('button', { name: w('trades.market.take') }).click()
  await expect(page.getByText(w('trades.balance.gain'))).toBeVisible()
  await page.getByRole('button', { name: w('trades.take.confirm') }).click()
  await expect(page.locator('.trades__notice.is-ok')).toBeVisible()

  expect(await quantityOf(BUYER.id, offered!.uid)).toBe(1)
  expect(await quantityOf(BUYER.id, given!.uid)).toBe(1)
  expect(await quantityOf(SELLER.id, given!.uid)).toBe(1)
})

test('le Coffre scelle la copie mise sur l’étal et la carte gardée', async ({ page }) => {
  const cards = await activeCards()
  const [offered, warded] = cards.slice(Math.ceil(cards.length * .3))
  await resetPlayer(BUYER.id, { login: BUYER.login, registry: .3, cards: [[offered!.uid, false, 2], [warded!.uid, false, 1]] })
  await query('SELECT collector.trade_offer_create($1,$2,$3)', [BUYER.id, randomUUID(), offered!.uid])
  // A ward of the Explorer, as a recipe of the book leaves it.
  await query(`INSERT INTO collector.card_wards(player_id,set_id,uid,foil,request_id)
    SELECT $1, active_set, $2, false, gen_random_uuid() FROM collector.season`, [BUYER.id, warded!.uid])

  await signIn(page, BUYER, '/collection')
  const search = page.getByPlaceholder(w('catalogue.search.placeholder'))
  const item = (name: string) => page.locator('.card-grid__item').filter({ hasText: name })
  const offeredName = await cardName(offered!.uid)
  await search.fill(offeredName)
  await expect(item(offeredName).getByRole('img', { name: w('cards.marks.reserved', { count: 1 }) })).toBeVisible({ timeout: 30_000 })
  await expect(item(offeredName).getByRole('img', { name: w('cards.marks.warded') })).toHaveCount(0)
  const wardedName = await cardName(warded!.uid)
  await search.fill(wardedName)
  await expect(item(wardedName).getByRole('img', { name: w('cards.marks.warded') })).toBeVisible()
  await expect(item(wardedName).getByRole('img', { name: w('cards.marks.reserved', { count: 1 }) })).toHaveCount(0)
})

// An admin withdraws an offer from the Marché tab of the administration: the copy set aside goes
// back to the seller, and the stall is empty again.
test('un admin retire une offre de l’étal depuis l’administration', async ({ page }) => {
  const cards = await activeCards()
  const offered = cards.slice(Math.ceil(cards.length * .3))[0]!
  await resetPlayer(SELLER.id, { login: SELLER.login, registry: .3, cards: [[offered.uid, false, 2]] })
  const { rows: [{ id }] } = await query<{ id: string }>('SELECT collector.trade_offer_create($1,$2,$3) AS id', [SELLER.id, randomUUID(), offered.uid])

  await signIn(page, ADMIN, '/admin?tab=market')
  const row = page.locator('.admin-market__offer').filter({ hasText: SELLER.login })
  await expect(row).toBeVisible({ timeout: 30_000 })
  await row.getByRole('button', { name: w('seasonAdmin.players.sheet.market.withdraw') }).click()
  await expect(page.locator('.admin-market__offer').filter({ hasText: SELLER.login })).toHaveCount(0)

  const { rows: [offer] } = await query<{ status: string }>('SELECT status FROM collector.trade_offers WHERE id=$1', [id])
  expect(offer!.status).toBe('withdrawn')
  const { rows: [owned] } = await query<{ reserved: number }>(
    'SELECT reserved FROM collector.owned_cards WHERE player_id=$1 AND uid=$2 AND NOT foil', [SELLER.id, offered.uid])
  expect(owned!.reserved).toBe(0)
})

// The player's own side of the Market: put up a duplicate, then take it back; and an offer someone
// has just taken can no longer be withdrawn, the Market says so.
async function twoOfSameTier() {
  const cards = await activeCards()
  const rest = cards.slice(Math.ceil(cards.length * .3))
  const tier = rest[0]!.tier
  return rest.filter(card => card.tier === tier) as [typeof rest[0], typeof rest[0]]
}
const offerStatus = async (player: string) => (await query<{ status: string }>(
  'SELECT status FROM collector.trade_offers WHERE player_id=$1 ORDER BY created_at DESC LIMIT 1', [player])).rows[0]?.status

test('un joueur met un doublon sur l’étal, puis le retire', async ({ page }) => {
  const [offered] = await twoOfSameTier()
  await resetPlayer(BUYER.id, { login: BUYER.login, registry: .3, cards: [[offered!.uid, false, 2]] })
  const name = await cardName(offered!.uid)
  await signIn(page, BUYER, '/trades')
  // An empty slot of the stall opens the duplicates; one click, then « Poser sur l'étal »
  await page.locator('.slot--empty button').first().click()
  const pose = page.getByRole('dialog', { name: w('trades.pose.title') })
  await pose.locator('.pose__item').filter({ hasText: name }).click()
  await pose.getByRole('button', { name: w('trades.pose.put') }).click()
  await expect(page.locator('.trades__notice.is-ok')).toHaveText(w('trades.done.offered'), { timeout: 15_000 })
  expect(await offerStatus(BUYER.id)).toBe('open')
  expect(await quantityOf(BUYER.id, offered!.uid)).toBe(1)

  // The offer is a slot of the stall, withdrawn from there
  await page.locator('.slot--full').filter({ hasText: name }).getByRole('button', { name: w('trades.mine.withdraw') }).click()
  await page.getByRole('dialog', { name: w('trades.mine.withdrawTitle') }).getByRole('button', { name: w('trades.mine.withdraw') }).click()
  await expect(page.locator('.trades__notice.is-ok')).toHaveText(w('trades.done.withdrawn'), { timeout: 15_000 })
  expect(await offerStatus(BUYER.id)).toBe('withdrawn')
  expect(await quantityOf(BUYER.id, offered!.uid)).toBe(2)
})

test('retirer une offre qu’un autre vient de prendre le dit, au lieu de « retirée »', async ({ page, guard }) => {
  guard.allow(/status of 409/)
  const [offered, given] = await twoOfSameTier()
  await resetPlayer(BUYER.id, { login: BUYER.login, registry: .3, cards: [[offered!.uid, false, 2]] })
  await resetPlayer(SELLER.id, { login: SELLER.login, registry: .3, cards: [[given!.uid, false, 2]] })
  const { rows: [{ id }] } = await query<{ id: string }>('SELECT collector.trade_offer_create($1,$2,$3) AS id', [BUYER.id, randomUUID(), offered!.uid])
  await signIn(page, BUYER, '/trades')
  await page.locator('.slot--full').getByRole('button', { name: w('trades.mine.withdraw') }).click()
  // Someone takes it while the player hesitates.
  await query('SELECT collector.trade_offer_accept($1,$2,$3,$4)', [SELLER.id, randomUUID(), id, given!.uid])
  await page.getByRole('dialog', { name: w('trades.mine.withdrawTitle') }).getByRole('button', { name: w('trades.mine.withdraw') }).click()
  await expect(page.locator('.trades__notice')).toHaveText(w('trades.errors.offerClosed'), { timeout: 15_000 })
  expect(await offerStatus(BUYER.id)).toBe('accepted')
})

// A player on a low screen saw the buttons cut off at the bottom of the dialog (December 23, 2026).
test('les boutons de l’étal restent visibles, quelle que soit la taille de l’écran', async ({ page }) => {
  const cards = await activeCards()
  // Two tiers, so that the dialog has its tabs too, as on the player's screen
  const duplicates = ['T2', 'T3'].flatMap(tier => cards.filter(card => card.tier === tier).slice(0, 20))
  await resetPlayer(BUYER.id, { login: BUYER.login, registry: .3, cards: duplicates.map(card => [card.uid, false, 2]) })
  await signIn(page, BUYER, '/trades')
  await page.locator('.slot--empty button').first().click()
  const pose = page.getByRole('dialog', { name: w('trades.pose.title') })
  await pose.locator('.pose__item').first().click()
  const put = pose.getByRole('button', { name: w('trades.pose.put') })
  // The Market asks for a computer: no phone here
  for (const [width, height] of [[1587, 886], [1920, 1080], [1366, 650], [1280, 560], [1100, 480]] as const) {
    await page.setViewportSize({ width, height })
    // Nothing is scrolled into view here: the button must already be there, whole
    await expect.poll(() => put.evaluate(button => {
      const box = button.getBoundingClientRect()
      const seen = (y: number) => button.contains(document.elementFromPoint(box.left + box.width / 2, y))
      return seen(box.top + 2) && seen(box.bottom - 3)
    }), { message: `${width}x${height}` }).toBe(true)
    await expect(pose.getByRole('heading', { name: w('trades.pose.title') })).toBeInViewport({ ratio: 1 })
    // The last duplicate can still be reached and chosen
    await pose.locator('.pose__item').last().click()
    await expect(pose.locator('.pose__item').last()).toHaveAttribute('aria-pressed', 'true')
    if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/pose-${width}x${height}.png` })
  }
})
