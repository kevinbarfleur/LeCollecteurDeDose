<script setup lang="ts">
// Proposal A of the « Jouer » menu (fourth round): each place is a whole reliquary of carved stone.
// The illustration behind a moulded arch (bronze inlay, keystone set with its gem, impost blocks),
// two iron eyelets where the chains take hold, a stone sill, and under it, flush, a runic panel
// of the site (RunicBox) bearing the name. One object, no gap anywhere.
import AltarArt from '~/components/nav/art/AltarArt.vue'
import TempleArt from '~/components/nav/art/TempleArt.vue'
import LabyrinthArt from '~/components/nav/art/LabyrinthArt.vue'

const props = withDefaults(defineProps<{
  place: { id: 'altar' | 'temple' | 'labyrinth', name: string, line: string, state: string, live?: boolean }
  hover?: boolean
  /** distance of the two eyelets from the centre (where the chains hang) */
  chain?: number
}>(), { hover: false, chain: 44 })

const uid = useId()
const id = (name: string) => `${uid}-${name}`
const W = 230, H = 300, F = 13
const OW = W + 2 * F
// Arches: centre (OW/2, F + 113); the art's own arch is rx 115, ry 113.
const arch = (rx: number, ry: number, bottom: number) =>
  `M${OW / 2 - rx} ${bottom}V${F + 113}A${rx} ${ry} 0 0 1 ${OW / 2 + rx} ${F + 113}V${bottom}`
const frame = `${arch(W / 2 + F, 113 + F, H + F)}Z ${arch(W / 2, 113, H + F)}Z`
/** The height of the outer arch at `dx` from the centre: where an eyelet sits. */
const eyeletY = (dx: number) => F + 113 - (113 + F) * Math.sqrt(1 - (dx / (W / 2 + F)) ** 2)
defineExpose({ eyeletY, F })
</script>

<template>
  <div class="reliquary" :class="{ 'is-hover': hover, 'is-live': place.live }" :style="{ width: `${OW}px` }">
    <div class="reliquary__body" :style="{ width: `${OW}px`, height: `${H + F}px` }">
      <!-- the illustration, sunk behind the arch -->
      <div class="reliquary__art" :style="{ left: `${F}px`, top: `${F}px`, width: `${W}px`, height: `${H}px` }">
        <AltarArt v-if="place.id === 'altar'" />
        <TempleArt v-else-if="place.id === 'temple'" :live="place.live" />
        <LabyrinthArt v-else worn="perandus_gambler" />
        <span class="reliquary__shade" />
      </div>
      <!-- the moulded arch -->
      <svg class="reliquary__frame" :viewBox="`-8 -10 ${OW + 16} ${H + F + 10}`" :style="{ left: '-8px', top: '-10px', width: `${OW + 16}px`, height: `${H + F + 10}px` }" aria-hidden="true">
        <defs>
          <pattern :id="id('stone')" patternUnits="userSpaceOnUse" width="70" height="70"><image href="/textures/stone.webp" width="70" height="70" /></pattern>
          <filter :id="id('lift')" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
            <feComponentTransfer><feFuncR type="linear" slope="2.6" /><feFuncG type="linear" slope="2.6" /><feFuncB type="linear" slope="2.6" /></feComponentTransfer>
          </filter>
          <linearGradient :id="id('carved')" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#9a7656" /><stop offset=".45" stop-color="#6a4e38" /><stop offset="1" stop-color="#34261b" />
          </linearGradient>
          <linearGradient :id="id('bronze')" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#f1c48a" /><stop offset=".5" stop-color="#b07440" /><stop offset="1" stop-color="#5e3a1e" />
          </linearGradient>
          <radialGradient :id="id('gem')" cx=".4" cy=".35" r=".7">
            <stop offset="0" stop-color="#ffd8b0" /><stop offset=".35" stop-color="#ff6a2a" /><stop offset="1" stop-color="#6a1004" />
          </radialGradient>
          <clipPath :id="id('frame')"><path :d="frame" clip-rule="evenodd" /></clipPath>
        </defs>
        <!-- the stone of the arch, its texture, its lit and shaded edges -->
        <path :d="frame" fill-rule="evenodd" :fill="`url(#${id('carved')})`" />
        <g :clip-path="`url(#${id('frame')})`">
          <rect :width="OW" :height="H + F" :fill="`url(#${id('stone')})`" :filter="`url(#${id('lift')})`" class="mult" />
          <path :d="arch(W / 2 + F - 1, 113 + F - 1, H + F)" fill="none" stroke="rgba(255,226,186,.35)" stroke-width="1.6" />
          <path :d="arch(W / 2 + 1.2, 114.2, H + F)" fill="none" stroke="#000" stroke-opacity=".7" stroke-width="3" />
        </g>
        <path :d="arch(W / 2 + F, 113 + F, H + F)" fill="none" stroke="#050302" stroke-width="1.6" />
        <path :d="arch(W / 2, 113, H + F)" fill="none" stroke="#050302" stroke-width="1.4" />
        <!-- the bronze inlay in the middle of the moulding -->
        <path :d="arch(W / 2 + F / 2, 113 + F / 2, H + F)" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="2.4" transform="translate(0 .8)" />
        <path :d="arch(W / 2 + F / 2, 113 + F / 2, H + F)" fill="none" :stroke="`url(#${id('bronze')})`" stroke-width="1.3" class="reliquary__inlay" />
        <!-- impost blocks where the arch springs -->
        <g v-for="side in [-1, 1]" :key="side">
          <rect :x="side < 0 ? -5 : OW - F" :y="F + 106" :width="F + 5" height="14" :fill="`url(#${id('carved')})`" stroke="#050302" stroke-width="1.2" />
          <rect :x="side < 0 ? -5 : OW - F" :y="F + 106" :width="F + 5" height="14" :fill="`url(#${id('stone')})`" :filter="`url(#${id('lift')})`" class="mult" />
          <path :d="`M${side < 0 ? -4 : OW - F + 1} ${F + 107.2}h${F + 3}`" stroke="rgba(255,226,186,.4)" stroke-width="1" />
        </g>
        <!-- the keystone and its gem -->
        <path :d="`M${OW / 2 - 13} -8H${OW / 2 + 13}L${OW / 2 + 9} ${F + 9}H${OW / 2 - 9}Z`" :fill="`url(#${id('carved')})`" stroke="#050302" stroke-width="1.3" />
        <path :d="`M${OW / 2 - 13} -8H${OW / 2 + 13}L${OW / 2 + 9} ${F + 9}H${OW / 2 - 9}Z`" :fill="`url(#${id('stone')})`" :filter="`url(#${id('lift')})`" class="mult" />
        <path :d="`M${OW / 2 - 12} -6.8H${OW / 2 + 12}`" stroke="rgba(255,226,186,.45)" stroke-width="1" />
        <path :d="`M${OW / 2} -1L${OW / 2 + 7} 7L${OW / 2} 15L${OW / 2 - 7} 7Z`" fill="#140a06" :stroke="`url(#${id('bronze')})`" stroke-width="1.2" />
        <path :d="`M${OW / 2} 2.2L${OW / 2 + 4.4} 7L${OW / 2} 11.8L${OW / 2 - 4.4} 7Z`" :fill="`url(#${id('gem')})`" class="reliquary__gem" />
        <!-- the iron eyelets the chains hold -->
        <g v-for="side in [-1, 1]" :key="`e${side}`">
          <circle :cx="OW / 2 + side * chain" :cy="eyeletY(chain) - 3.5" r="4.2" fill="none" stroke="#050302" stroke-width="3" />
          <circle :cx="OW / 2 + side * chain" :cy="eyeletY(chain) - 3.5" r="4.2" fill="none" :stroke="`url(#${id('bronze')})`" stroke-width="1.8" />
          <rect :x="OW / 2 + side * chain - 3" :y="eyeletY(chain) - 1" width="6" height="4" rx="1" fill="#3a2614" stroke="#050302" stroke-width=".8" />
        </g>
      </svg>
    </div>

    <!-- the sill, then the panel with the name, flush under it -->
    <div class="reliquary__sill" />
    <RunicBox padding="sm" attached class="reliquary__plate" :seed="`reliquary-${place.id}`">
      <p class="reliquary__name">{{ place.name }}</p>
      <p class="reliquary__line">{{ place.line }}</p>
      <p class="reliquary__state"><i v-if="place.live" />{{ place.state }}</p>
    </RunicBox>
  </div>
</template>

<style scoped>
.reliquary { position: relative; display: grid; justify-items: center; filter: drop-shadow(0 18px 26px rgba(0, 0, 0, .75)); }
.reliquary__body { position: relative; }
.reliquary__art { position: absolute; overflow: hidden; clip-path: inset(0 round 50% 50% 0 0 / 37.7% 37.7% 0 0); background: #0b0908; transition: filter .3s ease; }
.reliquary__art > :first-child { position: absolute; inset: 0; }
.reliquary__shade { position: absolute; inset: 0; background: radial-gradient(ellipse 95% 80% at 50% 45%, transparent 60%, rgba(6, 4, 3, .55)); box-shadow: inset 0 10px 18px rgba(0, 0, 0, .8), inset 0 0 0 1px #000; }
.reliquary__frame { position: absolute; overflow: visible; pointer-events: none; }
.mult { mix-blend-mode: multiply; }
.reliquary__gem { filter: drop-shadow(0 0 4px rgba(255, 90, 40, .95)); transition: filter .3s ease; }
.reliquary__sill {
  position: relative; z-index: 1; width: calc(100% + 14px); height: 15px; margin-top: -1px;
  background: url("/textures/stone.webp") center / 70px, linear-gradient(180deg, #9a7656, #4a3626);
  background-blend-mode: multiply;
  border: 1px solid #050302; border-radius: 2px;
  box-shadow: inset 0 1.5px 0 rgba(255, 226, 186, .4), inset 0 -3px 0 rgba(0, 0, 0, .45), 0 3px 4px rgba(0, 0, 0, .7);
}
.reliquary__plate { width: calc(100% - 6px); margin-top: -1px; text-align: center; }
.reliquary__name { margin: 2px 0 2px; color: #f6e8d2; font: 700 1.02rem "Cinzel", serif; letter-spacing: .06em; }
.reliquary__line { display: grid; place-items: center; min-height: 2.4em; margin: 0; color: #b9aa92; font: 1rem/1.2 "Crimson Text", serif; }
.reliquary__state { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 1.2em; margin: 4px 0 0; color: #d6a46c; font: 600 .66rem "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.reliquary.is-live .reliquary__state { color: #f08a72; }
.reliquary__state i { width: 7px; height: 7px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }
/* under the pointer: the illustration lights up, the inlay and the gem catch the light */
.reliquary.is-hover .reliquary__art { filter: brightness(1.18) saturate(1.08); }
.reliquary.is-hover .reliquary__inlay { stroke: #ffe1a8; filter: drop-shadow(0 0 4px rgba(255, 210, 140, .8)); }
.reliquary.is-hover .reliquary__gem { filter: drop-shadow(0 0 8px rgba(255, 120, 60, 1)); }
.reliquary.is-hover .reliquary__name { color: #fff3dc; }
</style>
