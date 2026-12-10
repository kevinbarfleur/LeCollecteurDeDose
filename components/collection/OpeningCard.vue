<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import type { Card } from '~/types/card'

// A card that came out of a booster, kept light so that fifty of them stay smooth: its back is the
// Collecteur's back as a plain image (the opening's WebGL scene draws it materializing, then the page
// shows this one in its place), and its face, the site's GameCard, is mounted only once the card has
// appeared. A rare one strains face down, then turns over; its light is drawn behind the cards by the
// opening (utils/boosterPack/auras.ts), as the Altar lights a card that turns foil.
const props = defineProps<{ card: Card, revealed: boolean, charging?: boolean, shown: boolean, rarity: 0 | 1 | 2 }>()
const tierRgb: Record<string, string> = { T0: '233, 190, 92', T1: '176, 140, 230', T2: '120, 170, 210', T3: '196, 188, 176' }
const tint = computed(() => props.card.foil && props.card.tier !== 'T0' ? '255, 214, 236' : tierRgb[props.card.tier] ?? tierRgb.T3)
</script>

<template>
  <div class="opening-card" :class="[`opening-card--r${rarity}`, { 'is-revealed': revealed, 'is-charging': charging, 'is-hidden': !shown }]" :style="{ '--tint': tint }">
    <div class="opening-card__body">
      <div class="opening-card__face opening-card__face--back" aria-hidden="true">
        <img src="/images/card-backs/back.svg" alt="" draggable="false">
      </div>
      <div class="opening-card__face opening-card__face--front">
        <GameCard v-if="shown" :card="card" owned preview-only :show-flavour="false" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.opening-card {
  position: relative; width: var(--opening-card, 180px); aspect-ratio: 2.5 / 3.5; perspective: 900px;
  --card-border-radius: 8px; --card-width: 100%; --card-height: 100%;
}
.opening-card.is-hidden { visibility: hidden; }
.opening-card__body {
  position: absolute; inset: 0; transform-style: preserve-3d;
  transition: transform .5s cubic-bezier(.2, .9, .25, 1.15);
}
.is-revealed .opening-card__body { transform: rotateY(180deg); }
.opening-card__face {
  position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; border-radius: 8px;
  box-shadow: 0 10px 22px -8px rgba(0, 0, 0, .9), 0 2px 5px rgba(0, 0, 0, .6);
}
.opening-card__face--back img { display: block; width: 100%; height: 100%; border-radius: 8px; }
.opening-card__face--front { transform: rotateY(180deg); }
.opening-card__face :deep(.game-card-container),
.opening-card__face :deep(.card-tilt-container) { height: 100%; perspective: none; }
/* Face down, a rare card strains in its tier's light */
.is-charging .opening-card__face--back { box-shadow: 0 0 0 2px rgba(var(--tint), .9), 0 0 18px 4px rgba(var(--tint), .7); }
.is-charging .opening-card__body { animation: strain .09s linear infinite alternate; }
.opening-card--r2.is-charging .opening-card__body { animation-duration: .06s; }
@keyframes strain {
  from { transform: translate(-1.5px, .5px) rotate(-.7deg); }
  to { transform: translate(1.5px, -.5px) rotate(.7deg); }
}
/* Turned, a rare card keeps a thin edge of its colour */
.is-revealed.opening-card--r1 .opening-card__face--front { box-shadow: 0 0 0 1px rgba(var(--tint), .7), 0 10px 22px -8px rgba(0, 0, 0, .9); }
.is-revealed.opening-card--r2 .opening-card__face--front { box-shadow: 0 0 0 2px rgba(var(--tint), .95), 0 10px 22px -8px rgba(0, 0, 0, .9); }
@media (prefers-reduced-motion: reduce) {
  .opening-card__body { transition: none; }
  .is-charging .opening-card__body { animation: none; }
}
</style>
