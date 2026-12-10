<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import type { Card } from '~/types/card'

// A card that came out of a booster, the very card of the Coffre: drawn at the Coffre's own size
// (--card-width / --card-height, assets/css/cards.css), the opening scales it as a whole. Kept light
// so that fifty of them stay smooth: its back is the
// Collecteur's back drawn once per tier (utils/boosterPack/cardBack.ts) and shown as a plain image
// (the opening's WebGL scene draws it materializing, then the page shows this one in its place), and
// its face, the site's GameCard, is mounted only once the card has appeared. A rare one rises and
// glows softly face down before it turns; the burst of its reveal and its lasting light are the
// opening's (BoosterOpening.vue, utils/boosterPack/auras.ts). Once the opening is over, a click on a
// card opens its detailed view (`inspectable`).
const props = defineProps<{ card: Card, back?: string, revealed: boolean, charging?: boolean, shown: boolean, inspectable?: boolean, rarity: 0 | 1 | 2 }>()
const tierRgb: Record<string, string> = { T0: '233, 190, 92', T1: '176, 140, 230', T2: '120, 170, 210', T3: '196, 188, 176' }
const tint = computed(() => props.card.foil && props.card.tier !== 'T0' ? '255, 214, 236' : tierRgb[props.card.tier] ?? tierRgb.T3)
</script>

<template>
  <div class="opening-card" :class="[`opening-card--r${rarity}`, { 'is-revealed': revealed, 'is-charging': charging, 'is-hidden': !shown }]" :style="{ '--tint': tint }">
    <span v-if="rarity > 0" class="opening-card__halo" aria-hidden="true" />
    <div class="opening-card__body">
      <div class="opening-card__face opening-card__face--back" aria-hidden="true">
        <img v-if="back" :src="back" alt="" draggable="false">
        <span class="opening-card__glow" />
      </div>
      <div class="opening-card__face opening-card__face--front">
        <GameCard v-if="shown" :card="card" owned :preview-only="!inspectable" :view-only="!inspectable" :show-flavour="false" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.opening-card {
  position: relative; width: var(--card-width); height: var(--card-height); perspective: 1200px;
  transition: transform .35s cubic-bezier(.2, .9, .3, 1.2);
}
.opening-card.is-hidden { visibility: hidden; }
.opening-card__body {
  position: absolute; inset: 0; transform-style: preserve-3d;
  transition: transform .42s cubic-bezier(.3, .8, .3, 1);
}
.is-revealed .opening-card__body { transform: rotateY(180deg); }
.opening-card__face {
  position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; border-radius: 8px;
  box-shadow: 0 10px 22px -8px rgba(0, 0, 0, .9), 0 2px 5px rgba(0, 0, 0, .6);
}
.opening-card__face--back { background: #060505; overflow: hidden; }
.opening-card__face--back img { display: block; width: 100%; height: 100%; }
.opening-card__face--front { transform: rotateY(180deg); }
.opening-card__face :deep(.game-card-container),
.opening-card__face :deep(.card-tilt-container) { height: 100%; perspective: none; }
/* Face down, a rare card rises and its light seeps through it before it turns */
.opening-card__glow {
  position: absolute; inset: 0; opacity: 0; pointer-events: none; transition: opacity .3s;
  background: radial-gradient(closest-side, rgba(var(--tint), .55), rgba(var(--tint), .15) 60%, transparent);
  mix-blend-mode: screen;
}
.is-charging { transform: translateY(-6%) scale(1.06); }
.is-charging .opening-card__glow { opacity: 1; animation: seep .5s ease-in-out infinite alternate; }
.is-charging .opening-card__body { animation: strain .08s linear infinite alternate; }
@keyframes seep { from { opacity: .55; } to { opacity: 1; } }
@keyframes strain {
  from { transform: translate(-1.2px, .4px) rotate(-.6deg); }
  to { transform: translate(1.2px, -.4px) rotate(.6deg); }
}
/* Turned, a rare card keeps a soft light of its colour, over the cards it lies on */
.opening-card__halo {
  position: absolute; inset: 0; border-radius: 10px; pointer-events: none; opacity: 0; z-index: -1;
  box-shadow: 0 0 18px 4px rgba(var(--tint), .55), 0 0 46px 14px rgba(var(--tint), .28), 0 0 90px 30px rgba(var(--tint), .12);
  transition: opacity .6s ease .35s;
}
.opening-card--r2 .opening-card__halo { box-shadow: 0 0 22px 6px rgba(var(--tint), .7), 0 0 60px 20px rgba(var(--tint), .36), 0 0 120px 44px rgba(var(--tint), .16); }
.is-revealed .opening-card__halo { opacity: 1; animation: halo 2.8s ease-in-out 1s infinite alternate; }
@keyframes halo { from { opacity: 1; } to { opacity: .6; } }
@media (prefers-reduced-motion: reduce) {
  .is-revealed .opening-card__halo { animation: none; }
  .opening-card, .opening-card__body { transition: none; }
  .is-charging .opening-card__body, .is-charging .opening-card__glow { animation: none; }
}
</style>
