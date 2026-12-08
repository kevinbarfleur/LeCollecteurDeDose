<script setup lang="ts">
// The emblem of an ascendancy (utils/ascendancyEmblems.ts), struck in gold over an enamel of its
// colour, its gems burning. Drawn small (under 48 px) it drops its fine details and thickens.
// `fluid` fills its box (then `size` only says how much detail it keeps).
import type { AscendancyId } from '~/types/ascendancy'
import { ascendancyById } from '~/utils/ascendancies'
import { emblems } from '~/utils/ascendancyEmblems'

const props = withDefaults(defineProps<{ id: AscendancyId | null, size?: number, hidden?: boolean, dim?: boolean, fluid?: boolean }>(), { size: 64, hidden: false, dim: false, fluid: false })

const uid = useId()
const small = computed(() => props.size < 48)
const hue = computed(() => props.id && !props.hidden ? ascendancyById[props.id].hue : '#8f7a62')
const layers = computed(() => (props.id && !props.hidden ? emblems[props.id] : emblems.sealed).filter(layer => !small.value || !layer.fine))
const weight = computed(() => small.value ? 1.7 : 1)
/** `amount` of colour a in colour b, as hex. */
const mix = (a: string, amount: number, b: string) => {
  const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const [x, y] = [rgb(a), rgb(b)]
  return '#' + x.map((v, i) => Math.round(v * amount + y[i]! * (1 - amount)).toString(16).padStart(2, '0')).join('')
}
</script>

<template>
  <svg class="emblem" :class="{ 'emblem--dim': dim }" :width="fluid ? '100%' : size" :height="fluid ? '100%' : size" viewBox="-4 -4 108 108" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient :id="`${uid}-gold`" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
        <stop offset="0" stop-color="#fff0c4" />
        <stop offset=".45" stop-color="#e3b264" />
        <stop offset="1" stop-color="#93602a" />
      </linearGradient>
      <radialGradient :id="`${uid}-enamel`" cx=".42" cy=".32" r=".85">
        <stop offset="0" :stop-color="mix(hue, .46, '#1c140f')" />
        <stop offset=".6" :stop-color="mix(hue, .22, '#120d0a')" />
        <stop offset="1" stop-color="#0b0807" />
      </radialGradient>
      <radialGradient :id="`${uid}-gem`" cx=".38" cy=".3" r=".8">
        <stop offset="0" :stop-color="mix(hue, .35, '#fff6e8')" />
        <stop offset=".45" :stop-color="hue" />
        <stop offset="1" :stop-color="mix(hue, .55, '#120806')" />
      </radialGradient>
      <filter :id="`${uid}-glow`" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.6" />
      </filter>
      <filter :id="`${uid}-shadow`" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="1.6" stdDeviation="1.6" flood-color="#000" flood-opacity=".75" />
      </filter>
    </defs>
    <g :filter="`url(#${uid}-shadow)`">
      <template v-for="(layer, k) in layers" :key="k">
        <template v-if="layer.kind === 'plate'">
          <path :d="layer.d" fill="none" stroke="#0a0705" :stroke-width="5 * weight" stroke-linejoin="round" />
          <path :d="layer.d" :fill="`url(#${uid}-enamel)`" :stroke="`url(#${uid}-gold)`" :stroke-width="2.2 * weight" stroke-linejoin="round" />
        </template>
        <template v-else-if="layer.kind === 'line'">
          <path :d="layer.d" fill="none" stroke="#0a0705" :stroke-width="3.6 * weight" stroke-linecap="round" stroke-linejoin="round" />
          <path :d="layer.d" fill="none" :stroke="`url(#${uid}-gold)`" :stroke-width="1.7 * weight" stroke-linecap="round" stroke-linejoin="round" />
        </template>
        <template v-else-if="layer.kind === 'gem'">
          <path :d="layer.d" :fill="hue" :filter="`url(#${uid}-glow)`" opacity=".85" class="emblem__light" />
          <path :d="layer.d" :fill="`url(#${uid}-gem)`" stroke="#f3d08a" :stroke-width=".9 * weight" stroke-linejoin="round" />
        </template>
        <template v-else>
          <path :d="layer.d" fill="none" :stroke="hue" :stroke-width="6 * weight" stroke-linecap="round" :filter="`url(#${uid}-glow)`" class="emblem__light" />
          <path :d="layer.d" fill="none" :stroke="mix(hue, .3, '#fff8ec')" :stroke-width="2.2 * weight" stroke-linecap="round" stroke-linejoin="round" />
        </template>
      </template>
    </g>
  </svg>
</template>

<style scoped>
.emblem { display: block; flex: none; overflow: visible; }
.emblem--dim { filter: grayscale(.8) brightness(.6); }
.emblem--dim .emblem__light { opacity: 0; }
</style>
