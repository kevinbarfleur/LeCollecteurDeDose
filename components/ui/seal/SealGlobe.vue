<script setup lang="ts">
/**
 * Proposition « globe » : un globe de verre tenu par un berceau de bronze,
 * rempli d'un liquide en strates, une par rang (T3 au fond, T0 en surface).
 * La surface ondule, des bulles remontent ; à 100 %, le globe est plein.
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
const clipId = `lc-globe-clip-${uid}`;
const glassId = `lc-globe-glass-${uid}`;

const CY = 100;
const R = 74;
const TOP = CY - R;
const BOTTOM = CY + R;
const HEIGHT = BOTTOM - TOP;

const COLORS: Record<string, [string, string]> = {
  t0: ["#f0c75a", "#8a5a12"],
  t1: ["#b896ec", "#4a2c78"],
  t2: ["#86b6dc", "#24476a"],
  t3: ["#bdbdc4", "#4a4a52"],
};

// Strates : du fond (T3) vers la surface (T0)
const layers = computed(() => {
  const total = props.segments.reduce((sum, s) => sum + s.total, 0) || 1;
  let cursor = BOTTOM;
  const ordered = [...props.segments].reverse();
  return ordered.map((segment) => {
    const amount = props.showOwned ? Math.min(segment.owned, segment.total) : segment.total;
    const h = (amount / total) * HEIGHT;
    const y = cursor - h;
    cursor = y;
    return { key: segment.key, y, h, colors: COLORS[segment.key] || COLORS.t3 };
  });
});

const surface = computed(() => {
  const top = layers.value[layers.value.length - 1];
  const nonEmpty = [...layers.value].reverse().find((l) => l.h > 0.5);
  return { y: top ? top.y : BOTTOM, colors: (nonEmpty || layers.value[0])?.colors || COLORS.t3 };
});

const level = computed(() => (BOTTOM - surface.value.y) / HEIGHT);

// Vague : une sinusoïde deux fois plus large que le globe, qui glisse
function wave(y: number, amp: number) {
  let d = `M0 ${y}`;
  for (let x = 0; x < 320; x += 20) {
    d += ` Q${x + 10} ${y + (x % 40 === 0 ? -amp : amp)} ${x + 20} ${y}`;
  }
  // une simple bande : la vague coiffe la strate du dessus sans masquer les autres
  return `${d} V${y + 3} H0 Z`;
}
</script>

<template>
  <svg class="seal-globe" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
    <defs>
      <clipPath :id="clipId"><circle cx="100" :cy="CY" :r="R" /></clipPath>
      <radialGradient :id="glassId" cx="0.42" cy="0.38" r="0.7">
        <stop offset="0" stop-color="#1c1714" />
        <stop offset="1" stop-color="#060505" />
      </radialGradient>
      <linearGradient v-for="layer in layers" :id="`${uid}-${layer.key}`" :key="layer.key" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" :stop-color="layer.colors[0]" />
        <stop offset="1" :stop-color="layer.colors[1]" />
      </linearGradient>
    </defs>

    <!-- berceau de bronze : deux griffes qui tiennent le verre -->
    <path class="seal-globe__cradle" d="M38 150 C30 168 44 186 66 188 C58 180 54 170 60 160 Z" />
    <path class="seal-globe__cradle" d="M162 150 C170 168 156 186 134 188 C142 180 146 170 140 160 Z" />
    <path class="seal-globe__base" d="M64 184 H136 L144 196 H56 Z" />
    <path class="seal-globe__base-line" d="M70 189 H130" />

    <!-- monture -->
    <circle class="seal-globe__mount" cx="100" :cy="CY" r="86" />
    <circle class="seal-globe__mount-line seal-globe__mount-line--shadow" cx="100" :cy="CY + 1" r="82" />
    <circle class="seal-globe__mount-line" cx="100" :cy="CY" r="82" />
    <g class="seal-globe__spikes">
      <path d="M100 6 L104 14 L100 12 L96 14 Z" />
      <path d="M100 194 L104 186 L100 188 L96 186 Z" />
      <path d="M6 100 L14 96 L12 100 L14 104 Z" />
      <path d="M194 100 L186 96 L188 100 L186 104 Z" />
    </g>

    <!-- verre et liquide -->
    <circle cx="100" :cy="CY" :r="R" :fill="`url(#${glassId})`" />
    <g :clip-path="`url(#${clipId})`">
      <rect
        v-for="layer in layers"
        :key="layer.key"
        x="20"
        :y="layer.y"
        width="160"
        :height="Math.max(0, layer.h + 0.6)"
        :fill="`url(#${uid}-${layer.key})`"
        class="seal-globe__layer"
      />
      <!-- filets entre les strates -->
      <line
        v-for="layer in layers.slice(0, -1)"
        :key="`l-${layer.key}`"
        x1="20"
        x2="180"
        :y1="layer.y"
        :y2="layer.y"
        class="seal-globe__seam"
      />
      <g v-if="level > 0.02 && level < 0.995">
        <path class="seal-globe__wave seal-globe__wave--back" :d="wave(surface.y - 1.5, 2.2)" :fill="surface.colors[0]" />
        <path class="seal-globe__wave" :d="wave(surface.y, 2.6)" :fill="surface.colors[0]" />
      </g>
      <g v-if="level > 0.12" class="seal-globe__bubbles">
        <circle cx="74" :cy="BOTTOM - 8" r="1.6" />
        <circle cx="112" :cy="BOTTOM - 4" r="1.1" />
        <circle cx="128" :cy="BOTTOM - 10" r="1.8" />
        <circle cx="92" :cy="BOTTOM - 2" r="1.2" />
      </g>
      <!-- ombre intérieure du verre -->
      <circle cx="100" :cy="CY" :r="R" class="seal-globe__inner-shadow" />
    </g>

    <!-- reflets -->
    <path class="seal-globe__shine" d="M48 78 A56 56 0 0 1 92 32" />
    <circle class="seal-globe__shine-dot" cx="64" cy="54" r="3.2" />
    <circle class="seal-globe__rim" cx="100" :cy="CY" :r="R" />

    <!-- la corruption a fêlé le verre -->
    <path class="seal-globe__vein" d="M148 58 L141 64 L143 70 L136 75" />
    <path class="seal-globe__crack" d="M148 58 L141 64 L143 70 L136 75" />
  </svg>
</template>

<style scoped>
.seal-globe {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 8px 16px rgba(0, 0, 0, 0.75));
}

.seal-globe__cradle,
.seal-globe__base {
  fill: #191511;
  stroke: var(--orn-metal);
  stroke-width: 1;
  stroke-linejoin: round;
}

.seal-globe__base-line {
  stroke: var(--orn-metal);
  stroke-width: 0.8;
  opacity: 0.6;
}

.seal-globe__mount {
  fill: #0d0b09;
  stroke: #030202;
  stroke-width: 1.5;
}

.seal-globe__mount-line {
  fill: none;
  stroke: var(--orn-metal);
  stroke-width: 1;
  opacity: 0.75;
}

.seal-globe__mount-line--shadow {
  stroke: rgba(0, 0, 0, 0.9);
  opacity: 1;
}

.seal-globe__spikes path {
  fill: var(--orn-metal);
  stroke: #030202;
  stroke-width: 0.6;
}

.seal-globe__layer {
  transition: y 0.9s ease, height 0.9s ease;
}

.seal-globe__seam {
  stroke: rgba(0, 0, 0, 0.45);
  stroke-width: 0.8;
}

.seal-globe__wave {
  animation: globe-wave 3.2s linear infinite;
}

.seal-globe__wave--back {
  opacity: 0.45;
  animation-duration: 4.6s;
  animation-direction: reverse;
}

.seal-globe__bubbles circle {
  fill: rgba(255, 245, 225, 0.35);
  animation: globe-bubble 4s ease-in infinite;
}

.seal-globe__bubbles circle:nth-child(2) { animation-delay: 1.1s; }
.seal-globe__bubbles circle:nth-child(3) { animation-delay: 2.2s; }
.seal-globe__bubbles circle:nth-child(4) { animation-delay: 3s; }

.seal-globe__inner-shadow {
  fill: none;
  stroke: rgba(0, 0, 0, 0.6);
  stroke-width: 12;
  filter: blur(4px);
}

.seal-globe__shine {
  fill: none;
  stroke: rgba(255, 248, 235, 0.22);
  stroke-width: 5;
  stroke-linecap: round;
}

.seal-globe__shine-dot {
  fill: rgba(255, 248, 235, 0.18);
}

.seal-globe__rim {
  fill: none;
  stroke: rgba(255, 236, 212, 0.12);
  stroke-width: 1.2;
}

.seal-globe__crack {
  fill: none;
  stroke: #030202;
  stroke-width: 1.1;
  stroke-linejoin: round;
}

.seal-globe__vein {
  fill: none;
  stroke: rgba(210, 50, 28, 0.55);
  stroke-width: 2.6;
  filter: blur(1.2px);
}

@keyframes globe-wave {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-40px);
  }
}

@keyframes globe-bubble {
  0% {
    transform: translateY(0);
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
  100% {
    transform: translateY(-70px);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .seal-globe__wave,
  .seal-globe__bubbles circle {
    animation: none;
  }
}
</style>
