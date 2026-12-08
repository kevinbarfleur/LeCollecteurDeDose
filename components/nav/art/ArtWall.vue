<script setup lang="ts">
// The wall behind a « Jouer » illustration, as the 3D Temple and Labyrinth build theirs: ashlar
// blocks of the stone texture of the site, each its own warm tone, bevelled (lit upper lip,
// shaded lower edge) and set in dark mortar; the light of the torches on it, and a vignette.
// Drawn inside the illustration's own <svg> (a <g>), its ids prefixed with `uid`.
import { ashlar, ashlarPaths } from '~/utils/navArt'

const props = withDefaults(defineProps<{
  uid: string
  width?: number
  height?: number
  seed?: number
  /** Where the light comes from: torches, an orb… (x, y, radius, colour). */
  lights?: { x: number, y: number, r: number, color: string, strength?: number }[]
  rowHeight?: number
}>(), { width: 230, height: 300, seed: 7, lights: () => [], rowHeight: 30 })

const id = (name: string) => `${props.uid}-wall-${name}`
const blocks = computed(() => ashlar(props.width, props.height, props.seed, props.rowHeight))
const paths = computed(() => ashlarPaths(blocks.value))
</script>

<template>
  <g>
    <defs>
      <pattern :id="id('stone')" patternUnits="userSpaceOnUse" width="110" height="110">
        <image href="/textures/stone.webp" width="110" height="110" />
      </pattern>
      <radialGradient v-for="(light, n) in lights" :id="id(`light-${n}`)" :key="n" gradientUnits="userSpaceOnUse" :cx="light.x" :cy="light.y" :r="light.r">
        <stop offset="0" :stop-color="light.color" :stop-opacity="light.strength ?? 0.55" />
        <stop offset="0.45" :stop-color="light.color" :stop-opacity="(light.strength ?? 0.55) * 0.35" />
        <stop offset="1" :stop-color="light.color" stop-opacity="0" />
      </radialGradient>
      <!-- the stone texture of the site is dark: lifted to mid-grey, it then shades whatever it is laid on -->
      <filter :id="id('lift')" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feComponentTransfer><feFuncR type="linear" slope="2.6" /><feFuncG type="linear" slope="2.6" /><feFuncB type="linear" slope="2.6" /></feComponentTransfer>
      </filter>
      <radialGradient :id="id('vignette')" cx=".5" cy=".46" r=".72">
        <stop offset=".3" stop-color="#000" stop-opacity="0" />
        <stop offset="1" stop-color="#000" stop-opacity=".8" />
      </radialGradient>
    </defs>
    <!-- the stone: warm base, the texture of the site multiplied on it, a tone per block -->
    <rect :width="width" :height="height" fill="#6c4c35" />
    <rect :width="width" :height="height" :fill="`url(#${id('stone')})`" :filter="`url(#${id('lift')})`" class="wall__texture" />
    <rect v-for="(block, n) in blocks" :key="n" :x="block.x" :y="block.y" :width="block.w" :height="block.h"
      :fill="block.tone > .5 ? '#c08a5a' : '#1a0f08'" :fill-opacity="Math.abs(block.tone - .5) * .34" />
    <!-- bevels and mortar -->
    <path :d="paths.lips" class="wall__lip" />
    <path :d="paths.shades" class="wall__shade" />
    <path :d="paths.joints" class="wall__joint" />
    <!-- the light falling on it -->
    <rect v-for="(light, n) in lights" :key="`l${n}`" :width="width" :height="height" :fill="`url(#${id(`light-${n}`)})`" class="wall__light" />
    <rect :width="width" :height="height" :fill="`url(#${id('vignette')})`" />
  </g>
</template>

<style scoped>
.wall__texture { mix-blend-mode: multiply; }
/* the stone of the scenes is dark: the texture over a warm base, then darkened as a whole */
.wall__dark { mix-blend-mode: multiply; }
.wall__lip { fill: none; stroke: rgba(255, 214, 170, .13); stroke-width: 1.1; }
.wall__shade { fill: none; stroke: rgba(0, 0, 0, .45); stroke-width: 1.6; }
.wall__joint { fill: none; stroke: #0a0705; stroke-width: 2.2; stroke-linejoin: round; }
.wall__light { mix-blend-mode: screen; }
</style>
