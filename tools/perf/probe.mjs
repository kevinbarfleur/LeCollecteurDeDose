// Performance probe of the season site on a modest machine (docs/TESTS.md, "Mesurer la fluidité").
//
// Runs against the end-to-end site (node tools/e2e/serve.mjs, port 3100) as a test player deep into
// the season: every card, extra copies, foils, four ascendancies, ten packs to open. Each screen is
// loaded, left alone, then used (scroll, hover, the opening's reveal), and measured: frames,
// main-thread load, long tasks, page size and running animations.
//
// Usage:
//   node --experimental-strip-types --no-warnings --env-file=.env.neon.local tools/perf/probe.mjs
//     [--profile=desktop|laptop|weak] [--only=collection,ouverture,...] [--headed] [--noreset] [--port=3100]
//
// Profiles (a slowdown of this machine, not an exact model of another one):
//   desktop  this machine as is.
//   laptop   the main thread four times slower, the graphics card kept: an office laptop.
//   weak     the main thread six times slower and no graphics card (everything drawn by the
//            processor): a small integrated chip under load, the worst case worth holding.
// Results are printed and written to tests/e2e/.results/perf/<profile>.json.
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resetPlayer, query, closeDb, activeCards } from '../../tests/e2e/support/db.ts'
import { openingCode } from '../../twitch-bot/opening-link.mjs'

const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true] }))
const PROFILES = {
  desktop: { cpu: 1, gpu: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] },
  laptop: { cpu: 4, gpu: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization'] },
  weak: { cpu: 6, gpu: ['--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
}
const profileName = String(args.profile ?? 'weak')
const profile = PROFILES[profileName]
if (!profile) throw Error(`unknown profile ${profileName}: ${Object.keys(PROFILES).join(', ')}`)
const only = args.only ? String(args.only).split(',') : null
// Account 7 is the collector of tests/e2e/performance.spec.ts: never run both at once.
// --port measures another build of the site (another worktree's e2e site, E2E_PORT), to compare two
// versions in the same conditions, one run after the other.
const ID = '900000107', LOGIN = 'e2e_7', HOST = `http://e2e7.localhost:${args.port ?? 3100}`

if (!args.noreset) {
  const cards = await activeCards()
  await resetPlayer(ID, {
    login: LOGIN, orbs: 50, registry: 1, ascendancy: 'vaal_priest',
    unlocked: ['vaal_priest', 'perandus_gambler', 'kalguuran_explorer', 'karui_guardian'],
    cards: cards.flatMap((c, i) => [[c.uid, false, 2], ...(i % 2 ? [] : [[c.uid, true, 1]])]),
  })
}

/** An opening of ten packs: a fresh one, or the latest that holds packs once the quota is spent. */
async function freshOpening() {
  await query('SELECT * FROM collector.open_packs($1,$2,$3,10)', [randomUUID(), ID, LOGIN]).catch(() => undefined)
  const { rows: [latest] } = await query(
    'SELECT event_id FROM collector.openings WHERE player_id=$1 AND packs > 0 ORDER BY opened_at DESC LIMIT 1', [ID])
  // Back to unrevealed, so that every run plays the whole reveal.
  await query('UPDATE collector.openings SET revealed_at = NULL WHERE event_id = $1', [latest.event_id]).catch(() => undefined)
  return openingCode(latest.event_id)
}

const browser = await chromium.launch({
  channel: 'chrome', headless: !args.headed,
  args: [...profile.gpu, '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
await context.addInitScript(() => {
  const w = window
  w.__probe = { long: [], frames: [] }
  new PerformanceObserver(list => { for (const e of list.getEntries()) w.__probe.long.push(e.duration) }).observe({ type: 'longtask', buffered: true })
})
const page = await context.newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message))
const cdp = await context.newCDPSession(page)
await cdp.send('Performance.enable')
await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })

await page.goto(`${HOST}/auth/dev?as=${ID}&to=${encodeURIComponent('/guide')}`)
await page.waitForURL(u => !u.pathname.startsWith('/auth/'), { timeout: 120000 })
const renderer = await page.evaluate(() => {
  const g = document.createElement('canvas').getContext('webgl')
  const d = g?.getExtension('WEBGL_debug_renderer_info')
  return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g ? 'webgl' : 'none'
})

const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]))

/**
 * Frames and main-thread work over `ms`, while `act` runs. At rest (no `act`), the work is measured
 * first without counting frames: counting them asks for one at every refresh of the screen, and a
 * page that asks for none would seem as busy as one that does.
 */
async function measure(ms, act) {
  if (!act) {
    const quiet = await metrics()
    await page.waitForTimeout(ms)
    const after = await metrics()
    const secs = after.Timestamp - quiet.Timestamp
    const frames = await measure(Math.min(ms, 3000), async () => undefined)
    return {
      ...frames,
      busy: Math.round(100 * (after.TaskDuration - quiet.TaskDuration) / secs),
      scriptMs: Math.round(1000 * (after.ScriptDuration - quiet.ScriptDuration) / secs),
      styleMs: Math.round(1000 * (after.RecalcStyleDuration - quiet.RecalcStyleDuration) / secs),
      layoutMs: Math.round(1000 * (after.LayoutDuration - quiet.LayoutDuration) / secs),
    }
  }
  const before = await metrics()
  await page.evaluate(() => {
    const p = window.__probe; p.long = []; p.frames = []; p.on = true
    let last = performance.now()
    const tick = t => { if (!p.on) return; p.frames.push(t - last); last = t; requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  })
  const start = Date.now()
  if (act) await act()
  const rest = ms - (Date.now() - start)
  if (rest > 0) await page.waitForTimeout(rest)
  const probe = await page.evaluate(() => { const p = window.__probe; p.on = false; return { frames: p.frames.slice(1), long: p.long } })
  const after = await metrics()
  const secs = after.Timestamp - before.Timestamp
  const f = probe.frames.sort((a, b) => a - b)
  const q = x => f.length ? Math.round(f[Math.min(f.length - 1, Math.floor(f.length * x))]) : null
  return {
    fps: Math.round(f.length / secs), p50: q(0.5), p95: q(0.95), worst: q(1), janky: f.filter(x => x > 50).length,
    busy: Math.round(100 * (after.TaskDuration - before.TaskDuration) / secs),
    scriptMs: Math.round(1000 * (after.ScriptDuration - before.ScriptDuration) / secs),
    styleMs: Math.round(1000 * (after.RecalcStyleDuration - before.RecalcStyleDuration) / secs),
    layoutMs: Math.round(1000 * (after.LayoutDuration - before.LayoutDuration) / secs),
    longTasks: probe.long.length, longest: Math.round(Math.max(0, ...probe.long)),
  }
}

const census = () => page.evaluate(() => {
  const anims = document.getAnimations().filter(a => a.playState === 'running')
  return {
    elements: document.querySelectorAll('*').length,
    animations: anims.length,
    infinite: anims.filter(a => a.effect?.getTiming().iterations === Infinity).length,
    canvases: document.querySelectorAll('canvas').length,
  }
})

async function scrollAndHover() {
  for (let i = 0; i < 12; i++) {
    await page.mouse.move(300 + (i * 97) % 900, 300 + (i * 53) % 400, { steps: 6 })
    await page.mouse.wheel(0, i < 8 ? 600 : -900)
    await page.waitForTimeout(120)
  }
}
async function hoverAround() {
  for (let i = 0; i < 20; i++) { await page.mouse.move(400 + i * 30, 300 + (i % 5) * 40, { steps: 5 }); await page.waitForTimeout(100) }
}
async function reveal() {
  const open = page.getByRole('dialog').getByRole('button', { name: /ouvrir/i }).first()
  await open.click({ timeout: 60000 }).catch(async error => {
    mkdirSync('tests/e2e/.results/perf', { recursive: true })
    await page.screenshot({ path: 'tests/e2e/.results/perf/opening-failed.png' })
    throw error
  })
  // The end of the reveal: the summary of the opening shows
  await page.locator('.booster-opening__heading').waitFor({ timeout: 120000 }).catch(() => undefined)
}

const screens = [
  ['accueil', () => '/', scrollAndHover],
  ['collection', () => '/collection', scrollAndHover],
  ['ouverture', freshOpening, reveal, 20000],
  ['ascendances', () => '/ascendances', hoverAround],
  ['temple', () => '/temple', scrollAndHover],
  ['altar', () => '/altar', scrollAndHover],
  ['ladder', () => '/ladder', scrollAndHover],
  ['trades', () => '/trades', scrollAndHover],
]

const results = { profile: profileName, cpu: profile.cpu, renderer, at: new Date().toISOString(), screens: {} }
console.log(`profile ${profileName}: cpu x${profile.cpu}, renderer ${renderer}`)
for (const [name, target, act, actMs = 5000] of screens) {
  if (only && !only.includes(name)) continue
  const path = name === 'ouverture' ? `/ouverture/${await target()}` : target()
  const t0 = Date.now()
  const load = await (async () => {
    const before = await metrics()
    await page.goto(`${HOST}${path}`, { waitUntil: 'load', timeout: 120000 })
    const loaded = Date.now() - t0
    await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => undefined)
    const after = await metrics()
    const long = await page.evaluate(() => window.__probe.long)
    return { loadMs: loaded, settledMs: Date.now() - t0, mainMs: Math.round(1000 * (after.TaskDuration - before.TaskDuration)), longest: Math.round(Math.max(0, ...long)) }
  })()
  await page.waitForTimeout(2000)
  const entry = { load, census: await census(), idle: await measure(5000), use: await measure(actMs, act), after: await measure(5000) }
  results.screens[name] = entry
  const s = x => `${x.fps}fps p95 ${x.p95}ms busy ${x.busy}% long ${x.longTasks} (max ${x.longest}ms)`
  console.log(`\n${name}: load ${load.loadMs}ms, settled ${load.settledMs}ms, longest load task ${load.longest}ms`)
  console.log(`  ${JSON.stringify(entry.census)}`)
  console.log(`  idle  ${s(entry.idle)}  style ${entry.idle.styleMs}ms/s script ${entry.idle.scriptMs}ms/s`)
  console.log(`  use   ${s(entry.use)}`)
  console.log(`  after ${s(entry.after)}  style ${entry.after.styleMs}ms/s script ${entry.after.scriptMs}ms/s`)
}
results.errors = errors
if (errors.length) console.log('\npage errors', errors)
mkdirSync('tests/e2e/.results/perf', { recursive: true })
writeFileSync(`tests/e2e/.results/perf/${profileName}${args.port ? '-' + args.port : ''}${only ? '-' + only.join('+') : ''}.json`, JSON.stringify(results, null, 2))
await browser.close()
await closeDb()

