import { READER, SEASONS } from './support/accounts'
import { activeCards, query, resetPlayer, wipePlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The order of the Panthéon (utils/ladderOrder.ts), as a player reads it: at equal cards, the rarest
// goes first; players equal in everything share their rank (live question of December 10, 2026: three
// players with the same cards stood I, II, III by their Twitch ids). The players exist in the
// database only; a reader searches them.

const EQUAL = [{ id: '900000121', login: 'e2e_rang_a' }, { id: '900000122', login: 'e2e_rang_b' }]
const RARER = { id: '900000123', login: 'e2e_rang_t0' }

test.afterAll(async () => { for (const player of [...EQUAL, RARER, SEASONS]) await wipePlayer(player.id) })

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

// The seasons (sprint-001): a player who played season 1 under another name finds it in the Panthéon,
// on their stele, and in their Coffre. The archive is made here, linked to the account by its id.
const OLD_NAME = 'e2e_saison1'
async function archiveSeasonOne() {
  await wipePlayer(SEASONS.id)
  const cards = await activeCards()
  await resetPlayer(SEASONS.id, { login: SEASONS.login, cards: [[cards.find(card => card.tier === 'T0')!.uid, true, 1], [cards[0]!.uid, false, 2]] })
  const { rows } = await query<{ uid: number }>("SELECT uid FROM collector.cards WHERE set_id='poe1' ORDER BY uid LIMIT 3")
  await query('INSERT INTO collector.archive_players(season,login,twitch_id,vaals,boosters) VALUES (1,$1,$2,7,3)', [OLD_NAME, SEASONS.id])
  for (const [index, row] of rows.entries()) {
    await query('INSERT INTO collector.archive_cards(season,login,uid,normal,foil,synthesised) VALUES (1,$1,$2,$3,$4,$5)', [OLD_NAME, row.uid, 1, index === 0 ? 1 : 0, index === 1 ? 1 : 0])
  }
}

test.describe('les saisons', () => {
  test.beforeEach(archiveSeasonOne)

  test('le Panthéon passe à la saison 1, et la stèle d’un nom de la saison 1 mène à son compte', async ({ page }) => {
    await signIn(page, SEASONS, '/ladder')
    // The current season by default, its chapter lit
    await expect(page.locator('.chapter.is-on')).toContainText('Path of Exile 2', { timeout: 30_000 })
    // A hover lifts the glance of an exile, a click opens their stele
    const me = page.locator('.ladder-row').filter({ hasText: SEASONS.login })
    await page.getByPlaceholder(w('ladder.search.placeholder')).fill(SEASONS.login)
    await me.hover()
    await expect(page.locator('.glance')).toContainText(SEASONS.login)

    await page.locator('.chapter').filter({ hasNotText: 'Path of Exile 2' }).click()
    await expect(page).toHaveURL(/season=1/)
    await page.getByPlaceholder(w('ladder.search.placeholder')).fill(OLD_NAME)
    await page.locator('.ladder-row').filter({ hasText: OLD_NAME }).click()
    await expect(page).toHaveURL(new RegExp(`/ladder/${OLD_NAME}`))
    await expect(page.locator('.stele__name')).toHaveText(OLD_NAME, { timeout: 30_000 })
    await expect(page.locator('.case__item')).toHaveCount(3)
    // Both of its seasons, the current one under today's name
    await expect(page.locator('.stele__season')).toHaveCount(2)
    await page.locator('.stele__season').first().click()
    await expect(page.locator('.stele__name')).toHaveText(SEASONS.login)
    // Their whole Coffre, read only: the two cards of this season
    await page.getByRole('link', { name: new RegExp(w('ladder.coffre.open')) }).click()
    await expect(page).toHaveURL(new RegExp(`/ladder/.+/coffre`))
    await expect(page.locator('.card-grid__item')).toHaveCount(2, { timeout: 30_000 })
    // And of season 1, under the name of then
    await page.locator('.chapter').filter({ hasNotText: 'Path of Exile 2' }).click()
    await expect(page.locator('.card-grid__item')).toHaveCount(3, { timeout: 30_000 })
    await expect(page.getByRole('heading', { level: 1 })).toContainText(OLD_NAME)
  })

  test('le Coffre ouvre la collection de la saison 1, sous le nom d’alors', async ({ page }) => {
    await signIn(page, SEASONS, '/collection?season=1')
    await expect(page.locator('.vault-archive')).toContainText(OLD_NAME, { timeout: 45_000 })
    await expect(page.locator('.card-grid__item')).toHaveCount(3, { timeout: 30_000 })
    // Back to the current season: the archive's banner leaves
    await page.locator('.chapter').filter({ hasText: 'Path of Exile 2' }).click()
    await expect(page.locator('.vault-archive')).toHaveCount(0)
  })
})
