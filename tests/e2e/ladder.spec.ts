import { READER } from './support/accounts'
import { activeCards, resetPlayer, wipePlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The order of the Panthéon (utils/ladderOrder.ts), as a player reads it: at equal cards, the rarest
// goes first; players equal in everything share their rank (live question of December 10, 2026: three
// players with the same cards stood I, II, III by their Twitch ids). The players exist in the
// database only; a reader searches them.

const EQUAL = [{ id: '900000121', login: 'e2e_rang_a' }, { id: '900000122', login: 'e2e_rang_b' }]
const RARER = { id: '900000123', login: 'e2e_rang_t0' }

test.afterAll(async () => { for (const player of [...EQUAL, RARER]) await wipePlayer(player.id) })

test('à cartes égales la plus rare passe devant, et des joueurs égaux en tout sont ex aequo', async ({ page }) => {
  const cards = await activeCards()
  const commons = cards.filter(card => card.tier === 'T3').slice(0, 2)
  const t0 = cards.find(card => card.tier === 'T0')!
  for (const player of EQUAL) await resetPlayer(player.id, { login: player.login, cards: commons.map(card => [card.uid, false, 1]) })
  await resetPlayer(RARER.id, { login: RARER.login, cards: [[commons[0]!.uid, false, 1], [t0.uid, false, 1]] })

  await signIn(page, READER, '/ladder')
  await page.getByPlaceholder(w('ladder.search.placeholder')).fill('e2e_rang')
  const rankOf = async (login: string) => Number(await page.locator('.ladder-row').filter({ hasText: login }).locator('.ladder-row__rank').innerText())
  await expect(page.locator('.ladder-row')).toHaveCount(3, { timeout: 30_000 })

  const [a, b, rarer] = [await rankOf(EQUAL[0]!.login), await rankOf(EQUAL[1]!.login), await rankOf(RARER.login)]
  expect(a, 'deux joueurs égaux en tout partagent leur rang').toBe(b)
  expect(rarer, 'à cartes égales, la T0 passe devant').toBeLessThan(a)

  // The page says how the order is made
  await page.getByText(w('ladder.rules.toggle')).click()
  await expect(page.getByText(w('ladder.rules.equal'))).toBeVisible()
})
