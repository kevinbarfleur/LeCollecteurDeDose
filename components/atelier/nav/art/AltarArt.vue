<script setup lang="ts">
// Illustration of the Altar for the « Jouer » triptych, drawn like the Labyrinth's keystone
// (components/ui/LabyrinthKeystone.vue): dark stone outlined in black, bronze inlay doubled by its
// shadow, embers of red. The oval seal of the Vaal with its band of runes and its four gems, a card
// in its socket, and a Vaal Orb floating above it, its light falling on the stone.
const uid = useId()
const id = (name: string) => `${uid}-${name}`

const CX = 115, CY = 196
const ellipsePoint = (rx: number, ry: number, deg: number) => {
  const a = deg * Math.PI / 180
  return [CX + rx * Math.cos(a), CY + ry * Math.sin(a)] as const
}
// Runes around the band: a short stave with a mark, turned along the ellipse.
const runes = Array.from({ length: 30 }, (_, i) => {
  const deg = i * 12 + 6
  if (deg % 90 < 14 || deg % 90 > 76) return ''
  const [x, y] = ellipsePoint(69, 83, deg)
  const kind = i % 4
  const glyph = kind === 0 ? 'M0 -4 V4 M0 -1 L3 -4' : kind === 1 ? 'M-2 -4 L2 0 L-2 4' : kind === 2 ? 'M0 -4 V4 M-2.5 -1.5 H2.5' : 'M-2 -4 L2 4 M2 -4 L-2 4'
  return `<path d="${glyph}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(deg + 90).toFixed(0)})" />`
}).join('')
// Blocks of the wall behind.
const blocks = [24, 52, 80, 108, 136].map((y, row) =>
  `M0 ${y} H230 ` + Array.from({ length: 5 }, (_, k) => `M${(k * 52 + (row % 2 ? 26 : 0)).toFixed(0)} ${y - 28} V${y}`).join(' ')).join(' ')
const sparks = [[78, 54, 2.2], [156, 48, 1.6], [70, 96, 1.4], [162, 90, 2], [92, 30, 1.2], [140, 26, 1.4]]
</script>

<template>
  <svg class="art" viewBox="0 0 230 300" aria-hidden="true">
    <defs>
      <linearGradient :id="id('stone')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#211b15" /><stop offset="1" stop-color="#0b0908" /></linearGradient>
      <linearGradient :id="id('seal')" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b231b" /><stop offset=".55" stop-color="#1a1511" /><stop offset="1" stop-color="#0d0b09" /></linearGradient>
      <radialGradient :id="id('glow')" cx=".5" cy=".24" r=".55"><stop offset="0" stop-color="#ff5a2a" stop-opacity=".55" /><stop offset=".45" stop-color="#a3200c" stop-opacity=".18" /><stop offset="1" stop-color="#000" stop-opacity="0" /></radialGradient>
      <radialGradient :id="id('orb')" cx=".38" cy=".32" r=".7"><stop offset="0" stop-color="#ffb08a" /><stop offset=".25" stop-color="#e2401c" /><stop offset=".7" stop-color="#7a1408" /><stop offset="1" stop-color="#250503" /></radialGradient>
      <radialGradient :id="id('gem')" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#ff9a5a" /><stop offset=".5" stop-color="#b3260f" /><stop offset="1" stop-color="#3a0b06" /></radialGradient>
      <radialGradient :id="id('light')" cx=".5" cy="0" r=".9"><stop offset="0" stop-color="#ff7a3a" stop-opacity=".35" /><stop offset="1" stop-color="#ff7a3a" stop-opacity="0" /></radialGradient>
    </defs>

    <!-- the wall, the light of the orb on it -->
    <rect width="230" height="300" :fill="`url(#${id('stone')})`" />
    <path class="art__joints" :d="blocks" />
    <rect width="230" height="300" :fill="`url(#${id('glow')})`" />

    <!-- the plinth under the seal -->
    <path class="art__stone" d="M44 268 H186 L196 284 H34 Z" />
    <path class="art__stone" d="M30 284 H200 L208 300 H22 Z" />
    <g class="art__shadow" transform="translate(0 1)"><path d="M52 272 H178 M40 288 H190" /></g>
    <g class="art__metal"><path d="M52 272 H178 M40 288 H190" /></g>

    <!-- the seal: oval stone, band of runes, four gems -->
    <ellipse class="art__stone" :cx="CX" :cy="CY" rx="80" ry="94" :style="{ fill: `url(#${id('seal')})` }" />
    <ellipse :cx="CX" :cy="CY - 40" rx="62" ry="44" :fill="`url(#${id('light')})`" />
    <g class="art__shadow" transform="translate(0 1.2)">
      <ellipse :cx="CX" :cy="CY" rx="76" ry="90" /><ellipse :cx="CX" :cy="CY" rx="62" ry="76" />
    </g>
    <g class="art__metal">
      <ellipse :cx="CX" :cy="CY" rx="76" ry="90" /><ellipse :cx="CX" :cy="CY" rx="62" ry="76" />
      <ellipse :cx="CX" :cy="CY" rx="73" ry="87" class="art__thin" />
    </g>
    <g class="art__runes" v-html="runes" />

    <!-- the socket, and the card laid in it -->
    <path class="art__socket" d="M86 142 H144 L150 148 V238 L144 244 H86 L80 238 V148 Z" />
    <g class="art__shadow" transform="translate(0 1)"><path d="M86 142 H144 L150 148 V238 L144 244 H86 L80 238 V148 Z" /></g>
    <g class="art__metal"><path d="M86 142 H144 L150 148 V238 L144 244 H86 L80 238 V148 Z" /></g>
    <rect class="art__card" x="89" y="150" width="52" height="86" rx="3" />
    <path class="art__card-line" d="M93 154 H137 V232 H93 Z M93 214 H137 M100 222 H130 M104 228 H126" />
    <path class="art__card-art" d="M115 166 L131 186 L115 206 L99 186 Z M115 174 L125 186 L115 198 L105 186 Z" />

    <!-- four gems on the band -->
    <g v-for="[x, y] in [[CX, CY - 83], [CX, CY + 83], [CX - 69, CY], [CX + 69, CY]]" :key="`${x}-${y}`">
      <path class="art__gem-seat" :d="`M${x} ${y - 9} L${x + 9} ${y} L${x} ${y + 9} L${x - 9} ${y} Z`" />
      <path class="art__gem" :d="`M${x} ${y - 6} L${x + 6} ${y} L${x} ${y + 6} L${x - 6} ${y} Z`" :style="{ fill: `url(#${id('gem')})` }" />
    </g>

    <!-- the corruption: a crack through the seal, a vein of red in it -->
    <path class="art__vein" d="M140 116 L134 132 L139 140 M84 250 L92 258 L88 266" />
    <path class="art__crack" d="M140 116 L134 132 L139 140 M84 250 L92 258 L88 266" />

    <!-- the Vaal Orb, floating, and the sparks around it -->
    <ellipse cx="115" cy="104" rx="26" ry="5" class="art__orb-light" />
    <circle cx="115" cy="62" r="34" class="art__halo" />
    <circle cx="115" cy="62" r="22" :fill="`url(#${id('orb')})`" class="art__orb" />
    <!-- the spiral of the Vaal, carved in the orb -->
    <path class="art__orb-spiral" d="M115 62 m0 -2 a2 2 0 1 1 -2 2 a5 5 0 0 1 5 -5 a8 8 0 0 1 8 8 a11 11 0 0 1 -11 11 a14 14 0 0 1 -14 -14 a16.5 16.5 0 0 1 9 -14.5" />
    <circle cx="115" cy="62" r="22" class="art__orb-rim" />
    <path class="art__orb-shine" d="M103 50 Q108 44 116 43" />
    <path v-for="[x, y, s] in sparks" :key="`${x}${y}`" class="art__spark" :d="`M${x} ${y - s * 2} L${x + s} ${y} L${x} ${y + s * 2} L${x - s} ${y} Z`" />
  </svg>
</template>

<style scoped>
.art { display: block; width: 100%; height: 100%; }
.art__joints { fill: none; stroke: rgba(0, 0, 0, .55); stroke-width: 1.4; }
.art__stone { fill: #16120e; stroke: #040303; stroke-width: 1.2; stroke-linejoin: round; }
.art__shadow { fill: none; stroke: rgba(0, 0, 0, .9); stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
.art__shadow ellipse, .art__shadow path { fill: none; }
.art__metal { fill: none; stroke: #a8743f; stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
.art__metal ellipse, .art__metal path { fill: none; }
.art__thin { stroke-width: .6; stroke-dasharray: 2 3; opacity: .7; }
.art__runes :deep(path) { fill: none; stroke: #c9925a; stroke-width: 1.1; stroke-linecap: round; filter: drop-shadow(0 .8px 0 #000); }
.art__socket { fill: #0b0907; stroke: #040303; stroke-width: 1.2; }
.art__card { fill: #1d1712; stroke: #6d4c2b; stroke-width: 1; }
.art__card-line { fill: none; stroke: #8b6237; stroke-width: .8; }
.art__card-art { fill: rgba(179, 38, 15, .25); stroke: #c9925a; stroke-width: 1; }
.art__gem-seat { fill: #0d0a08; stroke: #a8743f; stroke-width: 1.1; }
.art__gem { stroke: #ffb27a; stroke-width: .6; filter: drop-shadow(0 0 4px rgba(255, 90, 40, .9)); }
.art__vein { fill: none; stroke: rgba(220, 60, 30, .6); stroke-width: 3; filter: blur(1.4px); }
.art__crack { fill: none; stroke: #030202; stroke-width: 1.1; stroke-linejoin: round; }
.art__orb-light { fill: rgba(255, 110, 50, .28); filter: blur(4px); }
.art__halo { fill: rgba(255, 80, 40, .14); filter: blur(8px); }
.art__orb { filter: drop-shadow(0 0 10px rgba(255, 70, 30, .7)); }
.art__orb-spiral { fill: none; stroke: #2a0503; stroke-width: 2.2; stroke-linecap: round; opacity: .85; }
.art__orb-rim { fill: none; stroke: #c9925a; stroke-width: 1.4; }
.art__orb-shine { fill: none; stroke: rgba(255, 230, 200, .8); stroke-width: 2; stroke-linecap: round; }
.art__spark { fill: #ffb27a; filter: drop-shadow(0 0 3px #ff6a2a); opacity: .85; }
</style>
