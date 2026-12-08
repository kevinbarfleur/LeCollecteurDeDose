<script setup lang="ts">
// The door of the Temple for the « Jouer » triptych, drawn after the 3D door the player pushes
// (components/temple/TempleDoor.vue): the frieze of glyphs across the wall, the medallion of the
// maze with its ember, the arch and its band of carved glyphs set with three gems, the two iron
// leaves (fan of rays, inscription, panels, the diamond of the Altar, two rings), the caged
// torches and the steps. `live`: a session is open, the leaves are ajar on a red light.
import ArtWall from '~/components/nav/art/ArtWall.vue'
import { arcInscription, diamond, glyph, inscription } from '~/utils/navArt'

const props = withDefaults(defineProps<{ live?: boolean }>(), { live: false })
const uid = useId()
const id = (name: string) => `${uid}-${name}`
const url = (name: string) => `url(#${id(name)})`

const CX = 115
const SPRING = 166 // where the arch springs
// The arch: outer and inner curves (half-ellipses) and the jambs down to the threshold.
const archPath = (half: number, rise: number, bottom = 258) =>
  `M${CX - half} ${bottom}V${SPRING}A${half} ${rise} 0 0 1 ${CX + half} ${SPRING}V${bottom}`
const OUTER = { half: 62, rise: 62 }
const INNER = { half: 47, rise: 48 }

const frieze = inscription(54, 176, 38, 9, 3)
const band = arcInscription(CX, SPRING, 54.5, 55, 186, 354, 12, 7.5, 5)
const jambs = [0, 1, 2, 3].map(i => glyph(i * 3 + 1, CX - 54.5, 182 + i * 19, 7.5) + glyph(i * 3 + 2, CX + 54.5, 182 + i * 19, 7.5)).join('')
const leafRunes = inscription(74, 110, 180, 7, 11) + inscription(120, 156, 180, 7, 13)
const rays = Array.from({ length: 11 }, (_, i) => {
  const a = Math.PI * (i + 1) / 12
  return `M${CX} ${SPRING + 4}L${(CX - 44 * Math.cos(a)).toFixed(1)} ${(SPRING + 4 - 44 * Math.sin(a)).toFixed(1)}`
}).join('')
const rivets = [74, 86, 98, 132, 144, 156].map(x => `M${x} 172h.01`).join('') + [196, 214, 232, 250].map(y => `M70 ${y}h.01M160 ${y}h.01`).join('')
// The maze of the medallion (as on the keystone of the cornice)
const ring = (r: number, from: number, to: number) => {
  const p = (d: number) => `${(CX + r * Math.cos(d * Math.PI / 180)).toFixed(1)} ${(86 + r * Math.sin(d * Math.PI / 180)).toFixed(1)}`
  return `M${p(from)}A${r} ${r} 0 ${((to - from + 360) % 360) > 180 ? 1 : 0} 1 ${p(to)}`
}
const maze = [ring(15, -70, 250), ring(10.5, 110, 430), ring(6, -160, 160), `M${CX + 10.5} 86h4.5M${CX - 15} 86h4.5M${CX} ${86 - 10.5}v4.5`].join('')
const torches = [27, 203]
</script>

<template>
  <svg class="art" viewBox="0 0 230 300" aria-hidden="true">
    <defs>
      <pattern :id="id('stone')" patternUnits="userSpaceOnUse" width="90" height="90"><image href="/textures/stone.webp" width="90" height="90" /></pattern>
      <pattern :id="id('iron')" patternUnits="userSpaceOnUse" width="70" height="70"><image href="/textures/iron.webp" width="70" height="70" /></pattern>
      <linearGradient :id="id('bronze')" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e8b47a" /><stop offset=".45" stop-color="#a86c3a" /><stop offset="1" stop-color="#5e3a1e" />
      </linearGradient>
      <linearGradient :id="id('carved')" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8a6448" /><stop offset=".5" stop-color="#5c4230" /><stop offset="1" stop-color="#33241a" />
      </linearGradient>
      <linearGradient :id="id('leaf')" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#4a3426" /><stop offset=".6" stop-color="#33241a" /><stop offset="1" stop-color="#1c130c" />
      </linearGradient>
      <radialGradient :id="id('ember')" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#ffd0a0" /><stop offset=".35" stop-color="#ff6a2a" /><stop offset="1" stop-color="#7a1406" />
      </radialGradient>
      <radialGradient :id="id('flame')" cx=".5" cy=".75" r=".65">
        <stop offset="0" stop-color="#fff6dc" /><stop offset=".3" stop-color="#ffcf6a" /><stop offset=".7" stop-color="#ff7a24" /><stop offset="1" stop-color="#b8300c" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="id('gap')" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffb070" /><stop offset=".4" stop-color="#ff4a20" /><stop offset="1" stop-color="#a0180a" />
      </linearGradient>
      <radialGradient :id="id('spill')" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#ff4a20" stop-opacity=".7" /><stop offset="1" stop-color="#ff4a20" stop-opacity="0" />
      </radialGradient>
      <clipPath :id="id('opening')"><path :d="archPath(INNER.half, INNER.rise) + 'Z'" /></clipPath>
      <filter :id="id('cast')" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2" /></filter>
      <filter :id="id('glow')" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" /></filter>
    </defs>

    <ArtWall :uid="uid" :seed="11" :row-height="28"
      :lights="[{ x: 27, y: 134, r: 70, color: '#ff9a48', strength: .62 }, { x: 203, y: 134, r: 70, color: '#ff9a48', strength: .62 },
                { x: 115, y: 250, r: 90, color: props.live ? '#ff4020' : '#ff8a40', strength: props.live ? .45 : .12 }]" />

    <!-- the shadow the carved pieces cast on the wall -->
    <g :filter="url('cast')" fill="#000" opacity=".75" transform="translate(1.5 3)">
      <rect x="44" y="22" width="142" height="32" />
      <circle :cx="CX" cy="86" r="21" />
      <path :d="archPath(OUTER.half, OUTER.rise) + 'Z'" />
    </g>

    <!-- the floor -->
    <rect y="276" width="230" height="24" fill="#120c08" />
    <rect y="276" width="230" height="24" :fill="url('stone')" opacity=".55" class="mult" :filter="`url(#${uid}-wall-lift)`" />
    <path d="M0 276H230M-20 300L60 276M250 300L170 276M115 276V300" stroke="#050302" stroke-width="1.4" fill="none" />

    <!-- the frieze of glyphs -->
    <rect x="44" y="22" width="142" height="32" rx="1.5" :fill="url('carved')" />
    <rect x="44" y="22" width="142" height="32" rx="1.5" :fill="url('stone')" class="mult" :filter="`url(#${uid}-wall-lift)`" opacity=".7" />
    <path d="M45 23.2H185M45 23.2V53" stroke="rgba(255,220,180,.22)" stroke-width="1" fill="none" />
    <rect x="44" y="22" width="142" height="32" rx="1.5" fill="none" stroke="#070504" stroke-width="1.6" />
    <rect x="49" y="27" width="132" height="22" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="2.2" transform="translate(0 .8)" />
    <rect x="49" y="27" width="132" height="22" fill="none" :stroke="url('bronze')" stroke-width="1.2" />
    <path :d="frieze" class="carve" transform="translate(0 .7)" />
    <path :d="frieze" fill="none" :stroke="url('bronze')" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" />

    <!-- torches in their iron cages, and their flames -->
    <g v-for="x in torches" :key="x">
      <path :d="`M${x} 168V152M${x - 9} 151L${x - 6} 160H${x + 6}L${x + 9} 151`" fill="none" stroke="#0b0806" stroke-width="3" />
      <path :d="`M${x} 168V152M${x - 9} 151L${x - 6} 160H${x + 6}L${x + 9} 151M${x - 9} 151H${x + 9}M${x - 3} 151V160M${x + 3} 151V160`" fill="none" stroke="#6e5030" stroke-width="1.3" stroke-linejoin="round" />
      <ellipse :cx="x" :cy="148" rx="7" ry="3" fill="#ffb050" opacity=".9" />
      <path :d="`M${x} 118C${x + 7} 128 ${x + 9} 138 ${x + 5} 145C${x + 3} 149 ${x - 3} 149 ${x - 5} 145C${x - 9} 138 ${x - 6} 128 ${x} 118Z`" :fill="url('flame')" class="flame" />
      <path :d="`M${x} 130C${x + 3} 136 ${x + 3} 141 ${x} 145C${x - 3} 141 ${x - 3} 136 ${x} 130Z`" fill="#fff8e6" opacity=".9" />
    </g>

    <!-- the steps -->
    <g v-for="(step, n) in [[50, 258, 130], [42, 265, 146], [34, 272, 162]]" :key="n">
      <rect :x="step[0]" :y="step[1]" :width="step[2]" height="7" :fill="url('carved')" />
      <rect :x="step[0]" :y="step[1]" :width="step[2]" height="7" :fill="url('stone')" class="mult" :filter="`url(#${uid}-wall-lift)`" opacity=".6" />
      <path :d="`M${step[0]} ${step[1] + .7}h${step[2]}`" stroke="rgba(255,214,170,.25)" stroke-width="1" />
      <rect :x="step[0]" :y="step[1]" :width="step[2]" height="7" fill="none" stroke="#070504" stroke-width="1.1" />
    </g>

    <!-- the arch: carved stone, its band of glyphs, three gems -->
    <path :d="archPath(OUTER.half, OUTER.rise) + `H${CX + INNER.half}V${SPRING}A${INNER.half} ${INNER.rise} 0 0 0 ${CX - INNER.half} ${SPRING}V258Z`" :fill="url('carved')" />
    <path :d="archPath(OUTER.half, OUTER.rise) + `H${CX + INNER.half}V${SPRING}A${INNER.half} ${INNER.rise} 0 0 0 ${CX - INNER.half} ${SPRING}V258Z`" :fill="url('stone')" class="mult" :filter="`url(#${uid}-wall-lift)`" opacity=".75" />
    <path :d="archPath(OUTER.half - 1.4, OUTER.rise - 1.4)" fill="none" stroke="rgba(255,214,170,.2)" stroke-width="1.2" />
    <path :d="archPath(OUTER.half, OUTER.rise)" fill="none" stroke="#070504" stroke-width="1.8" />
    <path :d="archPath(61, 61) + archPath(48, 49)" fill="none" stroke="#000" stroke-opacity=".75" stroke-width="2" transform="translate(0 .9)" />
    <path :d="archPath(61, 61) + archPath(48, 49)" fill="none" :stroke="url('bronze')" stroke-width="1.1" />
    <path :d="band + jambs" class="carve" transform="translate(0 .7)" />
    <path :d="band + jambs" fill="none" :stroke="url('bronze')" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round" />

    <!-- the two leaves, iron over wood -->
    <g :clip-path="url('opening')">
      <rect x="60" y="110" width="110" height="150" :fill="url('leaf')" />
      <rect x="60" y="110" width="110" height="150" :fill="url('iron')" class="mult" :filter="`url(#${uid}-wall-lift)`" opacity=".85" />
      <path :d="rays" fill="none" stroke="#000" stroke-opacity=".7" stroke-width="2" transform="translate(0 .8)" />
      <path :d="rays" fill="none" stroke="#9a6b3e" stroke-width="1" />
      <path :d="`M${CX - 44} ${SPRING + 4}H${CX + 44}`" stroke="#9a6b3e" stroke-width="1.2" />
      <path :d="leafRunes" class="carve" transform="translate(0 .6)" />
      <path :d="leafRunes" fill="none" stroke="#c98d52" stroke-width=".95" stroke-linecap="round" />
      <g fill="none" stroke-linejoin="round">
        <path d="M74 190H107L110 193V250L107 253H74L71 250V193Z M123 190H156L159 193V250L156 253H123L120 250V193Z" stroke="#000" stroke-opacity=".8" stroke-width="2.2" transform="translate(0 .9)" />
        <path d="M74 190H107L110 193V250L107 253H74L71 250V193Z M123 190H156L159 193V250L156 253H123L120 250V193Z" :stroke="url('bronze')" stroke-width="1.2" />
        <path :d="diamond(CX, 222, 18, 25) + diamond(CX, 222, 11, 16)" stroke="#000" stroke-opacity=".8" stroke-width="2.2" transform="translate(0 .9)" />
        <path :d="diamond(CX, 222, 18, 25) + diamond(CX, 222, 11, 16)" :stroke="url('bronze')" stroke-width="1.3" />
      </g>
      <g v-for="x in [92, 138]" :key="x">
        <circle :cx="x" :cy="223" r="5.2" fill="none" stroke="#000" stroke-width="2.4" stroke-opacity=".8" transform="translate(0 .9)" />
        <circle :cx="x" :cy="223" r="5.2" fill="none" :stroke="url('bronze')" stroke-width="1.6" />
        <circle :cx="x" :cy="217.5" r="1.6" fill="#c98d52" />
      </g>
      <path :d="rivets" stroke="#d6a26a" stroke-width="2.4" stroke-linecap="round" />
      <!-- the seam between the leaves; ajar on a red light when a session is open -->
      <path v-if="props.live" :d="`M${CX - .8} 118L${CX + .8} 118L${CX + 2.6} 258L${CX - 2.6} 258Z`" :fill="url('gap')" />
      <path v-if="props.live" :d="`M${CX - .8} 118L${CX + .8} 118L${CX + 2.6} 258L${CX - 2.6} 258Z`" fill="#ff5a28" :filter="url('glow')" opacity=".5" />
      <path v-else :d="`M${CX} 116V258`" stroke="#050302" stroke-width="1.6" />
      <!-- the shadow of the arch on the leaves -->
      <path :d="archPath(INNER.half, INNER.rise)" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="7" />
    </g>
    <ellipse v-if="props.live" :cx="CX" cy="262" rx="40" ry="9" :fill="url('spill')" />

    <!-- gems of the arch -->
    <g v-for="[x, y] in [[CX, 104.5], [CX - 54.5, SPRING], [CX + 54.5, SPRING]]" :key="`${x}-${y}`">
      <path :d="diamond(x, y, 5.6, 6.6)" fill="#120a06" stroke="#c98d52" stroke-width="1" />
      <path :d="diamond(x, y, 3.6, 4.4)" :fill="url('ember')" class="gem" />
    </g>

    <!-- the medallion of the maze, its ember -->
    <circle :cx="CX" cy="86" r="21" :fill="url('carved')" />
    <circle :cx="CX" cy="86" r="21" :fill="url('stone')" class="mult" :filter="`url(#${uid}-wall-lift)`" opacity=".7" />
    <circle :cx="CX" cy="86" r="20.3" fill="none" stroke="rgba(255,214,170,.22)" stroke-width="1" />
    <circle :cx="CX" cy="86" r="21" fill="none" stroke="#070504" stroke-width="1.6" />
    <path :d="`M${CX + 19} 86A19 19 0 1 1 ${CX + 19} 85.9` + maze" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="2" transform="translate(0 .8)" />
    <path :d="`M${CX + 19} 86A19 19 0 1 1 ${CX + 19} 85.9` + maze" fill="none" :stroke="url('bronze')" stroke-width="1.15" stroke-linecap="round" />
    <circle :cx="CX" cy="86" r="3.4" :fill="url('ember')" class="gem" />
  </svg>
</template>

<style scoped>
.art { display: block; width: 100%; height: 100%; }
.mult { mix-blend-mode: multiply; }
.carve { fill: none; stroke: #000; stroke-opacity: .85; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
.gem { filter: drop-shadow(0 0 3px rgba(255, 90, 40, .95)); }
.flame { filter: drop-shadow(0 0 6px rgba(255, 150, 60, .95)); }
</style>
