<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import type { Card } from '~/types/card'

// A card that came out of a booster. It materializes face down: it appears cell by cell through a
// noise, with a flat rim in its tier's colour at the edge of what has appeared (an SVG filter, so
// that the real card is what dissolves in). A rare one then strains in its tier's light; then it
// turns over with a burst in its colour. The face is the site's own GameCard, with its tilt and foil.
const props = defineProps<{ card: Card, revealed: boolean, charging?: boolean, materializing?: boolean, rarity: 0 | 1 | 2 }>()
const emit = defineEmits<{ materialized: [] }>()
const tierRgb: Record<string, string> = { T0: '233, 190, 92', T1: '176, 140, 230', T2: '120, 170, 210', T3: '196, 188, 176' }
const tint = computed(() => props.card.foil && props.card.tier !== 'T0' ? '255, 214, 236' : tierRgb[props.card.tier] ?? tierRgb.T3)

const filterId = `materialize-${useId()}`
const seed = Math.floor(Math.random() * 999)
const shown = ref<SVGFEFuncAElement>()
const rimmed = ref<SVGFEFuncAElement>()
const appearing = ref(false)
const SLOPE = 24

/** Sets how much of the card has appeared (0 to 1). */
function reveal(progress: number) {
  const threshold = 0.92 - progress * 0.86
  shown.value?.setAttribute('intercept', String(-SLOPE * threshold))
  rimmed.value?.setAttribute('intercept', String(-SLOPE * (threshold - 0.07)))
}

watch(() => props.materializing, async on => {
  if (!on) return
  appearing.value = true
  await nextTick()
  const start = performance.now(), span = 430
  reveal(0)
  await new Promise<void>(done => {
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / span)
      reveal(1 - Math.pow(1 - p, 2))
      if (p < 1) requestAnimationFrame(step)
      else done()
    }
    requestAnimationFrame(step)
  })
  appearing.value = false
  emit('materialized')
}, { immediate: true })
</script>

<template>
  <div class="opening-card" :class="[`opening-card--r${rarity}`, { 'is-revealed': revealed, 'is-charging': charging, 'is-waiting': materializing === false && !revealed }]" :style="{ '--tint': tint }">
    <svg class="opening-card__defs" aria-hidden="true" focusable="false">
      <filter :id="filterId" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" :seed="seed" result="noise" />
        <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.4 0 0 0 -0.2" result="field" />
        <feComponentTransfer in="field" result="shown"><feFuncA ref="shown" type="linear" :slope="SLOPE" intercept="-22" /></feComponentTransfer>
        <feComponentTransfer in="field" result="rimmed"><feFuncA ref="rimmed" type="linear" :slope="SLOPE" intercept="-20" /></feComponentTransfer>
        <feComposite in="SourceGraphic" in2="shown" operator="in" result="card" />
        <feFlood :flood-color="`rgb(${tint})`" result="paint" />
        <feComposite in="paint" in2="rimmed" operator="in" result="band" />
        <feComposite in="band" in2="shown" operator="out" result="rim" />
        <feComposite in="rim" in2="SourceAlpha" operator="in" result="edge" />
        <feMerge><feMergeNode in="card" /><feMergeNode in="edge" /></feMerge>
      </filter>
    </svg>
    <span class="opening-card__burst" aria-hidden="true" />
    <div class="opening-card__body" :style="appearing ? { filter: `url(#${filterId})` } : undefined">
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
.opening-card.is-waiting { visibility: hidden; }
.opening-card__defs { position: absolute; width: 0; height: 0; overflow: hidden; }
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
.is-revealed.opening-card--r1 .opening-card__face--front { box-shadow: 0 0 0 1px rgba(var(--tint), .6), 0 0 22px 2px rgba(var(--tint), .45); }
.is-revealed.opening-card--r2 .opening-card__face--front { box-shadow: 0 0 0 2px rgba(var(--tint), .85), 0 0 40px 8px rgba(var(--tint), .6); }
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
