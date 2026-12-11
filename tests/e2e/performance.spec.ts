import type { Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { testAccount } from './support/accounts'
import { activeCards, query, resetPlayer, wipePlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w, wPattern } from './support/wording'
import { openingCode } from '../../twitch-bot/opening-link.mjs'

// What keeps the site light on a player's computer (live reports of December 10, 2026: the Coffre
// and the openings made whole computers lag). A collector deep into the season owns every card of
// the set, a foil of every other one:
// - the Coffre puts in the page only the cards on screen (components/ui/CardGrid.vue, virtual);
// - the slow ambient effects (the foil's shimmer, the gems, the globe, the halos of an opening's
//   rare cards) move at 24 frames a second, not at the screen's rate; the foil's shimmer is written
//   by the regulator itself, on the browser's own curve (plugins/ambient-motion.client.ts);
// - a card follows the pointer once a frame, without re-rendering (components/card/GameCard.vue);
// - the home page marks the body instead of a page-wide :has() selector (pages/index.vue);
// - leaving the Coffre frees its cards (a library kept each visit's whole page alive).
// Measuring the fluidity itself, on a slowed-down machine: tools/perf (docs/TESTS.md).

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
    // The foil's shimmer is written on the card by the regulator: its CSS animation stays, paused and empty.
    // Those on screen: the rows kept just off screen are not moved (nobody sees them).
    const onScreen = (animation: Animation) => {
      const box = ((animation.effect as KeyframeEffect).target as Element).getBoundingClientRect()
      return box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth
    }
    const foils = () => document.getAnimations().filter(animation => (animation as CSSAnimation).animationName === 'foil-idle' && onScreen(animation))
    const shimmer = (animation: Animation) => ((animation.effect as KeyframeEffect).target as HTMLElement).style.getPropertyValue('--foil-idle')
    const nebulas = () => document.getAnimations().filter(animation => (animation as CSSAnimation).animationName === 'nebula-drift' && onScreen(animation))
    const globe = document.querySelector<SVGSVGElement>('svg.seal-globe')
    const before = foils().map(shimmer)
    const nebulasBefore = nebulas().map(animation => Number(animation.currentTime))
    const globeBefore = globe?.getCurrentTime() ?? 0
    await new Promise(resolve => setTimeout(resolve, 600))
    const after = foils()
    return {
      foils: after.length,
      running: [...after, ...nebulas()].filter(animation => animation.playState === 'running').length,
      emptied: after.every(animation => (animation.effect as KeyframeEffect).getKeyframes().length === 0),
      advanced: after.every((animation, index) => shimmer(animation) !== '' && shimmer(animation) !== before[index]),
      nebulasAdvanced: nebulas().every((animation, index) => Number(animation.currentTime) > (nebulasBefore[index] ?? Infinity)),
      globeHeld: globe ? globe.animationsPaused() : null,
      globeAdvanced: globe ? globe.getCurrentTime() > globeBefore : null,
    }
  })
  expect(motion.foils, 'des foils sont à l’écran').toBeGreaterThan(0)
  expect(motion.running, 'aucun effet lent ne tourne à la cadence de l’écran').toBe(0)
  expect(motion.emptied, 'le reflet des foils est écrit par le régulateur').toBe(true)
  expect(motion.advanced, 'les reflets avancent quand même').toBe(true)
  expect(motion.nebulasAdvanced, 'les nébuleuses avancent quand même').toBe(true)
  expect(motion.globeHeld).toBe(true)
  expect(motion.globeAdvanced).toBe(true)
})

test('le reflet écrit par le régulateur suit la courbe du navigateur', async ({ page }) => {
  await signIn(page, COLLECTOR, '/collection')
  await expect(cardTitles(page).first()).toBeVisible({ timeout: 30_000 })
  // The same shimmer twice: once by CSS (taken over and written by the regulator), once by the
  // browser's own animation engine (an animation of the page's script, which the regulator leaves
  // alone), started together. Three phases: going, coming back, and in a later cycle.
  const pairs = await page.evaluate(async () => {
    const made = [-2000, -6500, -11000].map(delay => {
      const box = 'position:fixed;left:0;top:0;width:12px;height:12px;pointer-events:none'
      const written = document.createElement('div')
      written.style.cssText = `${box};animation:foil-idle 9s ease-in-out ${delay}ms infinite alternate`
      const native = document.createElement('div')
      native.style.cssText = box
      document.body.append(written, native)
      native.animate([{ '--foil-idle': 0, easing: 'ease-in-out' }, { '--foil-idle': 1 }], { duration: 9000, delay, iterations: Infinity, direction: 'alternate' })
      return { written, native }
    })
    await new Promise(resolve => setTimeout(resolve, 1500))
    const read = made.map(({ written, native }) => ({
      written: written.style.getPropertyValue('--foil-idle'),
      native: Number(getComputedStyle(native).getPropertyValue('--foil-idle')),
      cssState: written.getAnimations()[0]?.playState,
    }))
    for (const { written, native } of made) { written.remove(); native.remove() }
    return read
  })
  for (const pair of pairs) {
    expect(pair.cssState, 'l’animation CSS est reprise par le régulateur').toBe('paused')
    expect(pair.written, 'le régulateur écrit la valeur').not.toBe('')
    // The two clocks differ by at most a step of the regulator (1/24 s): a hundredth at most.
    expect(Math.abs(Number(pair.written) - pair.native), 'même valeur que le navigateur, au pas près').toBeLessThan(0.02)
  }
})

test('une carte s’incline sous la souris et ses reflets suivent le pointeur', async ({ page }) => {
  await signIn(page, COLLECTOR, '/collection')
  await expect(cardTitles(page).first()).toBeVisible({ timeout: 30_000 })
  const foil = page.locator('.game-card--foil.game-card--preview').first()
  await expect(foil).toBeVisible()
  const box = (await foil.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.2, { steps: 8 })
  await page.waitForTimeout(500)
  const tilted = await foil.evaluate(card => ({
    pointerX: Number(card.style.getPropertyValue('--pointer-x')),
    transform: getComputedStyle(card).transform,
  }))
  expect(tilted.pointerX, 'les reflets suivent le pointeur').toBeGreaterThan(70)
  expect(tilted.transform, 'la carte s’incline').not.toBe('none')
  // The pointer leaves: the card goes back to rest, its reflections to the centre.
  await page.mouse.move(5, 5, { steps: 4 })
  await expect.poll(() => foil.evaluate(card => card.style.getPropertyValue('--pointer-x'))).toBe('50')
  await expect.poll(() => foil.evaluate(card => getComputedStyle(card).transform), { timeout: 3000 })
    .toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\)|matrix3d\(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1\))$/)
})

test('l’accueil se signale sur la page sans sélecteur :has(), et l’efface en partant', async ({ page }) => {
  await signIn(page, COLLECTOR, '/')
  await expect(page.locator('body')).toHaveAttribute('data-comptoir', '')
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('app-wrapper')!).overflowX)).toBe('clip')
  await go(page, '/ladder')
  await expect(page).toHaveURL(/\/ladder$/)
  await expect(page.locator('body')).not.toHaveAttribute('data-comptoir')
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('app-wrapper')!).overflowX)).not.toBe('clip')
})

test('après une ouverture, le halo des cartes rares respire par pas, pas à la cadence de l’écran', async ({ page }) => {
  test.setTimeout(120_000)
  // Three packs, a T0 foil among them: at least one rare card and its halo.
  const event = randomUUID()
  await query('SELECT * FROM collector.open_packs($1,$2,$3,3)', [event, COLLECTOR.id, COLLECTOR.login])
  await query(`UPDATE collector.draws SET uid=(SELECT uid FROM collector.cards WHERE tier='T0' AND enabled ORDER BY uid LIMIT 1), foil=true
    WHERE event_id=$1 AND pack=1 AND slot=1`, [event])
  await signIn(page, COLLECTOR, `/ouverture/${openingCode(event)}`)
  const dialog = page.getByRole('dialog', { name: w('collection.opening.title') })
  await dialog.getByRole('button', { name: w('collection.opening.skip') }).click({ timeout: 30_000 })
  await expect(dialog.getByRole('heading', { name: w('collection.opening.summaryTitle') })).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(2500)
  const halos = await page.evaluate(async () => {
    const list = () => document.getAnimations().filter(animation => (animation as CSSAnimation).animationName?.startsWith('halo'))
    const opacity = () => list().map(animation => getComputedStyle((animation.effect as KeyframeEffect).target!).opacity)
    const before = opacity()
    await new Promise(resolve => setTimeout(resolve, 700))
    return { count: list().length, running: list().filter(animation => animation.playState === 'running').length, before, after: opacity() }
  })
  expect(halos.count, 'des cartes rares ont leur halo').toBeGreaterThan(0)
  expect(halos.running, 'aucun halo ne tourne à la cadence de l’écran').toBe(0)
  expect(halos.after, 'les halos respirent quand même').not.toEqual(halos.before)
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
