<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import { TIER_CONFIG, type Card } from '~/types/card'
import type { AssemblyEntry } from '~/components/temple/TempleAssembly.vue'
import { onSeal, sealIsReady } from '~/utils/altar3d/signals'
import { frameDue } from '~/utils/frameRate'

// The participants of the Temple as small Altars orbiting the main one, like satellites.
//
// Each ring is a circular orbit seen from above (an ellipse), all in the same perspective, each
// tilted a little the other way from the next, like an armillary sphere around the main Altar.
// They stay in the background: on the far (upper) half of its orbit a satellite is smaller and
// dimmer, on the near (lower) half larger and brighter, and the main Altar is always in front.
// A newcomer goes to the ring that is the least full (an outer ring opens once the inner ones are
// well filled), at the most forward place of that ring that the main Altar does not hide; the
// others glide aside so that every ring stays evenly spaced. Hovering a satellite holds the orbits
// still and tells its card; clicking shows the card. Each small Altar holds the real card, in
// miniature, with its real foil or synthesised rendering.
//
// For a player the main Altar is their own: the streamer's Altar then hovers above it, larger,
// still, its socket empty until the sacrifice reveals his card.
//
// Nothing moves before the main Altar is built (utils/altar3d/signals): the satellites then
// appear one after the other. The verdict follows the main Altar's own moments and language:
// - destroyed: when the stone opens, every card burns the same way as the streamer's (from one
//   corner across, in flakes, greying just before it goes); each flake becomes a grain of dust of
//   its colour, blown by a breath, then drawn in a spiral into the opening stone, gone when it
//   slams shut;
// - synthesised: while the stone charges, the small Altars tremble; when it bursts, real lightning
//   (white core, blue glow, branches, flicker) strikes each of them: it breaks into floating
//   shards in a blue haze, its card turns synthesised, and static arcs keep crackling around it;
// - foil: when the card turns foil, a curved beam of the tier's light blesses each small Altar,
//   which flares and keeps the glow, its card turned foil;
// - transform: each card turns over and shows the new one; duplicate: a second card rises behind;
//   lose_foil, nothing: a wave from the stone; the shine goes out, or nothing moves.
// Performance: positions are written straight to the elements (no rendering by Vue), the orbits
// are traced on resize only, every effect shares one canvas that only draws while needed, and the
// dust lives in typed arrays.

const props = defineProps<{
  entries: AssemblyEntry[]
  status: 'open' | 'closed' | 'resolved' | 'cancelled'
  /** Index of the entry whose tooltip is shown (mockups). */
  inspect?: number
  /** Index of the entry whose card is shown large (mockups). */
  reveal?: number
  /** The streamer's Altar, shown to the players above their own. */
  host?: { login: string, card?: Card, foil?: boolean, outcome?: string | null, result?: Card }
}>()

type Member = { key: string, offset: number, born: number, intro: boolean }
type Ring = { rx: number, ry: number, tilt: number, lift: number, capacity: number, speed: number, phase: number, members: Member[] }

const ALTAR_W = 76, ALTAR_H = 95
const layer = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const seal = ref<{ url: string, socket: { x: number, y: number, w: number, h: number } }>()
const keys = shallowRef<string[]>([])
const hovered = ref<string | null>(null)
const opened = ref<AssemblyEntry | null>(null)
const byKey = computed(() => new Map(props.entries.map(entry => [entry.login, entry])))
const HOST = '\u0000host'
const hostEntry = computed<AssemblyEntry | null>(() => props.host
  ? { login: props.host.login, card: props.host.card, foil: Boolean(props.host.foil), outcome: props.host.outcome, result: props.host.result }
  : null)
const entryOf = (key: string) => key === HOST ? hostEntry.value ?? undefined : byKey.value.get(key)
const { t } = useI18n()
const finish = (entry: AssemblyEntry) => entry.foil ? t('temple.finish.foil') : t('temple.finish.standard')
const tierColour = (card?: Card) => card ? TIER_CONFIG[card.tier].glowColor : '#daa158'
const socketStyle = computed(() => seal.value ? {
  left: `${seal.value.socket.x * 100}%`, top: `${seal.value.socket.y * 100}%`, width: `${seal.value.socket.w * 100}%`, height: `${seal.value.socket.h * 100}%`,
} : {})
// The real card, 150 × 210, brought down to the socket.
const cardScale = computed(() => seal.value ? Math.min(seal.value.socket.w * ALTAR_W / 150, seal.value.socket.h * ALTAR_H / 210) : .2)

// ---- What each small Altar shows: its card before the verdict, its fate once struck ----
const struck = ref<Record<string, boolean>>({})
const burning = ref<Record<string, boolean>>({})
// A verdict seen happening plays out; one that was already given (archive, reload) is simply shown.
const witnessed = ref(false)
const isStruck = (key: string) => props.status === 'resolved' && (struck.value[key] || !witnessed.value)
function shownCard(key: string): Card | undefined {
  const entry = entryOf(key)
  if (!entry?.card) return undefined
  const outcome = isStruck(key) ? entry.outcome : undefined
  if (outcome === 'foil') return { ...entry.card, foil: true }
  if (outcome === 'synthesised') return { ...entry.card, foil: true, synthesised: true }
  if (outcome === 'lose_foil') return { ...entry.card, foil: false }
  return { ...entry.card, foil: entry.foil }
}
const fate = (key: string) => isStruck(key) ? entryOf(key)?.outcome ?? '' : ''

// The stone of a synthesised Altar breaks into six shards, cut from its centre.
const SHARDS = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2 - Math.PI / 2, b = ((i + 1) / 6) * Math.PI * 2 - Math.PI / 2
  const point = (angle: number) => `${(50 + Math.cos(angle) * 80).toFixed(1)}% ${(50 + Math.sin(angle) * 80).toFixed(1)}%`
  const mid = (a + b) / 2
  return { clip: `polygon(50% 50%, ${point(a)}, ${point(mid)}, ${point(b)})`, dx: Math.cos(mid) * 9, dy: Math.sin(mid) * 9, spin: (i % 2 ? 1 : -1) * (5 + i * 2) }
})

// ---- The stage: the main Altar's centre and size, the room around it ----
const stage = reactive({ width: 0, height: 0, cx: 0, cy: 0, altarW: 0, altarH: 0 })
const rings: Ring[] = []
const orbits = shallowRef<string[]>([])
let measured = false
function measure() {
  const area = layer.value?.parentElement
  const platform = area?.querySelector<HTMLElement>('.altar-platform svg.vaal-seal__stone') ?? area?.querySelector<HTMLElement>('.altar-platform')
  if (!area || !platform) return false
  const box = area.getBoundingClientRect(), altar = platform.getBoundingClientRect()
  if (!altar.width) return false
  Object.assign(stage, {
    width: box.width, height: box.height,
    cx: altar.left + altar.width / 2 - box.left, cy: altar.top + altar.height / 2 - box.top,
    altarW: altar.width, altarH: altar.height,
  })
  // Concentric orbits seen in the same perspective (height = .56 of width), from just outside the
  // Altar's silhouette to the edges of the room; each tilted a little, the other way from the next.
  const reachX = Math.min(stage.cx, stage.width - stage.cx) - 56
  const reachY = (Math.min(stage.cy, stage.height - stage.cy) - 54) / .56
  const reach = Math.min(reachX, reachY)
  const inner = Math.min(reach, stage.altarW * .5 + 140)
  const count = reach - inner > 160 ? 3 : reach - inner > 70 ? 2 : 1
  const shapes = [{ tilt: -.05, speed: 1 }, { tilt: .06, speed: -.8 }, { tilt: -.035, speed: .64 }]
  for (let k = 0; k < count; k++) {
    const rx = count === 1 ? inner : inner + (reach - inner) * k / (count - 1)
    const ry = rx * .56
    const perimeter = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)))
    const shape = shapes[k]!
    const ring = rings[k] ?? { members: [], phase: k * 1.3 } as unknown as Ring
    Object.assign(ring, { rx, ry, tilt: shape.tilt, lift: 0, capacity: Math.max(4, Math.floor(perimeter / 96)), speed: shape.speed * 2 * Math.PI / 160 })
    rings[k] = ring
  }
  for (const extra of rings.splice(count)) for (const member of extra.members) place(member.key)
  orbits.value = rings.map(ring => {
    const points: string[] = []
    for (let s = 0; s <= 96; s++) {
      const [x, y] = orbitPoint(ring, 2 * Math.PI * s / 96)
      points.push(`${x.toFixed(1)},${y.toFixed(1)}`)
    }
    return `M${points.join('L')}Z`
  })
  const dpr = Math.min(1.5, devicePixelRatio || 1)
  if (canvas.value) {
    canvas.value.width = Math.round(stage.width * dpr)
    canvas.value.height = Math.round(stage.height * dpr)
    canvas.value.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  measured = true
  return true
}

function orbitPoint(ring: Ring, theta: number): [number, number] {
  const ex = ring.rx * Math.cos(theta), ey = ring.ry * Math.sin(theta)
  return [stage.cx + ex * Math.cos(ring.tilt) - ey * Math.sin(ring.tilt), stage.cy + ring.lift + ex * Math.sin(ring.tilt) + ey * Math.cos(ring.tilt)]
}

/** Where a newcomer goes: the least full of the open rings, at its most visible place. */
function place(key: string, born = 0, intro = false) {
  if (!rings.length) return
  let chosen = rings[0]!
  for (let k = 0; k < rings.length; k++) {
    const ring = rings[k]!
    const before = rings.slice(0, k)
    const open = !before.length || before.reduce((n, r) => n + r.members.length, 0) >= .7 * before.reduce((n, r) => n + r.capacity, 0)
    if (open && ring.members.length / ring.capacity < chosen.members.length / chosen.capacity - 1e-9) chosen = ring
  }
  const n = chosen.members.length
  const score = (angle: number) => {
    const [x, y] = orbitPoint(chosen, angle)
    const clear = ((x - stage.cx) / (stage.altarW / 2 + 48)) ** 2 + ((y - stage.cy) / (stage.altarH / 2 + 38)) ** 2 > 1
    return clear ? Math.sin(angle) : Math.sin(angle) - 3
  }
  let index = 0, offset = 0, best = -Infinity
  if (!n) {
    for (let a = 0; a < 2 * Math.PI; a += .05) if (score(a) > best) { best = score(a); offset = a - chosen.phase }
  } else {
    for (let j = 0; j <= n; j++) {
      const candidate = 2 * Math.PI * (j - .5) / n
      const value = score(chosen.phase + candidate)
      if (value > best) { best = value; index = j; offset = candidate }
    }
  }
  chosen.members.splice(index, 0, { key, offset, born, intro })
}

let primed = false, signature = ''
function sync(now: number) {
  // Those already there when the room opens appear one after the other; later ones arrive.
  const present = new Set(props.entries.map(entry => entry.login))
  for (const ring of rings) ring.members = ring.members.filter(member => present.has(member.key))
  const known = new Set(rings.flatMap(ring => ring.members.map(member => member.key)))
  let order = 0
  for (const entry of props.entries) {
    if (known.has(entry.login)) continue
    if (primed) place(entry.login, now, false)
    else place(entry.login, now + 120 + order++ * 70, true)
  }
  primed = true
  const next = rings.flatMap(ring => ring.members.map(member => member.key))
  const joined = next.join('\n')
  if (joined !== signature) { signature = joined; keys.value = next }
}

// ---- The verdict, on the main Altar's clock ----
let clock = 0
let verdictAt = 0
const moments = { ritual: 0, ritualTimes: { prelude: .7, burn: 1.6, hold: .22, slam: .12 }, charge: 0, chargeMs: 1240, burst: 0, foil: 0 }
type Plan = { hit: number, launch: number, side: number, rank: number }
const plans = new Map<string, Plan>()
const sink = { x: 0, y: 0 }

function planVerdict(now: number) {
  verdictAt = now
  witnessed.value = true
  plans.clear()
  struck.value = {}
  burning.value = {}
  burners.clear()
  grainCount = 0
  bolts.length = 0
  keys.value.forEach((key, rank) => plans.set(key, { hit: Infinity, launch: Infinity, side: rank % 2 ? 1 : -1, rank }))
  plans.set(HOST, { hit: now + 600, launch: now + 600, side: 1, rank: 0 })
  // The heart of the main Altar: where the dust goes, where the light comes from.
  const area = layer.value?.parentElement, slot = area?.querySelector('.altar-card-slot')
  if (area && slot) {
    const a = area.getBoundingClientRect(), b = slot.getBoundingClientRect()
    sink.x = b.left + b.width / 2 - a.left
    sink.y = b.top + b.height / 2 - a.top
  } else { sink.x = stage.cx; sink.y = stage.cy }
}
watch(() => props.status, (status, previous) => {
  if (status === 'resolved' && (previous === 'closed' || previous === 'open')) planVerdict(clock || 1)
})
const stopSignals = onSeal(signal => {
  if (signal.kind === 'sacrifice') { moments.ritual = clock; moments.ritualTimes = { prelude: signal.prelude, burn: signal.burn, hold: signal.hold, slam: signal.slam } }
  if (signal.kind === 'charge') { moments.charge = clock; moments.chargeMs = signal.ms }
  if (signal.kind === 'burst') moments.burst = clock
  if (signal.kind === 'foil') moments.foil = clock
})
/** The moment of the main Altar, or a fallback when it does not tell (2D seal, empty Altar). */
function moment(name: 'ritual' | 'burst' | 'foil', fallback: number, wait: number) {
  if (moments[name] >= verdictAt - 200) return moments[name]
  return clock - verdictAt > wait ? verdictAt + fallback : Infinity
}

/** Decides, frame by frame, when each satellite is struck. */
function schedule(now: number) {
  const n = Math.max(1, keys.value.length)
  for (const [key, plan] of plans) {
    if (Number.isFinite(plan.hit) || key === HOST) continue
    const outcome = entryOf(key)?.outcome
    const step = (span: number) => plan.rank * Math.min(60, span / n)
    if (outcome === 'destroyed') {
      const start = moment('ritual', 0, 400)
      if (Number.isFinite(start)) { plan.launch = start + moments.ritualTimes.prelude * 1000 + step(350); plan.hit = plan.launch }
    } else if (outcome === 'synthesised') {
      const burst = moment('burst', 1400, 1600)
      if (Number.isFinite(burst)) { plan.launch = burst + step(480); plan.hit = plan.launch }
    } else if (outcome === 'foil') {
      const foil = moment('foil', 300, 500)
      if (Number.isFinite(foil)) { plan.launch = foil + 250 + step(1100); plan.hit = plan.launch + 760 + Math.random() * 220 }
    } else if (outcome === 'transform') { plan.hit = verdictAt + 1250 + step(1400); plan.launch = plan.hit }
    else if (outcome === 'duplicate') { plan.hit = verdictAt + 1050 + step(1400); plan.launch = plan.hit }
    else {
      const at = positions.get(key)
      const distance = at ? Math.hypot(at.x - sink.x, at.y - sink.y) : 300
      plan.hit = verdictAt + 800 + distance * 2.2; plan.launch = plan.hit
    }
  }
  for (const [key, plan] of plans) {
    if (now < plan.hit || struck.value[key]) continue
    const outcome = entryOf(key)?.outcome
    // A burning card is struck when its ash is gone; lightning strikes on the canvas; the others
    // the moment they are reached.
    if (outcome === 'destroyed') { if (!burning.value[key]) startBurn(key, now) }
    else if (outcome !== 'synthesised' || key === HOST) struck.value = { ...struck.value, [key]: true }
  }
}

// ---- Effects: one canvas under the main Altar (z 60), over the satellites ----
// Dust and embers, in typed arrays.
const CAPACITY = 16000
const gx = new Float32Array(CAPACITY), gy = new Float32Array(CAPACITY), gvx = new Float32Array(CAPACITY), gvy = new Float32Array(CAPACITY)
const glife = new Float32Array(CAPACITY), gspan = new Float32Array(CAPACITY), gsize = new Float32Array(CAPACITY)
const gr = new Uint8Array(CAPACITY), gg = new Uint8Array(CAPACITY), gb = new Uint8Array(CAPACITY), ghot = new Uint8Array(CAPACITY)
let grainCount = 0, grainCursor = 0
function emitGrain(x: number, y: number, vx: number, vy: number, span: number, size: number, r: number, g: number, b: number, hot: boolean) {
  const i = grainCursor
  grainCursor = (grainCursor + 1) % CAPACITY
  grainCount = Math.min(CAPACITY, grainCount + 1)
  gx[i] = x; gy[i] = y; gvx[i] = vx; gvy[i] = vy; glife[i] = gspan[i] = span; gsize[i] = size
  gr[i] = r; gg[i] = g; gb[i] = b; ghot[i] = hot ? 1 : 0
}

// A burning card, as the main Altar burns its own (createBurner in utils/altar3d/seal3d.ts).
type Burner = { x: number, y: number, w: number, h: number, start: number, field: Float32Array, colours: Uint8ClampedArray, image: ImageData, surface: HTMLCanvasElement, previous: number, chance: number }
const burners = new Map<string, Burner>()
const BW = 54, BH = 76
function startBurn(key: string, now: number) {
  const element = elements.get(key)?.querySelector<HTMLElement>('.satellite__socket:not(.satellite__twin) .satellite__card')
  const area = layer.value
  burning.value = { ...burning.value, [key]: true }
  if (!element || !area) { struck.value = { ...struck.value, [key]: true }; return }
  const box = element.getBoundingClientRect(), base = area.getBoundingClientRect()
  // The card's colours, read from its own pictures.
  const surface = document.createElement('canvas')
  surface.width = BW; surface.height = BH
  const context = surface.getContext('2d', { willReadFrequently: true })!
  context.fillStyle = '#21160f'
  context.fillRect(0, 0, BW, BH)
  for (const image of Array.from(element.querySelectorAll('img'))) {
    const rect = image.getBoundingClientRect()
    if (!image.complete || !rect.width || !box.width) continue
    try { context.drawImage(image, (rect.left - box.left) / box.width * BW, (rect.top - box.top) / box.height * BH, rect.width / box.width * BW, rect.height / box.height * BH) } catch { /* keeps the background */ }
  }
  context.strokeStyle = tierColour(entryOf(key)?.card)
  context.lineWidth = 2
  context.strokeRect(1, 1, BW - 2, BH - 2)
  let colours: Uint8ClampedArray
  try { colours = context.getImageData(0, 0, BW, BH).data } catch { colours = new Uint8ClampedArray(BW * BH * 4).fill(90) }
  // From the top right corner to the bottom left, broken into chunky flakes.
  const lattice = Array.from({ length: 33 * 33 }, Math.random)
  const value = (x: number, y: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const at = (i: number, j: number) => lattice[(j & 31) * 33 + (i & 31)]!
    return (at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) + (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy
  }
  const aspect = BH / BW
  const field = new Float32Array(BW * BH)
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    const u = (x + .5) / BW, v = (y + .5) / BH
    const flakes = value(u * 9, v * 9 * aspect) * .5 + value(u * 24, v * 24 * aspect) * .3 + value(u * 60, v * 60 * aspect) * .2
    field[y * BW + x] = ((1 - u) * .55 + v * .45) * .82 + flakes * .38
  }
  const destroyed = [...plans.keys()].filter(other => entryOf(other)?.outcome === 'destroyed').length
  burners.set(key, {
    x: box.left - base.left, y: box.top - base.top, w: box.width, h: box.height, start: now, field, colours,
    image: context.createImageData(BW, BH), surface, previous: -Infinity,
    // Enough grains to read as dust, never more than the canvas can carry.
    chance: Math.min(.42, (CAPACITY * .8) / (BW * BH * Math.max(1, destroyed))),
  })
}

// Lightning: a jagged line by midpoint displacement, with a branch or two.
type Bolt = { points: Float32Array, born: number, life: number, width: number }
const bolts: Bolt[] = []
function lightning(ax: number, ay: number, bx: number, by: number, roughness: number, levels: number, born: number, life: number, width: number) {
  let points = [ax, ay, bx, by]
  let spread = Math.hypot(bx - ax, by - ay) * roughness
  for (let level = 0; level < levels; level++) {
    const next: number[] = []
    for (let i = 0; i < points.length - 2; i += 2) {
      const x1 = points[i]!, y1 = points[i + 1]!, x2 = points[i + 2]!, y2 = points[i + 3]!
      const length = Math.hypot(x2 - x1, y2 - y1) || 1
      const offset = (Math.random() - .5) * spread
      next.push(x1, y1, (x1 + x2) / 2 - (y2 - y1) / length * offset, (y1 + y2) / 2 + (x2 - x1) / length * offset)
    }
    next.push(points[points.length - 2]!, points[points.length - 1]!)
    points = next
    spread *= .55
  }
  bolts.push({ points: new Float32Array(points), born, life, width })
  // A branch from somewhere along the bolt, shorter and thinner.
  if (width > .8 && Math.random() < .7) {
    const from = 2 * Math.floor(points.length / 2 * (.3 + Math.random() * .4))
    const x = points[from]!, y = points[from + 1]!, angle = Math.atan2(by - ay, bx - ax) + (Math.random() - .5) * 1.6
    const reach = Math.hypot(bx - ax, by - ay) * (.15 + Math.random() * .2)
    lightning(x, y, x + Math.cos(angle) * reach, y + Math.sin(angle) * reach, roughness * 1.2, Math.max(2, levels - 2), born, life, width * .5)
  }
}

function drawBolt(context: CanvasRenderingContext2D, bolt: Bolt, alpha: number) {
  context.beginPath()
  context.moveTo(bolt.points[0]!, bolt.points[1]!)
  for (let i = 2; i < bolt.points.length; i += 2) context.lineTo(bolt.points[i]!, bolt.points[i + 1]!)
  // A blue glow, then a white core, as the arcs of the main Altar.
  context.strokeStyle = `rgba(61, 139, 255, ${(.28 * alpha).toFixed(3)})`
  context.lineWidth = 7 * bolt.width
  context.stroke()
  context.strokeStyle = `rgba(110, 170, 255, ${(.5 * alpha).toFixed(3)})`
  context.lineWidth = 3 * bolt.width
  context.stroke()
  context.strokeStyle = `rgba(228, 242, 255, ${alpha.toFixed(3)})`
  context.lineWidth = 1.3 * Math.sqrt(bolt.width)
  context.stroke()
}

let staticDebt = 0, drawn = false
function drawEffects(now: number, dt: number) {
  const context = canvas.value?.getContext('2d')
  if (!context) return
  const broken = props.status === 'resolved' ? [...plans.keys()].filter(key => key !== HOST && struck.value[key] && entryOf(key)?.outcome === 'synthesised') : []
  const active = verdictAt && (now - verdictAt < 9000 || broken.length)
  if (!active) {
    if (drawn) { context.clearRect(0, 0, stage.width, stage.height); drawn = false }
    return
  }
  drawn = true
  context.clearRect(0, 0, stage.width, stage.height)
  const seconds = (now - (moments.ritual >= verdictAt - 200 ? moments.ritual : verdictAt)) / 1000
  const times = moments.ritualTimes
  const slamAt = times.prelude + times.burn + times.hold + times.slam

  // -- Burning cards --
  context.globalCompositeOperation = 'source-over'
  for (const [key, burner] of burners) {
    const progress = Math.max(0, Math.min(1, (now - burner.start) / 1050))
    if (progress >= 1) {
      if (!struck.value[key]) struck.value = { ...struck.value, [key]: true }
      continue
    }
    const smooth = progress * progress * (3 - 2 * progress)
    const burn = -.02 + smooth * 1.27
    const data = burner.image.data
    for (let i = 0; i < burner.field.length; i++) {
      const f = burner.field[i]! - burn
      const alive = f > 0
      // Just before it goes, the card greys and loses its colour.
      const fade = alive ? Math.max(0, 1 - f / .07) : 0
      const grey = fade * fade * .78
      data[i * 4] = burner.colours[i * 4]! * (1 - grey) + 58 * grey
      data[i * 4 + 1] = burner.colours[i * 4 + 1]! * (1 - grey) + 52 * grey
      data[i * 4 + 2] = burner.colours[i * 4 + 2]! * (1 - grey) + 50 * grey
      data[i * 4 + 3] = alive ? Math.min(255, f / .006 * 255) : 0
      if (!alive && burner.field[i]! > burner.previous && Math.random() < burner.chance) {
        const u = (i % BW + .5) / BW, v = (Math.floor(i / BW) + .5) / BH
        const x = burner.x + u * burner.w, y = burner.y + v * burner.h
        // Blown away to the right and up, as if by a breath, with a little turbulence.
        emitGrain(x, y, 22 + Math.random() * 46, -(10 + Math.random() * 30), 1.6 + Math.random() * 1.4, .9 + Math.random() * 1.3,
          burner.colours[i * 4]!, burner.colours[i * 4 + 1]!, burner.colours[i * 4 + 2]!, false)
        if (Math.random() < .08) emitGrain(x, y, (Math.random() - .5) * 30, -(30 + Math.random() * 50), .4 + Math.random() * .5, 1.1, 255, 138 + Math.random() * 80, 58, true)
      }
    }
    burner.previous = burn
    burner.surface.getContext('2d')!.putImageData(burner.image, 0, 0)
    context.drawImage(burner.surface, burner.x, burner.y, burner.w, burner.h)
  }

  // -- Dust: a breath, then the pull of the opening stone, then swallowed when it slams --
  const pull = burners.size ? Math.max(0, Math.min(1, (seconds - (times.prelude + .45)) / (times.burn * .55))) : 0
  const swallow = burners.size > 0 && seconds >= slamAt
  for (let i = 0; i < grainCount; i++) {
    if (glife[i]! <= 0) continue
    glife[i]! -= dt
    if (swallow) glife[i] = Math.min(glife[i]!, .06)
    let vx = gvx[i]!, vy = gvy[i]!
    if (pull > 0) {
      const dx = sink.x - gx[i]!, dy = sink.y - gy[i]!, distance = Math.hypot(dx, dy) || 1
      // Everything spirals into the opening crack.
      vx += (dx / distance * 1500 - dy / distance * 380) * pull * dt
      vy += (dy / distance * 1500 + dx / distance * 380) * pull * dt
      if (distance < 22) glife[i] = 0
    }
    const drag = Math.exp(-dt * (.35 + pull * 2.4))
    vx = vx * drag + Math.sin(now / 330 + i) * dt * 12
    vy = vy * drag + Math.cos(now / 430 + i * 1.7) * dt * 12
    gvx[i] = vx; gvy[i] = vy
    gx[i]! += vx * dt; gy[i]! += vy * dt
  }
  for (let pass = 0; pass < 2; pass++) {
    context.globalCompositeOperation = pass ? 'lighter' : 'source-over'
    for (let i = 0; i < grainCount; i++) {
      if (glife[i]! <= 0 || ghot[i] !== pass) continue
      const t = glife[i]! / gspan[i]!
      // Its own colour, turning to grey ash as it drifts.
      const ash = pass ? 0 : Math.min(1, (1 - t) * 1.6)
      context.globalAlpha = Math.min(1, t * 4)
      context.fillStyle = `rgb(${Math.round(gr[i]! * (1 - ash) + 74 * ash)}, ${Math.round(gg[i]! * (1 - ash) + 68 * ash)}, ${Math.round(gb[i]! * (1 - ash) + 64 * ash)})`
      const size = gsize[i]! * (.5 + t * .6) * (pass ? 1.6 : 1)
      context.fillRect(gx[i]! - size / 2, gy[i]! - size / 2, size, size)
    }
  }
  context.globalAlpha = 1

  // -- Synthesis: the lightning of the burst, then the static around the broken Altars --
  context.globalCompositeOperation = 'lighter'
  for (const [key, plan] of plans) {
    if (key === HOST || entryOf(key)?.outcome !== 'synthesised' || !Number.isFinite(plan.launch)) continue
    const at = positions.get(key)
    if (!at) continue
    // Three strikes in a quarter of a second, a new path each time.
    for (const delay of [0, 95, 190]) {
      const strikeAt = plan.launch + delay
      if (now >= strikeAt && now - dt * 1000 < strikeAt) {
        lightning(sink.x + (Math.random() - .5) * 30, sink.y - stage.altarH * .12, at.x, at.y - 6 * at.scale, .32, 6, now, .075, delay ? .8 : 1.25)
        if (!delay) struck.value = { ...struck.value, [key]: true }
      }
    }
  }
  if (broken.length && !document.hidden) {
    staticDebt += dt * Math.min(16, broken.length * .9)
    while (staticDebt >= 1) {
      staticDebt -= 1
      const at = positions.get(broken[Math.floor(Math.random() * broken.length)]!)
      if (!at) continue
      const radius = 32 * at.scale, a = Math.random() * Math.PI * 2, span = (.5 + Math.random() * 1.1) * (Math.random() < .5 ? -1 : 1)
      lightning(at.x + Math.cos(a) * radius, at.y + Math.sin(a) * radius * .9, at.x + Math.cos(a + span) * radius, at.y + Math.sin(a + span) * radius * .9,
        .45, 4, now, .07 + Math.random() * .09, .55)
    }
  }
  for (let i = bolts.length - 1; i >= 0; i--) {
    const bolt = bolts[i]!
    const age = (now - bolt.born) / 1000
    if (age > bolt.life) { bolts.splice(i, 1); continue }
    // Strike, flicker, fade.
    const flicker = Math.random() > .2 ? 1 : .35
    drawBolt(context, bolt, Math.min(1, (bolt.life - age) / (bolt.life * .5)) * flicker)
  }

  // -- Foil: a curved beam of the tier's light from the stone to each small Altar --
  for (const [key, plan] of plans) {
    const entry = entryOf(key)
    if (key === HOST || entry?.outcome !== 'foil' || now < plan.launch || now > plan.hit + 80) continue
    const target = positions.get(key)
    if (!target) continue
    const p = Math.min(1, (now - plan.launch) / (plan.hit - plan.launch))
    const ease = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2
    const source = { x: sink.x, y: sink.y - stage.altarH * .05 }
    const dx = target.x - source.x, dy = target.y - source.y, length = Math.hypot(dx, dy) || 1
    const bend = length * .36 * plan.side
    const control = { x: (source.x + target.x) / 2 - dy / length * bend, y: (source.y + target.y) / 2 + dx / length * bend - length * .22 }
    const point = (t: number) => ({
      x: (1 - t) ** 2 * source.x + 2 * (1 - t) * t * control.x + t * t * target.x,
      y: (1 - t) ** 2 * source.y + 2 * (1 - t) * t * control.y + t * t * target.y,
    })
    const colour = hexToRgb(tierColour(entry.card))
    const head = point(ease), tailStart = point(Math.max(0, ease - .34))
    for (const [width, alpha] of [[10, .12], [4.5, .3], [1.6, .95]] as const) {
      context.beginPath()
      context.moveTo(tailStart.x, tailStart.y)
      for (let s = 1; s <= 22; s++) { const q = point(Math.max(0, ease - .34 * (1 - s / 22))); context.lineTo(q.x, q.y) }
      const tail = context.createLinearGradient(tailStart.x, tailStart.y, head.x, head.y)
      tail.addColorStop(0, `rgba(${colour}, 0)`)
      tail.addColorStop(1, alpha > .9 ? 'rgba(255, 250, 235, .95)' : `rgba(${colour}, ${alpha})`)
      context.strokeStyle = tail
      context.lineWidth = width
      context.stroke()
    }
    const glow = context.createRadialGradient(head.x, head.y, 0, head.x, head.y, 22)
    glow.addColorStop(0, 'rgba(255, 255, 255, .95)')
    glow.addColorStop(.25, `rgba(${colour}, .75)`)
    glow.addColorStop(1, `rgba(${colour}, 0)`)
    context.fillStyle = glow
    context.beginPath(); context.arc(head.x, head.y, 22, 0, Math.PI * 2); context.fill()
  }

  // -- The wave of lose_foil and nothing --
  const waveOutcome = props.entries.find(entry => entry.outcome === 'lose_foil' || entry.outcome === 'nothing')?.outcome
  const wave = (now - verdictAt - 700) / 1700
  if (waveOutcome && wave > 0 && wave < 1) {
    context.globalCompositeOperation = 'source-over'
    const radius = stage.altarW * .5 + wave * Math.max(stage.width, stage.height) * .62
    context.strokeStyle = waveOutcome === 'lose_foil' ? `rgba(180, 170, 160, ${(.45 * (1 - wave)).toFixed(3)})` : `rgba(218, 161, 88, ${(.3 * (1 - wave)).toFixed(3)})`
    context.lineWidth = 2 + 6 * (1 - wave)
    context.beginPath(); context.ellipse(sink.x, sink.y, radius, radius * .56, 0, 0, Math.PI * 2); context.stroke()
  }
  context.globalCompositeOperation = 'source-over'
}

function hexToRgb(colour: string) {
  const value = colour.replace('#', '')
  const full = value.length === 3 ? value.split('').map(c => c + c).join('') : value.slice(0, 6)
  const number = Number.parseInt(full, 16)
  return Number.isNaN(number) ? '255, 214, 150' : `${(number >> 16) & 255}, ${(number >> 8) & 255}, ${number & 255}`
}

// ---- Each frame ----
const elements = new Map<string, HTMLElement>()
function bind(key: string, element: unknown) {
  if (element instanceof HTMLElement) elements.set(key, element)
  else elements.delete(key)
}
const positions = new Map<string, { x: number, y: number, scale: number }>()
let raf = 0, last = 0, hold = 0
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

function tick(frameTime: number) {
  raf = requestAnimationFrame(tick)
  if (!frameDue(frameTime, last)) return
  const pace = (window as { __templeSlow?: number }).__templeSlow ?? 1
  const real = Math.min(.1, (frameTime - (last || frameTime)) / 1000)
  last = frameTime
  clock += real * 1000 * pace
  const now = clock
  const dt = Math.min(.05, real) * pace
  if (!measured && !measure()) return
  sync(now)
  // The orbits slow to a stop under the pointer, while the verdict plays, and when the doors close.
  const verdictPlaying = verdictAt && now - verdictAt < 6000
  const wanted = hovered.value || props.inspect !== undefined || still || verdictPlaying ? 0 : props.status === 'open' ? 1 : .25
  hold += (wanted - hold) * Math.min(1, dt * 3)
  const tip = tipKey.value
  const charging = moments.charge && moments.charge >= verdictAt - 200 && now - moments.charge < moments.chargeMs ? (now - moments.charge) / moments.chargeMs : 0
  for (const ring of rings) {
    ring.phase += ring.speed * dt * hold
    const n = ring.members.length
    const crowd = Math.min(1, ring.capacity / Math.max(1, n))
    ring.members.forEach((member, i) => {
      const target = 2 * Math.PI * i / n
      const delta = Math.atan2(Math.sin(target - member.offset), Math.cos(target - member.offset))
      member.offset += delta * Math.min(1, dt * 2.2)
      const theta = ring.phase + member.offset
      let [x, y] = orbitPoint(ring, theta)
      const depth = Math.sin(theta), near = (depth + 1) / 2
      const age = (now - member.born) / 1000
      const arrive = Math.max(0, Math.min(1, age / (member.intro ? .8 : .9)))
      const eased = 1 - (1 - arrive) ** 3
      // A newcomer comes down from above with a flash; those of the opening simply fade in.
      if (!member.intro) y -= (1 - arrive) ** 2 * 70
      // While the stone charges for a synthesis, the Altars that will break tremble.
      if (charging && entryOf(member.key)?.outcome === 'synthesised') {
        x += Math.sin(now * .09 + i) * 1.6 * charging
        y += Math.cos(now * .11 + i * 2) * 1.2 * charging
      }
      const scale = (.62 + .38 * near) * (.75 + .25 * crowd) * (member.intro ? .82 + .18 * eased : .35 + .65 * arrive)
      positions.set(member.key, { x, y, scale })
      const element = elements.get(member.key)
      if (!element) return
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`
      element.style.opacity = ((.42 + .58 * near) * eased).toFixed(3)
      element.style.zIndex = member.key === tip ? '200' : String(10 + Math.round(near * 40))
      const flash = member.intro ? 0 : Math.max(0, 1 - age / 2.4)
      element.style.setProperty('--flash', flash.toFixed(3))
      element.toggleAttribute('data-far', depth < -.3)
      element.toggleAttribute('data-fresh', flash > 0)
      paintVerdict(member.key, element, now, charging)
    })
  }
  const hostElement = elements.get(HOST)
  if (hostElement) {
    const above = stage.cy - stage.altarH / 2 - 76
    const bob = Math.sin(frameTime / 1400) * 4
    const at = above > 66 ? { x: stage.cx, y: above + bob } : { x: stage.cx - stage.altarW / 2 - 104, y: stage.cy - stage.altarH * .3 + bob }
    hostElement.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -50%)`
    hostElement.style.zIndex = tip === HOST ? '200' : '55'
    hostElement.style.opacity = '1'
    paintVerdict(HOST, hostElement, now, 0)
  }
  if (verdictAt) schedule(now)
  drawEffects(now, dt)
}

/** The parts of the look that move every frame: the strike's flare, the turn, the charge. */
function paintVerdict(key: string, element: HTMLElement, now: number, charging: number) {
  const plan = plans.get(key)
  const since = plan && Number.isFinite(plan.hit) ? (now - plan.hit) / 1000 : -1
  element.style.setProperty('--impact', since >= 0 ? Math.max(0, 1 - since / 1.2).toFixed(3) : '0')
  element.style.setProperty('--charge', charging && entryOf(key)?.outcome === 'synthesised' ? charging.toFixed(3) : '0')
  const outcome = entryOf(key)?.outcome
  element.toggleAttribute('data-turning', outcome === 'transform' && since >= 0 && since < .7)
  element.toggleAttribute('data-turned', outcome === 'transform' && props.status === 'resolved' && (since >= .35 || !witnessed.value))
}

// ---- The small Altar: the real seal, drawn once for the whole page ----
type SealImage = { url: string, socket: { x: number, y: number, w: number, h: number } }
let sealCache: Promise<SealImage | null> | undefined
function drawSeal() {
  const source = layer.value?.parentElement?.querySelector<SVGSVGElement>('svg.vaal-seal__stone')
  const face = source?.querySelector('[id$="-face"]')?.id
  if (!source || !face) return Promise.resolve(null)
  return sealCache ??= (async () => {
    const ns = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('xmlns', ns); svg.setAttribute('viewBox', '0 0 360 450'); svg.setAttribute('width', '228'); svg.setAttribute('height', '285')
    const use = document.createElementNS(ns, 'use')
    use.setAttribute('href', `#${face}`)
    svg.append(source.querySelector('defs')!.cloneNode(true), use)
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }))
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      const bitmap = document.createElement('canvas')
      bitmap.width = 228; bitmap.height = 285
      bitmap.getContext('2d')!.drawImage(image, 0, 0)
      const socket = source.querySelector<SVGGraphicsElement>('.vaal-seal__socket > path')?.getBBox() ?? { x: 108, y: 130, width: 144, height: 200 }
      return { url: bitmap.toDataURL('image/png'), socket: { x: socket.x / 360, y: socket.y / 450, w: socket.width / 360, h: socket.height / 450 } }
    } finally {
      URL.revokeObjectURL(url)
    }
  })()
}

/** Waits for the main Altar to be built (3D) or simply there (2D), then for a quiet moment. */
function settled() {
  return new Promise<void>(resolve => {
    const area = layer.value?.parentElement
    const idle = () => {
      const request = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 60))
      request(() => resolve(), { timeout: 600 })
    }
    if (!area?.querySelector('.vaal-seal-3d') || sealIsReady()) return idle()
    const stop = onSeal(signal => { if (signal.kind === 'ready') { stop(); idle() } })
    setTimeout(() => { stop(); idle() }, 8000)
  })
}

let observer: ResizeObserver | undefined
// The setup waits for the Altar (up to 20 seconds): a page left meanwhile must not start the loop.
let alive = true
onMounted(async () => {
  for (let tries = 0; tries < 100 && alive && !layer.value?.parentElement?.querySelector('svg.vaal-seal__stone'); tries++) await new Promise(r => setTimeout(r, 120))
  if (!alive) return
  await settled()
  const built = await drawSeal().catch(() => null)
  if (!built || !alive) return
  seal.value = built
  observer = new ResizeObserver(() => { measured = false })
  if (layer.value?.parentElement) observer.observe(layer.value.parentElement)
  raf = requestAnimationFrame(tick)
})
onBeforeUnmount(() => { alive = false; cancelAnimationFrame(raf); observer?.disconnect(); stopSignals() })

const tipKey = computed(() => hovered.value ?? (props.inspect !== undefined ? props.entries[props.inspect]?.login : undefined))
watch(() => props.reveal, index => { opened.value = index === undefined ? null : props.entries[index] ?? null }, { immediate: true })
</script>

<template>
  <div ref="layer" class="satellites" :class="`satellites--${status}`" :style="{ '--card-scale': cardScale }">
    <svg class="satellites__orbits" :class="{ 'satellites__orbits--shown': seal }" :width="stage.width" :height="stage.height" aria-hidden="true">
      <path v-for="(orbit, index) in orbits" :key="index" :d="orbit" />
    </svg>
    <canvas ref="canvas" class="satellites__effects" :style="{ width: `${stage.width}px`, height: `${stage.height}px` }" aria-hidden="true" />
    <template v-if="seal">
      <button v-for="key in [...keys, ...(hostEntry ? [HOST] : [])]" :key="key" :ref="element => bind(key, element)" type="button" class="satellite"
        :class="{ 'satellite--tip': tipKey === key, 'satellite--host': key === HOST, 'satellite--burning': burning[key] }"
        :data-fate="fate(key)" :style="{ '--tier': tierColour(entryOf(key)?.card) }"
        :aria-label="key === HOST ? t('temple.satellites.hostAltarLabel', { login: hostEntry?.login ?? '' }) : `@${key}`"
        @mouseenter="hovered = key" @mouseleave="hovered = null" @focus="hovered = key" @blur="hovered = null"
        @click="opened = entryOf(key)?.card ? entryOf(key)! : null">
        <span class="satellite__altar">
          <!-- A synthesis breaks the stone into floating shards in a blue haze. -->
          <template v-if="fate(key) === 'synthesised'">
            <span class="satellite__haze" />
            <img v-for="(shard, index) in SHARDS" :key="index" class="satellite__shard" :src="seal.url" alt=""
              :style="{ clipPath: shard.clip, '--dx': `${shard.dx}px`, '--dy': `${shard.dy}px`, '--spin': `${shard.spin}deg`, '--phase': `${index * .37}s` }">
          </template>
          <img v-else class="satellite__stone" :src="seal.url" alt="">
          <!-- A duplicate: the second card rises behind the first. -->
          <span v-if="fate(key) === 'duplicate'" class="satellite__socket satellite__twin" :style="socketStyle">
            <span class="satellite__card"><GameCard v-if="shownCard(key)" :card="shownCard(key)!" owned preview-only /></span>
          </span>
          <span class="satellite__socket" :style="socketStyle">
            <span class="satellite__card"><GameCard v-if="shownCard(key)" :card="shownCard(key)!" owned preview-only /></span>
            <span v-if="entryOf(key)?.outcome === 'transform' && entryOf(key)?.result && status === 'resolved'" class="satellite__card satellite__card--result">
              <GameCard :card="{ ...entryOf(key)!.result!, foil: entryOf(key)!.foil }" owned preview-only />
            </span>
            <span v-if="key === HOST && !hostEntry?.card" class="satellite__ember" />
          </span>
          <span v-if="status === 'closed' && key !== HOST" class="satellite__seal">◆</span>
        </span>
        <span class="satellite__login">@{{ key === HOST ? hostEntry?.login : key }}</span>
        <span v-if="key === HOST" class="satellite__role">{{ t('temple.satellites.streamer') }}</span>
        <span v-if="tipKey === key" class="satellite__tip" role="tooltip">
          <template v-if="key === HOST">
            <span class="satellite__tier">{{ t('temple.satellites.hostAltar') }}</span>
            <template v-if="hostEntry?.card"><strong>{{ hostEntry.card.name }}</strong><span>{{ t('temple.satellites.clickToSee', { finish: finish(hostEntry) }) }}</span></template>
            <template v-else><strong>{{ t('temple.satellites.secret') }}</strong><span>{{ t('temple.satellites.secretHint') }}</span></template>
          </template>
          <template v-else-if="entryOf(key)?.card">
            <span class="satellite__tier" :style="{ color: tierColour(entryOf(key)?.card) }">{{ entryOf(key)!.card!.tier }}</span>
            <strong>{{ entryOf(key)!.card!.name }}</strong>
            <span>{{ t('temple.satellites.clickToSee', { finish: finish(entryOf(key)!) }) }}</span>
          </template>
        </span>
      </button>
    </template>
    <Teleport to="body">
      <div v-if="opened?.card" class="satellite-reveal" @click="opened = null">
        <figure>
          <div class="satellite-reveal__card"><GameCard :card="{ ...(opened.outcome === 'transform' && opened.result ? opened.result : opened.card), foil: opened.foil }" owned /></div>
          <figcaption><strong>@{{ opened.login }}</strong><span>{{ opened.card.name }} · {{ finish(opened) }} · {{ opened.card.tier }}</span></figcaption>
        </figure>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.satellites { position: absolute; inset: 0; pointer-events: none; }
.satellites__orbits { position: absolute; left: 0; top: 0; z-index: 5; overflow: visible; opacity: 0; transition: opacity 1.2s ease; }
.satellites__orbits--shown { opacity: 1; }
.satellites__orbits path { fill: none; stroke: rgba(218, 161, 88, .18); stroke-width: 1; stroke-dasharray: 2 7; }
.satellites--closed .satellites__orbits path { stroke: rgba(230, 110, 60, .28); }
/* Under the main Altar (z 60), over the satellites: light leaves the stone, dust vanishes into it. */
.satellites__effects { position: absolute; left: 0; top: 0; z-index: 58; pointer-events: none; }

.satellite {
  position: absolute; left: 0; top: 0; display: grid; justify-items: center; gap: 2px; padding: 0; border: 0; background: none;
  pointer-events: auto; cursor: pointer; transform-origin: 50% 50%; will-change: transform, opacity;
  --impact: 0; --flash: 0; --charge: 0;
  /* Hidden until the first frame has placed it. */
  opacity: 0;
}
.satellite__altar { position: relative; display: block; width: 76px; height: 95px; filter: drop-shadow(0 6px 10px rgba(0, 0, 0, .7)); }
.satellite__stone, .satellite__shard { position: absolute; inset: 0; width: 100%; height: 100%; }
.satellite__socket { position: absolute; overflow: visible; }
/* The real card, brought down to the socket; it never takes the pointer. */
.satellite__card {
  position: absolute; left: 50%; top: 50%; width: 150px; height: 210px; --card-width: 150px; --card-height: 210px;
  transform: translate(-50%, -50%) scale(var(--card-scale)); transform-origin: 50% 50%; pointer-events: none; transition: opacity .25s ease;
}
.satellite__card--result { opacity: 0; }
.satellite__login {
  max-width: 130px; overflow: hidden; color: #d9c8aa; font: 600 .74rem/1.1 "Crimson Text", Georgia, serif; text-overflow: ellipsis; white-space: nowrap;
  text-shadow: 0 1px 3px #000, 0 0 6px #000;
}
.satellite[data-far] .satellite__login { opacity: 0; transition: opacity .3s ease; }
.satellite[data-far]:hover .satellite__login, .satellite[data-far].satellite--tip .satellite__login { opacity: 1; }
.satellite[data-far] .satellite__altar { filter: brightness(.7) drop-shadow(0 4px 6px rgba(0, 0, 0, .7)); }
.satellite:hover .satellite__altar, .satellite--tip .satellite__altar { filter: brightness(1.2) drop-shadow(0 0 10px rgba(255, 170, 90, .6)); }

/* A newcomer: a flash, then a ring of light spreading as it settles. */
.satellite[data-fresh] .satellite__altar::before {
  content: ""; position: absolute; inset: -30px; z-index: -1; border-radius: 50%; opacity: var(--flash);
  background: radial-gradient(circle, rgba(255, 214, 150, .95), rgba(255, 130, 60, .45) 38%, transparent 70%);
}
.satellite[data-fresh] .satellite__altar::after {
  content: ""; position: absolute; left: 50%; top: 50%; width: 66px; height: 66px; border: 2px solid rgba(255, 190, 120, .9); border-radius: 50%;
  transform: translate(-50%, -50%) scale(calc(1 + (1 - var(--flash)) * 2.6)); opacity: var(--flash);
}

/* ---- The verdict ---- */
/* The strike: the light of the outcome bursts on the small Altar, then fades. */
.satellite:not([data-fate=""]) .satellite__altar::before {
  content: ""; position: absolute; inset: -40px; z-index: -1; border-radius: 50%; opacity: var(--impact);
  background: radial-gradient(circle, rgba(255, 255, 255, .9), color-mix(in srgb, var(--strike, var(--tier)) 70%, transparent) 30%, transparent 70%);
}
/* Foil: it keeps the glow of its tier. */
.satellite[data-fate="foil"] .satellite__altar {
  filter: drop-shadow(0 0 calc(10px + var(--impact) * 18px) color-mix(in srgb, var(--tier) 80%, transparent)) drop-shadow(0 6px 10px rgba(0, 0, 0, .7));
}
/* Synthesis: the stone charges (trembling, a blue light leaking), then breaks into floating shards. */
.satellite__stone { filter: drop-shadow(0 0 calc(var(--charge) * 12px) rgba(90, 170, 255, calc(var(--charge) * .9))); }
.satellite[data-fate="synthesised"] { --strike: #9fd8ff; }
.satellite__haze {
  position: absolute; inset: -18px; border-radius: 50%; pointer-events: none;
  background: radial-gradient(circle, rgba(120, 200, 255, .55), rgba(60, 120, 220, .22) 45%, transparent 72%);
  animation: satellite-haze 3.2s ease-in-out infinite;
}
@keyframes satellite-haze { 50% { opacity: .65; transform: scale(1.08); } }
.satellite__shard {
  transform: translate(var(--dx), var(--dy)) rotate(var(--spin));
  animation: satellite-float 2.6s ease-in-out var(--phase) infinite alternate;
  filter: drop-shadow(0 0 4px rgba(110, 180, 255, .6));
}
@keyframes satellite-float {
  from { transform: translate(var(--dx), var(--dy)) rotate(var(--spin)); }
  to { transform: translate(calc(var(--dx) * 1.35), calc(var(--dy) * 1.35 - 3px)) rotate(calc(var(--spin) * 1.4)); }
}
.satellite[data-fate="synthesised"] .satellite__socket { animation: satellite-lift 3s ease-in-out infinite; }
@keyframes satellite-lift { 50% { transform: translateY(-4px); } }
.satellite[data-fate="lose_foil"] { --strike: #b4aaa0; }
/* Destroyed: an ember-red strike; the card burns on the canvas, the socket stays empty. */
.satellite[data-fate="destroyed"], .satellite--burning { --strike: #d2553c; }
.satellite--burning .satellite__card, .satellite[data-fate="destroyed"] .satellite__card { opacity: 0; transition: none; }
.satellite[data-fate="destroyed"] .satellite__stone { filter: brightness(.72); transition: filter 1.4s ease; }
/* Transformed: the card turns over and shows its new face. */
.satellite[data-turning] .satellite__socket:not(.satellite__twin) { animation: satellite-turn .7s ease-in-out; }
@keyframes satellite-turn { 0% { transform: scaleX(1); } 50% { transform: scaleX(0); filter: brightness(2.2); } 100% { transform: scaleX(1); } }
.satellite[data-turned] .satellite__card--result { opacity: 1; }
.satellite[data-turned] .satellite__card:not(.satellite__card--result) { opacity: 0; }
/* Duplicated: a second card rises behind the first. */
.satellite__twin { animation: satellite-twin .8s cubic-bezier(.3, 1.6, .5, 1) both; }
@keyframes satellite-twin { from { opacity: 0; transform: none; } to { opacity: 1; transform: translate(12px, -9px) rotate(10deg); } }

/* The streamer's Altar: larger, haloed, still. */
.satellite--host .satellite__altar { width: 96px; height: 120px; filter: drop-shadow(0 0 14px rgba(255, 160, 80, .45)) drop-shadow(0 8px 12px rgba(0, 0, 0, .8)); }
.satellite--host .satellite__card { transform: translate(-50%, -50%) scale(calc(var(--card-scale) * 1.263)); }
.satellite--host .satellite__login { color: #f0cf9a; font-size: .86rem; }
.satellite__role { color: #daa158; font: 700 .58rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
.satellite__ember {
  position: absolute; inset: 0; background: radial-gradient(circle at 50% 55%, rgba(255, 120, 50, .55), rgba(60, 20, 10, .2) 45%, transparent 70%);
  animation: satellite-ember 2.6s ease-in-out infinite;
}
@keyframes satellite-ember { 50% { opacity: .45; } }

.satellite__seal {
  position: absolute; left: 50%; bottom: 5px; display: grid; place-items: center; width: 15px; height: 15px; transform: translateX(-50%);
  color: #ff9a5a; background: #241510; border: 1px solid #9a5a35; border-radius: 50%; font-size: .52rem; box-shadow: 0 0 8px rgba(255, 120, 60, .6);
}
.satellites--closed .satellite__card { filter: saturate(.5) brightness(.65); }
.satellite__tip {
  position: absolute; bottom: calc(100% + 8px); left: 50%; display: grid; gap: 1px; justify-items: center; min-width: 170px; padding: 8px 12px;
  transform: translateX(-50%); white-space: nowrap; text-align: center;
  background: linear-gradient(180deg, #1f1712, #130e0b); border: 1px solid #6b4c2e; border-radius: 5px; box-shadow: 0 12px 30px rgba(0, 0, 0, .75);
  font: .85rem/1.3 "Crimson Text", Georgia, serif; color: #a2937c;
}
.satellite__tip strong { color: #ede0c4; font: 700 .86rem/1.3 "Cinzel", Georgia, serif; letter-spacing: .03em; }
.satellite__tier { color: #daa158; font: 700 .66rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .14em; }
.satellite-reveal { position: fixed; inset: 0; z-index: 400; display: grid; place-items: center; background: rgba(5, 3, 3, .78); backdrop-filter: blur(3px); cursor: zoom-out; }
.satellite-reveal figure { display: grid; gap: 14px; justify-items: center; margin: 0; }
.satellite-reveal__card { --card-width: 300px; --card-height: 420px; width: 300px; }
.satellite-reveal figcaption { display: grid; gap: 2px; text-align: center; font-family: "Crimson Text", Georgia, serif; }
.satellite-reveal strong { color: #f0cf9a; font-size: 1.3rem; }
.satellite-reveal span { color: #a2937c; font-style: italic; }
</style>
