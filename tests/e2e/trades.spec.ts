import { randomUUID } from 'node:crypto'
import { testAccount } from './support/accounts'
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
  const offer = page.locator('.trades__item').filter({ hasText: await cardName(offered!.uid) })
  await offer.getByRole('button', { name: w('trades.market.take') }).click()
  await page.locator('.trades__choice').first().click()
  await page.getByRole('button', { name: w('trades.take.confirm') }).click()
  await expect(page.locator('.trades__notice.is-ok')).toBeVisible()

  expect(await quantityOf(BUYER.id, offered!.uid)).toBe(1)
  expect(await quantityOf(BUYER.id, given!.uid)).toBe(1)
  expect(await quantityOf(SELLER.id, given!.uid)).toBe(1)
})
