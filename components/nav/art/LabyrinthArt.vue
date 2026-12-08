<script setup lang="ts">
// Illustration of the Labyrinth for the « Jouer » triptych, in the hand of the keystone: a great
// diamond of stone cut into four, the emblem of one ascendancy in each, the maze at the crossing.
// `worn`: the ascendancy the player wears, its diamond lit in its colour.
import type { AscendancyId } from '~/types/ascendancy'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import { ascendancyById } from '~/utils/ascendancies'

const props = withDefaults(defineProps<{ worn?: AscendancyId | null }>(), { worn: null })
const uid = useId()
const id = (name: string) => `${uid}-${name}`

const C = { x: 115, y: 156 }
const lobes = [
  { id: 'vaal_priest', x: 115, y: 96 },
  { id: 'perandus_gambler', x: 172, y: 156 },
  { id: 'kalguuran_explorer', x: 115, y: 216 },
  { id: 'karui_guardian', x: 58, y: 156 },
] as const
const diamond = (x: number, y: number, rx: number, ry: number) => `M${x} ${y - ry} L${x + rx} ${y} L${x} ${y + ry} L${x - rx} ${y} Z`
// Runes along the four edges of the great diamond.
const edgeRunes = [[115, 30, 216, 156], [216, 156, 115, 282], [115, 282, 14, 156], [14, 156, 115, 30]].flatMap(([x0, y0, x1, y1], side) =>
  Array.from({ length: 5 }, (_, i) => {
    const t = (i + 1.5) / 7
    const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t
    const angle = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI
    const g = ['M0 -3 V3 M0 -1 L2.5 -3', 'M-2 -3 L2 0 L-2 3', 'M-2.5 0 L0 -3 L2.5 0 L0 3 Z', 'M-2 -3 L2 3 M2 -3 L-2 3'][(i + side) % 4]
    return `<path d="${g}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(0)})" />`
  })).join('')
const blocks = [44, 88, 132, 176, 220, 264].map((y, row) =>
  `M0 ${y} H230 ` + Array.from({ length: 5 }, (_, k) => `M${(k * 52 + (row % 2 ? 26 : 0)).toFixed(0)} ${y - 44} V${y}`).join(' ')).join(' ')
</script>

<template>
  <div class="laby">
    <svg class="art" viewBox="0 0 230 300" aria-hidden="true">
      <defs>
        <linearGradient :id="id('stone')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#211b15" /><stop offset="1" stop-color="#0b0908" /></linearGradient>
        <linearGradient :id="id('face')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#241d16" /><stop offset="1" stop-color="#0e0b09" /></linearGradient>
        <radialGradient :id="id('heart')" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff8a4a" /><stop offset=".45" stop-color="#b3260f" /><stop offset="1" stop-color="#3a0b06" /></radialGradient>
        <radialGradient v-for="lobe in lobes" :id="id(`lit-${lobe.id}`)" :key="lobe.id" cx=".5" cy=".5" r=".5">
          <stop offset="0" :stop-color="ascendancyById[lobe.id].hue" stop-opacity=".45" /><stop offset="1" :stop-color="ascendancyById[lobe.id].hue" stop-opacity="0" />
        </radialGradient>
      </defs>
      <rect width="230" height="300" :fill="`url(#${id('stone')})`" />
      <path class="art__joints" :d="blocks" />

      <!-- the great diamond, its double inlay and its runes -->
      <path class="art__stone" :d="diamond(C.x, C.y, 106, 130)" :style="{ fill: `url(#${id('face')})` }" />
      <g class="art__shadow" transform="translate(0 1.2)"><path :d="diamond(C.x, C.y, 100, 123)" /><path :d="diamond(C.x, C.y, 90, 111)" /></g>
      <g class="art__metal"><path :d="diamond(C.x, C.y, 100, 123)" /><path :d="diamond(C.x, C.y, 90, 111)" /></g>
      <g class="art__runes" v-html="edgeRunes" />

      <!-- four diamonds, one per ascendancy; the worn one is lit in its colour -->
      <g v-for="lobe in lobes" :key="lobe.id">
        <path class="art__lobe" :d="diamond(lobe.x, lobe.y, 50, 56)" />
        <path v-if="props.worn === lobe.id" :d="diamond(lobe.x, lobe.y, 50, 56)" :fill="`url(#${id(`lit-${lobe.id}`)})`" />
        <g class="art__shadow" transform="translate(0 1)"><path :d="diamond(lobe.x, lobe.y, 46, 52)" /></g>
        <path class="art__metal" :d="diamond(lobe.x, lobe.y, 46, 52)" :style="props.worn === lobe.id ? { stroke: ascendancyById[lobe.id].hue, filter: `drop-shadow(0 0 4px ${ascendancyById[lobe.id].hue})` } : {}" />
      </g>

      <!-- the gems at the four points -->
      <path v-for="[x, y] in [[115, 26], [221, 156], [115, 286], [9, 156]]" :key="`${x}-${y}`" class="art__gem" :d="diamond(x, y, 5, 6)" :style="{ fill: `url(#${id('heart')})` }" />

      <!-- the maze at the crossing -->
      <circle class="art__stone" :cx="C.x" :cy="C.y" r="19" />
      <g class="art__shadow" transform="translate(0 1)"><circle :cx="C.x" :cy="C.y" r="16" /><path :d="`M${C.x} ${C.y - 12} A12 12 0 1 1 ${C.x - 12} ${C.y} M${C.x} ${C.y - 7} A7 7 0 1 0 ${C.x + 7} ${C.y}`" /></g>
      <g class="art__metal"><circle :cx="C.x" :cy="C.y" r="16" /><path :d="`M${C.x} ${C.y - 12} A12 12 0 1 1 ${C.x - 12} ${C.y} M${C.x} ${C.y - 7} A7 7 0 1 0 ${C.x + 7} ${C.y}`" /></g>
      <path class="art__gem" :d="diamond(C.x, C.y, 3.6, 3.6)" :style="{ fill: `url(#${id('heart')})` }" />

    </svg>
    <AscendancyEmblem v-for="lobe in lobes" :key="lobe.id" :id="lobe.id" :size="52" fluid :dim="Boolean(props.worn) && props.worn !== lobe.id"
      class="laby__emblem" :style="{ left: `${lobe.x / 230 * 100}%`, top: `${lobe.y / 300 * 100}%` }" />
  </div>
</template>

<style scoped>
.laby { position: relative; width: 100%; height: 100%; }
.laby__emblem { position: absolute; width: 23%; transform: translate(-50%, -50%); }
.art { display: block; width: 100%; height: 100%; }
.art__joints { fill: none; stroke: rgba(0, 0, 0, .55); stroke-width: 1.4; }
.art__stone { fill: #16120e; stroke: #040303; stroke-width: 1.2; stroke-linejoin: round; }
.art__lobe { fill: #0c0a08; stroke: #040303; stroke-width: 1; }
.art__shadow { fill: none; stroke: rgba(0, 0, 0, .9); stroke-width: 1.3; stroke-linejoin: round; }
.art__shadow * { fill: none; }
.art__metal { fill: none; stroke: #a8743f; stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
.art__metal * { fill: none; }
.art__runes :deep(path) { fill: none; stroke: #c9925a; stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 .8px 0 #000); }
.art__gem { stroke: #ffb27a; stroke-width: .6; filter: drop-shadow(0 0 4px rgba(255, 90, 40, .9)); }
.art__vein { fill: none; stroke: rgba(220, 60, 30, .6); stroke-width: 3; filter: blur(1.4px); }
.art__crack { fill: none; stroke: #030202; stroke-width: 1.1; stroke-linejoin: round; }
</style>
