<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import { TIER_CONFIG, type Card } from '~/types/card'
import type { AssemblyEntry } from '~/components/temple/TempleAssembly.vue'
import { templeOutcomeLabels } from '~/utils/templeOutcomes'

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

const props = defineProps<{
  entries: AssemblyEntry[]
  status: 'open' | 'closed' | 'resolved' | 'cancelled'
  /** Index of the entry whose tooltip is shown (mockups). */
  inspect?: number
  /** Index of the entry whose card is shown large (mockups). */
  reveal?: number
  /** The streamer's Altar, shown to the players above their own. */
  host?: { login: string, card?: Card, foil?: boolean, outcome?: string | null }
}>()

type Member = { key: string, offset: number, born: number }
type Ring = { rx: number, ry: number, tilt: number, lift: number, capacity: number, speed: number, phase: number, members: Member[] }

const layer = ref<HTMLElement>()
const seal = ref<{ url: string, socket: { x: number, y: number, w: number, h: number } }>()
const frame = ref(0)
const hovered = ref<string | null>(null)
const opened = ref<AssemblyEntry | null>(null)
const byKey = computed(() => new Map(props.entries.map(entry => [entry.login, entry])))
const HOST = '\u0000host'
const hostEntry = computed<AssemblyEntry | null>(() => props.host ? { login: props.host.login, card: props.host.card, foil: Boolean(props.host.foil), outcome: props.host.outcome } : null)
const hostAt = ref<{ x: number, y: number }>()
const finish = (entry: AssemblyEntry) => entry.foil ? 'Foil' : 'Standard'

// ---- The stage: the main Altar's centre and size, the room around it ----
const stage = { width: 0, height: 0, cx: 0, cy: 0, altarW: 0, altarH: 0 }
const rings: Ring[] = []
function measure() {
  const area = layer.value?.parentElement
  const platform = area?.querySelector<HTMLElement>('.altar-platform svg.vaal-seal__stone') ?? area?.querySelector<HTMLElement>('.altar-platform')
  if (!area || !platform) return false
  const box = area.getBoundingClientRect(), altar = platform.getBoundingClientRect()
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

let primed = false
function sync(now: number) {
  // Those already there when the page opens are simply there; only newcomers arrive.
  const born = primed ? now : 0
  primed = true
  const keys = new Set(props.entries.map(entry => entry.login))
  for (const ring of rings) ring.members = ring.members.filter(member => keys.has(member.key))
  const known = new Set(rings.flatMap(ring => ring.members.map(member => member.key)))
  for (const entry of props.entries) if (!known.has(entry.login)) place(entry.login, born)
}

// ---- Each frame: the orbits turn, the members glide to even spacing ----
type Shown = { key: string, x: number, y: number, scale: number, depth: number, z: number, opacity: number, fresh: number }
const shown = shallowRef<Shown[]>([])
const orbits = shallowRef<{ d: string, back: boolean }[]>([])
let raf = 0, last = 0, hold = 0, started = 0
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
function tick(now: number) {
  raf = requestAnimationFrame(tick)
  if (!started) started = now
  const dt = Math.min(.05, (now - (last || now)) / 1000)
  last = now
  if (!stage.width && !measure()) return
  sync(now)
  // The orbits slow to a stop under the pointer, and when the doors are closed.
  const wanted = hovered.value || props.inspect !== undefined || still ? 0 : props.status === 'open' ? 1 : .25
  hold += (wanted - hold) * Math.min(1, dt * 3)
  const list: Shown[] = []
  for (const ring of rings) {
    ring.phase += ring.speed * dt * hold
    const n = ring.members.length
    const crowd = Math.min(1, ring.capacity / Math.max(1, n))
    ring.members.forEach((member, i) => {
      const target = 2 * Math.PI * i / n
      const delta = Math.atan2(Math.sin(target - member.offset), Math.cos(target - member.offset))
      member.offset += delta * Math.min(1, dt * 2.2)
      const theta = ring.phase + member.offset
      const [x, ringY] = orbitPoint(ring, theta)
      let y = ringY
      const depth = Math.sin(theta)
      // A newcomer comes down from above with a flash.
      const age = member.born ? (now - member.born) / 1000 : 9
      const fresh = Math.max(0, 1 - age / 2.4)
      const arrive = Math.min(1, age / .9)
      y -= (1 - arrive) ** 2 * 70
      const near = (depth + 1) / 2
      list.push({
        key: member.key, x, y, depth, fresh,
        scale: (.62 + .38 * near) * (.75 + .25 * crowd) * (.35 + .65 * arrive),
        opacity: (.42 + .58 * near) * arrive,
        // All behind the main Altar (z 60): the near ones over the far ones.
        z: 10 + Math.round(near * 40),
      })
    })
  }
  shown.value = list
  // The streamer's Altar: above the main one if there is room, else beside its shoulder.
  if (props.host) {
    const above = stage.cy - stage.altarH / 2 - 64
    const bob = Math.sin(now / 1400) * 4
    hostAt.value = above > 56 ? { x: stage.cx, y: above + bob } : { x: stage.cx - stage.altarW / 2 - 96, y: stage.cy - stage.altarH * .3 + bob }
  }
  // The orbits themselves, faint, behind everything.
  orbits.value = rings.flatMap(ring => [true, false].map(back => {
    const points: string[] = []
    for (let s = 0; s <= 48; s++) {
      const theta = (back ? Math.PI : 0) + Math.PI * s / 48
      const ex = ring.rx * Math.cos(theta), ey = ring.ry * Math.sin(theta)
      points.push(`${(stage.cx + ex * Math.cos(ring.tilt) - ey * Math.sin(ring.tilt)).toFixed(1)},${(stage.cy + ring.lift + ex * Math.sin(ring.tilt) + ey * Math.cos(ring.tilt)).toFixed(1)}`)
    }
    return { d: `M${points.join('L')}`, back }
  }))
  frame.value++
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
  const canvas = document.createElement('canvas')
  canvas.width = 216; canvas.height = 270
  canvas.getContext('2d')!.drawImage(image, 0, 0)
  URL.revokeObjectURL(url)
  const socket = source.querySelector<SVGGraphicsElement>('.vaal-seal__socket > path')?.getBBox() ?? { x: 108, y: 130, width: 144, height: 200 }
  seal.value = { url: canvas.toDataURL('image/png'), socket: { x: socket.x / 360, y: socket.y / 450, w: socket.width / 360, h: socket.height / 450 } }
  return true
}

let observer: ResizeObserver | undefined
onMounted(async () => {
  for (let tries = 0; tries < 100 && !(await drawSeal().catch(() => false)); tries++) await new Promise(r => setTimeout(r, 120))
  observer = new ResizeObserver(() => { stage.width = 0 })
  if (layer.value?.parentElement) observer.observe(layer.value.parentElement)
  raf = requestAnimationFrame(tick)
})
onBeforeUnmount(() => { cancelAnimationFrame(raf); observer?.disconnect() })

const tipKey = computed(() => hovered.value ?? (props.inspect !== undefined ? props.entries[props.inspect]?.login : undefined))
watch(() => props.reveal, index => { opened.value = index === undefined ? null : props.entries[index] ?? null }, { immediate: true })
</script>

<template>
  <div ref="layer" class="satellites" :class="`satellites--${status}`" :data-frame="frame">
    <svg class="satellites__orbits" :width="stage.width" :height="stage.height" aria-hidden="true">
      <path v-for="(orbit, index) in orbits.filter(o => o.back)" :key="`b${index}`" :d="orbit.d" />
    </svg>
    <svg class="satellites__orbits satellites__orbits--front" :width="stage.width" :height="stage.height" aria-hidden="true">
      <path v-for="(orbit, index) in orbits.filter(o => !o.back)" :key="`f${index}`" :d="orbit.d" />
    </svg>
    <template v-if="seal">
      <button v-for="item in shown" :key="item.key" type="button" class="satellite"
        :class="{ 'satellite--far': item.depth < -.3, 'satellite--fresh': item.fresh > 0, 'satellite--tip': tipKey === item.key, [`satellite--${byKey.get(item.key)?.outcome}`]: byKey.get(item.key)?.outcome }"
        :style="{ transform: `translate(${item.x}px, ${item.y}px) translate(-50%, -50%) scale(${item.scale})`, opacity: item.opacity, zIndex: tipKey === item.key ? 200 : item.z, '--flash': item.fresh }"
        :aria-label="`@${item.key}`"
        @mouseenter="hovered = item.key" @mouseleave="hovered = null" @focus="hovered = item.key" @blur="hovered = null"
        @click="opened = byKey.get(item.key) ?? null">
        <span class="satellite__altar">
          <img class="satellite__stone" :src="seal.url" alt="">
          <span class="satellite__socket" :style="{ left: `${seal.socket.x * 100}%`, top: `${seal.socket.y * 100}%`, width: `${seal.socket.w * 100}%`, height: `${seal.socket.h * 100}%` }">
            <img v-if="byKey.get(item.key)?.card?.gameData?.img" :src="byKey.get(item.key)!.card!.gameData.img" alt=""
              :class="{ 'satellite__art--foil': byKey.get(item.key)!.foil }">
          </span>
          <span v-if="status === 'closed'" class="satellite__seal">◆</span>
        </span>
        <span class="satellite__login">@{{ item.key }}</span>
        <span v-if="byKey.get(item.key)?.outcome" class="satellite__outcome">{{ templeOutcomeLabels[byKey.get(item.key)!.outcome!] }}</span>
        <span v-if="tipKey === item.key && byKey.get(item.key)?.card" class="satellite__tip" role="tooltip">
          <span class="satellite__tier" :style="{ color: TIER_CONFIG[byKey.get(item.key)!.card!.tier].glowColor }">{{ byKey.get(item.key)!.card!.tier }}</span>
          <strong>{{ byKey.get(item.key)!.card!.name }}</strong>
          <span>{{ finish(byKey.get(item.key)!) }} · clique pour voir la carte</span>
        </span>
      </button>
      <!-- The streamer's Altar, for the players. -->
      <button v-if="hostEntry && hostAt" type="button" class="satellite satellite--host" :class="{ 'satellite--tip': tipKey === HOST }"
        :style="{ transform: `translate(${hostAt.x}px, ${hostAt.y}px) translate(-50%, -50%)`, zIndex: tipKey === HOST ? 200 : 55 }"
        :aria-label="`Autel de @${hostEntry.login}`"
        @mouseenter="hovered = HOST" @mouseleave="hovered = null" @focus="hovered = HOST" @blur="hovered = null"
        @click="opened = hostEntry.card ? hostEntry : null">
        <span class="satellite__altar">
          <img class="satellite__stone" :src="seal.url" alt="">
          <span class="satellite__socket" :style="{ left: `${seal.socket.x * 100}%`, top: `${seal.socket.y * 100}%`, width: `${seal.socket.w * 100}%`, height: `${seal.socket.h * 100}%` }">
            <img v-if="hostEntry.card?.gameData?.img" :src="hostEntry.card.gameData.img" alt="" :class="{ 'satellite__art--foil': hostEntry.foil }">
            <span v-else class="satellite__ember" />
          </span>
        </span>
        <span class="satellite__login">@{{ hostEntry.login }}</span>
        <span class="satellite__role">{{ hostEntry.outcome ? templeOutcomeLabels[hostEntry.outcome] : 'le streamer' }}</span>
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
          <div class="satellite-reveal__card"><GameCard :card="{ ...opened.card, foil: opened.foil }" owned /></div>
          <figcaption><strong>@{{ opened.login }}</strong><span>{{ opened.card.name }} · {{ finish(opened) }} · {{ opened.card.tier }}</span></figcaption>
        </figure>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.satellites { position: absolute; inset: 0; pointer-events: none; }
.satellites__orbits { position: absolute; left: 0; top: 0; z-index: 5; overflow: visible; }
.satellites__orbits--front { z-index: 6; }
.satellites__orbits path { fill: none; stroke: rgba(218, 161, 88, .16); stroke-width: 1; stroke-dasharray: 2 7; }
.satellites__orbits--front path { stroke: rgba(218, 161, 88, .22); }
.satellites--closed .satellites__orbits path { stroke: rgba(230, 110, 60, .28); }

.satellite {
  position: absolute; left: 0; top: 0; display: grid; justify-items: center; gap: 2px; padding: 0; border: 0; background: none;
  pointer-events: auto; cursor: pointer; transform-origin: 50% 50%; will-change: transform, opacity;
}
.satellite__altar { position: relative; display: block; width: 62px; height: 78px; filter: drop-shadow(0 6px 10px rgba(0, 0, 0, .7)); }
.satellite__stone { position: absolute; inset: 0; width: 100%; height: 100%; }
.satellite__socket { position: absolute; overflow: hidden; border-radius: 2px; }
.satellite__socket img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 30%; }
.satellite__outcome { color: #c9baa1; font: 700 .58rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .06em; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
.satellite--foil .satellite__outcome { color: #f0cf9a; }
.satellite--synthesised .satellite__outcome { color: #9fd3e6; }
.satellite--duplicate .satellite__outcome { color: #a9d1a0; }
.satellite--destroyed .satellite__outcome { color: #e08a6c; }
.satellite--destroyed .satellite__socket img { filter: grayscale(.9) brightness(.4); }
/* The streamer's Altar: larger, haloed, still. */
.satellite--host .satellite__altar { width: 84px; height: 105px; filter: drop-shadow(0 0 14px rgba(255, 160, 80, .45)) drop-shadow(0 8px 12px rgba(0, 0, 0, .8)); }
.satellite--host .satellite__login { color: #f0cf9a; font-size: .86rem; }
.satellite__role { color: #daa158; font: 700 .58rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; text-shadow: 0 1px 3px #000; }
.satellite__ember {
  position: absolute; inset: 0; background: radial-gradient(circle at 50% 55%, rgba(255, 120, 50, .55), rgba(60, 20, 10, .2) 45%, transparent 70%);
  animation: satellite-ember 2.6s ease-in-out infinite;
}
@keyframes satellite-ember { 50% { opacity: .45; } }
.satellite__art--foil { filter: saturate(1.4) hue-rotate(-12deg) brightness(1.1); }
.satellite__login {
  max-width: 120px; overflow: hidden; color: #d9c8aa; font: 600 .74rem/1.1 "Crimson Text", Georgia, serif; text-overflow: ellipsis; white-space: nowrap;
  text-shadow: 0 1px 3px #000, 0 0 6px #000;
}
.satellite--far .satellite__login { opacity: 0; transition: opacity .3s ease; }
.satellite--far:hover .satellite__login, .satellite--far.satellite--tip .satellite__login { opacity: 1; }
.satellite--far .satellite__altar { filter: brightness(.7) drop-shadow(0 4px 6px rgba(0, 0, 0, .7)); }
.satellite:hover .satellite__altar, .satellite--tip .satellite__altar { filter: brightness(1.25) drop-shadow(0 0 10px rgba(255, 170, 90, .6)); }
.satellite--fresh .satellite__altar::before {
  content: ""; position: absolute; inset: -30px; z-index: -1; border-radius: 50%; opacity: var(--flash);
  background: radial-gradient(circle, rgba(255, 214, 150, .95), rgba(255, 130, 60, .45) 38%, transparent 70%);
}
/* A ring of light spreads from the newcomer as it settles. */
.satellite--fresh .satellite__altar::after {
  content: ""; position: absolute; left: 50%; top: 50%; width: 60px; height: 60px; border: 2px solid rgba(255, 190, 120, .9); border-radius: 50%;
  transform: translate(-50%, -50%) scale(calc(1 + (1 - var(--flash)) * 2.6)); opacity: var(--flash);
}
.satellite--fresh .satellite__login { color: #ffd9a0; }
.satellite__seal {
  position: absolute; left: 50%; bottom: 4px; display: grid; place-items: center; width: 14px; height: 14px; transform: translateX(-50%);
  color: #ff9a5a; background: #241510; border: 1px solid #9a5a35; border-radius: 50%; font-size: .5rem; box-shadow: 0 0 8px rgba(255, 120, 60, .6);
}
.satellites--closed .satellite__socket img { filter: saturate(.5) brightness(.65); }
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
