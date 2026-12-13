// Where the time goes, page by page, as the Performance panel of Chrome's DevTools would show it
// (docs/TESTS.md, "Mesurer la fluidité"). Each heavy page of the season is opened as a player deep into
// the season, left to settle, then traced for a few seconds on a slowed processor (the Coffre while
// it scrolls). From the trace: frames, the main thread's time by kind of work (script, style, layout,
// paint), the raster and GPU threads' time, and the JavaScript functions that cost the most, named in
// the sources through the build's source maps (the build of the tests writes them, nuxt.config.ts).
//
// Runs against the end-to-end site (node tools/e2e/serve.mjs, port 3100). Results go to
// tests/e2e/.results/perf/trace-<label>.json; with --against=<label>, the two runs are compared.
//
// Usage:
//   node --experimental-strip-types --no-warnings --env-file=.env.neon.local tools/perf/trace.mjs
//     --label=before [--against=before] [--only=coffre,temple-hote] [--cpu=4] [--seconds=8] [--port=3100]
//     [--css="<rule>"]  a style sheet added before measuring, to isolate a cause (e.g. animations off)
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { SourceMapConsumer } from 'source-map-js'
import { resetPlayer, query, closeDb, activeCards, cancelTestTemples } from '../../tests/e2e/support/db.ts'
import { openingCode } from '../../twitch-bot/opening-link.mjs'

const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true] }))
const LABEL = String(args.label ?? 'run')
const CPU = Number(args.cpu ?? 4)
const SECONDS = Number(args.seconds ?? 8)
const PORT = args.port ?? 3100
const only = args.only ? String(args.only).split(',') : null
const PLAYER = { id: '900000107', login: 'e2e_7' }
const ADMIN = { id: '900000108', login: 'e2e_8' }
const host = id => `http://e2e${id.slice(-1)}.localhost:${PORT}`
const RESULTS = 'tests/e2e/.results/perf'

// ---- The source maps of the build: a minified position back to its source file and line ----
const maps = new Map()
function original(url, line, column) {
  const file = url.match(/\/_nuxt\/([^?#]+\.js)/)?.[1]
  if (!file) return null
  if (!maps.has(file)) {
    const path = `.output-e2e/public/_nuxt/${file}.map`
    maps.set(file, existsSync(path) ? new SourceMapConsumer(JSON.parse(readFileSync(path, 'utf8'))) : null)
  }
  const map = maps.get(file)
  if (!map) return null
  const at = map.originalPositionFor({ line: line + 1, column })
  if (!at.source) return null
  const source = at.source.replace(/^.*?(?:node_modules\/)/, 'node_modules/').replace(/^(\.\.\/)+/, '').replace(/^.*?\/(components|composables|utils|pages|plugins|layouts|assets)\//, '$1/')
  return `${source}:${at.line}${at.name ? ` ${at.name}` : ''}`
}

// ---- The trace ----
const KINDS = {
  script: ['FunctionCall', 'EvaluateScript', 'TimerFire', 'FireAnimationFrame', 'EventDispatch', 'v8.callFunction', 'RunMicrotasks', 'FireIdleCallback'],
  style: ['UpdateLayoutTree', 'RecalculateStyles', 'ScheduleStyleRecalculation'],
  layout: ['Layout'],
  paint: ['Paint', 'PaintImage', 'PrePaint', 'Layerize', 'UpdateLayer', 'Decode Image', 'ImageDecodeTask'],
  composite: ['Commit', 'CompositeLayers', 'UpdateLayerTree'],
  gc: ['MinorGC', 'MajorGC', 'V8.GC_SCAVENGER', 'BlinkGC.AtomicPhase', 'V8.GCFinalizeMC'],
}

async function traced(page, cdp, act) {
  const events = []
  const collect = ({ value }) => { for (const e of value) events.push(e) }
  cdp.on('Tracing.dataCollected', collect)
  const done = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve))
  await cdp.send('Tracing.start', {
    transferMode: 'ReportEvents',
    traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'v8.execute', 'disabled-by-default-v8.cpu_profiler', 'blink', 'cc', 'gpu', 'viz'] },
  })
  await page.evaluate(() => { const w = window; w.__frames = []; let last = performance.now(); const tick = t => { if (!w.__frames) return; w.__frames.push(t - last); last = t; requestAnimationFrame(tick) }; requestAnimationFrame(tick) })
  const start = Date.now()
  if (act) await act()
  const rest = SECONDS * 1000 - (Date.now() - start)
  if (rest > 0) await page.waitForTimeout(rest)
  const frames = await page.evaluate(() => { const f = window.__frames.slice(1); window.__frames = null; return f })
  await cdp.send('Tracing.end')
  await done
  cdp.off('Tracing.dataCollected', collect)

  const threads = new Map()
  for (const e of events) if (e.name === 'thread_name') threads.set(`${e.pid}:${e.tid}`, e.args?.name)
  const mainKey = [...threads].find(([, name]) => name === 'CrRendererMain')?.[0]
  const perSecond = ms => Math.round(ms / SECONDS)
  const byKind = Object.fromEntries(Object.keys(KINDS).map(k => [k, 0]))
  let raster = 0, gpu = 0, busy = 0
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur) continue
    const thread = threads.get(`${e.pid}:${e.tid}`)
    const key = `${e.pid}:${e.tid}`
    if (key === mainKey) {
      if (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') busy += e.dur / 1000
      for (const [kind, names] of Object.entries(KINDS)) if (names.includes(e.name)) byKind[kind] += e.dur / 1000
    } else if (/CompositorTileWorker|RasterWorker/.test(thread ?? '') && (e.name === 'RasterTask' || e.name === 'TaskGraphRunner::RunTask')) raster += e.dur / 1000
    else if (thread === 'CrGpuMain' && (e.name === 'GPUTask' || e.name === 'TaskGraphRunner::RunTask' || e.name === 'ThreadControllerImpl::RunTask')) gpu += e.dur / 1000
  }
  // Self time of the JavaScript functions, from the sampling profiler, named in the sources
  const nodes = new Map(), self = new Map()
  for (const e of events) {
    if (e.name !== 'ProfileChunk') continue
    const data = e.args?.data?.cpuProfile
    for (const node of data?.nodes ?? []) nodes.set(node.id, node.callFrame)
    const deltas = e.args?.data?.timeDeltas ?? []
    for (const [i, sample] of (data?.samples ?? []).entries()) {
      const frame = nodes.get(sample)
      if (!frame || /^\((idle|program|root|garbage collector)\)$/.test(frame.functionName)) continue
      const name = (frame.url && original(frame.url, frame.lineNumber, frame.columnNumber)) || `${frame.functionName || '(anonymous)'} ${(frame.url || '(native)').split('/').pop()}`
      self.set(name, (self.get(name) ?? 0) + (deltas[i] ?? 0) / 1000)
    }
  }
  const sorted = frames.sort((a, b) => a - b)
  const q = x => sorted.length ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * x))]) : null
  return {
    fps: Math.round(frames.length / SECONDS), p95: q(.95), janky: frames.filter(f => f > 50).length,
    mainBusy: perSecond(busy), ...Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, perSecond(v)])),
    raster: perSecond(raster), gpu: perSecond(gpu),
    functions: [...self].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, ms]) => ({ name, msPerSecond: +(ms / SECONDS).toFixed(1) })),
  }
}

// ---- The players and the pages ----
const cards = await activeCards()
await resetPlayer(PLAYER.id, {
  login: PLAYER.login, orbs: 50, registry: 1, ascendancy: 'vaal_priest',
  unlocked: ['vaal_priest', 'perandus_gambler', 'kalguuran_explorer', 'karui_guardian'],
  cards: cards.flatMap((c, i) => [[c.uid, false, 2], ...(i % 2 ? [] : [[c.uid, true, 1]])]),
})
await resetPlayer(ADMIN.id, { login: ADMIN.login, orbs: 50, admin: true, cards: cards.slice(0, 20).map(c => [c.uid, false, 1]) })

async function freshOpening() {
  await query('SELECT * FROM collector.open_packs($1,$2,$3,10)', [randomUUID(), PLAYER.id, PLAYER.login]).catch(() => undefined)
  const { rows: [latest] } = await query('SELECT event_id FROM collector.openings WHERE player_id=$1 AND packs > 0 ORDER BY opened_at DESC LIMIT 1', [PLAYER.id])
  await query('UPDATE collector.openings SET revealed_at = NULL WHERE event_id = $1', [latest.event_id]).catch(() => undefined)
  return openingCode(latest.event_id)
}

const scrolling = page => async () => {
  await page.mouse.move(800, 600)
  for (let i = 0; i < 24; i++) { await page.mouse.wheel(0, i < 12 ? 320 : -320); await page.waitForTimeout(250) }
}
const offerCard = async page => {
  const select = page.getByRole('combobox').first()
  await select.click({ timeout: 30000 }).catch(() => undefined)
  await page.getByRole('option').first().click({ timeout: 10000 }).catch(() => undefined)
}

const PAGES = {
  accueil: { account: PLAYER, path: '/' },
  coffre: { account: PLAYER, path: '/collection' },
  'coffre-defilement': { account: PLAYER, path: '/collection', act: scrolling },
  autel: { account: PLAYER, path: '/altar', prepare: offerCard },
  'temple-hote': { account: ADMIN, path: id => `/temple/${id}`, temple: true },
  'temple-joueur': { account: PLAYER, path: id => `/temple/${id}`, temple: true },
  labyrinthe: { account: PLAYER, path: '/ascendances' },
  ouverture: { account: PLAYER, path: async () => `/ouverture/${await freshOpening()}` },
}

const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
})
const results = {}
for (const [name, spec] of Object.entries(PAGES)) {
  if (only && !only.includes(name)) continue
  let temple
  if (spec.temple) {
    await cancelTestTemples()
    temple = (await query('SELECT collector.temple_open($1,$2) AS id', [ADMIN.id, randomUUID()])).rows[0].id
  }
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const path = typeof spec.path === 'function' ? await spec.path(temple) : spec.path
    await page.goto(`${host(spec.account.id)}/auth/dev?as=${spec.account.id}&to=${encodeURIComponent(path)}`)
    await page.waitForURL(u => !u.pathname.startsWith('/auth/'), { timeout: 120000 })
    await page.waitForTimeout(6000)
    if (spec.prepare) await spec.prepare(page)
    if (args.css) await page.addStyleTag({ content: String(args.css) })
    await page.waitForTimeout(4000)
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU })
    await page.waitForTimeout(1500)
    results[name] = { ...await traced(page, cdp, spec.act?.(page)), errors: errors.length }
    const r = results[name]
    console.log(`${name.padEnd(18)} fps ${String(r.fps).padStart(3)}  p95 ${String(r.p95).padStart(3)}ms  main ${String(r.mainBusy).padStart(4)}ms/s (script ${r.script}, style ${r.style}, layout ${r.layout}, paint ${r.paint}, composite ${r.composite}, gc ${r.gc})  raster ${r.raster}  gpu ${r.gpu}${errors.length ? `  errors ${errors.length}` : ''}`)
    for (const f of r.functions.slice(0, 6)) console.log(''.padEnd(20), `${String(f.msPerSecond).padStart(6)} ms/s  ${f.name}`)
    await context.close()
  } finally {
    if (temple) await cancelTestTemples()
  }
}
await browser.close()
await closeDb()

mkdirSync(RESULTS, { recursive: true })
writeFileSync(`${RESULTS}/trace-${LABEL}.json`, JSON.stringify({ label: LABEL, cpu: CPU, seconds: SECONDS, at: new Date().toISOString(), results }, null, 2))
if (args.against) {
  const before = JSON.parse(readFileSync(`${RESULTS}/trace-${args.against}.json`, 'utf8')).results
  console.log(`\n${args.against} -> ${LABEL}`)
  for (const [name, after] of Object.entries(results)) {
    const was = before[name]
    if (!was) continue
    const d = key => `${was[key]}->${after[key]}`
    console.log(`${name.padEnd(18)} fps ${d('fps')}  p95 ${d('p95')}  main ${d('mainBusy')}  script ${d('script')}  style ${d('style')}  paint ${d('paint')}  raster ${d('raster')}  gpu ${d('gpu')}`)
  }
}
