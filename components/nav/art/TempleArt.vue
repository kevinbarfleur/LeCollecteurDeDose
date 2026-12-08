<script setup lang="ts">
// Illustration of the Temple's door for the « Jouer » triptych, in the hand of the Labyrinth's
// keystone: a frieze of glyphs, the medallion of the maze above the arch, the arch and its band of
// runes, the two leaves with their panels and the diamond of the Altar, two torches, the steps.
// `live`: the door is ajar, red light spilling from the gap (a session is open).
const props = withDefaults(defineProps<{ live?: boolean }>(), { live: false })
const uid = useId()
const id = (name: string) => `${uid}-${name}`

const blocks = [70, 100, 130, 160, 190, 220, 250].map((y, row) =>
  `M0 ${y} H230 ` + Array.from({ length: 6 }, (_, k) => `M${(k * 46 + (row % 2 ? 23 : 0)).toFixed(0)} ${y - 30} V${y}`).join(' ')).join(' ')
// The arch: spring at y 168, apex at y 102; its band of runes between the two curves.
const arch = (w: number, top: number) => `M${115 - w} 268 V168 C${115 - w} ${top + 18} ${115 - w * .55} ${top} 115 ${top} C${115 + w * .55} ${top} ${115 + w} ${top + 18} ${115 + w} 168 V268`
const bandRunes = Array.from({ length: 13 }, (_, i) => {
  const t = (i + 1) / 14
  const a = Math.PI * (1 - t)
  const x = 115 + 57 * Math.cos(a), y = 168 - 58 * Math.sin(a)
  const glyphs = ['M0 -3.5 V3.5 M0 -1 L2.5 -3.5', 'M-2 -3.5 L2 0 L-2 3.5', 'M0 -3.5 V3.5 M-2.5 0 H2.5', 'M-2 -3.5 L2 3.5 M2 -3.5 L-2 3.5', 'M-2 3.5 L0 -3.5 L2 3.5']
  return `<path d="${glyphs[i % 5]}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(90 - a * 180 / Math.PI).toFixed(0)})" />`
}).join('')
const friezeGlyphs = Array.from({ length: 16 }, (_, i) => {
  const x = 22 + i * 12.4
  const g = ['M0 -4 V4 M0 -1 L3 -4', 'M-2 -4 L2 0 L-2 4', 'M-3 0 L0 -4 L3 0 L0 4 Z', 'M-2 -4 L2 4 M2 -4 L-2 4'][i % 4]
  return `<path d="${g}" transform="translate(${x.toFixed(1)} 33)" />`
}).join('')
const rays = Array.from({ length: 9 }, (_, i) => {
  const a = Math.PI * (i + 1) / 10
  return `M115 170 L${(115 - 38 * Math.cos(a)).toFixed(1)} ${(170 - 40 * Math.sin(a)).toFixed(1)}`
}).join(' ')
</script>

<template>
  <svg class="art" viewBox="0 0 230 300" aria-hidden="true">
    <defs>
      <linearGradient :id="id('stone')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#211b15" /><stop offset="1" stop-color="#0b0908" /></linearGradient>
      <radialGradient :id="id('flame')" cx=".5" cy=".7" r=".6"><stop offset="0" stop-color="#fff1c6" /><stop offset=".35" stop-color="#ffb04a" /><stop offset=".75" stop-color="#e0561f" /><stop offset="1" stop-color="#7a1408" stop-opacity="0" /></radialGradient>
      <radialGradient :id="id('torchlight')" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff9a4a" stop-opacity=".35" /><stop offset="1" stop-color="#ff9a4a" stop-opacity="0" /></radialGradient>
      <radialGradient :id="id('heart')" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff8a4a" /><stop offset=".45" stop-color="#b3260f" /><stop offset="1" stop-color="#3a0b06" /></radialGradient>
      <linearGradient :id="id('leaf')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d1712" /><stop offset="1" stop-color="#0f0c0a" /></linearGradient>
      <linearGradient :id="id('gap')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6a3a" stop-opacity=".9" /><stop offset="1" stop-color="#b3200c" stop-opacity=".5" /></linearGradient>
    </defs>

    <rect width="230" height="300" :fill="`url(#${id('stone')})`" />
    <path class="art__joints" :d="blocks" />
    <circle cx="26" cy="150" r="40" :fill="`url(#${id('torchlight')})`" />
    <circle cx="204" cy="150" r="40" :fill="`url(#${id('torchlight')})`" />

    <!-- the frieze of glyphs -->
    <rect class="art__stone" x="12" y="20" width="206" height="26" rx="2" />
    <g class="art__shadow" transform="translate(0 1)"><rect x="16" y="24" width="198" height="18" rx="1.5" /></g>
    <g class="art__metal"><rect x="16" y="24" width="198" height="18" rx="1.5" /></g>
    <g class="art__runes" v-html="friezeGlyphs" />

    <!-- the medallion of the maze above the arch -->
    <circle class="art__stone" cx="115" cy="78" r="21" />
    <g class="art__shadow" transform="translate(0 1)"><circle cx="115" cy="78" r="18" /><path d="M115 64 A14 14 0 1 1 101 78 M115 70 A8 8 0 1 0 123 78" /></g>
    <g class="art__metal"><circle cx="115" cy="78" r="18" /><path d="M115 64 A14 14 0 1 1 101 78 M115 70 A8 8 0 1 0 123 78" /></g>
    <path :d="'M115 74 L119 78 L115 82 L111 78 Z'" :style="{ fill: `url(#${id('heart')})` }" class="art__heart" />

    <!-- the arch and its band of runes -->
    <path class="art__stone" :d="arch(70, 98) + ' Z'" />
    <path class="art__arch-band" :d="arch(66, 104)" />
    <g class="art__shadow" transform="translate(0 1.2)"><path :d="arch(66, 104)" /><path :d="arch(50, 122)" /></g>
    <g class="art__metal"><path :d="arch(66, 104)" /><path :d="arch(50, 122)" /></g>
    <g class="art__runes" v-html="bandRunes" />
    <path v-for="[x, y] in [[115, 106], [66, 140], [164, 140]]" :key="x" class="art__gem" :d="`M${x} ${y - 5} L${x + 5} ${y} L${x} ${y + 5} L${x - 5} ${y} Z`" :style="{ fill: `url(#${id('heart')})` }" />

    <!-- the two leaves -->
    <path :d="arch(49, 123) + ' Z'" :fill="`url(#${id('leaf')})`" />
    <path class="art__rays" :d="rays" />
    <path class="art__metal-thin" d="M84 172 A31 22 0 0 1 146 172" />
    <path v-if="props.live" class="art__gap" d="M113 128 L117 128 L119 268 L111 268 Z" :style="{ fill: `url(#${id('gap')})` }" />
    <path class="art__metal" d="M115 124 V268" />
    <g class="art__shadow" transform="translate(0 1)">
      <path d="M74 186 H106 L109 189 V254 L106 257 H74 L71 254 V189 Z M124 186 H156 L159 189 V254 L156 257 H124 L121 254 V189 Z" />
    </g>
    <g class="art__metal">
      <path d="M74 186 H106 L109 189 V254 L106 257 H74 L71 254 V189 Z M124 186 H156 L159 189 V254 L156 257 H124 L121 254 V189 Z" />
      <path d="M115 196 L139 222 L115 248 L91 222 Z M115 205 L131 222 L115 239 L99 222 Z" />
      <circle cx="100" cy="226" r="5" /><circle cx="130" cy="226" r="5" />
    </g>

    <!-- torches -->
    <g v-for="x in [26, 204]" :key="x">
      <path class="art__metal" :d="`M${x} 156 V176 M${x - 7} 150 H${x + 7} L${x + 4} 158 H${x - 4} Z`" />
      <path class="art__flame" :d="`M${x} 116 C${x + 9} 128 ${x + 8} 142 ${x} 148 C${x - 8} 142 ${x - 9} 128 ${x} 116 Z`" :style="{ fill: `url(#${id('flame')})` }" />
    </g>

    <!-- the steps -->
    <path class="art__stone" d="M30 268 H200 L208 280 H22 Z" />
    <path class="art__stone" d="M16 280 H214 L224 300 H6 Z" />
    <g class="art__metal"><path d="M38 272 H192 M26 285 H204" /></g>

  </svg>
</template>

<style scoped>
.art { display: block; width: 100%; height: 100%; }
.art__joints { fill: none; stroke: rgba(0, 0, 0, .55); stroke-width: 1.4; }
.art__stone { fill: #16120e; stroke: #040303; stroke-width: 1.2; stroke-linejoin: round; }
.art__arch-band { fill: none; stroke: #120e0b; stroke-width: 16; }
.art__shadow { fill: none; stroke: rgba(0, 0, 0, .9); stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
.art__shadow * { fill: none; }
.art__metal { fill: none; stroke: #a8743f; stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
.art__metal * { fill: none; }
.art__metal-thin { fill: none; stroke: #a8743f; stroke-width: .8; opacity: .8; }
.art__rays { fill: none; stroke: rgba(168, 116, 63, .55); stroke-width: 1; }
.art__runes :deep(path) { fill: none; stroke: #c9925a; stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 .8px 0 #000); }
.art__gem, .art__heart { stroke: #ffb27a; stroke-width: .6; filter: drop-shadow(0 0 4px rgba(255, 90, 40, .9)); }
.art__flame { filter: drop-shadow(0 0 8px rgba(255, 140, 50, .9)); }
.art__gap { filter: drop-shadow(0 0 8px rgba(255, 80, 40, .9)); }
.art__vein { fill: none; stroke: rgba(220, 60, 30, .6); stroke-width: 3; filter: blur(1.4px); }
.art__crack { fill: none; stroke: #030202; stroke-width: 1.1; stroke-linejoin: round; }
</style>
