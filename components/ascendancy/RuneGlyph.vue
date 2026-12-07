<script setup lang="ts">
// A rune of the Explorer as it is carved on its stone in the 3D orbit (utils/labyrinth3d/explorer.ts):
// the same glyph (utils/labyrinth3d/carving.ts glyphStrokes), glowing blue in a hexagon of stone.
import { glyphStrokes } from '~/utils/labyrinth3d/carving'

const props = withDefaults(defineProps<{ index: number, size?: number, dim?: boolean }>(), { size: 30, dim: false })
const strokes = computed(() => glyphStrokes[props.index % glyphStrokes.length]!
  .map(stroke => stroke.map(([x, y]) => `${(30 + x * 40).toFixed(1)},${(30 + y * 40).toFixed(1)}`).join(' ')))
const hexagon = (r: number) => Array.from({ length: 6 }, (_, k) => { const a = k / 6 * Math.PI * 2; return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}` }).join(' ')
</script>

<template>
  <svg class="rune-glyph" :class="{ 'rune-glyph--dim': dim }" :width="size" :height="size" viewBox="0 0 100 100" aria-hidden="true">
    <polygon :points="hexagon(48)" class="rune-glyph__rim" />
    <polygon :points="hexagon(40)" class="rune-glyph__face" />
    <polyline v-for="(points, k) in strokes" :key="k" :points="points" class="rune-glyph__glow" />
    <polyline v-for="(points, k) in strokes" :key="`c${k}`" :points="points" class="rune-glyph__core" />
  </svg>
</template>

<style scoped>
.rune-glyph { flex: none; overflow: visible; vertical-align: middle; }
.rune-glyph__rim { fill: #6a4a34; stroke: #2a1a12; stroke-width: 2; }
.rune-glyph__face { fill: #141a22; stroke: #9a6a48; stroke-width: 2.5; }
.rune-glyph__glow { fill: none; stroke: #5aa8ff; stroke-width: 11; stroke-linecap: round; stroke-linejoin: round; opacity: .45; filter: blur(3px); }
.rune-glyph__core { fill: none; stroke: #e6f3ff; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
.rune-glyph--dim .rune-glyph__glow { opacity: .08; }
.rune-glyph--dim .rune-glyph__core { stroke: #5a6a7a; }
.rune-glyph--dim .rune-glyph__face { fill: #12141a; }
</style>
