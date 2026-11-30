<script setup lang="ts">
/**
 * Proposition « rosace » : un vitrail gothique en quatre lobes, un par rang
 * (T0 en haut, puis T1, T2, T3 dans le sens des aiguilles).
 * Chaque lobe se remplit de verre teinté depuis le cœur, à mesure que le rang se complète.
 */
interface Segment {
  key: string;
  total: number;
  owned: number;
}

const props = defineProps<{
  segments: Segment[];
  showOwned: boolean;
}>();

const uid = useId();
const DIST = 37;
const LOBE_R = 27;

const COLORS: Record<string, [string, string]> = {
  t0: ["#ffd877", "#a8700e"],
  t1: ["#cdb0ff", "#5a3696"],
  t2: ["#a2cff2", "#285a86"],
  t3: ["#dcdce2", "#5a5a64"],
};

const lobes = computed(() =>
  props.segments.map((segment, i) => {
    const ratio = props.showOwned
      ? segment.total
        ? Math.min(segment.owned, segment.total) / segment.total
        : 0
      : 1;
    const span = LOBE_R * 2;
    // repère local : le lobe pointe vers le haut, son bord intérieur est en y = 100 - DIST + LOBE_R
    const inner = 100 - DIST + LOBE_R;
    return {
      key: segment.key,
      rotate: i * 90,
      ratio,
      fillY: inner - ratio * span,
      fillH: ratio * span,
      colors: COLORS[segment.key] || COLORS.t3,
    };
  })
);

// Seize oculi dans l'anneau de pierre
const oculi = Array.from({ length: 16 }, (_, i) => {
  const a = ((i * 22.5 - 90) * Math.PI) / 180;
  return { x: 100 + 87 * Math.cos(a), y: 100 + 87 * Math.sin(a) };
});
</script>

<template>
  <svg class="seal-rosace" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
    <defs>
      <clipPath :id="`${uid}-lobe`"><circle cx="100" :cy="100 - DIST" :r="LOBE_R" /></clipPath>
      <linearGradient v-for="lobe in lobes" :id="`${uid}-${lobe.key}`" :key="lobe.key" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" :stop-color="lobe.colors[0]" />
        <stop offset="1" :stop-color="lobe.colors[1]" />
      </linearGradient>
    </defs>

    <!-- anneau de pierre et ses oculi -->
    <circle class="seal-rosace__stone" cx="100" cy="100" r="97" />
    <circle class="seal-rosace__line seal-rosace__line--shadow" cx="100" cy="101" r="93" />
    <circle class="seal-rosace__line" cx="100" cy="100" r="93" />
    <circle class="seal-rosace__line" cx="100" cy="100" r="80.5" />
    <circle v-for="(o, i) in oculi" :key="i" class="seal-rosace__oculus" :cx="o.x" :cy="o.y" r="3.4" />

    <!-- fond du vitrail -->
    <circle class="seal-rosace__back" cx="100" cy="100" r="79" />

    <!-- les quatre lobes de verre -->
    <g v-for="lobe in lobes" :key="lobe.key" :transform="`rotate(${lobe.rotate} 100 100)`" class="seal-rosace__lobe">
      <circle cx="100" :cy="100 - DIST" :r="LOBE_R" class="seal-rosace__glass-dark" :style="{ '--glass': lobe.colors[1] }" />
      <g :clip-path="`url(#${uid}-lobe)`">
        <rect
          x="70"
          :y="lobe.fillY"
          width="60"
          :height="lobe.fillH"
          :fill="`url(#${uid}-${lobe.key})`"
          class="seal-rosace__glass-lit"
          :class="{ 'seal-rosace__glass-lit--muted': !showOwned }"
        />
      </g>
      <!-- plombs : trois pièces de verre par lobe -->
      <path class="seal-rosace__lead" :d="`M100 ${100 - DIST + LOBE_R} L86 ${100 - DIST - 22} M100 ${100 - DIST + LOBE_R} L114 ${100 - DIST - 22}`" />
      <circle class="seal-rosace__lead seal-rosace__lead--frame" cx="100" :cy="100 - DIST" :r="LOBE_R" />
      <circle class="seal-rosace__tracery" cx="100" :cy="100 - DIST" :r="LOBE_R + 1.6" />
    </g>

    <!-- mouchettes entre les lobes, et le médaillon du cœur -->
    <g v-for="a in [45, 135, 225, 315]" :key="a" :transform="`rotate(${a} 100 100)`">
      <path class="seal-rosace__mouchette" d="M100 32 L106 44 L100 52 L94 44 Z" />
    </g>
    <circle class="seal-rosace__heart" cx="100" cy="100" r="15" />
    <circle class="seal-rosace__line" cx="100" cy="100" r="12" />
    <path class="seal-rosace__ember" d="M100 93.5 L106.5 100 L100 106.5 L93.5 100 Z" />

    <!-- fêlure de corruption -->
    <path class="seal-rosace__vein" d="M150 152 L143 146 L145 140 L137 135" />
    <path class="seal-rosace__crack" d="M150 152 L143 146 L145 140 L137 135" />
  </svg>
</template>

<style scoped>
.seal-rosace {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 8px 16px rgba(0, 0, 0, 0.75));
}

.seal-rosace__stone {
  fill: #0e0c0a;
  stroke: #030202;
  stroke-width: 1.5;
}

.seal-rosace__line {
  fill: none;
  stroke: var(--orn-metal);
  stroke-width: 0.9;
  opacity: 0.7;
}

.seal-rosace__line--shadow {
  stroke: rgba(0, 0, 0, 0.9);
  opacity: 1;
}

.seal-rosace__oculus {
  fill: #070605;
  stroke: var(--orn-metal);
  stroke-width: 0.7;
  opacity: 0.8;
}

.seal-rosace__back {
  fill: #080706;
}

.seal-rosace__glass-dark {
  fill: var(--glass);
  opacity: 0.18;
}

.seal-rosace__glass-lit {
  filter: drop-shadow(0 0 4px rgba(255, 220, 160, 0.4));
  transition: y 0.9s ease, height 0.9s ease;
}

.seal-rosace__glass-lit--muted {
  opacity: 0.6;
}

.seal-rosace__lead {
  fill: none;
  stroke: #050404;
  stroke-width: 1.8;
  stroke-linecap: round;
}

.seal-rosace__lead--frame {
  stroke-width: 2.4;
}

.seal-rosace__tracery {
  fill: none;
  stroke: var(--orn-metal);
  stroke-width: 0.8;
  opacity: 0.7;
}

.seal-rosace__mouchette {
  fill: rgba(140, 30, 18, 0.55);
  stroke: #050404;
  stroke-width: 1.4;
}

.seal-rosace__heart {
  fill: #0b0a09;
  stroke: #050404;
  stroke-width: 2;
}

.seal-rosace__ember {
  fill: #8c1a0e;
  stroke: #e0703c;
  stroke-width: 0.7;
  filter: drop-shadow(0 0 3px rgba(255, 80, 40, 0.85));
  animation: rosace-ember 5s ease-in-out infinite;
}

.seal-rosace__crack {
  fill: none;
  stroke: #030202;
  stroke-width: 1.1;
  stroke-linejoin: round;
}

.seal-rosace__vein {
  fill: none;
  stroke: rgba(210, 50, 28, 0.55);
  stroke-width: 2.6;
  filter: blur(1.2px);
}

@keyframes rosace-ember {
  50% {
    opacity: 0.6;
  }
}

@media (prefers-reduced-motion: reduce) {
  .seal-rosace__ember {
    animation: none;
  }
}
</style>
