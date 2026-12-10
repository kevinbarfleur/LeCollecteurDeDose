<script setup lang="ts">
import gsap from 'gsap'
import GameCard from '~/components/card/GameCard.vue'
import OpeningCard from '~/components/collection/OpeningCard.vue'
import type { Card, CardTier } from '~/types/card'
import type { PackScene } from '~/utils/boosterPack/scene'
import { createSparks, type Sparks } from '~/utils/boosterPack/particles'
import { resolveSeasonCard } from '~/utils/staticCardCatalog'

// An opening replayed in the Coffre: its boosters one after the other. A pack drops in; a touch (or
// Space) makes it strain and burst; its five cards fly out face down and turn over, the rarest last
// and with a moment of suspense; the next pack follows. At the end, or at any time with « Passer »,
// the whole opening laid out, its best cards first. The pack is a small WebGL scene (utils/boosterPack);
// without WebGL, or with reduced motion, the same steps without the 3D.

type Drawn = { uid: number, foil: boolean, tier: CardTier, descriptor: Card | null }
const props = defineProps<{ packs: Drawn[][], openedAt: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

type Pulled = { key: string, card: Card, rarity: 0 | 1 | 2 }
const rank: Record<CardTier, number> = { T0: 0, T1: 1, T2: 2, T3: 3 }
const rarityOf = (card: Card): 0 | 1 | 2 => card.tier === 'T0' || (card.tier === 'T1' && card.foil) ? 2 : card.tier === 'T1' || card.foil ? 1 : 0
const boosters = computed<Pulled[][]>(() => props.packs.map((pack, p) => pack
  .map((drawn, i) => {
    const card = resolveSeasonCard(drawn)
    return card ? { key: `${p}-${i}`, card: { ...card, foil: drawn.foil }, rarity: rarityOf({ ...card, foil: drawn.foil }) } : undefined
  })
  .filter((pulled): pulled is Pulled => Boolean(pulled))
  // The rarest come last, for the suspense; among equals, the stronger tier last
  .sort((a, b) => a.rarity - b.rarity || rank[b.card.tier] - rank[a.card.tier])))
const best = computed(() => boosters.value.flat().filter(pulled => pulled.rarity > 0)
  .sort((a, b) => b.rarity - a.rarity || rank[a.card.tier] - rank[b.card.tier] || Number(b.card.foil) - Number(a.card.foil)))
const total = computed(() => boosters.value.reduce((sum, pack) => sum + pack.length, 0))

const reduced = import.meta.client && matchMedia('(prefers-reduced-motion: reduce)').matches
const index = ref(0)
type Phase = 'arriving' | 'sealed' | 'opening' | 'revealing' | 'revealed' | 'summary'
const phase = ref<Phase>(props.packs.length ? 'arriving' : 'summary')
const turned = ref<Set<string>>(new Set())
const charging = ref<string>()
// Cards of the current booster that are materializing, and those already there
const appearing = ref<Set<string>>(new Set())
const present = ref<Set<string>>(new Set())
const materializing = (key: string) => reduced ? undefined : appearing.value.has(key) ? true : present.value.has(key) ? undefined : false
const current = computed(() => boosters.value[index.value] ?? [])
const last = computed(() => index.value >= boosters.value.length - 1)

// ---- The pack's scene ----
const canvas = ref<HTMLCanvasElement>()
const stage = ref<HTMLElement>()
const tray = ref<HTMLElement>()
let scene: PackScene | undefined
const degraded = ref(false)
const ready = ref(false)
const flash = ref(false)
const sparkCanvas = ref<HTMLCanvasElement>()
let sparks: Sparks | undefined
const SPARK_COLOURS = { crumbs: ['#fff6e2', '#e8a764', '#f0c27e'], burst: ['#ffffff', '#fff6e2', '#f0c27e', '#e8a764', '#c8955a'] }
const TIER_SPARKS: Record<string, string[]> = {
  T0: ['#fff2c4', '#e9be5c', '#f6d98a'], T1: ['#eadcff', '#b08ce6', '#cdb4f5'],
  T2: ['#dcefff', '#78aad2', '#a9cbe6'], T3: ['#f1ece4', '#c4bcb0', '#9a9288'],
}

function pointer(event: PointerEvent) {
  const box = stage.value?.getBoundingClientRect()
  if (!box || !scene) return
  scene.setPointer(((event.clientX - box.left) / box.width) * 2 - 1, -(((event.clientY - box.top) / box.height) * 2 - 1))
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, reduced ? Math.min(ms, 60) : ms))
let run = 0

async function arrive() {
  const mine = ++run
  phase.value = 'arriving'
  turned.value = new Set()
  appearing.value = new Set()
  present.value = new Set()
  charging.value = undefined
  if (scene) await scene.enter()
  if (mine === run && phase.value === 'arriving') phase.value = 'sealed'
}

/** The pack strains and gives; its cards materialize one by one, then turn over. */
async function open() {
  if (phase.value !== 'sealed') return
  const mine = ++run
  phase.value = 'opening'
  if (scene) {
    // Crumbs fall from its edges while it strains, more and more
    let owed = 0
    await scene.open(0.95, progress => {
      owed += 0.25 + progress * 1.6
      if (owed < 1 || !sparks || !scene) return
      sparks.emit(scene.packRect(), { count: Math.floor(owed), colours: SPARK_COLOURS.crumbs, speed: 90, size: 5, lifespan: 0.45 })
      owed -= Math.floor(owed)
    })
    // It gives: the burst, a flash, the whole stage jolts
    const rect = scene.packRect()
    sparks?.emit(rect, { count: 110, colours: SPARK_COLOURS.burst, speed: 1100, size: 11, lifespan: 0.6, fill: true })
    if (!reduced) {
      flash.value = true
      setTimeout(() => { flash.value = false }, 70)
      shake(14)
    }
  } else await wait(220)
  if (mine !== run) return
  phase.value = 'revealing'
  await nextTick()
  // The cards appear one after the other where they will lie, each with its sparks
  const slots = tray.value ? [...tray.value.querySelectorAll<HTMLElement>('.booster-opening__slot')] : []
  const box = stage.value?.getBoundingClientRect()
  if (!reduced) {
    await wait(120)
    for (const [i, pulled] of current.value.entries()) {
      if (mine !== run) return
      appearing.value = new Set([...appearing.value, pulled.key])
      const slot = slots[i]
      if (slot && box) {
        const r = slot.getBoundingClientRect()
        sparks?.emit({ x: r.left - box.left, y: r.top - box.top, width: r.width, height: r.height },
          { count: 26, colours: TIER_SPARKS[pulled.card.tier] ?? TIER_SPARKS.T3!, speed: 260, size: 6, lifespan: 0.5 })
        gsap.fromTo(slot, { scale: 0.82, rotation: (Math.random() - 0.5) * 8 }, { scale: 1, rotation: 0, duration: 0.55, ease: 'elastic.out(1, 0.45)' })
      }
      await wait(85)
    }
    await wait(470)
  }
  // Commons turn over in a quick sweep; each rare strains first, the rarest the longest
  for (const pulled of current.value) {
    if (mine !== run) return
    if (pulled.rarity > 0 && !reduced) {
      charging.value = pulled.key
      await wait(pulled.rarity === 2 ? 950 : 420)
      if (mine !== run) return
      charging.value = undefined
    }
    turned.value = new Set([...turned.value, pulled.key])
    if (pulled.rarity > 0 && !reduced) {
      const slot = slots[current.value.indexOf(pulled)]
      if (slot && box) {
        const r = slot.getBoundingClientRect()
        sparks?.emit({ x: r.left - box.left, y: r.top - box.top, width: r.width, height: r.height },
          { count: pulled.rarity === 2 ? 90 : 40, colours: TIER_SPARKS[pulled.card.foil && pulled.card.tier !== 'T0' ? 'T1' : pulled.card.tier] ?? TIER_SPARKS.T3!, speed: pulled.rarity === 2 ? 700 : 420, size: pulled.rarity === 2 ? 10 : 7, lifespan: 0.7 })
      }
      if (pulled.rarity === 2) shake(10)
    }
    await wait(pulled.rarity ? 380 : 120)
  }
  if (mine === run) phase.value = 'revealed'
}

/** Turns everything over at once (a touch during the reveal). */
function hurry() {
  run++
  charging.value = undefined
  appearing.value = new Set()
  present.value = new Set(current.value.map(pulled => pulled.key))
  turned.value = new Set(current.value.map(pulled => pulled.key))
  phase.value = 'revealed'
}

function next() {
  if (last.value) { finish(); return }
  index.value++
  void arrive()
}

function finish() {
  run++
  phase.value = 'summary'
}

/** One action for a touch on the stage, Space or Enter: whatever comes next. */
function advance() {
  if (phase.value === 'sealed') void open()
  else if (phase.value === 'revealing') hurry()
  else if (phase.value === 'revealed') next()
}

function shake(strength = 9) {
  if (!stage.value) return
  const s = strength
  gsap.fromTo(stage.value, { x: 0, y: 0 }, { x: 0, y: 0, duration: 0.38, ease: 'none', keyframes: { x: [0, -s, s * 0.85, -s * 0.6, s * 0.4, -s * 0.2, 0], y: [0, s * 0.4, -s * 0.5, s * 0.3, -s * 0.2, 0, 0] } })
}

function landed(key: string) {
  present.value = new Set([...present.value, key])
  const rest = new Set(appearing.value)
  rest.delete(key)
  appearing.value = rest
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.preventDefault(); emit('close') }
  else if ((event.key === ' ' || event.key === 'Enter') && phase.value !== 'summary' && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); advance() }
}

const dialog = ref<HTMLElement>()
let returnFocus: HTMLElement | null = null
onMounted(async () => {
  returnFocus = document.activeElement as HTMLElement | null
  document.documentElement.style.overflow = 'hidden'
  window.addEventListener('keydown', onKey)
  dialog.value?.focus()
  // The faces are fetched before they are needed
  for (const pulled of boosters.value.flat()) {
    const src = pulled.card.gameData?.img
    if (typeof src === 'string' && src) new Image().src = src
  }
  if (phase.value === 'summary') return
  if (!reduced && canvas.value) {
    try {
      scene = await (await import('~/utils/boosterPack/scene')).createPackScene(canvas.value, {
        name: t('collection.opening.pack.name'), subtitle: t('collection.opening.pack.subtitle'),
        kind: t('collection.opening.pack.kind'), line: t('collection.opening.pack.line'),
      }, { reduced })
    } catch {
      degraded.value = true
    }
  } else degraded.value = true
  if (sparkCanvas.value && !reduced) sparks = createSparks(sparkCanvas.value)
  ready.value = true
  await arrive()
})
onBeforeUnmount(() => {
  run++
  window.removeEventListener('keydown', onKey)
  document.documentElement.style.overflow = ''
  scene?.dispose()
  sparks?.dispose()
  returnFocus?.focus?.()
})

const counter = computed(() => t('collection.opening.counter', { current: index.value + 1, total: boosters.value.length }))
const hint = computed(() => {
  if (phase.value === 'sealed') return t('collection.opening.hintOpen')
  if (phase.value === 'revealing') return t('collection.opening.hintHurry')
  if (phase.value === 'revealed') return last.value ? t('collection.opening.hintSummary') : t('collection.opening.hintNext')
  return ''
})
const when = computed(() => new Date(props.openedAt).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }))
const announced = computed(() => phase.value === 'revealed'
  ? current.value.map(pulled => pulled.card.name + (pulled.card.foil ? ` (${t('collection.opening.foil')})` : '')).join(', ')
  : '')
</script>

<template>
  <Teleport to="body">
    <div ref="dialog" class="booster-opening" role="dialog" aria-modal="true" :aria-label="t('collection.opening.title')" tabindex="-1">
      <div class="booster-opening__veil" aria-hidden="true" />

      <header class="booster-opening__bar">
        <p v-if="phase !== 'summary'" class="booster-opening__counter">{{ counter }}</p>
        <span class="booster-opening__spacer" />
        <RunicButton v-if="phase !== 'summary' && boosters.length" size="sm" variant="secondary" @click="finish">{{ t('collection.opening.skip') }}</RunicButton>
        <RunicButton size="sm" variant="secondary" @click="emit('close')">{{ t('collection.opening.close') }}</RunicButton>
      </header>

      <!-- The boosters, one after the other -->
      <section v-if="phase !== 'summary'" ref="stage" class="booster-opening__stage" @pointermove="pointer" @click="advance">
        <div class="booster-opening__flash" :class="{ 'is-on': flash }" aria-hidden="true" />
        <canvas v-show="!degraded" ref="canvas" class="booster-opening__canvas" :class="{ 'is-gone': phase === 'revealing' || phase === 'revealed' }" aria-hidden="true" />
        <div v-if="degraded && ready" class="booster-opening__plain" :class="{ 'is-open': phase !== 'arriving' && phase !== 'sealed' }" aria-hidden="true">
          <span>{{ t('collection.opening.packName') }}</span>
        </div>
        <div v-if="phase === 'revealing' || phase === 'revealed'" ref="tray" class="booster-opening__tray">
          <div v-for="pulled in current" :key="pulled.key" class="booster-opening__slot">
            <OpeningCard :card="pulled.card" :rarity="pulled.rarity" :revealed="turned.has(pulled.key)" :charging="charging === pulled.key"
              :materializing="materializing(pulled.key)" @materialized="landed(pulled.key)" />
          </div>
        </div>
        <canvas ref="sparkCanvas" class="booster-opening__sparks" aria-hidden="true" />
        <div class="booster-opening__foot">
          <p class="booster-opening__hint">{{ hint }}</p>
          <RunicButton v-if="phase === 'sealed'" size="md" @click.stop="open">{{ t('collection.opening.open') }}</RunicButton>
          <RunicButton v-else-if="phase === 'revealed'" size="md" @click.stop="next">{{ last ? t('collection.opening.toSummary') : t('collection.opening.next') }}</RunicButton>
        </div>
        <p class="sr-only" aria-live="polite">{{ announced }}</p>
      </section>

      <!-- The whole opening, its best cards first -->
      <section v-else class="booster-opening__summary">
        <header class="booster-opening__heading">
          <h2>{{ t('collection.opening.summaryTitle') }}</h2>
          <p>{{ t('collection.opening.summaryLine', { packs: boosters.length, count: total, when }, boosters.length) }}</p>
        </header>
        <div v-if="best.length" class="booster-opening__best">
          <h3>{{ t('collection.opening.best') }}</h3>
          <ul>
            <li v-for="pulled in best" :key="pulled.key" class="booster-opening__gem" :class="`booster-opening__gem--r${pulled.rarity}`">
              <GameCard :card="pulled.card" owned preview-only :show-flavour="false" />
            </li>
          </ul>
        </div>
        <p v-else class="booster-opening__none">{{ t('collection.opening.noBest') }}</p>
        <div class="booster-opening__packs">
          <section v-for="(pack, p) in boosters" :key="p" class="booster-opening__pack">
            <h3>{{ t('collection.opening.packLabel', { number: p + 1 }) }}</h3>
            <ul>
              <li v-for="pulled in pack" :key="pulled.key" :class="`booster-opening__mini--r${pulled.rarity}`">
                <GameCard :card="pulled.card" owned preview-only :show-flavour="false" />
              </li>
            </ul>
          </section>
        </div>
        <div class="booster-opening__end">
          <RunicButton size="md" @click="emit('close')">{{ t('collection.opening.toVault') }}</RunicButton>
        </div>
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
  position: absolute; inset: 0; z-index: -1;
  background:
    radial-gradient(ellipse 50% 42% at 50% 47%, rgba(150, 82, 32, .38), transparent 72%),
    radial-gradient(ellipse 80% 40% at 50% 110%, rgba(130, 26, 20, .42), transparent 70%),
    radial-gradient(ellipse at 50% 50%, rgba(10, 8, 6, .9), rgba(3, 2, 2, .97) 75%);
  backdrop-filter: blur(6px);
  animation: veil .3s ease-out;
}
@keyframes veil { from { opacity: 0; } }
.booster-opening__bar { display: flex; align-items: center; gap: 10px; padding: 14px clamp(14px, 3vw, 28px); }
.booster-opening__counter { margin: 0; font: 700 .8rem/1 Cinzel, Georgia, serif; letter-spacing: .18em; text-transform: uppercase; color: #c8955a; }
.booster-opening__spacer { flex: 1; }

.booster-opening__stage { position: relative; flex: 1; min-height: 0; cursor: pointer; user-select: none; -webkit-tap-highlight-color: transparent; }
.booster-opening__flash {
  position: absolute; inset: -10%; pointer-events: none; opacity: 0; transition: opacity .7s ease-out;
  background: radial-gradient(circle at 50% 46%, rgba(255, 240, 210, .85), rgba(255, 170, 90, .35) 28%, transparent 62%);
}
.booster-opening__flash.is-on { opacity: 1; transition: opacity .06s; }
.booster-opening__sparks { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2; }
.booster-opening__canvas { position: absolute; inset: 0; width: 100%; height: 100%; transition: opacity .35s .15s; }
.booster-opening__canvas.is-gone { opacity: 0; }
.booster-opening__plain {
  position: absolute; left: 50%; top: 46%; width: min(240px, 52vw); aspect-ratio: 512 / 800; translate: -50% -50%;
  display: grid; place-items: center; border-radius: 6px; border: 1px solid #a8743f;
  background: linear-gradient(160deg, #4a3220, #120c08); box-shadow: 0 0 50px rgba(232, 167, 100, .25);
  font: 700 1.2rem/1 Cinzel, Georgia, serif; letter-spacing: .2em; color: #e9c486; transition: opacity .3s, scale .3s;
}
.booster-opening__plain.is-open { opacity: 0; scale: 1.2; }
.booster-opening__tray {
  position: absolute; inset: 0 0 96px; display: flex; flex-wrap: wrap; align-content: center; justify-content: center;
  gap: clamp(10px, 1.6vw, 24px); padding: 0 16px; pointer-events: none;
  --opening-card: clamp(120px, 15vw, 220px);
}
.booster-opening__slot { pointer-events: auto; }
.booster-opening__foot {
  position: absolute; left: 0; right: 0; bottom: 0; display: grid; justify-items: center; gap: 10px; padding: 0 16px 26px;
  min-height: 96px; align-content: end;
}
.booster-opening__hint { margin: 0; font-style: italic; font-size: 1.1rem; color: #cdbb9c; text-shadow: 0 1px 4px #000; min-height: 1.5em; }

.booster-opening__summary { flex: 1; overflow-y: auto; padding: 4px clamp(14px, 4vw, 48px) 48px; animation: rise .4s ease-out; }
@keyframes rise { from { opacity: 0; transform: translateY(16px); } }
.booster-opening__heading { text-align: center; margin-bottom: 18px; }
.booster-opening__heading h2 { margin: 0; font: 700 clamp(1.5rem, 3vw, 2.1rem)/1.2 Cinzel, Georgia, serif; letter-spacing: .06em; text-shadow: 0 2px 8px #000; }
.booster-opening__heading p { margin: 6px 0 0; color: #b9a68e; font-style: italic; font-size: 1.1rem; }
.booster-opening h3 { margin: 0 0 12px; font: 700 .76rem/1 Cinzel, Georgia, serif; letter-spacing: .2em; text-transform: uppercase; color: #c8955a; }
.booster-opening__best { margin: 0 auto 30px; max-width: 1200px; text-align: center; }
.booster-opening ul { list-style: none; margin: 0; padding: 0; }
.booster-opening__best ul { display: flex; flex-wrap: wrap; justify-content: center; gap: 18px; }
.booster-opening__gem { width: clamp(130px, 14vw, 200px); border-radius: 10px; --card-border-radius: 10px; --card-width: 100%; --card-height: 100%; }
.booster-opening__gem--r1 { box-shadow: 0 0 22px 2px rgba(200, 149, 90, .35); }
.booster-opening__gem--r2 { box-shadow: 0 0 40px 6px rgba(233, 190, 92, .5); animation: gleam 2.4s ease-in-out infinite alternate; }
@keyframes gleam { to { box-shadow: 0 0 58px 12px rgba(233, 190, 92, .62); } }
.booster-opening__none { text-align: center; color: #a2937c; font-style: italic; margin: 0 0 24px; }
.booster-opening__packs { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 640px), 1fr)); gap: 18px 26px; max-width: 1500px; margin: 0 auto; }
.booster-opening__pack { padding: 14px; border: 1px solid rgba(74, 62, 48, .6); border-radius: 6px; background: rgba(20, 17, 14, .7); }
.booster-opening__pack ul { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
.booster-opening__pack li { min-width: 0; border-radius: 6px; --card-border-radius: 6px; --card-width: 100%; --card-height: 100%; }
.booster-opening__mini--r1 { box-shadow: 0 0 12px rgba(200, 149, 90, .45); }
.booster-opening__mini--r2 { box-shadow: 0 0 18px 2px rgba(233, 190, 92, .7); }
.booster-opening__gem :deep(.game-card-container), .booster-opening__pack :deep(.game-card-container),
.booster-opening__gem :deep(.card-tilt-container), .booster-opening__pack :deep(.card-tilt-container) { height: 100%; }
.booster-opening__end { display: flex; justify-content: center; margin-top: 30px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

@media (max-width: 640px) {
  .booster-opening__tray { --opening-card: 28vw; gap: 8px; inset: 0 0 110px; }
  .booster-opening__pack ul { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .booster-opening__counter { font-size: .7rem; letter-spacing: .12em; white-space: nowrap; }
}
</style>
