<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import type { Card } from '~/types/card'

// A card that came out of a booster. It materializes face down: it appears cell by cell through a
// noise, with a flat rim in its tier's colour at the edge of what has appeared (an SVG filter, so
// that the real card is what dissolves in). A rare one then strains in its tier's light; then it
// turns over with a flash in its colour and keeps an aura: a soft glow that breathes, slow rays,
// a glint running round its edge, and for the rarest, motes rising. The face is the site's own
// GameCard, with its tilt and foil.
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
    <span v-if="rarity > 0" class="opening-card__aura" aria-hidden="true" />
    <span v-if="rarity > 0" class="opening-card__flash" aria-hidden="true" />
    <div class="opening-card__body" :style="appearing ? { filter: `url(#${filterId})` } : undefined">
      <div class="opening-card__face opening-card__face--back" aria-hidden="true">
        <GameCard :card="card" :owned="false" preview-only view-only />
      </div>
      <div class="opening-card__face opening-card__face--front">
        <GameCard v-if="revealed" :card="card" owned preview-only :show-flavour="false" />
      </div>
    </div>
    <span v-if="rarity > 0" class="opening-card__rim" aria-hidden="true" />
    <span v-if="rarity === 2" class="opening-card__motes" aria-hidden="true"><i v-for="n in 7" :key="n" :style="{ '--n': n }" /></span>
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
/* ---- The aura of a rare card, once turned ---- */
@property --aura-turn { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
.opening-card__aura {
  position: absolute; inset: -38%; z-index: -1; pointer-events: none; opacity: 0;
  transition: opacity .5s ease-out;
}
.is-revealed .opening-card__aura, .is-charging .opening-card__aura { opacity: 1; }
.is-charging .opening-card__aura { opacity: .55; }
/* A soft glow that breathes */
.opening-card__aura::before {
  content: ""; position: absolute; inset: 14%; border-radius: 50%;
  background: radial-gradient(closest-side, rgba(var(--tint), .95), rgba(var(--tint), .45) 45%, transparent 80%);
  filter: blur(12px); animation: aura-breathe 2.8s ease-in-out infinite;
}
/* Slow rays, faint at the card and fading outward */
.opening-card__aura::after {
  content: ""; position: absolute; inset: 0; border-radius: 50%;
  background: repeating-conic-gradient(from var(--aura-turn), rgba(var(--tint), 0) 0deg, rgba(var(--tint), .7) 5deg, rgba(var(--tint), 0) 12deg, rgba(var(--tint), 0) 24deg);
  -webkit-mask: radial-gradient(closest-side, transparent 30%, #000 46%, transparent 92%);
  mask: radial-gradient(closest-side, transparent 30%, #000 46%, transparent 92%);
  filter: blur(1.5px); mix-blend-mode: screen; animation: aura-turn 18s linear infinite;
}
.opening-card--r1 .opening-card__aura { inset: -26%; }
.opening-card--r1 .opening-card__aura::before { opacity: .75; }
.opening-card--r1 .opening-card__aura::after { opacity: .45; animation-duration: 26s; }
@keyframes aura-breathe { 0%, 100% { transform: scale(.94); opacity: .8; } 50% { transform: scale(1.05); opacity: 1; } }
@keyframes aura-turn { to { --aura-turn: 360deg; } }
/* A glint running round the edge */
@property --rim-turn { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
.opening-card__rim {
  position: absolute; inset: -2px; border-radius: 12px; padding: 2px; pointer-events: none; opacity: 0;
  background: conic-gradient(from var(--rim-turn), transparent 0 62%, rgba(var(--tint), .9) 74%, #fff 79%, rgba(var(--tint), .9) 84%, transparent 94%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
  filter: drop-shadow(0 0 4px rgba(var(--tint), .9)); animation: rim-turn 3.2s linear infinite; transition: opacity .4s .3s;
}
.is-revealed .opening-card__rim { opacity: 1; }
.opening-card--r1 .opening-card__rim { animation-duration: 4.6s; }
@keyframes rim-turn { to { --rim-turn: 360deg; } }
/* The flash when a rare turns over */
.opening-card__flash {
  position: absolute; inset: -45%; border-radius: 50%; pointer-events: none; opacity: 0; z-index: 3;
  background: radial-gradient(closest-side, #fff 0%, rgba(var(--tint), .85) 22%, rgba(var(--tint), .25) 48%, transparent 72%);
  mix-blend-mode: screen;
}
.is-revealed .opening-card__flash { animation: flash .75s cubic-bezier(.2, .8, .3, 1) .12s both; }
@keyframes flash { 0% { opacity: 0; transform: scale(.4); } 15% { opacity: 1; transform: scale(.9); } 100% { opacity: 0; transform: scale(1.35); } }
/* Motes rising from the rarest */
.opening-card__motes { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
.opening-card__motes i {
  position: absolute; bottom: 8%; left: calc(8% + var(--n) * 12%); width: 4px; height: 4px; border-radius: 50%; opacity: 0;
  background: #fff6dc; box-shadow: 0 0 6px 2px rgba(var(--tint), .9);
}
.is-revealed .opening-card__motes i { animation: mote 2.6s ease-out infinite; animation-delay: calc(var(--n) * .37s + .6s); }
@keyframes mote { 0% { opacity: 0; transform: translateY(0) scale(.6); } 20% { opacity: 1; } 100% { opacity: 0; transform: translateY(-140%) translateX(calc((var(--n) - 4) * 3px)) scale(1); } }
@media (prefers-reduced-motion: reduce) {
  .opening-card__body { transition: none; }
  .is-charging .opening-card__body { animation: none; }
  .opening-card__aura::before, .opening-card__aura::after, .opening-card__rim, .opening-card__motes, .opening-card__flash { animation: none !important; }
}
</style>
