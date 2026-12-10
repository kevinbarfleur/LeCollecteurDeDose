<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import type { Card } from '~/types/card'

// A card that came out of a booster: face down (the Collecteur's back, tinted by its tier), it
// strains with its tier's light when it is a rare one (`charging`), then turns over with a burst
// of light in its colour. The face is the site's own GameCard, with its tilt and its foil.
const props = defineProps<{ card: Card, revealed: boolean, charging?: boolean, rarity: 0 | 1 | 2 }>()
const tierRgb: Record<string, string> = { T0: '233, 190, 92', T1: '176, 140, 230', T2: '120, 170, 210', T3: '170, 170, 176' }
const tint = computed(() => props.card.foil && props.card.tier !== 'T0' ? '255, 214, 236' : tierRgb[props.card.tier] ?? tierRgb.T3)
</script>

<template>
  <div class="opening-card" :class="[`opening-card--r${rarity}`, { 'is-revealed': revealed, 'is-charging': charging }]" :style="{ '--tint': tint }">
    <span class="opening-card__burst" aria-hidden="true" />
    <div class="opening-card__body">
      <div class="opening-card__face opening-card__face--back" aria-hidden="true">
        <GameCard :card="card" :owned="false" preview-only view-only />
      </div>
      <div class="opening-card__face opening-card__face--front">
        <GameCard v-if="revealed" :card="card" owned preview-only :show-flavour="false" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.opening-card {
  position: relative; width: var(--opening-card, 180px); aspect-ratio: 2.5 / 3.5; perspective: 1100px;
  --card-border-radius: 10px; --card-width: 100%; --card-height: 100%;
}
.opening-card__body {
  position: absolute; inset: 0; transform-style: preserve-3d;
  transition: transform .5s cubic-bezier(.2, .9, .25, 1.15);
}
.is-revealed .opening-card__body { transform: rotateY(180deg); }
.opening-card__face {
  position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; border-radius: 10px;
}
.opening-card__face :deep(.game-card) { box-shadow: 0 14px 30px -8px rgba(0, 0, 0, .85), 0 2px 6px rgba(0, 0, 0, .5); }
.opening-card__face--front { transform: rotateY(180deg); }
.opening-card__face :deep(.game-card-container),
.opening-card__face :deep(.card-tilt-container) { height: 100%; perspective: none; }
/* Face down, a rare card strains with its tier's light */
.opening-card__face--back::after {
  content: ""; position: absolute; inset: -2px; border-radius: 12px; pointer-events: none; opacity: 0;
  box-shadow: 0 0 0 2px rgba(var(--tint), .9), 0 0 26px 6px rgba(var(--tint), .75), inset 0 0 30px rgba(var(--tint), .45);
  transition: opacity .25s;
}
.is-charging .opening-card__face--back::after { opacity: 1; }
.is-charging .opening-card__body { animation: strain .09s linear infinite alternate; }
.opening-card--r2.is-charging .opening-card__body { animation-duration: .06s; }
@keyframes strain {
  from { transform: translate(-1.5px, .5px) rotate(-.6deg); }
  to { transform: translate(1.5px, -.5px) rotate(.6deg); }
}
/* Once turned, rares keep a halo of their colour */
.is-revealed.opening-card--r1 .opening-card__face--front { box-shadow: 0 0 0 1px rgba(var(--tint), .6), 0 0 22px 2px rgba(var(--tint), .45), 0 14px 30px -8px rgba(0, 0, 0, .85); }
.is-revealed.opening-card--r2 .opening-card__face--front { box-shadow: 0 0 0 2px rgba(var(--tint), .85), 0 0 40px 8px rgba(var(--tint), .6), 0 14px 30px -8px rgba(0, 0, 0, .85); }
/* The burst of light when a rare turns over */
.opening-card__burst {
  position: absolute; left: 50%; top: 50%; width: 260%; aspect-ratio: 1; translate: -50% -50%; border-radius: 50%; pointer-events: none;
  background:
    radial-gradient(circle, rgba(var(--tint), .9) 0%, rgba(var(--tint), .35) 18%, transparent 46%),
    repeating-conic-gradient(from 0deg, rgba(var(--tint), .5) 0deg 4deg, transparent 4deg 22deg);
  -webkit-mask: radial-gradient(circle, #000 20%, transparent 62%); mask: radial-gradient(circle, #000 20%, transparent 62%);
  opacity: 0; scale: .3; z-index: -1; mix-blend-mode: screen;
}
.is-revealed.opening-card--r1 .opening-card__burst { animation: burst .9s cubic-bezier(.15, .7, .3, 1) forwards; }
.is-revealed.opening-card--r2 .opening-card__burst { animation: burst 1.6s cubic-bezier(.15, .7, .3, 1) forwards, spin 6s linear infinite; }
@keyframes burst {
  0% { opacity: 0; scale: .3; }
  18% { opacity: 1; scale: 1; }
  100% { opacity: var(--rest, 0); scale: 1.15; }
}
.opening-card--r2 { --rest: .35; }
@keyframes spin { to { rotate: 360deg; } }
@media (prefers-reduced-motion: reduce) {
  .opening-card__body { transition: none; }
  .is-charging .opening-card__body { animation: none; }
  .opening-card__burst { display: none; }
}
</style>
