<script setup lang="ts">
// The Labyrinth for the « Jouer » triptych: on the wall of the hall of the four doors, between two
// torches, a great diamond of carved stone cut into four, each tile bearing the emblem of an
// ascendancy (components/ascendancy/AscendancyEmblem.vue), the maze of Izaro at the crossing.
// `worn`: the ascendancy the player wears, its tile lit in its colour.
import type { AscendancyId } from '~/types/ascendancy'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import ArtWall from '~/components/nav/art/ArtWall.vue'
import { ascendancyById } from '~/utils/ascendancies'
import { diamond, glyph } from '~/utils/navArt'

const props = withDefaults(defineProps<{ worn?: AscendancyId | null }>(), { worn: null })
const uid = useId()
const id = (name: string) => `${uid}-${name}`
const url = (name: string) => `url(#${id(name)})`
const lift = `url(#${uid}-wall-lift)`

const C = { x: 115, y: 158 }
const tiles = [
  { id: 'vaal_priest', x: 115, y: 158 - 51.5 },
  { id: 'perandus_gambler', x: 115 + 45, y: 158 },
  { id: 'kalguuran_explorer', x: 115, y: 158 + 51.5 },
  { id: 'karui_guardian', x: 115 - 45, y: 158 },
] as const
// The field inside the border (rx 90, ry 103) holds the four tiles, each half its size, a joint apart.
const TILE = { rx: 42.5, ry: 48.5 }
const OUTER = { rx: 104, ry: 118 }
// The lit and the shaded half of a bevelled diamond: upper-left edges catch the light.
const lit = (x: number, y: number, rx: number, ry: number) => `M${x - rx} ${y}L${x} ${y - ry}L${x + rx} ${y}`
const shade = (x: number, y: number, rx: number, ry: number) => `M${x + rx} ${y}L${x} ${y + ry}L${x - rx} ${y}`
// Glyphs along the four edges of the great diamond
const edgeGlyphs = [[0, -1, 1, 0], [1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1]].flatMap(([ax, ay, bx, by], side) =>
  Array.from({ length: 6 }, (_, i) => {
    const t = (i + 1.5) / 8.5
    const rx = OUTER.rx - 7, ry = OUTER.ry - 7.5
    const x = C.x + (ax! + (bx! - ax!) * t) * rx, y = C.y + (ay! + (by! - ay!) * t) * ry
    return glyph((i * 3 + side) % 8, x, y, 6.5, Math.atan2((by! - ay!) * ry, (bx! - ax!) * rx))
  })).join('')
const ring = (r: number, from: number, to: number) => {
  const p = (d: number) => `${(C.x + r * Math.cos(d * Math.PI / 180)).toFixed(1)} ${(C.y + r * Math.sin(d * Math.PI / 180)).toFixed(1)}`
  return `M${p(from)}A${r} ${r} 0 ${((to - from + 360) % 360) > 180 ? 1 : 0} 1 ${p(to)}`
}
const maze = [ring(13, -70, 250), ring(8.5, 110, 430), ring(4.5, -160, 160), `M${C.x + 8.5} ${C.y}h4.5M${C.x - 13} ${C.y}h4.5`].join('')
const hue = (tile: typeof tiles[number]) => ascendancyById[tile.id].hue
</script>

<template>
  <div class="laby">
    <svg class="art" viewBox="0 0 230 300" aria-hidden="true">
      <defs>
        <pattern :id="id('stone')" patternUnits="userSpaceOnUse" width="80" height="80"><image href="/textures/stone.webp" width="80" height="80" /></pattern>
        <linearGradient :id="id('carved')" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#8a6448" /><stop offset=".5" stop-color="#5c4230" /><stop offset="1" stop-color="#2e2016" />
        </linearGradient>
        <linearGradient :id="id('sunk')" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#20160f" /><stop offset=".6" stop-color="#3c2b1e" /><stop offset="1" stop-color="#4e3828" />
        </linearGradient>
        <linearGradient :id="id('bronze')" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#e8b47a" /><stop offset=".45" stop-color="#a86c3a" /><stop offset="1" stop-color="#5e3a1e" />
        </linearGradient>
        <radialGradient :id="id('ember')" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="#ffd0a0" /><stop offset=".35" stop-color="#ff6a2a" /><stop offset="1" stop-color="#7a1406" />
        </radialGradient>
        <radialGradient :id="id('flame')" cx=".5" cy=".75" r=".65">
          <stop offset="0" stop-color="#fff6dc" /><stop offset=".3" stop-color="#ffcf6a" /><stop offset=".7" stop-color="#ff7a24" /><stop offset="1" stop-color="#b8300c" stop-opacity="0" />
        </radialGradient>
        <radialGradient v-for="tile in tiles" :id="id(`lit-${tile.id}`)" :key="tile.id" cx=".5" cy=".5" r=".5">
          <stop offset="0" :stop-color="hue(tile)" stop-opacity=".75" /><stop offset=".7" :stop-color="hue(tile)" stop-opacity=".15" /><stop offset="1" :stop-color="hue(tile)" stop-opacity="0" />
        </radialGradient>
        <filter :id="id('cast')" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.4" /></filter>
      </defs>

      <ArtWall :uid="uid" :seed="23" :row-height="26"
        :lights="[{ x: 22, y: 84, r: 70, color: '#ff9a48', strength: .6 }, { x: 208, y: 84, r: 70, color: '#ff9a48', strength: .6 }, { x: 115, y: 158, r: 120, color: '#ff7a3a', strength: .12 }]" />

      <!-- the two torches -->
      <g v-for="x in [22, 208]" :key="x" transform="translate(0 24)">
        <path :d="`M${x} 82V68M${x - 7} 67L${x - 5} 75H${x + 5}L${x + 7} 67M${x - 7} 67H${x + 7}`" fill="none" stroke="#6e5030" stroke-width="1.3" />
        <path :d="`M${x} 40C${x + 6} 48 ${x + 7} 57 ${x + 4} 62C${x + 2} 66 ${x - 2} 66 ${x - 4} 62C${x - 7} 57 ${x - 6} 48 ${x} 40Z`" :fill="url('flame')" class="flame" />
        <path :d="`M${x} 51C${x + 2.5} 56 ${x + 2.5} 60 ${x} 63C${x - 2.5} 60 ${x - 2.5} 56 ${x} 51Z`" fill="#fff8e6" opacity=".9" />
      </g>

      <!-- the great diamond: its shadow on the wall, the carved border, its glyphs -->
      <path :d="diamond(C.x, C.y, OUTER.rx, OUTER.ry)" fill="#000" opacity=".8" :filter="url('cast')" transform="translate(2 4)" />
      <path :d="diamond(C.x, C.y, OUTER.rx, OUTER.ry)" :fill="url('carved')" />
      <path :d="diamond(C.x, C.y, OUTER.rx, OUTER.ry)" :fill="url('stone')" :filter="lift" class="mult" />
      <path :d="lit(C.x, C.y, OUTER.rx - 1, OUTER.ry - 1)" fill="none" stroke="rgba(255,220,180,.3)" stroke-width="1.2" />
      <path :d="diamond(C.x, C.y, OUTER.rx, OUTER.ry)" fill="none" stroke="#060403" stroke-width="1.8" />
      <path :d="diamond(C.x, C.y, OUTER.rx - 14, OUTER.ry - 15)" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="2.2" transform="translate(0 .9)" />
      <path :d="diamond(C.x, C.y, OUTER.rx - 14, OUTER.ry - 15)" fill="none" :stroke="url('bronze')" stroke-width="1.2" />
      <path :d="edgeGlyphs" class="carve" transform="translate(0 .7)" />
      <path :d="edgeGlyphs" fill="none" :stroke="url('bronze')" stroke-width=".95" stroke-linecap="round" stroke-linejoin="round" />

      <!-- the four tiles, sunk in the stone; the worn one lit in its colour -->
      <g v-for="tile in tiles" :key="tile.id">
        <path :d="diamond(tile.x, tile.y, TILE.rx, TILE.ry)" :fill="url('sunk')" />
        <path :d="diamond(tile.x, tile.y, TILE.rx, TILE.ry)" :fill="url('stone')" :filter="lift" class="mult" opacity=".8" />
        <path v-if="props.worn === tile.id" :d="diamond(tile.x, tile.y, TILE.rx, TILE.ry)" :fill="url(`lit-${tile.id}`)" class="screen" />
        <path :d="lit(tile.x, tile.y, TILE.rx, TILE.ry)" fill="none" stroke="#050302" stroke-width="2.6" />
        <path :d="shade(tile.x, tile.y, TILE.rx - .8, TILE.ry - .8)" fill="none" stroke="rgba(255,220,180,.22)" stroke-width="1.2" />
        <path :d="diamond(tile.x, tile.y, TILE.rx - 6, TILE.ry - 6.4)" fill="none" stroke="#000" stroke-opacity=".75" stroke-width="2" transform="translate(0 .8)" />
        <path :d="diamond(tile.x, tile.y, TILE.rx - 6, TILE.ry - 6.4)" fill="none" :stroke="props.worn === tile.id ? hue(tile) : '#9a6638'" stroke-width="1.1"
          :style="props.worn === tile.id ? { filter: `drop-shadow(0 0 3px ${hue(tile)})` } : undefined" />
      </g>

      <!-- the maze at the crossing, its ember -->
      <circle :cx="C.x" :cy="C.y" r="18" fill="#000" opacity=".7" :filter="url('cast')" transform="translate(1 2.5)" />
      <circle :cx="C.x" :cy="C.y" r="17" :fill="url('carved')" />
      <circle :cx="C.x" :cy="C.y" r="17" :fill="url('stone')" :filter="lift" class="mult" />
      <circle :cx="C.x" :cy="C.y" r="17" fill="none" stroke="#060403" stroke-width="1.5" />
      <path :d="`M${C.x + 15.5} ${C.y}A15.5 15.5 0 1 1 ${C.x + 15.5} ${C.y - .1}` + maze" fill="none" stroke="#000" stroke-opacity=".8" stroke-width="1.9" transform="translate(0 .8)" />
      <path :d="`M${C.x + 15.5} ${C.y}A15.5 15.5 0 1 1 ${C.x + 15.5} ${C.y - .1}` + maze" fill="none" :stroke="url('bronze')" stroke-width="1.05" stroke-linecap="round" />
      <circle :cx="C.x" :cy="C.y" r="2.6" :fill="url('ember')" class="gem" />

      <!-- the gems at the four points -->
      <g v-for="[x, y] in [[C.x, C.y - OUTER.ry + 6], [C.x + OUTER.rx - 6, C.y], [C.x, C.y + OUTER.ry - 6], [C.x - OUTER.rx + 6, C.y]]" :key="`${x}-${y}`">
        <path :d="diamond(x, y, 5, 5.8)" fill="#120a06" stroke="#c98d52" stroke-width="1" />
        <path :d="diamond(x, y, 3.2, 3.8)" :fill="url('ember')" class="gem" />
      </g>
    </svg>
    <span v-for="tile in tiles" :key="tile.id" class="laby__emblem" :class="{ 'is-worn': props.worn === tile.id, 'is-other': props.worn && props.worn !== tile.id }"
      :style="{ left: `${tile.x / 230 * 100}%`, top: `${tile.y / 300 * 100}%`, '--hue': hue(tile) }">
      <AscendancyEmblem :id="tile.id" :size="96" fluid />
    </span>
  </div>
</template>

<style scoped>
.laby { position: relative; width: 100%; height: 100%; }
.art { display: block; width: 100%; height: 100%; }
.mult { mix-blend-mode: multiply; }
.screen { mix-blend-mode: screen; }
.carve { fill: none; stroke: #000; stroke-opacity: .85; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.gem { filter: drop-shadow(0 0 3px rgba(255, 90, 40, .95)); }
.flame { filter: drop-shadow(0 0 6px rgba(255, 150, 60, .95)); }
.laby__emblem {
  position: absolute;
  width: 25%;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, .9));
}
.laby__emblem.is-worn { filter: drop-shadow(0 0 8px var(--hue)) drop-shadow(0 2px 2px rgba(0, 0, 0, .9)); }
.laby__emblem.is-other { opacity: .78; }
</style>
