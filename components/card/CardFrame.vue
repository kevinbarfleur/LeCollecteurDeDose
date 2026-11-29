<script setup lang="ts">
/**
 * Cadre « reliquaire » d'une carte : gravé dans le métal du rang.
 * Plus la relique est rare, plus le cadre est orné :
 * - T3 courante : filet simple, gemme éteinte
 * - T2 rare : gemme saphir, contre-filet
 * - T1 légendaire : volutes sur les flancs
 * - T0 mythique : couronne au sommet, feuilles d'acanthe aux angles
 * Foil : un éclat glisse le long des filets. Synthétisée : le cadre se dédouble.
 * Affiché seulement quand <html data-cartes="reliquaire"> (voir cards-reliquaire.css).
 */
const props = withDefaults(
  defineProps<{
    tier: string;
    foil?: boolean;
    synthesised?: boolean;
    back?: boolean;
    /** Face détaillée : cadre seul, sans niche ni gemme (le titre occupe le sommet) */
    detail?: boolean;
  }>(),
  { foil: false, synthesised: false, back: false, detail: false }
);

const uid = useId();
const level = computed(() => ({ T3: 0, T2: 1, T1: 2, T0: 3 } as Record<string, number>)[props.tier] ?? 0);

// Le cadre et la niche, partagés par toutes les couches (ombre, métal, fantômes)
const OUTER = "M15 6 H185 L194 15 V265 L185 274 H15 L6 265 V15 Z";
const INNER = "M18 11 H182 L189 18 V262 L182 269 H18 L11 262 V18 Z";
const NICHE = "M25 192 V78 C25 50 60 32 100 25 C140 32 175 50 175 78 V192";
const PLATE = "M28 203 H88 M112 203 H172";
const MEDAL = "M100 140 m-46 0 a46 46 0 1 0 92 0 a46 46 0 1 0 -92 0";

const lines = computed(() =>
  props.detail ? [OUTER, INNER] : props.back ? [OUTER, INNER, MEDAL] : [OUTER, INNER, NICHE, PLATE]
);
</script>

<template>
  <svg
    class="card-frame"
    :class="[
      `card-frame--level-${level}`,
      { 'card-frame--foil': foil, 'card-frame--synthesised': synthesised, 'card-frame--back': back },
    ]"
    viewBox="0 0 200 280"
    preserveAspectRatio="none"
    aria-hidden="true"
    focusable="false"
  >
    <defs v-if="foil">
      <!-- l'éclat du foil : une bande claire qui balaie le métal -->
      <linearGradient :id="`${uid}-sheen`" gradientUnits="userSpaceOnUse" x1="-200" y1="0" x2="0" y2="280">
        <stop offset="0" style="stop-color: var(--rq-metal)" />
        <stop offset="0.42" style="stop-color: var(--rq-metal)" />
        <stop offset="0.5" style="stop-color: var(--rq-light)" />
        <stop offset="0.58" style="stop-color: var(--rq-metal)" />
        <stop offset="1" style="stop-color: var(--rq-metal)" />
        <animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="400 0" dur="3.6s" repeatCount="indefinite" />
      </linearGradient>
    </defs>

    <!-- fantômes du cadre synthétisé (aberration chromatique) -->
    <g v-if="synthesised" class="card-frame__ghost card-frame__ghost--red">
      <path v-for="(d, i) in lines" :key="`r${i}`" :d="d" />
    </g>
    <g v-if="synthesised" class="card-frame__ghost card-frame__ghost--cyan">
      <path v-for="(d, i) in lines" :key="`c${i}`" :d="d" />
    </g>

    <!-- gravure : le creux, puis le métal -->
    <g class="card-frame__shadow" transform="translate(0 1)">
      <path v-for="(d, i) in lines" :key="`s${i}`" :d="d" />
    </g>
    <g class="card-frame__metal" :style="foil ? { stroke: `url(#${uid}-sheen)` } : undefined">
      <path class="card-frame__outer" :d="OUTER" />
      <path class="card-frame__inner" :d="INNER" />
      <path v-if="!back && !detail" class="card-frame__niche" :d="NICHE" />
      <path v-if="!back && !detail" class="card-frame__plate" :d="PLATE" />
      <path v-if="back" class="card-frame__medal" :d="MEDAL" />

      <!-- volutes des flancs (T1 et T0) -->
      <g v-if="level >= 2" class="card-frame__scrolls">
        <path d="M11 120 C20 124 21 134 15 140 C21 146 20 156 11 160" />
        <path d="M189 120 C180 124 179 134 185 140 C179 146 180 156 189 160" />
      </g>

      <!-- feuilles d'acanthe aux angles (T0) -->
      <g v-if="level >= 3" class="card-frame__acanthus">
        <path d="M18 24 C24 18 32 18 38 22 M24 18 C22 26 26 32 32 34" />
        <path d="M182 24 C176 18 168 18 162 22 M176 18 C178 26 174 32 168 34" />
        <path d="M18 256 C24 262 32 262 38 258 M24 262 C22 254 26 248 32 246" />
        <path d="M182 256 C176 262 168 262 162 258 M176 262 C178 254 174 248 168 246" />
      </g>
    </g>

    <!-- bornes des angles -->
    <g class="card-frame__studs">
      <path d="M10.5 10.5 l2.5 -2.5 l2.5 2.5 l-2.5 2.5 Z" />
      <path d="M184.5 10.5 l2.5 -2.5 l2.5 2.5 l-2.5 2.5 Z" />
      <path d="M10.5 269.5 l2.5 -2.5 l2.5 2.5 l-2.5 2.5 Z" />
      <path d="M184.5 269.5 l2.5 -2.5 l2.5 2.5 l-2.5 2.5 Z" />
      <path v-if="!back && !detail" d="M96 203 l4 -4 l4 4 l-4 4 Z" />
    </g>

    <!-- couronne du rang mythique -->
    <path v-if="level >= 3 && !detail" class="card-frame__crown" d="M88 15 L91 6 L95 11 L100 3 L105 11 L109 6 L112 15 Z" />

    <!-- la gemme du rang, sertie au sommet -->
    <g v-if="!detail" class="card-frame__gem-set">
      <circle cx="100" cy="17" r="7.5" class="card-frame__gem-bezel" />
      <path class="card-frame__gem" d="M100 11 L106 17 L100 23 L94 17 Z" />
      <path v-if="foil" class="card-frame__gem-spark" d="M106.5 9 L107.3 11.2 L109.5 12 L107.3 12.8 L106.5 15 L105.7 12.8 L103.5 12 L105.7 11.2 Z" />
    </g>
  </svg>
</template>

<style scoped>
.card-frame {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: none;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.card-frame path {
  vector-effect: non-scaling-stroke;
}

.card-frame__shadow,
.card-frame__metal,
.card-frame__ghost {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.card-frame__shadow {
  stroke: rgba(0, 0, 0, 0.9);
  stroke-width: 1.2;
}

.card-frame__metal {
  stroke: var(--rq-metal);
  stroke-width: 1;
}

.card-frame__inner {
  opacity: 0.4;
}

.card-frame__niche {
  opacity: 0.75;
}

/* les rangs modestes ont un cadre plus sobre */
.card-frame--level-0 .card-frame__inner {
  display: none;
}

.card-frame--level-0 .card-frame__metal {
  opacity: 0.75;
}

.card-frame__scrolls,
.card-frame__acanthus {
  opacity: 0.85;
}

.card-frame__studs path {
  fill: var(--rq-metal);
  stroke: rgba(0, 0, 0, 0.9);
  stroke-width: 0.6;
}

.card-frame__crown {
  fill: var(--rq-metal);
  stroke: rgba(0, 0, 0, 0.9);
  stroke-width: 0.8;
  filter: drop-shadow(0 0 3px var(--rq-glow));
}

.card-frame__gem-bezel {
  fill: #0a0908;
  stroke: var(--rq-metal);
  stroke-width: 1;
}

.card-frame__gem {
  fill: var(--rq-gem-dark);
  stroke: var(--rq-metal);
  stroke-width: 0.6;
}

/* plus le rang est haut, plus la gemme s'éveille */
.card-frame--level-1 .card-frame__gem,
.card-frame--level-2 .card-frame__gem,
.card-frame--level-3 .card-frame__gem {
  fill: var(--rq-gem);
  filter: drop-shadow(0 0 3px var(--rq-glow));
}

.card-frame--level-3 .card-frame__gem {
  animation: rq-gem-breathe 3.4s ease-in-out infinite;
}

.card-frame__gem-spark {
  fill: #fff6e2;
  filter: drop-shadow(0 0 2px var(--rq-light));
  animation: rq-spark 2.6s ease-in-out infinite;
}

/* Foil : le métal devient plus clair et luit */
.card-frame--foil .card-frame__metal {
  stroke-width: 1.15;
  filter: drop-shadow(0 0 1.5px var(--rq-glow));
}

.card-frame--foil .card-frame__inner {
  opacity: 0.7;
}

/* Synthétisée : le cadre se dédouble en rouge et cyan, par saccades */
.card-frame__ghost {
  stroke-width: 1;
  opacity: 0.55;
  mix-blend-mode: screen;
}

.card-frame__ghost--red {
  stroke: #ff3b4a;
  animation: rq-ghost-red 2.8s steps(1) infinite;
  animation-delay: var(--glitch-delay, 0s);
}

.card-frame__ghost--cyan {
  stroke: #2ef2ff;
  animation: rq-ghost-cyan 2.8s steps(1) infinite;
  animation-delay: var(--glitch-delay, 0s);
}

@keyframes rq-ghost-red {
  0%, 100% { transform: translate(-0.8px, 0); }
  30% { transform: translate(-2px, 0.6px); }
  32% { transform: translate(1.2px, -0.4px); }
  60% { transform: translate(-0.6px, 0); }
  62% { transform: translate(-2.6px, 0); }
}

@keyframes rq-ghost-cyan {
  0%, 100% { transform: translate(0.8px, 0); }
  30% { transform: translate(2px, -0.6px); }
  32% { transform: translate(-1.2px, 0.4px); }
  60% { transform: translate(0.6px, 0); }
  62% { transform: translate(2.6px, 0); }
}

@keyframes rq-gem-breathe {
  50% {
    filter: drop-shadow(0 0 6px var(--rq-glow));
  }
}

@keyframes rq-spark {
  0%, 100% {
    opacity: 0.2;
    transform: scale(0.7);
    transform-origin: 106.5px 12px;
  }
  50% {
    opacity: 1;
    transform: scale(1.15);
    transform-origin: 106.5px 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .card-frame__ghost,
  .card-frame__gem,
  .card-frame__gem-spark {
    animation: none;
  }
}
</style>
