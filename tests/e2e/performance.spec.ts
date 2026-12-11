import type { Page } from '@playwright/test'
import { testAccount } from './support/accounts'
import { activeCards, query, resetPlayer, wipePlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { wPattern } from './support/wording'

// What keeps the site light on a player's computer (live reports of December 10, 2026: the Coffre
// and the openings made whole computers lag). A collector deep into the season owns every card of
// the set, a foil of every other one:
// - the Coffre puts in the page only the cards on screen (components/ui/CardGrid.vue, virtual);
// - the slow ambient effects (the foil's shimmer, the gems, the globe) move at 24 frames a second,
//   not at the screen's rate (plugins/ambient-motion.client.ts);
// - leaving the Coffre frees its cards (a library kept each visit's whole page alive).

const COLLECTOR = testAccount(7)
test.describe.configure({ mode: 'serial' })

let setSize = 0
test.beforeAll(async () => {
  setSize = (await activeCards()).length
  await resetPlayer(COLLECTOR.id, { login: COLLECTOR.login })
  // Some 650 copies in one statement (one by one, they outlast the hook on a remote database).
  await query(`INSERT INTO collector.inventory(player_id, uid, foil, quantity)
    SELECT $1, card.uid, finish.foil, 1
    FROM (SELECT uid, row_number() OVER (ORDER BY uid) AS rank FROM collector.cards
          WHERE set_id=(SELECT active_set FROM collector.season) AND enabled) card
    CROSS JOIN (VALUES (false), (true)) AS finish(foil)
    WHERE NOT finish.foil OR card.rank % 2 = 1`, [COLLECTOR.id])
})
test.afterAll(async () => { await wipePlayer(COLLECTOR.id) })

const cardTitles = (page: Page) => page.locator('.game-card__name-text')
const go = (page: Page, path: string) => page.evaluate(to =>
  (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $router: { push(to: string): Promise<void> } } } } })
    .__vue_app__.config.globalProperties.$router.push(to), path)

test('le Coffre d’une collection complète ne met dans la page que les cartes à l’écran', async ({ page }) => {
  await signIn(page, COLLECTOR, '/collection')
  await expect(cardTitles(page).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(wPattern('collection.filters.resultCount'))).toContainText(String(setSize))
  const placed = await page.locator('.card-grid__item').count()
  expect(placed).toBeGreaterThan(0)
  expect(placed, 'seules les rangées à l’écran sont dans la page').toBeLessThan(setSize / 3)
  // The last card comes when the player reaches it.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(page.locator(`.card-grid__item[aria-posinset="${setSize}"]`)).toBeVisible()
})

test('les effets lents avancent par pas, sans repeindre la page à chaque image de l’écran', async ({ page }) => {
  await signIn(page, COLLECTOR, '/collection')
  await expect(cardTitles(page).first()).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(2500)
  const motion = await page.evaluate(async () => {
    const foils = () => document.getAnimations().filter(animation => (animation as CSSAnimation).animationName === 'foil-idle')
    const globe = document.querySelector<SVGSVGElement>('svg.seal-globe')
    const before = foils().map(animation => Number(animation.currentTime))
    const globeBefore = globe?.getCurrentTime() ?? 0
    await new Promise(resolve => setTimeout(resolve, 600))
    const after = foils()
    return {
      foils: after.length,
      running: after.filter(animation => animation.playState === 'running').length,
      advanced: after.every((animation, index) => Number(animation.currentTime) > (before[index] ?? Infinity)),
      globeHeld: globe ? globe.animationsPaused() : null,
      globeAdvanced: globe ? globe.getCurrentTime() > globeBefore : null,
    }
  })
  expect(motion.foils, 'des foils sont à l’écran').toBeGreaterThan(0)
  expect(motion.running, 'aucun reflet de foil ne tourne à la cadence de l’écran').toBe(0)
  expect(motion.advanced, 'les reflets avancent quand même').toBe(true)
  expect(motion.globeHeld).toBe(true)
  expect(motion.globeAdvanced).toBe(true)
})

test('quitter le Coffre libère ses cartes', async ({ page }) => {
  test.setTimeout(120_000)
  await signIn(page, COLLECTOR, '/ladder')
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const nodes = async () => {
    await cdp.send('HeapProfiler.collectGarbage')
    const { metrics } = await cdp.send('Performance.getMetrics')
    return metrics.find(metric => metric.name === 'Nodes')!.value
  }
  const round = async () => {
    await go(page, '/collection')
    await expect(cardTitles(page).first()).toBeVisible({ timeout: 30_000 })
    await go(page, '/ladder')
    await expect(page).toHaveURL(/\/ladder$/)
    await expect(page.locator('.card-window')).toHaveCount(0)
    await page.waitForTimeout(1000)
    return nodes()
  }
  const first = await round()
  await round()
  const third = await round()
  // Before the fix, each visit kept some 30,000 nodes of the page alive.
  expect(third - first, 'les visites du Coffre ne s’accumulent pas').toBeLessThan(3000)
})
