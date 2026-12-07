<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import { TIER_CONFIG, type Card } from '~/types/card'
import type { AssemblyEntry } from '~/components/temple/TempleAssembly.vue'

// The participants of the Temple as small Altars orbiting the main one, like satellites.
//
// Each ring is a circular orbit seen from above (an ellipse), all in the same perspective, each
// tilted a little the other way from the next, like an armillary sphere around the main Altar.
// They stay in the background: on the far (upper) half of its orbit a satellite is smaller and
// dimmer, on the near (lower) half larger and brighter, and the main Altar is always in front.
// A newcomer goes to the ring that is the least full (an outer ring opens once the inner ones are
// well filled), at the most forward place of that ring that the main Altar does not hide; the
// others glide aside so that every ring stays evenly spaced. Hovering a satellite holds the orbits
// still and tells its card; clicking shows the card.
//
// For a player the main Altar is their own: the streamer's Altar then hovers above it, larger,
// still, its socket empty until the sacrifice reveals his card.
//
// The verdict reaches every satellite, in step with the main Altar:
// - foil, synthesised: a curved ray of light leaves the stone and blesses each Altar, which then
//   shines in the colour of its card's tier (cyan for a synthesis);
// - lose_foil, nothing: a wave spreads from the stone; the shine goes out, or nothing moves;
// - transform: each small Altar turns its card over and shows the new one;
// - duplicate: a second card rises behind each card;
// - destroyed: each card crumbles, and its dust is drawn into the main Altar, where the
//   streamer's card is turning to ash, and vanishes into the stone.
// Performance: positions are written straight to the elements every frame (no rendering by
// Vue), the orbits are traced only on resize, and the rays and the dust share one canvas that
// only draws during the verdict.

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

type Member = { key: string, offset: number, born: number }
type Ring = { rx: number, ry: number, tilt: number, lift: number, capacity: number, speed: number, phase: number, members: Member[] }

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
const finish = (entry: AssemblyEntry) => entry.foil ? 'Foil' : 'Standard'
const art = (card?: Card) => card?.gameData?.img || ''
const tierColour = (card?: Card) => card ? TIER_CONFIG[card.tier].glowColor : '#daa158'
const socketStyle = computed(() => seal.value ? {
  left: `${seal.value.socket.x * 100}%`, top: `${seal.value.socket.y * 100}%`, width: `${seal.value.socket.w * 100}%`, height: `${seal.value.socket.h * 100}%`,
} : {})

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
  const reachX = Math.min(stage.cx, stage.width - stage.cx) - 50
  const reachY = (Math.min(stage.cy, stage.height - stage.cy) - 46) / .56
  const reach = Math.min(reachX, reachY)
  const inner = Math.min(reach, stage.altarW * .5 + 135)
  const count = reach - inner > 160 ? 3 : reach - inner > 70 ? 2 : 1
  const shapes = [{ tilt: -.05, speed: 1 }, { tilt: .06, speed: -.8 }, { tilt: -.035, speed: .64 }]
  for (let k = 0; k < count; k++) {
    const rx = count === 1 ? inner : inner + (reach - inner) * k / (count - 1)
    const ry = rx * .56
    const perimeter = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)))
    const shape = shapes[k]!
    const ring = rings[k] ?? { members: [], phase: k * 1.3 } as unknown as Ring
    Object.assign(ring, { rx, ry, tilt: shape.tilt, lift: 0, capacity: Math.max(4, Math.floor(perimeter / 86)), speed: shape.speed * 2 * Math.PI / 160 })
    rings[k] = ring
  }
  // A ring that no longer fits hands its members to the others.
  for (const extra of rings.splice(count)) for (const member of extra.members) place(member.key)
  // The orbits themselves, faint, traced once.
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

/** A point of an orbit, on the page. */
function orbitPoint(ring: Ring, theta: number): [number, number] {
  const ex = ring.rx * Math.cos(theta), ey = ring.ry * Math.sin(theta)
  return [stage.cx + ex * Math.cos(ring.tilt) - ey * Math.sin(ring.tilt), stage.cy + ring.lift + ex * Math.sin(ring.tilt) + ey * Math.cos(ring.tilt)]
}

/** Where a newcomer goes: the least full of the open rings, nearest the viewer. */
function place(key: string, born = 0) {
  if (!rings.length) return
  let chosen = rings[0]!
  for (let k = 0; k < rings.length; k++) {
    const ring = rings[k]!
    const before = rings.slice(0, k)
    const open = !before.length || before.reduce((n, r) => n + r.members.length, 0) >= .7 * before.reduce((n, r) => n + r.capacity, 0)
    if (open && ring.members.length / ring.capacity < chosen.members.length / chosen.capacity - 1e-9) chosen = ring
  }
  // The slot that is the most in front while still clear of the main Altar's silhouette: the
  // newcomer arrives where everyone sees it.
  const n = chosen.members.length
  const score = (angle: number) => {
    const [x, y] = orbitPoint(chosen, angle)
    const clear = ((x - stage.cx) / (stage.altarW / 2 + 44)) ** 2 + ((y - stage.cy) / (stage.altarH / 2 + 34)) ** 2 > 1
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
  chosen.members.splice(index, 0, { key, offset, born })
}

let primed = false, signature = ''
function sync(now: number) {
  // Those already there when the page opens are simply there; only newcomers arrive.
  const born = primed ? now : 0
  primed = true
  const present = new Set(props.entries.map(entry => entry.login))
  for (const ring of rings) ring.members = ring.members.filter(member => present.has(member.key))
  const known = new Set(rings.flatMap(ring => ring.members.map(member => member.key)))
  for (const entry of props.entries) if (!known.has(entry.login)) place(entry.login, born)
  // Vue only renders again when someone arrives or leaves.
  const next = rings.flatMap(ring => ring.members.map(member => member.key))
  const joined = next.join('\n')
  if (joined !== signature) { signature = joined; keys.value = next }
}

// ---- The verdict: when each satellite is struck, and what it then becomes ----
type Strike = { launch: number, hit: number, side: number }
const strikes = new Map<string, Strike>()
let verdictAt = 0
type Grain = { x0: number, y0: number, cx: number, cy: number, tx: number, ty: number, born: number, travel: number, size: number, colour: string, hot: boolean }
let grains: Grain[] = []
const dusted = new Set<string>()
const sootColours = ['#1a1416', '#2c2328', '#433639', '#5e4a4c', '#8a6a66']
const emberColours = ['#8a2e2a', '#b7493c', '#ec6a50', '#ffb070']

function planVerdict(now: number) {
  verdictAt = now
  strikes.clear()
  dusted.clear()
  grains = []
  const order = keys.value.slice()
  const n = Math.max(1, order.length)
  // Around the circle, from the front, so the effect sweeps the room.
  order.forEach((key, rank) => {
    const outcome = byKey.value.get(key)?.outcome
    const step = (span: number) => rank * Math.min(70, span / n)
    let launch = now, hit = now
    if (outcome === 'foil' || outcome === 'synthesised') { launch = now + 750 + step(1300); hit = launch + 820 + Math.random() * 260 }
    // In step with the 3D ritual: the stone opens at .7 s, draws the card in until 2.3 s and slams
    // shut at 2.5 s. The cards crumble at once and their dust reaches the stone before it closes.
    else if (outcome === 'destroyed') { hit = now + 250 + step(450); launch = hit }
    else if (outcome === 'transform') { hit = now + 1250 + step(1500); launch = hit }
    else if (outcome === 'duplicate') { hit = now + 1050 + step(1500); launch = hit }
    else { hit = now + 900 + step(900); launch = hit }
    strikes.set(key, { launch, hit, side: rank % 2 ? 1 : -1 })
  })
  strikes.set(HOST, { launch: now + 500, hit: now + 500, side: 1 })
}

watch(() => props.status, (status, previous) => {
  if (status === 'resolved' && (previous === 'closed' || previous === 'open')) planVerdict(clock || 1)
})

// ---- Each frame ----
const elements = new Map<string, HTMLElement>()
function bind(key: string, element: unknown) {
  if (element instanceof HTMLElement) elements.set(key, element)
  else elements.delete(key)
}
let raf = 0, last = 0, hold = 0, drawn = false
// The component's own clock, in milliseconds: tests may slow it down (window.__templeSlow).
let clock = 0
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const resolved = () => props.status === 'resolved'

function tick(frameTime: number) {
  raf = requestAnimationFrame(tick)
  const pace = (window as { __templeSlow?: number }).__templeSlow ?? 1
  const real = Math.min(.1, (frameTime - (last || frameTime)) / 1000)
  last = frameTime
  clock += real * 1000 * pace
  const now = clock
  const dt = Math.min(.05, real) * pace
  if (!measured && !measure()) return
  sync(now)
  // The orbits slow to a stop under the pointer, and when the doors are closed.
  const wanted = hovered.value || props.inspect !== undefined || still ? 0 : props.status === 'open' ? 1 : .25
  hold += (wanted - hold) * Math.min(1, dt * 3)
  const tip = tipKey.value
  const positions = new Map<string, { x: number, y: number, scale: number }>()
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
      // A newcomer comes down from above with a flash.
      const age = member.born ? (now - member.born) / 1000 : 9
      const arrive = Math.min(1, age / .9)
      y -= (1 - arrive) ** 2 * 70
      const scale = (.62 + .38 * near) * (.75 + .25 * crowd) * (.35 + .65 * arrive)
      positions.set(member.key, { x, y, scale })
      const element = elements.get(member.key)
      if (!element) return
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`
      element.style.opacity = ((.42 + .58 * near) * arrive).toFixed(3)
      // All behind the main Altar (z 60): the near ones over the far ones.
      element.style.zIndex = member.key === tip ? '200' : String(10 + Math.round(near * 40))
      element.style.setProperty('--flash', Math.max(0, 1 - age / 2.4).toFixed(3))
      // States written as attributes: Vue rewrites the class list whenever it renders.
      element.toggleAttribute('data-far', depth < -.3)
      element.toggleAttribute('data-fresh', age < 2.4)
      paintVerdict(member.key, element, now)
    })
  }
  // The streamer's Altar: above the main one if there is room, else beside its shoulder.
  const hostElement = elements.get(HOST)
  if (hostElement) {
    const above = stage.cy - stage.altarH / 2 - 64
    const bob = Math.sin(frameTime / 1400) * 4
    const at = above > 56 ? { x: stage.cx, y: above + bob } : { x: stage.cx - stage.altarW / 2 - 96, y: stage.cy - stage.altarH * .3 + bob }
    hostElement.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -50%)`
    hostElement.style.zIndex = tip === HOST ? '200' : '55'
    hostElement.style.opacity = '1'
    paintVerdict(HOST, hostElement, now)
  }
  drawEffects(now, positions)
}

/** The look of a satellite at this moment of the verdict: before its strike, struck, after. */
function paintVerdict(key: string, element: HTMLElement, now: number) {
  const entry = key === HOST ? hostEntry.value : byKey.value.get(key)
  const outcome = resolved() ? entry?.outcome : undefined
  const strike = strikes.get(key)
  const after = Boolean(outcome) && (!strike || now >= strike.hit)
  const since = strike ? (now - strike.hit) / 1000 : 9
  element.dataset.outcome = after ? outcome! : ''
  element.style.setProperty('--impact', after ? Math.max(0, 1 - since / 1.1).toFixed(3) : '0')
  // A transformation turns the card over: the new face shows from the middle of the turn.
  element.toggleAttribute('data-turning', outcome === 'transform' && since >= 0 && since < .7)
  element.toggleAttribute('data-turned', outcome === 'transform' && since >= .35)
}

/** Rays and dust, on one canvas below the main Altar: what reaches it vanishes into the stone. */
function drawEffects(now: number, positions: Map<string, { x: number, y: number, scale: number }>) {
  const context = canvas.value?.getContext('2d')
  if (!context) return
  const active = verdictAt && now - verdictAt < 6500
  if (!active) {
    if (drawn) { context.clearRect(0, 0, stage.width, stage.height); drawn = false }
    return
  }
  drawn = true
  context.clearRect(0, 0, stage.width, stage.height)
  context.globalCompositeOperation = 'lighter'
  const source = { x: stage.cx, y: stage.cy - stage.altarH * .04 }
  for (const [key, strike] of strikes) {
    const entry = byKey.value.get(key)
    const outcome = entry?.outcome
    const target = positions.get(key)
    if (!target || !outcome) continue
    if (outcome === 'foil' || outcome === 'synthesised') {
      // A blessing: a curved ray from the stone to the small Altar, a bright head and a long tail.
      if (now < strike.launch || now > strike.hit + 120) continue
      const p = Math.min(1, (now - strike.launch) / (strike.hit - strike.launch))
      const ease = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2
      const mx = (source.x + target.x) / 2, my = (source.y + target.y) / 2
      const dx = target.x - source.x, dy = target.y - source.y, length = Math.hypot(dx, dy) || 1
      const bend = length * .38 * strike.side
      const control = { x: mx - dy / length * bend, y: my + dx / length * bend - length * .25 }
      const point = (t: number) => ({
        x: (1 - t) ** 2 * source.x + 2 * (1 - t) * t * control.x + t * t * target.x,
        y: (1 - t) ** 2 * source.y + 2 * (1 - t) * t * control.y + t * t * target.y,
      })
      const colour = outcome === 'synthesised' ? '120, 225, 240' : hexToRgb(tierColour(entry.result ?? entry.card))
      const tail = 14
      for (let s = 0; s < tail; s++) {
        const a = Math.max(0, ease - .26 * (s + 1) / tail), b = Math.max(0, ease - .26 * s / tail)
        const from = point(a), to = point(b)
        context.strokeStyle = `rgba(${colour}, ${(.75 * (1 - s / tail)).toFixed(3)})`
        context.lineWidth = 3.2 * (1 - s / tail) + .4
        context.beginPath(); context.moveTo(from.x, from.y); context.lineTo(to.x, to.y); context.stroke()
      }
      const head = point(ease)
      const glow = context.createRadialGradient(head.x, head.y, 0, head.x, head.y, 16)
      glow.addColorStop(0, 'rgba(255, 255, 255, .95)')
      glow.addColorStop(.25, `rgba(${colour}, .8)`)
      glow.addColorStop(1, `rgba(${colour}, 0)`)
      context.fillStyle = glow
      context.beginPath(); context.arc(head.x, head.y, 16, 0, Math.PI * 2); context.fill()
    } else if (outcome === 'destroyed' && now >= strike.hit && !dusted.has(key)) {
      // The card crumbles: its grains are drawn to the main Altar along a slow curve.
      dusted.add(key)
      spawnDust(target, now)
    }
  }
  // The waves of lose_foil and nothing: one ring in the orbits' perspective, from the stone out.
  const wave = (now - verdictAt - 700) / 1600
  const waveOutcome = props.entries.find(entry => entry.outcome === 'lose_foil' || entry.outcome === 'nothing')?.outcome
  if (waveOutcome && wave > 0 && wave < 1) {
    context.globalCompositeOperation = 'source-over'
    const radius = stage.altarW * .5 + wave * Math.max(stage.width, stage.height) * .62
    context.strokeStyle = waveOutcome === 'lose_foil' ? `rgba(180, 170, 160, ${(.45 * (1 - wave)).toFixed(3)})` : `rgba(218, 161, 88, ${(.3 * (1 - wave)).toFixed(3)})`
    context.lineWidth = 2 + 6 * (1 - wave)
    context.beginPath(); context.ellipse(stage.cx, stage.cy, radius, radius * .56, 0, 0, Math.PI * 2); context.stroke()
  }
  // The dust: a short burst outward, then the pull of the stone, faster and faster.
  context.globalCompositeOperation = 'source-over'
  for (const grain of grains) {
    const age = (now - grain.born) / 1000
    if (age < 0) continue
    const t = Math.min(1, Math.max(0, (age - .18) / grain.travel))
    if (t >= 1) continue
    const pull = t * t * t
    const burst = Math.min(1, age / .18)
    const x0 = grain.x0 + (grain.cx - grain.x0) * .25 * burst, y0 = grain.y0 + (grain.cy - grain.y0) * .25 * burst
    const x = (1 - pull) ** 2 * x0 + 2 * (1 - pull) * pull * grain.cx + pull * pull * grain.tx
    const y = (1 - pull) ** 2 * y0 + 2 * (1 - pull) * pull * grain.cy + pull * pull * grain.ty
    context.globalAlpha = Math.min(1, age * 8) * (t > .85 ? (1 - t) / .15 : 1)
    context.fillStyle = grain.colour
    context.fillRect(x, y, grain.size, grain.size)
    // Embers glow as they fly.
    if (grain.hot) {
      context.globalAlpha *= .35
      context.fillRect(x - grain.size, y - grain.size, grain.size * 3, grain.size * 3)
    }
  }
  context.globalAlpha = 1
}

function spawnDust(at: { x: number, y: number, scale: number }, born: number) {
  const count = 64
  for (let i = 0; i < count; i++) {
    const x0 = at.x + (Math.random() - .5) * 30 * at.scale, y0 = at.y + (Math.random() - .65) * 38 * at.scale
    const tx = stage.cx + (Math.random() - .5) * stage.altarW * .3, ty = stage.cy + (Math.random() - .5) * stage.altarH * .25
    const mx = (x0 + tx) / 2, my = (y0 + ty) / 2
    const hot = Math.random() < .3
    grains.push({
      x0, y0, tx, ty, born: born + Math.random() * 180,
      // The curve swirls a little around the Altar before it is swallowed.
      cx: mx + (Math.random() - .5) * 160, cy: my - 40 - Math.random() * 120,
      travel: .95 + Math.random() * .4, size: 1.2 + Math.random() * (hot ? 1.8 : 2.6), hot,
      colour: hot ? emberColours[Math.floor(Math.random() * emberColours.length)]! : sootColours[Math.floor(Math.random() * sootColours.length)]!,
    })
  }
}

function hexToRgb(colour: string) {
  const value = colour.replace('#', '')
  const full = value.length === 3 ? value.split('').map(c => c + c).join('') : value.slice(0, 6)
  const number = Number.parseInt(full, 16)
  return Number.isNaN(number) ? '255, 214, 150' : `${(number >> 16) & 255}, ${(number >> 8) & 255}, ${number & 255}`
}

// ---- The small Altar: the real seal, drawn once ----
async function drawSeal() {
  const source = layer.value?.parentElement?.querySelector<SVGSVGElement>('svg.vaal-seal__stone')
  const face = source?.querySelector('[id$="-face"]')?.id
  if (!source || !face) return false
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('xmlns', ns); svg.setAttribute('viewBox', '0 0 360 450'); svg.setAttribute('width', '216'); svg.setAttribute('height', '270')
  const use = document.createElementNS(ns, 'use')
  use.setAttribute('href', `#${face}`)
  svg.append(source.querySelector('defs')!.cloneNode(true), use)
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }))
  const image = new Image()
  image.src = url
  await image.decode()
  const surface = document.createElement('canvas')
  surface.width = 216; surface.height = 270
  surface.getContext('2d')!.drawImage(image, 0, 0)
  URL.revokeObjectURL(url)
  const socket = source.querySelector<SVGGraphicsElement>('.vaal-seal__socket > path')?.getBBox() ?? { x: 108, y: 130, width: 144, height: 200 }
  seal.value = { url: surface.toDataURL('image/png'), socket: { x: socket.x / 360, y: socket.y / 450, w: socket.width / 360, h: socket.height / 450 } }
  return true
}

let observer: ResizeObserver | undefined
onMounted(async () => {
  for (let tries = 0; tries < 100 && !(await drawSeal().catch(() => false)); tries++) await new Promise(r => setTimeout(r, 120))
  observer = new ResizeObserver(() => { measured = false })
  if (layer.value?.parentElement) observer.observe(layer.value.parentElement)
  raf = requestAnimationFrame(tick)
})
onBeforeUnmount(() => { cancelAnimationFrame(raf); observer?.disconnect() })

const tipKey = computed(() => hovered.value ?? (props.inspect !== undefined ? props.entries[props.inspect]?.login : undefined))
watch(() => props.reveal, index => { opened.value = index === undefined ? null : props.entries[index] ?? null }, { immediate: true })
</script>

<template>
  <div ref="layer" class="satellites" :class="`satellites--${status}`">
    <svg class="satellites__orbits" :width="stage.width" :height="stage.height" aria-hidden="true">
      <path v-for="(orbit, index) in orbits" :key="index" :d="orbit" />
    </svg>
    <canvas ref="canvas" class="satellites__effects" :style="{ width: `${stage.width}px`, height: `${stage.height}px` }" aria-hidden="true" />
    <template v-if="seal">
      <button v-for="key in keys" :key="key" :ref="element => bind(key, element)" type="button" class="satellite"
        :class="{ 'satellite--tip': tipKey === key }" :style="{ '--tier': tierColour(byKey.get(key)?.card) }"
        :aria-label="`@${key}`"
        @mouseenter="hovered = key" @mouseleave="hovered = null" @focus="hovered = key" @blur="hovered = null"
        @click="opened = byKey.get(key) ?? null">
        <span class="satellite__altar">
          <img class="satellite__stone" :src="seal.url" alt="">
          <!-- A duplicate: the second card rises behind the first. -->
          <span v-if="byKey.get(key)?.outcome === 'duplicate'" class="satellite__socket satellite__twin" :style="socketStyle">
            <img v-if="art(byKey.get(key)?.card)" :src="art(byKey.get(key)?.card)" alt="" :class="{ 'satellite__art--foil': byKey.get(key)!.foil }">
          </span>
          <span class="satellite__socket" :style="socketStyle">
            <img v-if="art(byKey.get(key)?.card)" class="satellite__art" :src="art(byKey.get(key)?.card)" alt=""
              :class="{ 'satellite__art--foil': byKey.get(key)!.foil }">
            <img v-if="art(byKey.get(key)?.result)" class="satellite__art satellite__art--result" :src="art(byKey.get(key)?.result)" alt=""
              :class="{ 'satellite__art--foil': byKey.get(key)!.foil }">
            <span class="satellite__sheen" />
          </span>
          <span v-if="status === 'closed'" class="satellite__seal">◆</span>
        </span>
        <span class="satellite__login">@{{ key }}</span>
        <span v-if="tipKey === key && byKey.get(key)?.card" class="satellite__tip" role="tooltip">
          <span class="satellite__tier" :style="{ color: tierColour(byKey.get(key)?.card) }">{{ byKey.get(key)!.card!.tier }}</span>
          <strong>{{ byKey.get(key)!.card!.name }}</strong>
          <span>{{ finish(byKey.get(key)!) }} · clique pour voir la carte</span>
        </span>
      </button>
      <!-- The streamer's Altar, for the players. -->
      <button v-if="hostEntry" :ref="element => bind(HOST, element)" type="button" class="satellite satellite--host"
        :class="{ 'satellite--tip': tipKey === HOST }" :style="{ '--tier': tierColour(hostEntry.card) }"
        :aria-label="`Autel de @${hostEntry.login}`"
        @mouseenter="hovered = HOST" @mouseleave="hovered = null" @focus="hovered = HOST" @blur="hovered = null"
        @click="opened = hostEntry.card ? hostEntry : null">
        <span class="satellite__altar">
          <img class="satellite__stone" :src="seal.url" alt="">
          <span v-if="hostEntry.outcome === 'duplicate'" class="satellite__socket satellite__twin" :style="socketStyle">
            <img v-if="art(hostEntry.card)" :src="art(hostEntry.card)" alt="" :class="{ 'satellite__art--foil': hostEntry.foil }">
          </span>
          <span class="satellite__socket" :style="socketStyle">
            <img v-if="art(hostEntry.card)" class="satellite__art" :src="art(hostEntry.card)" alt="" :class="{ 'satellite__art--foil': hostEntry.foil }">
            <img v-if="art(hostEntry.result)" class="satellite__art satellite__art--result" :src="art(hostEntry.result)" alt=""
              :class="{ 'satellite__art--foil': hostEntry.foil }">
            <span v-if="!hostEntry.card" class="satellite__ember" />
            <span class="satellite__sheen" />
          </span>
        </span>
        <span class="satellite__login">@{{ hostEntry.login }}</span>
        <span class="satellite__role">le streamer</span>
        <span v-if="tipKey === HOST" class="satellite__tip" role="tooltip">
          <span class="satellite__tier">L’Autel du streamer</span>
          <template v-if="hostEntry.card">
            <strong>{{ hostEntry.card.name }}</strong>
            <span>{{ finish(hostEntry) }} · clique pour voir la carte</span>
          </template>
          <template v-else>
            <strong>Sa carte reste secrète</strong>
            <span>Elle se révèle au sacrifice. Ce qu’elle subira, la tienne le subira.</span>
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
.satellites__orbits { position: absolute; left: 0; top: 0; z-index: 5; overflow: visible; }
.satellites__orbits path { fill: none; stroke: rgba(218, 161, 88, .18); stroke-width: 1; stroke-dasharray: 2 7; }
.satellites--closed .satellites__orbits path { stroke: rgba(230, 110, 60, .28); }
/* Under the main Altar (z 60), over the satellites: rays leave the stone, dust vanishes into it. */
.satellites__effects { position: absolute; left: 0; top: 0; z-index: 58; pointer-events: none; }

.satellite {
  position: absolute; left: 0; top: 0; display: grid; justify-items: center; gap: 2px; padding: 0; border: 0; background: none;
  pointer-events: auto; cursor: pointer; transform-origin: 50% 50%; will-change: transform, opacity; --impact: 0; --flash: 0;
  /* Hidden until the first frame has placed it. */
  opacity: 0;
}
.satellite__altar { position: relative; display: block; width: 62px; height: 78px; filter: drop-shadow(0 6px 10px rgba(0, 0, 0, .7)); }
.satellite__stone { position: absolute; inset: 0; width: 100%; height: 100%; }
.satellite__socket { position: absolute; overflow: hidden; border-radius: 2px; transition: filter .6s ease; }
.satellite__socket img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 30%; }
.satellite__art--foil { filter: saturate(1.4) hue-rotate(-12deg) brightness(1.1); }
.satellite__art--result { opacity: 0; }
.satellite__sheen { position: absolute; inset: 0; opacity: 0; pointer-events: none; }
.satellite__login {
  max-width: 120px; overflow: hidden; color: #d9c8aa; font: 600 .74rem/1.1 "Crimson Text", Georgia, serif; text-overflow: ellipsis; white-space: nowrap;
  text-shadow: 0 1px 3px #000, 0 0 6px #000;
}
.satellite[data-far] .satellite__login { opacity: 0; transition: opacity .3s ease; }
.satellite[data-far]:hover .satellite__login, .satellite[data-far].satellite--tip .satellite__login { opacity: 1; }
.satellite[data-far] .satellite__altar { filter: brightness(.7) drop-shadow(0 4px 6px rgba(0, 0, 0, .7)); }
.satellite:hover .satellite__altar, .satellite--tip .satellite__altar { filter: brightness(1.25) drop-shadow(0 0 10px rgba(255, 170, 90, .6)); }

/* A newcomer: a flash, then a ring of light spreading as it settles. */
.satellite[data-fresh] .satellite__altar::before {
  content: ""; position: absolute; inset: -30px; z-index: -1; border-radius: 50%; opacity: var(--flash);
  background: radial-gradient(circle, rgba(255, 214, 150, .95), rgba(255, 130, 60, .45) 38%, transparent 70%);
}
.satellite[data-fresh] .satellite__altar::after {
  content: ""; position: absolute; left: 50%; top: 50%; width: 60px; height: 60px; border: 2px solid rgba(255, 190, 120, .9); border-radius: 50%;
  transform: translate(-50%, -50%) scale(calc(1 + (1 - var(--flash)) * 2.6)); opacity: var(--flash);
}
.satellite[data-fresh] .satellite__login { color: #ffd9a0; }

/* ---- The verdict ---- */
/* The strike: a burst of the tier's light, fading. */
.satellite[data-outcome]:not([data-outcome=""]) .satellite__altar::before {
  content: ""; position: absolute; inset: -34px; z-index: -1; border-radius: 50%; opacity: var(--impact);
  background: radial-gradient(circle, rgba(255, 255, 255, .9), color-mix(in srgb, var(--strike, var(--tier)) 70%, transparent) 30%, transparent 70%);
}
/* Blessed: the small Altar shines in the colour of its card's tier, the card turns foil. */
.satellite[data-outcome="foil"] .satellite__altar {
  filter: drop-shadow(0 0 10px color-mix(in srgb, var(--tier) 75%, transparent)) drop-shadow(0 6px 10px rgba(0, 0, 0, .7));
}
.satellite[data-outcome="foil"] .satellite__art { filter: saturate(1.45) hue-rotate(-12deg) brightness(1.12); }
.satellite[data-outcome="foil"] .satellite__sheen, .satellite[data-outcome="synthesised"] .satellite__sheen {
  opacity: .7; mix-blend-mode: color-dodge; background-size: 260% 260%; animation: satellite-sheen 3.2s linear infinite;
  background-image: linear-gradient(125deg, transparent 20%, rgba(255, 120, 200, .55) 38%, rgba(120, 220, 255, .6) 50%, rgba(255, 240, 140, .55) 62%, transparent 80%);
}
@keyframes satellite-sheen { from { background-position: 100% 0; } to { background-position: -160% 0; } }
.satellite[data-outcome="synthesised"] { --strike: #78e1f0; }
.satellite[data-outcome="synthesised"] .satellite__altar { filter: drop-shadow(0 0 10px rgba(120, 225, 240, .7)) drop-shadow(0 6px 10px rgba(0, 0, 0, .7)); }
.satellite[data-outcome="synthesised"] .satellite__art { filter: hue-rotate(150deg) saturate(1.3) contrast(1.15); animation: satellite-glitch 2.4s steps(1) infinite; }
@keyframes satellite-glitch { 0%, 92%, 100% { transform: none; } 94% { transform: translateX(2px); } 97% { transform: translateX(-2px); } }
/* The shine goes out. */
.satellite[data-outcome="lose_foil"] { --strike: #b4aaa0; }
.satellite[data-outcome="lose_foil"] .satellite__art { filter: saturate(.85); }
/* Transformed: the card turns over and shows its new face. */
.satellite[data-turning] .satellite__socket:not(.satellite__twin) { animation: satellite-turn .7s ease-in-out; }
@keyframes satellite-turn { 0% { transform: scaleX(1); } 50% { transform: scaleX(0); filter: brightness(2.2); } 100% { transform: scaleX(1); } }
.satellite[data-turned] .satellite__art--result { opacity: 1; }
.satellite[data-turned] .satellite__art:not(.satellite__art--result) { opacity: 0; }
/* Duplicated: a second card rises behind the first. */
.satellite__twin {
  opacity: 0; overflow: visible; transform: translate(0, 0) rotate(0); transition: opacity .35s ease, transform .7s cubic-bezier(.3, 1.6, .5, 1);
}
.satellite__twin img { border-radius: 2px; outline: 1px solid var(--tier); box-shadow: 0 0 8px color-mix(in srgb, var(--tier) 60%, transparent); }
.satellite[data-outcome="duplicate"] .satellite__twin { opacity: 1; transform: translate(13px, -9px) rotate(11deg); }
/* Destroyed: the strike is an ember red, the card crumbles away (its dust flies to the main Altar); the socket stays dark. */
.satellite__art { transition: opacity .9s ease, filter .9s ease; }
.satellite[data-outcome="destroyed"] { --strike: #d2553c; }
.satellite[data-outcome="destroyed"] .satellite__art { opacity: 0; filter: blur(3px) brightness(.4) sepia(.6); }
.satellite[data-outcome="destroyed"] .satellite__stone { filter: brightness(.75); transition: filter 1.2s ease; }

/* The streamer's Altar: larger, haloed, still. */
.satellite--host .satellite__altar { width: 84px; height: 105px; filter: drop-shadow(0 0 14px rgba(255, 160, 80, .45)) drop-shadow(0 8px 12px rgba(0, 0, 0, .8)); }
.satellite--host .satellite__login { color: #f0cf9a; font-size: .86rem; }
.satellite__role { color: #daa158; font: 700 .58rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
.satellite__ember {
  position: absolute; inset: 0; background: radial-gradient(circle at 50% 55%, rgba(255, 120, 50, .55), rgba(60, 20, 10, .2) 45%, transparent 70%);
  animation: satellite-ember 2.6s ease-in-out infinite;
}
@keyframes satellite-ember { 50% { opacity: .45; } }

.satellite__seal {
  position: absolute; left: 50%; bottom: 4px; display: grid; place-items: center; width: 14px; height: 14px; transform: translateX(-50%);
  color: #ff9a5a; background: #241510; border: 1px solid #9a5a35; border-radius: 50%; font-size: .5rem; box-shadow: 0 0 8px rgba(255, 120, 60, .6);
}
.satellites--closed .satellite__art { filter: saturate(.5) brightness(.65); }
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
