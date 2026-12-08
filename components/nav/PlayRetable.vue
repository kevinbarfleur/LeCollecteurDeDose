<script setup lang="ts">
// « Jouer », as validated in design/menu-jouer.design (proposal B): a retable. One panel of carved
// stone fixed under the cornice (a course of dentils takes the joint), an arched niche per place
// with its illustration (components/nav/art/), fluted pilasters with bronze capitals between them,
// and a common base: a sill moulding, then a runic panel of the site (RunicBox) per place with its
// name, its line and its state. Each column is a link; the one under the pointer or the focus
// lights its illustration, the bronze inlay of its arch and the gem of its keystone.
import type { AscendancyId } from '~/types/ascendancy'
import type { NavPlace } from '~/composables/useNavPlaces'
import AltarArt from '~/components/nav/art/AltarArt.vue'
import TempleArt from '~/components/nav/art/TempleArt.vue'
import LabyrinthArt from '~/components/nav/art/LabyrinthArt.vue'
import MarketArt from '~/components/nav/art/MarketArt.vue'

const props = withDefaults(defineProps<{ places: NavPlace[], worn?: AscendancyId | null, label: string }>(), { worn: null })
const emit = defineEmits<{ choose: [] }>()

const uid = useId()
const id = (name: string) => `${uid}-${name}`
const url = (name: string) => `url(#${id(name)})`
const EDGE = 24, PIL = 36, W = 230, H = 300, TOP = 40, SILL = 16, BASE = 134
const count = computed(() => props.places.length)
const TW = computed(() => EDGE * 2 + W * count.value + PIL * (count.value - 1))
const TH = TOP + H + SILL + BASE
const nicheX = (i: number) => EDGE + i * (W + PIL)
const SPRING = TOP + 113
const arch = (x: number, rx: number, ry: number, bottom = TOP + H) =>
  `M${x + W / 2 - rx} ${bottom}V${SPRING}A${rx} ${ry} 0 0 1 ${x + W / 2 + rx} ${SPRING}V${bottom}`
const dentils = computed(() => Array.from({ length: Math.floor((TW.value - 16) / 16) }, (_, i) => 10 + i * 16))
const flutes = (x: number) => [0.3, 0.5, 0.7].map(t => `M${x + PIL * t} ${TOP + 22}V${TOP + H - 16}`).join('')

const lit = ref<string | null>(null)
const root = ref<HTMLElement | null>(null)
/** Called when « Jouer » was opened from the keyboard: the focus goes to the first place. */
function focusFirst() {
  root.value?.querySelector<HTMLElement>('.retable__link')?.focus()
}
defineExpose({ focusFirst })
</script>

<template>
  <div ref="root" class="retable" role="group" :aria-label="label" :style="{ width: `${TW}px`, height: `${TH}px` }">
    <!-- the illustrations, sunk in their niches -->
    <div v-for="(place, i) in places" :key="place.id" class="retable__art" :class="{ 'is-lit': lit === place.id }"
      :style="{ left: `${nicheX(i)}px`, top: `${TOP}px`, width: `${W}px`, height: `${H}px` }" aria-hidden="true">
      <AltarArt v-if="place.id === 'altar'" />
      <TempleArt v-else-if="place.id === 'temple'" :live="place.live" />
      <MarketArt v-else-if="place.id === 'market'" :lit="lit === place.id" />
      <LabyrinthArt v-else :worn="worn" />
      <span class="retable__shade" />
    </div>

    <svg class="retable__stone" :viewBox="`0 0 ${TW} ${TH}`" :width="TW" :height="TH" aria-hidden="true">
      <defs>
        <pattern :id="id('stone')" patternUnits="userSpaceOnUse" width="90" height="90"><image href="/textures/stone.webp" width="90" height="90" /></pattern>
        <filter :id="id('lift')" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
          <feComponentTransfer><feFuncR type="linear" slope="2.6" /><feFuncG type="linear" slope="2.6" /><feFuncB type="linear" slope="2.6" /></feComponentTransfer>
        </filter>
        <linearGradient :id="id('carved')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#8a6a4e" /><stop offset=".5" stop-color="#5e4532" /><stop offset="1" stop-color="#33251a" />
        </linearGradient>
        <linearGradient :id="id('bronze')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f1c48a" /><stop offset=".5" stop-color="#b07440" /><stop offset="1" stop-color="#5e3a1e" />
        </linearGradient>
        <radialGradient :id="id('gem')" cx=".4" cy=".35" r=".7">
          <stop offset="0" stop-color="#ffd8b0" /><stop offset=".35" stop-color="#ff6a2a" /><stop offset="1" stop-color="#6a1004" />
        </radialGradient>
        <mask :id="id('niches')">
          <rect :width="TW" :height="TH" fill="#fff" />
          <path v-for="(place, i) in places" :key="place.id" :d="arch(nicheX(i), W / 2, 113) + 'Z'" fill="#000" />
        </mask>
      </defs>

      <!-- the panel of stone, cut by the niches -->
      <g :mask="url('niches')">
        <rect :width="TW" :height="TH" :fill="url('carved')" />
        <rect :width="TW" :height="TH" :fill="url('stone')" :filter="url('lift')" class="mult" />
      </g>
      <rect x=".75" y=".75" :width="TW - 1.5" :height="TH - 1.5" fill="none" stroke="#050302" stroke-width="1.5" />
      <!-- a moulded border all round, bronze inlaid, and the lower moulding the panel ends on -->
      <rect x="7" :y="TOP - 10" :width="TW - 14" :height="TH - TOP + 3" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="2.4" transform="translate(0 .8)" />
      <rect x="7" :y="TOP - 10" :width="TW - 14" :height="TH - TOP + 3" fill="none" :stroke="url('bronze')" stroke-width="1.2" />
      <path :d="`M0 ${TH - 12}H${TW}`" stroke="#050302" stroke-width="1.4" />
      <path :d="`M0 ${TH - 10.8}H${TW}`" stroke="rgba(255,226,186,.3)" stroke-width="1" />
      <path v-for="x in [7, TW - 7]" :key="`c${x}`" :d="`M${x} ${TOP - 16}L${x + 6} ${TOP - 10}L${x} ${TOP - 4}L${x - 6} ${TOP - 10}Z`" fill="#140a06" :stroke="url('bronze')" stroke-width="1.1" />

      <!-- the course of dentils under the cornice -->
      <path :d="`M0 4H${TW}`" stroke="rgba(255,226,186,.35)" stroke-width="1.2" />
      <path :d="`M0 22H${TW}M0 26H${TW}`" stroke="#050302" stroke-width="1.3" />
      <path :d="`M0 23.2H${TW}`" stroke="rgba(255,226,186,.25)" stroke-width="1" />
      <g v-for="x in dentils" :key="x">
        <rect :x="x" y="7" width="9" height="12" fill="#1a120c" />
        <rect :x="x" y="7" width="9" height="12" fill="none" stroke="#050302" stroke-width="1" />
        <path :d="`M${x + .8} 18V7.8H${x + 8.4}`" fill="none" stroke="rgba(255,226,186,.3)" stroke-width=".9" />
      </g>

      <!-- each niche: its moulded arch, the bronze inlay, the keystone and its gem -->
      <g v-for="(place, i) in places" :key="`n${place.id}`" :class="{ 'is-lit': lit === place.id, 'is-live': place.live }">
        <path :d="arch(nicheX(i), W / 2 + 12, 125)" fill="none" stroke="#050302" stroke-width="1.5" />
        <path :d="arch(nicheX(i), W / 2 + 11, 124)" fill="none" stroke="rgba(255,226,186,.3)" stroke-width="1.2" />
        <path :d="arch(nicheX(i), W / 2 + 6, 119)" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="2.4" transform="translate(0 .8)" />
        <path :d="arch(nicheX(i), W / 2 + 6, 119)" fill="none" :stroke="url('bronze')" stroke-width="1.3" class="retable__inlay" />
        <path :d="arch(nicheX(i), W / 2, 113)" fill="none" stroke="#050302" stroke-width="1.6" />
        <path :d="arch(nicheX(i), W / 2 + 1.5, 114.5)" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="3" />
        <g :transform="`translate(${nicheX(i) + W / 2} ${TOP - 12})`">
          <path d="M-13 0H13L9 22H-9Z" :fill="url('carved')" stroke="#050302" stroke-width="1.3" />
          <path d="M-13 0H13L9 22H-9Z" :fill="url('stone')" :filter="url('lift')" class="mult" />
          <path d="M-12 1.2H12" stroke="rgba(255,226,186,.45)" stroke-width="1" />
          <path d="M0 4L7 11L0 18L-7 11Z" fill="#140a06" :stroke="url('bronze')" stroke-width="1.2" />
          <path d="M0 7L4 11L0 15L-4 11Z" :fill="url('gem')" class="retable__gem" />
        </g>
      </g>

      <!-- the fluted pilasters between the niches, bronze rings at capital and base -->
      <g v-for="i in count - 1" :key="`p${i}`">
        <rect :x="nicheX(i) - PIL + 4" :y="TOP + 6" :width="PIL - 8" :height="H - 6" fill="#000" opacity=".25" />
        <path :d="flutes(nicheX(i) - PIL)" stroke="#050302" stroke-width="3" stroke-linecap="round" />
        <path :d="flutes(nicheX(i) - PIL + .9)" stroke="rgba(255,226,186,.22)" stroke-width="1" stroke-linecap="round" />
        <rect :x="nicheX(i) - PIL + 2" :y="TOP + 6" :width="PIL - 4" height="10" :fill="url('carved')" stroke="#050302" stroke-width="1" />
        <rect :x="nicheX(i) - PIL + 2" :y="TOP + H - 14" :width="PIL - 4" height="10" :fill="url('carved')" stroke="#050302" stroke-width="1" />
        <path :d="`M${nicheX(i) - PIL + 2} ${TOP + 19}h${PIL - 4}M${nicheX(i) - PIL + 2} ${TOP + H - 17}h${PIL - 4}`" :stroke="url('bronze')" stroke-width="1.6" />
      </g>

      <!-- the sill moulding over the base -->
      <rect x="-1" :y="TOP + H" :width="TW + 2" :height="SILL" :fill="url('carved')" />
      <rect x="-1" :y="TOP + H" :width="TW + 2" :height="SILL" :fill="url('stone')" :filter="url('lift')" class="mult" />
      <path :d="`M0 ${TOP + H + 1.2}H${TW}`" stroke="rgba(255,226,186,.45)" stroke-width="1.4" />
      <path :d="`M0 ${TOP + H + SILL}H${TW}M0 ${TOP + H}H${TW}`" stroke="#050302" stroke-width="1.4" />
      <path :d="`M0 ${TOP + H + SILL - 3}H${TW}`" stroke="#000" stroke-opacity=".45" stroke-width="3" />
    </svg>

    <!-- the base: a runic panel under each niche, with its name -->
    <RunicBox v-for="(place, i) in places" :key="`b${place.id}`" padding="sm" class="retable__plate"
      :class="{ 'is-lit': lit === place.id, 'is-live': place.live }" :seed="`retable-${place.id}`"
      :style="{ left: `${nicheX(i) + 4}px`, top: `${TOP + H + SILL + 9}px`, width: `${W - 8}px` }" aria-hidden="true">
      <p class="retable__name">{{ place.name }}</p>
      <p class="retable__line">{{ place.line }}</p>
      <p class="retable__state"><i v-if="place.live" />{{ place.state }}</p>
    </RunicBox>

    <!-- one link per column, over its niche and its panel -->
    <NuxtLink v-for="(place, i) in places" :key="`l${place.id}`" :to="place.to" class="retable__link"
      :style="{ left: `${nicheX(i) - 6}px`, width: `${W + 12}px` }"
      @pointerenter="lit = place.id" @pointerleave="lit = lit === place.id ? null : lit"
      @focus="lit = place.id" @blur="lit = lit === place.id ? null : lit" @click="emit('choose')">
      <span class="sr-only">{{ place.name }} · {{ place.line }}<template v-if="place.state"> · {{ place.state }}</template></span>
    </NuxtLink>
  </div>
</template>

<style scoped>
.retable { position: relative; filter: drop-shadow(0 22px 30px rgba(0, 0, 0, .8)); }
.retable__art { position: absolute; overflow: hidden; clip-path: inset(0 round 50% 50% 0 0 / 37.7% 37.7% 0 0); background: #0b0908; transition: filter .3s ease; }
.retable__art > :first-child { position: absolute; inset: 0; }
.retable__art.is-lit { filter: brightness(1.18) saturate(1.08); }
.retable__shade { position: absolute; inset: 0; background: radial-gradient(ellipse 95% 80% at 50% 45%, transparent 60%, rgba(6, 4, 3, .55)); box-shadow: inset 0 12px 20px rgba(0, 0, 0, .85); }
.retable__stone { position: absolute; inset: 0; overflow: visible; pointer-events: none; }
.mult { mix-blend-mode: multiply; }
.retable__inlay { transition: stroke .25s ease; }
.retable__gem { filter: drop-shadow(0 0 4px rgba(255, 90, 40, .95)); transition: filter .25s ease; }
.is-lit .retable__inlay { stroke: #ffe1a8; filter: drop-shadow(0 0 4px rgba(255, 210, 140, .8)); }
.is-lit .retable__gem { filter: drop-shadow(0 0 8px rgba(255, 120, 60, 1)); }
.retable__plate { position: absolute; text-align: center; }
.retable__name { margin: 2px 0; color: #f6e8d2; font: 700 1.02rem "Cinzel", serif; letter-spacing: .06em; transition: color .25s ease; }
.retable__plate.is-lit .retable__name { color: #fff3dc; }
.retable__line { display: grid; place-items: center; min-height: 2.4em; margin: 0; color: #b9aa92; font: 1rem/1.2 "Crimson Text", serif; }
.retable__state { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 1.2em; margin: 4px 0 0; color: #d6a46c; font: 600 .66rem "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.retable__plate.is-live .retable__state { color: #f08a72; }
.retable__state i { width: 7px; height: 7px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }
.retable__link { position: absolute; top: 28px; bottom: 12px; z-index: 2; border-radius: 4px; }
.retable__link:focus-visible { outline: 2px solid rgba(255, 215, 147, .85); outline-offset: -4px; }
</style>
