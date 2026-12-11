<script setup lang="ts">
import gsap from 'gsap'
import OpeningCard from '~/components/collection/OpeningCard.vue'
import type { Card, CardTier } from '~/types/card'
import type { PacksScene } from '~/utils/boosterPack/scene'
import { createSparks, type Sparks } from '~/utils/boosterPack/particles'
import { createBackdrop, type Backdrop } from '~/utils/boosterPack/backdrop'
import { createAuras, type AuraSource } from '~/utils/boosterPack/auras'
import { resolveSeasonCard } from '~/utils/staticCardCatalog'
import { holdWork } from '~/utils/cooperative'
import { cardBackUrls } from '~/utils/boosterPack/cardBack'

// An opening replayed in the Coffre, all its boosters at once, over the site's own wall gone wrong
// (utils/boosterPack/backdrop.ts). The packs lie in a heap in the middle of the screen, each on the
// ones that fell before it. A touch (or Space): every pack strains together, then each gives in a
// burst of sparks; the cards materialize in a mound in the middle, the rare ones at its heart and on
// top, face down; the common ones turn over in a wave, then the rare ones light up one after the
// other, half a second apart, from the least rare to the rarest, as the Altar lights a card that
// turns foil (auras.ts). Everything fits the screen: nothing scrolls. The packs and the cards' appearing are one WebGL
// scene (scene.ts); the page behind is hidden while the opening is shown, so that only this is drawn.

type Drawn = { uid: number, foil: boolean, tier: CardTier, descriptor: Card | null }
const props = defineProps<{ packs: Drawn[][], openedAt: string, code?: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

type Pulled = { key: string, card: Card, rarity: 0 | 1 | 2, row: number, column: number }
const rank: Record<CardTier, number> = { T0: 0, T1: 1, T2: 2, T3: 3 }
const rarityOf = (card: Card): 0 | 1 | 2 => card.tier === 'T0' || (card.tier === 'T1' && card.foil) ? 2 : card.tier === 'T1' || card.foil ? 1 : 0
const boosters = computed<Pulled[][]>(() => props.packs.map((pack, row) => pack
  .map(drawn => {
    const card = resolveSeasonCard(drawn)
    return card ? { card: { ...card, foil: drawn.foil }, rarity: rarityOf({ ...card, foil: drawn.foil }) } : undefined
  })
  .filter((pulled): pulled is { card: Card, rarity: 0 | 1 | 2 } => Boolean(pulled))
  .sort((a, b) => a.rarity - b.rarity || rank[b.card.tier] - rank[a.card.tier])
  .map((pulled, column) => ({ ...pulled, key: `${row}-${column}`, row, column }))))
const all = computed(() => boosters.value.flat())
const total = computed(() => all.value.length)

const reduced = import.meta.client && matchMedia('(prefers-reduced-motion: reduce)').matches
type Phase = 'arriving' | 'sealed' | 'opening' | 'revealing' | 'revealed'
const phase = ref<Phase>('arriving')
const turned = ref<Set<string>>(new Set())
const charging = ref<Set<string>>(new Set())
const shown = ref<Set<string>>(new Set())
// The card backs, drawn once per tier (cardBack.ts)
const backs = ref<Record<CardTier, string>>()
// Every card turned: the site records that the player saw the opening, and the first time the bot
// may react in the chat to a T0 (server/api/sets/openings/[code]/reveal.post.ts). A failure is silent:
// the opening itself is not affected.
watch(phase, value => {
  if (value === 'revealed' && props.code) {
    $fetch(`/api/sets/openings/${encodeURIComponent(props.code)}/reveal`, { method: 'POST' }).catch(() => {})
  }
})

// ---- The strewn layout: a loose grid of places, each pack and its fan of cards tossed in it ----
// The same opening always falls the same way (a generator seeded by its date).
function seeded(text: string) {
  let h = 2166136261
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}
const random = seeded(props.openedAt)
const toss = boosters.value.map(() => ({ dx: random() - 0.5, dy: random() - 0.5, packTurn: random() - 0.5 }))
const lie = Object.fromEntries(all.value.map(pulled => [pulled.key, { angle: random() - 0.5, reach: random() - 0.5, turn: random() - 0.5 }]))

const field = ref<HTMLElement>()
const stage = ref<HTMLElement>()
const cardWidth = ref(140)
// The size the Coffre draws its cards at (assets/css/cards.css): each card is drawn so, then scaled
// to its place in the mound, so that it is exactly the Coffre's card
const native = ref({ width: 200, height: 280 })
const board = ref({ width: 0, height: 0 })
type Place = { packTurn: number }
const lanes = ref<Place[]>([])
const places = ref<Record<string, { left: number, top: number, turn: number, z: number }>>({})
/** The heap's centre and the room it has: the middle of the stage, above the button. */
const heart = computed(() => ({ x: board.value.width / 2, y: (board.value.height - 90) / 2 + 6 }))
function layout() {
  const box = stage.value?.getBoundingClientRect()
  if (!box) return
  board.value = { width: box.width, height: box.height }
  const css = getComputedStyle(document.documentElement)
  native.value = { width: parseFloat(css.getPropertyValue('--card-width')) || 200, height: parseFloat(css.getPropertyValue('--card-height')) || 280 }
  const n = Math.max(1, all.value.length)
  // A mound, not a band: no wider than about twice its height
  const roomH = box.height - 120, roomW = Math.min(box.width - 40, roomH * 1.9)
  // Cards as large as the mound allows, overlapping by about a third
  let w = Math.sqrt((0.95 * Math.PI * roomW * roomH / 4) / (1.4 * n))
  w = Math.floor(Math.max(56, Math.min(w, 180, roomH / 2.1, roomW / 2.6)))
  cardWidth.value = w
  const h = w * 1.4
  const rx = Math.max(0, (roomW - w * 1.1) / 2), ry = Math.max(0, (roomH - h * 1.05) / 2)
  // The mound: a sunflower spiral, the rarest at its heart, each card a little off its place
  const order = [...all.value].sort((a, b) => b.rarity - a.rarity || rank[a.card.tier] - rank[b.card.tier] || Number(b.card.foil) - Number(a.card.foil))
  const nextPlaces: typeof places.value = {}
  const { x: cx, y: cy } = heart.value
  for (const [k, pulled] of order.entries()) {
    const toss = lie[pulled.key]!
    const reach = Math.sqrt((k + 0.5) / n) * (0.9 + toss.reach * 0.2)
    const angle = k * 2.39996 + toss.angle * 0.7
    const x = cx + Math.cos(angle) * rx * reach, y = cy + Math.sin(angle) * ry * reach
    nextPlaces[pulled.key] = {
      left: x - native.value.width / 2, top: y - native.value.height / 2, turn: toss.turn * 26,
      // The rare ones on top of every common one; within each, the heart over the edge
      z: pulled.rarity * 1000 + (n - k),
    }
  }
  places.value = nextPlaces
  lanes.value = boosters.value.map((_, i) => ({ packTurn: toss[i]!.packTurn * 34 }))
}

// ---- The scene, the sparks, the wall, the light of the rare cards ----
const canvas = ref<HTMLCanvasElement>()
const sparkCanvas = ref<HTMLCanvasElement>()
const backdropCanvas = ref<HTMLCanvasElement>()
const auraCanvas = ref<HTMLCanvasElement>()
const burstCanvas = ref<HTMLCanvasElement>()
let scene: PacksScene | undefined
let sparks: Sparks | undefined
let backdrop: Backdrop | null = null
let auras: ReturnType<typeof createAuras> | undefined
const auraSources: AuraSource[] = []
const degraded = ref(false)
const ready = ref(false)
const flash = ref(false)
const SPARKS = { crumbs: ['#fff6e2', '#e8a764', '#f0c27e'], burst: ['#ffffff', '#fff6e2', '#f0c27e', '#e8a764', '#c8955a', '#b0281e'] }
const TIER = {
  T0: { sparks: ['#fff2c4', '#e9be5c', '#f6d98a'], burn: ['#fff2c4', '#e9be5c'], tint: '201, 162, 39', light: '245, 215, 110' },
  T1: { sparks: ['#eadcff', '#b08ce6', '#cdb4f5'], burn: ['#eadcff', '#a07ad8'], tint: '150, 110, 210', light: '205, 180, 245' },
  T2: { sparks: ['#dcefff', '#78aad2', '#a9cbe6'], burn: ['#dcefff', '#78aad2'], tint: '90, 130, 170', light: '170, 200, 225' },
  T3: { sparks: ['#f1ece4', '#c4bcb0', '#9a9288'], burn: ['#f1ece4', '#9a9288'], tint: '140, 140, 146', light: '200, 196, 190' },
  foil: { sparks: ['#ffe6f4', '#f0b4dc', '#d8c4ff'], burn: ['#ffe6f4', '#d89ad0'], tint: '200, 140, 215', light: '255, 214, 236' },
} as const
const looks = (pulled: Pulled) => pulled.card.foil && pulled.card.tier !== 'T0' ? TIER.foil : TIER[pulled.card.tier] ?? TIER.T3

/** A rectangle relative to the stage. */
const local = (element: Element) => {
  const box = stage.value!.getBoundingClientRect(), r = element.getBoundingClientRect()
  return { x: r.left - box.left, y: r.top - box.top, width: r.width, height: r.height }
}
const scrolled = () => ({ x: field.value?.scrollLeft ?? 0, y: field.value?.scrollTop ?? 0 })
function placePacks() {
  if (!scene) return
  const w = cardWidth.value, h = w * 1.4
  // The packs, a little taller than a card, in a loose spiral around the heart (each at the golden
  // angle from the last), in the order they fall: the later ones lie on the earlier ones
  const n = lanes.value.length
  const packHeight = Math.min(h * 1.3, (board.value.height - 140) / (n > 4 ? 2.2 : 1.6))
  const packWidth = packHeight * 0.64
  const { x: cx, y: cy } = heart.value
  scene.setSlots(lanes.value.map((lane, i) => {
    const tossed = toss[i]!
    const angle = i * 2.39996 + tossed.dx * 0.9, radius = packWidth * 0.42 * Math.sqrt(i + 0.2)
    const x = cx + Math.cos(angle) * radius * 1.2 + tossed.dy * packWidth * 0.2
    const y = cy + Math.sin(angle) * radius * 0.75 + tossed.dx * packWidth * 0.12
    return { x: x - packWidth, y: y - packHeight / 2, width: packWidth * 2, height: packHeight, rotation: lane.packTurn }
  }))
}
function pointer(event: PointerEvent) {
  const box = stage.value?.getBoundingClientRect()
  if (box) scene?.setPointer(event.clientX - box.left, event.clientY - box.top)
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, reduced ? Math.min(ms, 40) : ms))
let run = 0

function shake(strength = 9) {
  if (!stage.value || reduced) return
  const s = strength
  gsap.fromTo(stage.value, { x: 0, y: 0 }, { x: 0, y: 0, duration: 0.38, ease: 'none', keyframes: { x: [0, -s, s * 0.85, -s * 0.6, s * 0.4, -s * 0.2, 0], y: [0, s * 0.4, -s * 0.5, s * 0.3, -s * 0.2, 0, 0] } })
}
const cardElement = (pulled: Pulled) => field.value?.querySelector<HTMLElement>(`[data-key="${pulled.key}"]`) ?? null

function light(pulled: Pulled[]) {
  const now = performance.now()
  for (const one of pulled) {
    const element = cardElement(one)
    if (element) auraSources.push({ element, tint: looks(one).tint, light: looks(one).light, level: one.rarity === 2 ? 2 : 1, since: now })
  }
  auras?.set(auraSources)
}

/** Every pack strains and gives; the cards appear, then turn over. */
async function open() {
  if (phase.value !== 'sealed') return
  const mine = ++run
  phase.value = 'opening'
  if (scene) {
    let owed = 0
    await scene.open(0.95, progress => {
      owed += (0.12 + progress * 0.7) * boosters.value.length
      if (owed < 1 || !sparks || !scene) return
      for (let i = 0; i < Math.floor(owed); i++) {
        sparks.emit(scene.packRect(Math.floor(Math.random() * boosters.value.length)), { count: 1, colours: SPARKS.crumbs, speed: 80, size: 4, lifespan: 0.45 })
      }
      owed -= Math.floor(owed)
    }, i => {
      sparks?.emit(scene!.packRect(i), { count: Math.max(24, 70 - boosters.value.length * 4), colours: SPARKS.burst, speed: 900, size: 8, lifespan: 0.55, fill: true })
      backdrop?.surge(0.2)
    })
    if (!reduced) {
      flash.value = true
      setTimeout(() => { flash.value = false }, 70)
      shake(13)
    }
  } else await wait(200)
  if (mine !== run) return
  phase.value = 'revealing'
  await nextTick()

  // The cards appear where they fall, pack after pack
  const s = scrolled(), w = cardWidth.value
  const arriving = all.value.map(pulled => {
    const place = places.value[pulled.key]!
    const cx = place.left + native.value.width / 2, cy = place.top + native.value.height / 2
    return { pulled, item: { x: cx - w / 2 - s.x, y: cy - w * 0.7 - s.y, width: w, height: w * 1.4, rotation: place.turn, tier: pulled.card.tier, inner: looks(pulled).burn[0], outer: looks(pulled).burn[1], delay: reduced ? 0 : 80 + pulled.row * 70 + pulled.column * 45 } }
  })
  await new Promise<void>(done => {
    let left = arriving.length
    const land = (pulled: Pulled) => {
      if (mine !== run) return
      shown.value = new Set([...shown.value, pulled.key])
      const element = cardElement(pulled)
      if (element && !reduced) {
        sparks?.emit(local(element), { count: 10, colours: looks(pulled).sparks as unknown as string[], speed: 200, size: 5, lifespan: 0.45 })
        const card = element.firstElementChild
        if (card) gsap.fromTo(card, { scale: 0.86 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.5)', clearProps: 'transform' })
      }
      if (--left <= 0) done()
    }
    if (scene && !reduced) scene.materialize(arriving.map(a => a.item), i => land(arriving[i]!.pulled))
    else { arriving.forEach(a => land(a.pulled)) }
  })
  if (mine !== run) return
  await wait(250)

  // The common ones turn over in a wave
  const commons = all.value.filter(pulled => pulled.rarity === 0)
  for (const pulled of commons) {
    setTimeout(() => { if (mine === run) turned.value = new Set([...turned.value, pulled.key]) }, reduced ? 0 : (pulled.row + pulled.column) * 40)
  }
  await wait(commons.length ? (boosters.value.length + 5) * 40 + 250 : 0)

  // Then the rare ones, one after the other, half a second apart, from the least rare to the rarest:
  // each rises and glows face down, turns over, and its face flares as a card does at the Altar
  // when it turns foil (the rarest, as when it is synthesised), in a flash of its colour
  const chain = all.value.filter(pulled => pulled.rarity > 0)
    .sort((a, b) => a.rarity - b.rarity || rank[b.card.tier] - rank[a.card.tier] || Number(a.card.foil) - Number(b.card.foil))
  let at = 0
  const reveals = chain.map((pulled, index) => {
    const last = index === chain.length - 1
    const start = at
    // The rarest of all waits a beat longer
    at += last ? 0 : 500
    return new Promise<void>(done => setTimeout(() => {
      if (mine !== run) return done()
      void reveal(pulled, mine, last && pulled.rarity === 2).then(done)
    }, start + (last && pulled.rarity === 2 && index > 0 ? 300 : 0)))
  })
  await Promise.all(reveals)
  if (mine === run) phase.value = 'revealed'
}

/** One rare card: it rises and glows face down, turns over, and flares. */
async function reveal(pulled: Pulled, mine: number, grand: boolean) {
  charging.value = new Set([...charging.value, pulled.key])
  await wait(grand ? 650 : 320)
  if (mine !== run) return
  const rest = new Set(charging.value)
  rest.delete(pulled.key)
  charging.value = rest
  turned.value = new Set([...turned.value, pulled.key])
  // The face shows from the middle of the turn: it flares then
  await wait(220)
  if (mine !== run) return
  const element = cardElement(pulled)
  const face = element?.querySelector<HTMLElement>('.opening-card__face--front .game-card')
  const tint = looks(pulled).tint
  if (face && !reduced) flare(face, tint, pulled.rarity === 2)
  if (element) {
    sparks?.emit(local(element), {
      count: pulled.rarity === 2 ? 64 : 30, colours: looks(pulled).sparks as unknown as string[],
      speed: pulled.rarity === 2 ? 680 : 420, size: pulled.rarity === 2 ? 8 : 6, lifespan: 0.75,
    })
  }
  light([pulled])
  backdrop?.surge(pulled.rarity === 2 ? 0.7 : 0.3)
  if (pulled.rarity === 2) shake(grand ? 12 : 7)
  await wait(500)
}

/** The flare of a card's face, as at the Altar: a glow that builds, a white flash, then it settles. */
function flare(face: HTMLElement, tint: string, grand: boolean) {
  const glow = `rgba(${tint}, .8)`, none = `0 0 0 rgba(${tint}, 0), 0 0 0 rgba(${tint}, 0)`
  const timeline = gsap.timeline({ onComplete: () => { gsap.set(face, { clearProps: 'filter,boxShadow,scale' }) } })
  if (grand) {
    timeline
      .fromTo(face, { filter: 'brightness(1) saturate(1)', scale: 1, boxShadow: none }, { filter: 'brightness(2) saturate(1.6)', scale: 1.08, boxShadow: `0 0 30px ${glow}, 0 0 60px ${glow}`, duration: 0.18, ease: 'power2.in' })
      .to(face, { filter: 'brightness(4) saturate(2.2)', scale: 1.22, boxShadow: `0 0 70px ${glow}, 0 0 130px ${glow}`, duration: 0.14, ease: 'power2.out' })
      .to(face, { filter: 'brightness(1.25) saturate(1.15)', scale: 1, boxShadow: `0 0 26px ${glow}, 0 0 54px rgba(${tint}, .35)`, duration: 0.6, ease: 'elastic.out(1, 0.5)' })
      .to(face, { filter: 'brightness(1) saturate(1)', boxShadow: none, duration: 0.5, ease: 'power2.out' })
  } else {
    timeline
      .fromTo(face, { filter: 'brightness(1) saturate(1)', scale: 1, boxShadow: none }, { filter: 'brightness(1.8) saturate(1.5)', scale: 1.05, boxShadow: `0 0 22px ${glow}, 0 0 44px ${glow}`, duration: 0.2, ease: 'power2.in' })
      .to(face, { filter: 'brightness(3) saturate(2)', scale: 1.1, boxShadow: `0 0 40px ${glow}, 0 0 76px ${glow}`, duration: 0.1, ease: 'power2.out' })
      .to(face, { filter: 'brightness(1) saturate(1)', scale: 1, boxShadow: none, duration: 0.45, ease: 'power2.out' })
  }
}

/** Everything at once (« Passer », or a touch during the reveal). */
function hurry() {
  run++
  charging.value = new Set()
  if (scene && (phase.value === 'arriving' || phase.value === 'sealed')) void scene.open(0.01)
  shown.value = new Set(all.value.map(pulled => pulled.key))
  turned.value = new Set(all.value.map(pulled => pulled.key))
  phase.value = 'revealed'
  auraSources.length = 0
  void nextTick(() => light(all.value.filter(pulled => pulled.rarity > 0)))
}

let openWhenReady = false
/** One action for a touch on the stage, Space or Enter: whatever comes next. */
function advance() {
  if (phase.value === 'arriving') openWhenReady = true
  else if (phase.value === 'sealed') void open()
  else if (phase.value === 'revealing') hurry()
}

function onKey(event: KeyboardEvent) {
  // Escape closes a card's detailed view first (GameCard handles it), the opening only then
  if (event.key === 'Escape') { if (!document.querySelector('.floating-card-wrapper')) { event.preventDefault(); emit('close') } }
  else if ((event.key === ' ' || event.key === 'Enter') && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); advance() }
}

const dialog = ref<HTMLElement>()
let returnFocus: HTMLElement | null = null
let resizer: ResizeObserver | undefined
let releaseWork: (() => void) | undefined
onMounted(async () => {
  returnFocus = document.activeElement as HTMLElement | null
  // Only the opening is drawn while it is shown: the page behind is hidden, the background
  // preparation of the 3D places waits
  document.documentElement.classList.add('booster-opening-open')
  releaseWork = holdWork()
  window.addEventListener('keydown', onKey)
  dialog.value?.focus()
  for (const pulled of all.value) {
    const src = pulled.card.gameData?.img
    if (typeof src === 'string' && src) new Image().src = src
  }
  void cardBackUrls().then(urls => { backs.value = urls })
  layout()
  await nextTick()
  resizer = new ResizeObserver(() => { layout(); void nextTick(() => { placePacks(); auras?.measure() }) })
  if (stage.value) resizer.observe(stage.value)
  if (backdropCanvas.value && !reduced) backdrop = createBackdrop(backdropCanvas.value)
  if (auraCanvas.value && burstCanvas.value && !reduced) auras = createAuras(auraCanvas.value, burstCanvas.value)
  if (!reduced && canvas.value) {
    try {
      const built = await (await import('~/utils/boosterPack/scene')).createPacksScene(canvas.value, {
        name: t('collection.opening.pack.name'), subtitle: t('collection.opening.pack.subtitle'),
        kind: t('collection.opening.pack.kind'), line: t('collection.opening.pack.line'),
      }, boosters.value.length, { reduced })
      // Closed while the scene was being built: it must not outlive the opening (its renderer, its loop).
      if (unmounted) { built.dispose(); return }
      scene = built
    } catch {
      degraded.value = true
    }
  } else degraded.value = true
  if (unmounted) return
  placePacks()
  if (sparkCanvas.value && !reduced) sparks = createSparks(sparkCanvas.value)
  ready.value = true
  if (scene) await scene.enter()
  if (phase.value === 'arriving') phase.value = 'sealed'
  if (openWhenReady) void open()
})
let unmounted = false
onBeforeUnmount(() => {
  unmounted = true
  run++
  window.removeEventListener('keydown', onKey)
  document.documentElement.classList.remove('booster-opening-open')
  releaseWork?.()
  resizer?.disconnect()
  scene?.dispose()
  sparks?.dispose()
  backdrop?.dispose()
  auras?.dispose()
  returnFocus?.focus?.()
})

const hint = computed(() => phase.value === 'sealed' ? t('collection.opening.hintOpen') : phase.value === 'revealing' ? t('collection.opening.hintHurry') : '')
const when = computed(() => new Date(props.openedAt).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }))
const announced = computed(() => phase.value === 'revealed'
  ? all.value.map(pulled => pulled.card.name + (pulled.card.foil ? ` (${t('collection.opening.foil')})` : '')).join(', ')
  : '')
</script>

<template>
  <Teleport to="body">
    <div ref="dialog" class="booster-opening" role="dialog" aria-modal="true" :aria-label="t('collection.opening.title')" tabindex="-1">
      <div class="booster-opening__veil" aria-hidden="true" />
      <canvas ref="backdropCanvas" class="booster-opening__wall" :class="{ 'is-dim': phase === 'revealing' || phase === 'revealed' }" aria-hidden="true" />

      <header class="booster-opening__bar">
        <div v-if="phase === 'revealed'" class="booster-opening__heading">
          <h2>{{ t('collection.opening.summaryTitle') }}</h2>
          <p>{{ t('collection.opening.summaryLine', { packs: boosters.length, count: total, when }, boosters.length) }}</p>
        </div>
        <span class="booster-opening__spacer" />
        <RunicButton v-if="phase !== 'revealed'" size="sm" variant="secondary" @click="hurry">{{ t('collection.opening.skip') }}</RunicButton>
        <RunicButton v-if="phase === 'revealed'" size="sm" @click="emit('close')">{{ t('collection.opening.toVault') }}</RunicButton>
        <RunicButton v-else size="sm" variant="secondary" @click="emit('close')">{{ t('collection.opening.close') }}</RunicButton>
      </header>

      <section ref="stage" class="booster-opening__stage" :class="{ 'is-sealed': phase === 'sealed' }" @pointermove="pointer" @pointerleave="scene?.setPointer(-1, -1)" @click="advance">
        <canvas ref="auraCanvas" class="booster-opening__auras" aria-hidden="true" />
        <div ref="field" class="booster-opening__field" @scroll.passive="placePacks(); auras?.measure()">
          <div class="booster-opening__board" :style="{ width: `${board.width}px`, height: `${board.height}px`, '--opening-card': `${cardWidth}px` }">
            <template v-if="degraded && ready && (phase === 'arriving' || phase === 'sealed')">
              <div v-for="(lane, i) in lanes" :key="`p${i}`" class="booster-opening__plain" aria-hidden="true"
                :style="{ left: `${heart.x + (i - (lanes.length - 1) / 2) * cardWidth * 0.5}px`, top: `${heart.y}px`, height: `${cardWidth * 1.4}px`, transform: `translate(-50%, -50%) rotate(${lane.packTurn}deg)` }">
                <span>{{ t('collection.opening.packName') }}</span>
              </div>
            </template>
            <template v-if="phase === 'revealing' || phase === 'revealed'">
              <div v-for="pulled in all" :key="pulled.key" class="booster-opening__card" :data-key="pulled.key" :data-rarity="pulled.rarity"
                :style="{ left: `${places[pulled.key]?.left}px`, top: `${places[pulled.key]?.top}px`, zIndex: places[pulled.key]?.z, '--turn': `${places[pulled.key]?.turn}deg`, '--scale': cardWidth / native.width }">
                <OpeningCard :card="pulled.card" :back="backs?.[pulled.card.tier]" :rarity="pulled.rarity" :revealed="turned.has(pulled.key)" :charging="charging.has(pulled.key)"
                  :shown="shown.has(pulled.key)" :inspectable="phase === 'revealed'" />
              </div>
            </template>
          </div>
        </div>
        <canvas v-show="!degraded" ref="canvas" class="booster-opening__packs" aria-hidden="true" />
        <canvas ref="burstCanvas" class="booster-opening__bursts" aria-hidden="true" />
        <canvas ref="sparkCanvas" class="booster-opening__sparks" aria-hidden="true" />
        <div class="booster-opening__flash" :class="{ 'is-on': flash }" aria-hidden="true" />
        <div v-if="phase === 'sealed' || phase === 'revealing'" class="booster-opening__foot">
          <p class="booster-opening__hint">{{ hint }}</p>
          <RunicButton v-if="phase === 'sealed'" size="md" @click.stop="open">{{ t('collection.opening.open') }}</RunicButton>
        </div>
        <p class="sr-only" aria-live="polite">{{ announced }}</p>
      </section>
    </div>
  </Teleport>
</template>

<style>
/* While an opening is shown, the page behind it is not drawn at all */
html.booster-opening-open #__nuxt { visibility: hidden; content-visibility: hidden; }
html.booster-opening-open { overflow: hidden; }
</style>

<style scoped>
.booster-opening {
  /* Under a card's detailed view (GameCard, z-index 999 and up), over the page (hidden while it is shown) */
  position: fixed; inset: 0; z-index: 990; display: flex; flex-direction: column; outline: none; overflow: hidden;
  color: #ede0c4; font-family: "Crimson Text", Georgia, serif;
}
.booster-opening__veil { position: absolute; inset: 0; z-index: -2; background: #070404; }
.booster-opening__wall { position: absolute; inset: 0; z-index: -1; width: 100%; height: 100%; animation: veil .6s ease-out; transition: opacity 1.2s ease; }
/* Once the cards are out, the wall steps back behind them */
.booster-opening__wall.is-dim { opacity: .62; }
@keyframes veil { from { opacity: 0; } }
.booster-opening__bar { display: flex; align-items: center; gap: 10px; min-height: 64px; padding: 12px clamp(14px, 3vw, 28px); position: relative; z-index: 6; }
.booster-opening__heading h2 { margin: 0; font: 700 clamp(1.2rem, 2.4vw, 1.7rem)/1.15 Cinzel, Georgia, serif; letter-spacing: .06em; text-shadow: 0 2px 8px #000; }
.booster-opening__heading p { margin: 2px 0 0; color: #cdb89a; font-style: italic; text-shadow: 0 1px 4px #000; }
.booster-opening__spacer { flex: 1; }

.booster-opening__stage { position: relative; flex: 1; min-height: 0; user-select: none; -webkit-tap-highlight-color: transparent; }
.booster-opening__stage.is-sealed { cursor: pointer; }
.booster-opening__auras { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; }
.booster-opening__field { position: absolute; inset: 0; overflow: hidden; z-index: 1; }
.booster-opening__board { position: relative; }
.booster-opening__card {
  position: absolute; transform: rotate(var(--turn)) scale(var(--scale, 1));
}
.booster-opening__plain {
  position: absolute; aspect-ratio: 512 / 800;
  display: grid; place-items: center; border-radius: 4px; border: 1px solid #c8955a;
  background: linear-gradient(160deg, #5a1414, #140506); box-shadow: 0 0 30px rgba(232, 167, 100, .25);
  font: 700 .8rem/1 Cinzel, Georgia, serif; letter-spacing: .2em; color: #f0c27e;
}
.booster-opening__packs { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2; }
.booster-opening__bursts { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3; }
.booster-opening__sparks { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3; }
.booster-opening__flash {
  position: absolute; inset: -10%; pointer-events: none; opacity: 0; transition: opacity .7s ease-out; z-index: 4;
  background: radial-gradient(circle at 50% 50%, rgba(255, 240, 210, .5), rgba(255, 140, 70, .18) 35%, transparent 70%);
}
.booster-opening__flash.is-on { opacity: 1; transition: opacity .06s; }
.booster-opening__foot {
  position: absolute; left: 0; right: 0; bottom: 0; z-index: 5; display: grid; justify-items: center; gap: 10px; padding: 0 16px 22px; pointer-events: none;
}
.booster-opening__foot > * { pointer-events: auto; }
.booster-opening__hint { margin: 0; font-style: italic; font-size: 1.1rem; color: #e2d0b2; text-shadow: 0 1px 4px #000, 0 0 12px #000; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
