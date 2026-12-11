// Two builds of the site compared in the same conditions (docs/TESTS.md, "Mesurer la fluidité"):
// each scenario runs on one, then the other, several times over, and the medians are kept. A single
// run of tools/perf/probe.mjs varies too much from one minute to the next to judge a change.
//
// Usage: run each build's e2e site on its own port (E2E_PORT=3101 node tools/e2e/serve.mjs in
// another worktree), then
//   node --experimental-strip-types --no-warnings --env-file=.env.neon.local tools/perf/compare.mjs
//     --a=3101 --b=3100 [--profile=laptop|weak|desktop] [--runs=3] [--only=coffre-repos,...]
// The test player is reset once (tests/e2e/support/db.ts): every card, foils, ten packs to open.
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { resetPlayer, query, closeDb, activeCards } from '../../tests/e2e/support/db.ts'
import { openingCode } from '../../twitch-bot/opening-link.mjs'

const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true] }))
const PROFILES = {
  desktop: { cpu: 1, gpu: ['--ignore-gpu-blocklist'] },
  laptop: { cpu: 4, gpu: ['--ignore-gpu-blocklist'] },
  weak: { cpu: 6, gpu: ['--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
}
const profile = PROFILES[String(args.profile ?? 'laptop')]
const runs = Number(args.runs ?? 3)
const ports = { a: String(args.a ?? 3101), b: String(args.b ?? 3100) }
const only = args.only ? String(args.only).split(',') : null
const ID = '900000107', LOGIN = 'e2e_7'

if (!args.noreset) {
  const cards = await activeCards()
  await resetPlayer(ID, {
    login: LOGIN, orbs: 50, registry: 1, ascendancy: 'vaal_priest',
    unlocked: ['vaal_priest', 'perandus_gambler', 'kalguuran_explorer', 'karui_guardian'],
    cards: cards.flatMap((c, i) => [[c.uid, false, 2], ...(i % 2 ? [] : [[c.uid, true, 1]])]),
  })
  await query('SELECT * FROM collector.open_packs($1,$2,$3,10)', [randomUUID(), ID, LOGIN])
}
const { rows: [opening] } = await query('SELECT event_id FROM collector.openings WHERE player_id=$1 AND packs > 0 ORDER BY opened_at DESC LIMIT 1', [ID])
const replayable = () => query('UPDATE collector.openings SET revealed_at = NULL WHERE event_id = $1', [opening.event_id])
const openingPath = `/ouverture/${openingCode(opening.event_id)}`

/**
 * Main-thread load and frames over `ms` while `act` runs. At rest (no `act`), the load is measured
 * first without counting frames: counting them asks for one at every refresh of the screen, and a
 * page that asks for none would seem as busy as one that does.
 */
async function measure(page, cdp, ms, act) {
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]))
  if (!act) {
    const quiet = await metrics()
    await page.waitForTimeout(ms)
    const after = await metrics()
    const secs = after.Timestamp - quiet.Timestamp
    const frames = await measure(page, cdp, Math.min(ms, 3000), async () => undefined)
    return { ...frames, busy: 100 * (after.TaskDuration - quiet.TaskDuration) / secs, style: 1000 * (after.RecalcStyleDuration - quiet.RecalcStyleDuration) / secs }
  }
  const before = await metrics()
  await page.evaluate(() => {
    const p = window.__frames = { list: [], on: true }
    let last = performance.now()
    const tick = t => { if (!p.on) return; p.list.push(t - last); last = t; requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  })
  const start = Date.now()
  if (act) await act()
  const rest = ms - (Date.now() - start)
  if (rest > 0) await page.waitForTimeout(rest)
  const frames = await page.evaluate(() => { window.__frames.on = false; return window.__frames.list.slice(1) })
  const after = await metrics()
  const secs = after.Timestamp - before.Timestamp
  frames.sort((x, y) => x - y)
  return {
    busy: 100 * (after.TaskDuration - before.TaskDuration) / secs,
    fps: frames.length / secs,
    p95: frames[Math.floor(frames.length * 0.95)] ?? 0,
    style: 1000 * (after.RecalcStyleDuration - before.RecalcStyleDuration) / secs,
  }
}

async function scroll(page) {
  await page.mouse.move(700, 450)
  for (let i = 0; i < 16; i++) { await page.mouse.wheel(0, i < 11 ? 450 : -700); await page.waitForTimeout(220) }
}

/** Each scenario: where it starts, what is done before measuring, what is measured. */
const SCENARIOS = {
  'accueil-repos': { path: () => '/', run: (page, cdp) => measure(page, cdp, 8000) },
  'coffre-repos': { path: () => '/collection', run: (page, cdp) => measure(page, cdp, 8000) },
  'coffre-defile': { path: () => '/collection', run: (page, cdp) => measure(page, cdp, 4000, () => scroll(page)) },
  'ouverture-revele': {
    path: () => openingPath, prepare: replayable,
    run: async (page, cdp) => {
      await page.getByRole('dialog').getByRole('button', { name: /ouvrir/i }).first().click({ timeout: 60000 })
      return measure(page, cdp, 0, () => page.locator('.booster-opening__heading').waitFor({ timeout: 120000 }))
    },
  },
  'ouverture-apres': {
    path: () => openingPath, prepare: replayable,
    run: async (page, cdp) => {
      await page.getByRole('dialog').getByRole('button', { name: /passer/i }).first().click({ timeout: 60000 })
      await page.locator('.booster-opening__heading').waitFor({ timeout: 120000 })
      await page.waitForTimeout(3000)
      return measure(page, cdp, 6000)
    },
  },
  'autel-repos': { path: () => '/altar', run: async (page, cdp) => { await page.waitForTimeout(6000); return measure(page, cdp, 6000) } },
  'ascendances-repos': { path: () => '/ascendances', run: (page, cdp) => measure(page, cdp, 6000) },
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...profile.gpu, '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] })
const results = {}
for (const [name, scenario] of Object.entries(SCENARIOS)) {
  if (only && !only.includes(name)) continue
  results[name] = { a: [], b: [] }
  for (let run = 0; run < runs; run++) {
    for (const side of run % 2 ? ['b', 'a'] : ['a', 'b']) {
      const host = `http://e2e7.localhost:${ports[side]}`
      if (scenario.prepare) await scenario.prepare()
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
      const page = await context.newPage()
      const cdp = await context.newCDPSession(page)
      await cdp.send('Performance.enable')
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })
      await page.goto(`${host}/auth/dev?as=${ID}&to=${encodeURIComponent(scenario.path())}`, { timeout: 120000 })
      await page.waitForURL(u => !u.pathname.startsWith('/auth/'), { timeout: 120000 })
      await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => undefined)
      await page.waitForTimeout(2500)
      results[name][side].push(await scenario.run(page, cdp))
      await context.close()
    }
  }
  const median = (list, key) => { const v = list.map(r => r[key]).sort((x, y) => x - y); return v[Math.floor(v.length / 2)] }
  const line = side => `busy ${median(results[name][side], 'busy').toFixed(0).padStart(3)}%  ${median(results[name][side], 'fps').toFixed(0).padStart(3)} fps  p95 ${median(results[name][side], 'p95').toFixed(0).padStart(3)} ms  style ${median(results[name][side], 'style').toFixed(0).padStart(4)} ms/s`
  console.log(`${name.padEnd(18)} a(${ports.a}) ${line('a')}\n${''.padEnd(18)} b(${ports.b}) ${line('b')}`)
}
await browser.close()
await closeDb()
