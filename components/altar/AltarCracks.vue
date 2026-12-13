<script setup lang="ts">
// The hint of a series of « rien » on the card that lies on the Altar (db/neon/036, task-040): the
// card cracks once after its first « rien », twice after its second. It never says a number nor a
// chance: the player only sees that the Altar is wearing the card down. Each crack draws itself when
// it appears, then stays still (no endless animation over the Altar).
defineProps<{ count: number }>()

// In the card's own frame (100 × 140): a crack from the top left corner, then one from the bottom right.
const CRACKS = [
  { trunk: 'M-2 18 L10 22 L16 31 L24 33 L29 43 L37 47', branches: ['M16 31 L13 39 L15 45', 'M29 43 L34 38 L41 37'] },
  { trunk: 'M102 112 L90 109 L83 100 L76 99 L70 90 L62 88', branches: ['M83 100 L87 92 L85 86', 'M70 90 L66 96 L59 98'] },
]
</script>

<template>
  <svg class="altar-cracks" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">
    <g v-for="(crack, index) in CRACKS.slice(0, count)" :key="index" class="altar-cracks__crack">
      <path class="altar-cracks__glow" :d="crack.trunk" />
      <path v-for="branch in crack.branches" :key="branch" class="altar-cracks__glow altar-cracks__glow--branch" :d="branch" />
      <path class="altar-cracks__line" :d="crack.trunk" />
      <path v-for="branch in crack.branches" :key="branch + 'l'" class="altar-cracks__line altar-cracks__line--branch" :d="branch" />
    </g>
  </svg>
</template>

<style scoped>
.altar-cracks {
  position: absolute;
  z-index: 6;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  border-radius: inherit;
  pointer-events: none;
}
.altar-cracks path {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
  stroke-dasharray: 160;
  stroke-dashoffset: 160;
  animation: altar-crack-draw .9s cubic-bezier(.2, .7, .2, 1) forwards;
}
/* The ember under the crack, then the dark split itself */
.altar-cracks__glow { stroke: rgba(255, 74, 34, .55); stroke-width: 4; filter: blur(1.6px); }
.altar-cracks__glow--branch { stroke-width: 3; }
.altar-cracks__line { stroke: #1b0504; stroke-width: 1.6; }
.altar-cracks__line--branch { stroke-width: 1.1; }
.altar-cracks__crack path:nth-child(n + 2) { animation-delay: .25s; }
@keyframes altar-crack-draw { to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) {
  .altar-cracks path { animation: none; stroke-dashoffset: 0; }
}
</style>
