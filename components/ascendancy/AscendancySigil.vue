<script setup lang="ts">
// The emblem of each ascendancy, engraved in gold: the Vaal pyramid and its spiral, the
// Perandus coin and its die, the Karui shield and its koru, the Kalguuran rune tablet.
import type { AscendancyId } from '~/types/ascendancy'

defineProps<{ id: AscendancyId, hidden?: boolean }>()

// A spiral from the centre outwards, as a polyline.
const spiral = (cx: number, cy: number, turns: number, radius: number) => {
  const points: string[] = []
  for (let step = 0; step <= turns * 36; step++) {
    const angle = step / 36 * Math.PI * 2
    const r = radius * step / (turns * 36)
    points.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`)
  }
  return points.join(' ')
}
const ticks = Array.from({ length: 24 }, (_, i) => {
  const a = i / 24 * Math.PI * 2
  return `M${50 + 30 * Math.cos(a)} ${50 + 30 * Math.sin(a)} L${50 + 33 * Math.cos(a)} ${50 + 33 * Math.sin(a)}`
}).join(' ')
const star = Array.from({ length: 16 }, (_, i) => {
  const a = i / 16 * Math.PI * 2 - Math.PI / 2
  const r = i % 2 ? 14 : (i % 4 ? 34 : 40)
  return `${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`
}).join(' ')
</script>

<template>
  <svg class="sigil" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <g v-if="hidden" class="sigil__hidden">
      <circle cx="50" cy="50" r="30" />
      <path d="M42 40a8 8 0 1 1 11 7.4c-2.3 1-3 2.4-3 4.6v3" />
      <circle cx="50" cy="62" r="1.6" class="sigil__dot" />
    </g>
    <g v-else-if="id === 'vaal_priest'">
      <path class="sigil__fill" d="M18 80H82V72H75V64H68V56H61V48H39V56H32V64H25V72H18Z" />
      <path class="sigil__line" d="M45 80V48M55 80V48M45 74H55M45 68H55M45 62H55M45 56H55" />
      <circle class="sigil__fill" cx="50" cy="28" r="13" />
      <polyline class="sigil__line" :points="spiral(50, 28, 2, 9)" />
      <path class="sigil__line" d="M50 11V6M62 16l4-4M38 16l-4-4M67 28h5M33 28h-5" />
    </g>
    <g v-else-if="id === 'perandus_gambler'">
      <circle class="sigil__fill" cx="50" cy="50" r="33" />
      <circle class="sigil__line" cx="50" cy="50" r="26" />
      <path class="sigil__line" :d="ticks" />
      <rect class="sigil__line" x="38" y="38" width="24" height="24" rx="3" transform="rotate(45 50 50)" />
      <circle class="sigil__dot" cx="50" cy="50" r="2.4" />
      <circle class="sigil__dot" cx="50" cy="40.5" r="2" />
      <circle class="sigil__dot" cx="50" cy="59.5" r="2" />
      <circle class="sigil__dot" cx="40.5" cy="50" r="2" />
      <circle class="sigil__dot" cx="59.5" cy="50" r="2" />
    </g>
    <g v-else-if="id === 'karui_guardian'">
      <circle class="sigil__fill" cx="50" cy="50" r="33" />
      <circle class="sigil__line" cx="50" cy="50" r="27" />
      <polyline class="sigil__line sigil__line--thick" :points="spiral(50, 50, 2.6, 19)" />
      <path class="sigil__line" d="M50 14 54 22H46ZM86 50 78 54V46ZM50 86 46 78H54ZM14 50 22 46V54Z" />
    </g>
    <g v-else>
      <polygon class="sigil__star" :points="star" />
      <rect class="sigil__fill" x="31" y="22" width="38" height="56" rx="6" />
      <path class="sigil__line" d="M40 32V46L48 39M56 32 62 38 56 44M40 54H60M44 54V68M52 60 60 68M60 60 52 68" />
    </g>
  </svg>
</template>

<style scoped>
.sigil { display: block; width: 100%; height: 100%; overflow: visible; }
.sigil__fill { fill: color-mix(in srgb, var(--sigil-hue, #d6a548) 18%, #120e0b); stroke: #e8c07a; stroke-width: 1.6; stroke-linejoin: round; }
.sigil__line { fill: none; stroke: #f0cf8e; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
.sigil__line--thick { stroke-width: 2.2; }
.sigil__dot { fill: #f0cf8e; }
.sigil__star { fill: none; stroke: color-mix(in srgb, var(--sigil-hue, #d6a548) 70%, #f0cf8e); stroke-width: 1; opacity: .65; }
.sigil__hidden circle:first-child { fill: #15110e; stroke: #6e5a44; stroke-width: 1.4; stroke-dasharray: 3 4; }
.sigil__hidden path { fill: none; stroke: #8f7a62; stroke-width: 3; stroke-linecap: round; }
.sigil__hidden .sigil__dot { fill: #8f7a62; }
</style>
