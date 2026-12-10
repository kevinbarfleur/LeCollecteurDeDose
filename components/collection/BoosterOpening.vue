<script setup lang="ts">
import gsap from 'gsap'
import OpeningCard from '~/components/collection/OpeningCard.vue'
import type { Card, CardTier } from '~/types/card'
import type { PacksScene } from '~/utils/boosterPack/scene'
import { createSparks, type Sparks } from '~/utils/boosterPack/particles'
import { createBackdrop, type Backdrop } from '~/utils/boosterPack/backdrop'
import { resolveSeasonCard } from '~/utils/staticCardCatalog'

// An opening replayed in the Coffre, all its boosters at once. They stand in a grid, one row per
// booster, each where its five cards will lie, over a slow vortex of black, blood and ember. A touch
// (or Space): every pack strains together, trembling harder and harder, then each gives in a burst
// of sparks; the cards materialize row after row, face down; the common ones turn over in a wave,
// then the rare ones strain in their light and turn, the rarest last, and keep an aura. The packs
// are one WebGL scene over the grid (utils/boosterPack); without WebGL, or with reduced motion, the
// same steps without the 3D.

type Drawn = { uid: number, foil: boolean, tier: CardTier, descriptor: Card | null }
const props = defineProps<{ packs: Drawn[][], openedAt: string }>()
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
  // In each row, the rarest at the end
  .sort((a, b) => a.rarity - b.rarity || rank[b.card.tier] - rank[a.card.tier])
  .map((pulled, column) => ({ ...pulled, key: `${row}-${column}`, row, column }))))
const all = computed(() => boosters.value.flat())
const total = computed(() => all.value.length)

const reduced = import.meta.client && matchMedia('(prefers-reduced-motion: reduce)').matches
type Phase = 'arriving' | 'sealed' | 'opening' | 'revealing' | 'revealed'
const phase = ref<Phase>('arriving')
const turned = ref<Set<string>>(new Set())
const charging = ref<Set<string>>(new Set())
const appearing = ref<Set<string>>(new Set())
const present = ref<Set<string>>(new Set())
const materializing = (key: string) => reduced ? undefined : appearing.value.has(key) ? true : present.value.has(key) ? undefined : false

// ---- The grid: as large as the screen allows, one row of five per booster ----
const stage = ref<HTMLElement>()
const grid = ref<HTMLElement>()
const columns = ref(1)
const cardWidth = ref(140)
const GAP = 10, LANE_GAP_X = 34, LANE_GAP_Y = 22, PAD = 24
function layout() {
  const box = stage.value?.getBoundingClientRect()
  if (!box) return
  const n = Math.max(1, boosters.value.length)
  let best = { columns: 1, width: 0 }
  for (let c = 1; c <= Math.min(3, n); c++) {
    const rows = Math.ceil(n / c)
    const byHeight = (box.height - 2 * PAD - 110 - (rows - 1) * LANE_GAP_Y) / rows / 1.4
    const byWidth = ((box.width - 2 * PAD - (c - 1) * LANE_GAP_X) / c - 4 * GAP) / 5
    const width = Math.min(byHeight, byWidth)
    if (width > best.width) best = { columns: c, width }
  }
  // Too small to fit: one column, as wide as the screen allows, and the grid scrolls
  if (best.width < 72) best = { columns: 1, width: Math.max(56, ((box.width - 2 * PAD) - 4 * GAP) / 5) }
  columns.value = best.columns
  cardWidth.value = Math.floor(Math.min(best.width, 180))
}

// ---- The packs' scene, the sparks, the vortex ----
const canvas = ref<HTMLCanvasElement>()
const sparkCanvas = ref<HTMLCanvasElement>()
const backdropCanvas = ref<HTMLCanvasElement>()
let scene: PacksScene | undefined
let sparks: Sparks | undefined
let backdrop: Backdrop | null = null
const degraded = ref(false)
const ready = ref(false)
const flash = ref(false)
const SPARKS = { crumbs: ['#fff6e2', '#e8a764', '#f0c27e'], burst: ['#ffffff', '#fff6e2', '#f0c27e', '#e8a764', '#c8955a', '#b0281e'] }
const TIER_SPARKS: Record<string, string[]> = {
  T0: ['#fff2c4', '#e9be5c', '#f6d98a'], T1: ['#eadcff', '#b08ce6', '#cdb4f5'],
  T2: ['#dcefff', '#78aad2', '#a9cbe6'], T3: ['#f1ece4', '#c4bcb0', '#9a9288'],
}

/** A box relative to the stage. */
function local(element: Element) {
  const box = stage.value!.getBoundingClientRect(), r = element.getBoundingClientRect()
  return { x: r.left - box.left, y: r.top - box.top, width: r.width, height: r.height }
}
function placePacks() {
  if (!scene || !grid.value) return
  scene.setSlots([...grid.value.querySelectorAll('.booster-opening__lane')].map(local))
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
const slotOf = (pulled: Pulled) => grid.value?.querySelector<HTMLElement>(`[data-key="${pulled.key}"]`)

/** Every pack strains and gives; the cards materialize, then turn over. */
async function open() {
  if (phase.value !== 'sealed') return
  const mine = ++run
  phase.value = 'opening'
  if (scene) {
    let owed = 0
    await scene.open(0.95, progress => {
      owed += (0.15 + progress * 0.9) * boosters.value.length
      if (owed < 1 || !sparks || !scene) return
      for (let i = 0; i < Math.floor(owed); i++) {
        sparks.emit(scene.packRect(Math.floor(Math.random() * boosters.value.length)), { count: 1, colours: SPARKS.crumbs, speed: 80, size: 4, lifespan: 0.45 })
      }
      owed -= Math.floor(owed)
    }, i => {
      sparks?.emit(scene!.packRect(i), { count: 70, colours: SPARKS.burst, speed: 900, size: 8, lifespan: 0.55, fill: true })
      backdrop?.surge(0.18)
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

  // The cards materialize, row after row
  if (!reduced) {
    await wait(100)
    const rows = boosters.value
    for (const row of rows) {
      for (const pulled of row) {
        setTimeout(() => {
          if (mine !== run) return
          appearing.value = new Set([...appearing.value, pulled.key])
          const slot = slotOf(pulled)
          if (!slot) return
          sparks?.emit(local(slot), { count: 14, colours: TIER_SPARKS[pulled.card.tier] ?? TIER_SPARKS.T3!, speed: 220, size: 5, lifespan: 0.45 })
          gsap.fromTo(slot, { scale: 0.82, rotation: (Math.random() - 0.5) * 8 }, { scale: 1, rotation: 0, duration: 0.55, ease: 'elastic.out(1, 0.45)' })
        }, pulled.row * 70 + pulled.column * 45)
      }
    }
    await wait(rows.length * 70 + 5 * 45 + 480)
  }
  if (mine !== run) return

  // The common ones turn over in a wave across the grid
  const commons = all.value.filter(pulled => pulled.rarity === 0)
  for (const pulled of commons) {
    setTimeout(() => { if (mine === run) turned.value = new Set([...turned.value, pulled.key]) }, reduced ? 0 : (pulled.row + pulled.column) * 40)
  }
  await wait(commons.length ? (boosters.value.length + 5) * 40 + 250 : 0)

  // Then the rare ones, all together, the rarest last
  for (const level of [1, 2] as const) {
    const rares = all.value.filter(pulled => pulled.rarity === level)
    if (!rares.length || mine !== run) continue
    charging.value = new Set(rares.map(pulled => pulled.key))
    await wait(level === 2 ? 1000 : 480)
    if (mine !== run) return
    charging.value = new Set()
    turned.value = new Set([...turned.value, ...rares.map(pulled => pulled.key)])
    for (const pulled of rares) {
      const slot = slotOf(pulled)
      if (slot) sparks?.emit(local(slot), {
        count: level === 2 ? 60 : 26, colours: TIER_SPARKS[pulled.card.foil && pulled.card.tier !== 'T0' ? 'T1' : pulled.card.tier] ?? TIER_SPARKS.T3!,
        speed: level === 2 ? 620 : 380, size: level === 2 ? 8 : 6, lifespan: 0.7,
      })
    }
    backdrop?.surge(level === 2 ? 0.8 : 0.35)
    if (level === 2) shake(10)
    await wait(level === 2 ? 700 : 420)
  }
  if (mine === run) phase.value = 'revealed'
}

/** Everything at once (« Passer », or a touch during the reveal). */
function hurry() {
  run++
  charging.value = new Set()
  appearing.value = new Set()
  present.value = new Set(all.value.map(pulled => pulled.key))
  turned.value = new Set(all.value.map(pulled => pulled.key))
  if (scene && (phase.value === 'arriving' || phase.value === 'sealed')) void scene.open(0.01)
  phase.value = 'revealed'
}

function landed(key: string) {
  present.value = new Set([...present.value, key])
  const rest = new Set(appearing.value)
  rest.delete(key)
  appearing.value = rest
}

/** One action for a touch on the stage, Space or Enter: whatever comes next. */
let openWhenReady = false
function advance() {
  if (phase.value === 'arriving') openWhenReady = true
  else if (phase.value === 'sealed') void open()
  else if (phase.value === 'revealing') hurry()
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.preventDefault(); emit('close') }
  else if ((event.key === ' ' || event.key === 'Enter') && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); advance() }
}

const dialog = ref<HTMLElement>()
let returnFocus: HTMLElement | null = null
let resizer: ResizeObserver | undefined
onMounted(async () => {
  returnFocus = document.activeElement as HTMLElement | null
  document.documentElement.style.overflow = 'hidden'
  window.addEventListener('keydown', onKey)
  dialog.value?.focus()
  for (const pulled of all.value) {
    const src = pulled.card.gameData?.img
    if (typeof src === 'string' && src) new Image().src = src
  }
  layout()
  await nextTick()
  resizer = new ResizeObserver(() => { layout(); void nextTick(placePacks) })
  if (stage.value) resizer.observe(stage.value)
  if (backdropCanvas.value && !reduced) backdrop = createBackdrop(backdropCanvas.value)
  if (!reduced && canvas.value) {
    try {
      scene = await (await import('~/utils/boosterPack/scene')).createPacksScene(canvas.value, {
        name: t('collection.opening.pack.name'), subtitle: t('collection.opening.pack.subtitle'),
        kind: t('collection.opening.pack.kind'), line: t('collection.opening.pack.line'),
      }, boosters.value.length, { reduced })
    } catch {
      degraded.value = true
    }
  } else degraded.value = true
  placePacks()
  if (sparkCanvas.value && !reduced) sparks = createSparks(sparkCanvas.value)
  ready.value = true
  if (scene) await scene.enter()
  if (phase.value === 'arriving') phase.value = 'sealed'
  if (openWhenReady) void open()
})
onBeforeUnmount(() => {
  run++
  window.removeEventListener('keydown', onKey)
  document.documentElement.style.overflow = ''
  resizer?.disconnect()
  scene?.dispose()
  sparks?.dispose()
  backdrop?.dispose()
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
      <canvas ref="backdropCanvas" class="booster-opening__vortex" :class="{ 'is-dim': phase === 'revealing' || phase === 'revealed' }" aria-hidden="true" />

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
        <div class="booster-opening__flash" :class="{ 'is-on': flash }" aria-hidden="true" />
        <div ref="grid" class="booster-opening__grid" :style="{ '--card': `${cardWidth}px`, '--columns': columns }" @scroll.passive="placePacks">
          <div v-for="(row, r) in boosters" :key="r" class="booster-opening__lane">
            <div v-if="degraded && ready && (phase === 'arriving' || phase === 'sealed')" class="booster-opening__plain" aria-hidden="true">
              <span>{{ t('collection.opening.packName') }}</span>
            </div>
            <template v-if="phase === 'revealing' || phase === 'revealed'">
              <div v-for="pulled in row" :key="pulled.key" class="booster-opening__slot" :data-key="pulled.key">
                <OpeningCard :card="pulled.card" :rarity="pulled.rarity" :revealed="turned.has(pulled.key)" :charging="charging.has(pulled.key)"
                  :materializing="materializing(pulled.key)" @materialized="landed(pulled.key)" />
              </div>
            </template>
          </div>
        </div>
        <canvas v-show="!degraded" ref="canvas" class="booster-opening__packs" aria-hidden="true" />
        <canvas ref="sparkCanvas" class="booster-opening__sparks" aria-hidden="true" />
        <div v-if="phase === 'sealed' || phase === 'revealing'" class="booster-opening__foot">
          <p class="booster-opening__hint">{{ hint }}</p>
          <RunicButton v-if="phase === 'sealed'" size="md" @click.stop="open">{{ t('collection.opening.open') }}</RunicButton>
        </div>
        <p class="sr-only" aria-live="polite">{{ announced }}</p>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.booster-opening {
  position: fixed; inset: 0; z-index: 9000; display: flex; flex-direction: column; outline: none; overflow: hidden;
  color: #ede0c4; font-family: "Crimson Text", Georgia, serif;
}
.booster-opening__veil {
  position: absolute; inset: 0; z-index: -2;
  background: radial-gradient(ellipse at 50% 50%, #2a0a0c, #070203 75%);
  animation: veil .3s ease-out;
}
.booster-opening__vortex { position: absolute; inset: 0; z-index: -1; width: 100%; height: 100%; image-rendering: pixelated; animation: veil .6s ease-out; transition: opacity 1.2s ease; }
/* Once the cards are out, the vortex steps back behind them */
.booster-opening__vortex.is-dim { opacity: .5; }
@keyframes veil { from { opacity: 0; } }
.booster-opening__bar { display: flex; align-items: center; gap: 10px; min-height: 64px; padding: 12px clamp(14px, 3vw, 28px); position: relative; z-index: 4; }
.booster-opening__heading h2 { margin: 0; font: 700 clamp(1.2rem, 2.4vw, 1.7rem)/1.15 Cinzel, Georgia, serif; letter-spacing: .06em; text-shadow: 0 2px 8px #000; }
.booster-opening__heading p { margin: 2px 0 0; color: #cdb89a; font-style: italic; text-shadow: 0 1px 4px #000; }
.booster-opening__spacer { flex: 1; }

.booster-opening__stage { position: relative; flex: 1; min-height: 0; user-select: none; -webkit-tap-highlight-color: transparent; }
.booster-opening__stage.is-sealed { cursor: pointer; }
.booster-opening__grid {
  position: absolute; inset: 0; overflow-y: auto; padding: 24px 24px 96px;
  display: grid; grid-template-columns: repeat(var(--columns), auto); justify-content: center; align-content: center;
  gap: 22px 34px;
}
.booster-opening__lane {
  position: relative; display: flex; gap: 10px;
  width: calc(var(--card) * 5 + 40px); height: calc(var(--card) * 1.4);
  --opening-card: var(--card);
}
.booster-opening__slot { position: relative; }
.booster-opening__plain {
  position: absolute; left: 50%; top: 0; height: 100%; aspect-ratio: 512 / 800; translate: -50% 0;
  display: grid; place-items: center; border-radius: 4px; border: 1px solid #c8955a;
  background: linear-gradient(160deg, #5a1414, #140506); box-shadow: 0 0 30px rgba(232, 167, 100, .25);
  font: 700 .8rem/1 Cinzel, Georgia, serif; letter-spacing: .2em; color: #f0c27e;
}
.booster-opening__packs { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }
.booster-opening__sparks { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2; }
.booster-opening__flash {
  position: absolute; inset: -10%; pointer-events: none; opacity: 0; transition: opacity .7s ease-out; z-index: 3;
  background: radial-gradient(circle at 50% 50%, rgba(255, 240, 210, .55), rgba(255, 140, 70, .2) 35%, transparent 70%);
}
.booster-opening__flash.is-on { opacity: 1; transition: opacity .06s; }
.booster-opening__foot {
  position: absolute; left: 0; right: 0; bottom: 0; z-index: 4; display: grid; justify-items: center; gap: 10px; padding: 0 16px 22px; pointer-events: none;
}
.booster-opening__foot > * { pointer-events: auto; }
.booster-opening__hint { margin: 0; font-style: italic; font-size: 1.1rem; color: #e2d0b2; text-shadow: 0 1px 4px #000, 0 0 12px #000; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (max-width: 640px) {
  .booster-opening__grid { padding: 16px 10px 96px; gap: 16px; }
  .booster-opening__lane { gap: 6px; width: calc(var(--card) * 5 + 24px); }
}
</style>
