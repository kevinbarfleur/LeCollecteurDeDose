<script setup lang="ts">
/**
 * Proposition « labyrinthe » : le dédale de l'empereur, vu d'en haut.
 * L'exilé y entre par le nord et avance d'anneau en anneau à mesure que sa
 * collection grandit ; sa trace prend la couleur des rangs arrachés
 * (T3, puis T2, T1, T0). Le cœur du labyrinthe ne s'embrase qu'à 100 %.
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

const C = 100;
const RINGS = [83, 71, 59, 47, 35, 23];
const SWEEP = 318;
const ENTRY = -90; // le nord

const rad = (deg: number) => (deg * Math.PI) / 180;
const pt = (r: number, deg: number) => ({ x: C + r * Math.cos(rad(deg)), y: C + r * Math.sin(rad(deg)) });
const fmt = (p: { x: number; y: number }) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;

// Le chemin : un tour presque complet par anneau, en alternant le sens,
// puis un pas vers l'intérieur à l'endroit où l'on s'arrête
const route = (() => {
  const steps: { kind: "arc" | "line"; r: number; from: number; to: number; dir: 1 | -1; len: number; r2?: number }[] = [];
  let angle = ENTRY;
  let dir: 1 | -1 = 1;
  let d = "";
  const start = pt(RINGS[0] + 9, ENTRY);
  const first = pt(RINGS[0], ENTRY);
  d += `M${fmt(start)} L${fmt(first)}`;
  steps.push({ kind: "line", r: RINGS[0] + 9, r2: RINGS[0], from: ENTRY, to: ENTRY, dir, len: 9 });
  RINGS.forEach((r, i) => {
    const end = angle + dir * SWEEP;
    d += ` A${r} ${r} 0 1 ${dir === 1 ? 1 : 0} ${fmt(pt(r, end))}`;
    steps.push({ kind: "arc", r, from: angle, to: end, dir, len: r * rad(SWEEP) });
    const next = RINGS[i + 1] ?? 9;
    d += ` L${fmt(pt(next, end))}`;
    steps.push({ kind: "line", r, r2: next, from: end, to: end, dir, len: r - next });
    angle = end;
    dir = dir === 1 ? -1 : 1;
  });
  const length = steps.reduce((sum, s) => sum + s.len, 0);
  return { d, steps, length };
})();

/** Point du chemin à une fraction donnée (pour poser la lueur de l'exilé). */
function pointAt(fraction: number) {
  let remaining = Math.max(0, Math.min(1, fraction)) * route.length;
  for (const step of route.steps) {
    if (remaining <= step.len) {
      const t = step.len ? remaining / step.len : 0;
      if (step.kind === "arc") return pt(step.r, step.from + (step.to - step.from) * t);
      return pt(step.r + ((step.r2 ?? step.r) - step.r) * t, step.from);
    }
    remaining -= step.len;
  }
  return { x: C, y: C };
}

// Murs : un cercle entre chaque couloir, ouvert là où le chemin passe
const walls = (() => {
  const radii = [RINGS[0] + 6, ...RINGS.slice(1).map((r, i) => (RINGS[i] + r) / 2), RINGS[RINGS.length - 1] - 6];
  let angle = ENTRY;
  let dir = 1;
  const gaps: number[] = [ENTRY];
  RINGS.forEach(() => {
    angle = angle + dir * SWEEP;
    gaps.push(angle);
    dir = -dir;
  });
  const GAP = 9;
  return radii.map((r, i) => {
    const gap = gaps[i];
    const a0 = gap + GAP;
    const a1 = gap + 360 - GAP;
    return `M${fmt(pt(r, a0))} A${r} ${r} 0 1 1 ${fmt(pt(r, a1))}`;
  });
})();

// Cloisons radiales : elles ferment les impasses, là où le chemin fait demi-tour
const barriers = (() => {
  let angle = ENTRY;
  let dir = 1;
  return RINGS.map((r) => {
    const end = angle + dir * SWEEP;
    const dead = end + dir * ((360 - SWEEP) / 2);
    angle = end;
    dir = -dir;
    return `M${fmt(pt(r + 6, dead))} L${fmt(pt(r - 6, dead))}`;
  });
})();

const total = computed(() => props.segments.reduce((sum, s) => sum + s.total, 0) || 1);

// La trace de l'exilé, découpée par rang : T3 d'abord, puis T2, T1, T0
const trail = computed(() => {
  let cursor = 0;
  return [...props.segments].reverse().map((segment) => {
    const amount = props.showOwned ? Math.min(segment.owned, segment.total) : segment.total;
    const len = (amount / total.value) * 1000;
    const piece = { key: segment.key, dash: `${len.toFixed(1)} 1000`, offset: (-cursor).toFixed(1) };
    cursor += len;
    return piece;
  });
});

const progress = computed(() =>
  props.showOwned
    ? props.segments.reduce((sum, s) => sum + Math.min(s.owned, s.total), 0) / total.value
    : 1
);
const head = computed(() => pointAt(progress.value));
const complete = computed(() => progress.value >= 0.999);
</script>

<template>
  <svg class="seal-labyrinth" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
    <!-- dalle et bordure -->
    <circle class="seal-labyrinth__stone" cx="100" cy="100" r="97" />
    <circle class="seal-labyrinth__line seal-labyrinth__line--shadow" cx="100" cy="101" r="93.5" />
    <circle class="seal-labyrinth__line" cx="100" cy="100" r="93.5" />

    <!-- couloir creusé, puis murs gravés -->
    <path class="seal-labyrinth__groove" :d="route.d" />
    <path v-for="(w, i) in walls" :key="`w${i}`" class="seal-labyrinth__wall seal-labyrinth__wall--shadow" :d="w" transform="translate(0 1)" />
    <path v-for="(w, i) in walls" :key="`m${i}`" class="seal-labyrinth__wall" :d="w" />
    <path v-for="(b, i) in barriers" :key="`b${i}`" class="seal-labyrinth__wall" :d="b" />

    <!-- la trace de l'exilé, couleur des rangs conquis -->
    <path
      v-for="piece in trail"
      :key="piece.key"
      class="seal-labyrinth__trail"
      :class="[`seal-labyrinth__trail--${piece.key}`, { 'seal-labyrinth__trail--muted': !showOwned }]"
      :d="route.d"
      pathLength="1000"
      :stroke-dasharray="piece.dash"
      :stroke-dashoffset="piece.offset"
    />

    <!-- l'exilé, là où il en est -->
    <g v-if="showOwned && !complete" class="seal-labyrinth__exile" :transform="`translate(${head.x.toFixed(2)} ${head.y.toFixed(2)})`">
      <circle r="5" class="seal-labyrinth__exile-glow" />
      <path d="M0 -3.6 L3.6 0 L0 3.6 L-3.6 0 Z" />
    </g>

    <!-- le cœur du dédale -->
    <circle class="seal-labyrinth__heart-ring" cx="100" cy="100" r="9" />
    <path class="seal-labyrinth__heart" :class="{ 'seal-labyrinth__heart--lit': complete }" d="M100 94 L106 100 L100 106 L94 100 Z" />

    <!-- l'entrée, au nord -->
    <path class="seal-labyrinth__gate" d="M94 2.5 H106 L103 9 H97 Z" />

    <path class="seal-labyrinth__vein" d="M44 148 L51 142 L49 136 L57 131" />
    <path class="seal-labyrinth__crack" d="M44 148 L51 142 L49 136 L57 131" />
  </svg>
</template>

<style scoped>
.seal-labyrinth {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 8px 16px rgba(0, 0, 0, 0.75));
}

.seal-labyrinth__stone {
  fill: #0e0c0a;
  stroke: #030202;
  stroke-width: 1.5;
}

.seal-labyrinth__line {
  fill: none;
  stroke: var(--orn-metal);
  stroke-width: 0.9;
  opacity: 0.7;
}

.seal-labyrinth__line--shadow {
  stroke: rgba(0, 0, 0, 0.9);
  opacity: 1;
}

.seal-labyrinth__groove {
  fill: none;
  stroke: #050404;
  stroke-width: 8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.seal-labyrinth__wall {
  fill: none;
  stroke: var(--orn-metal);
  stroke-width: 1.3;
  stroke-linecap: round;
  opacity: 0.8;
}

.seal-labyrinth__wall--shadow {
  stroke: rgba(0, 0, 0, 0.9);
  opacity: 1;
}

.seal-labyrinth__trail {
  --tier: 200, 200, 206;
  fill: none;
  stroke: rgb(var(--tier));
  stroke-width: 3.4;
  stroke-linecap: butt;
  stroke-linejoin: round;
  filter: drop-shadow(0 0 2.5px rgba(var(--tier), 0.8));
}

.seal-labyrinth__trail--t0 { --tier: 240, 196, 90; }
.seal-labyrinth__trail--t1 { --tier: 184, 150, 236; }
.seal-labyrinth__trail--t2 { --tier: 130, 180, 222; }

.seal-labyrinth__trail--muted {
  opacity: 0.55;
  filter: none;
}

.seal-labyrinth__exile path {
  fill: #fff1d6;
  stroke: #ff8a4a;
  stroke-width: 0.8;
}

.seal-labyrinth__exile-glow {
  fill: rgba(255, 140, 60, 0.35);
  filter: blur(2px);
  animation: exile-pulse 2.2s ease-in-out infinite;
}

.seal-labyrinth__heart-ring {
  fill: #080706;
  stroke: var(--orn-metal);
  stroke-width: 1;
}

.seal-labyrinth__heart {
  fill: #2a1210;
  stroke: rgba(224, 112, 60, 0.5);
  stroke-width: 0.8;
}

.seal-labyrinth__heart--lit {
  fill: #c42a12;
  stroke: #ffb27a;
  filter: drop-shadow(0 0 5px rgba(255, 90, 40, 0.95));
}

.seal-labyrinth__gate {
  fill: var(--orn-metal);
  stroke: #030202;
  stroke-width: 0.6;
}

.seal-labyrinth__crack {
  fill: none;
  stroke: #030202;
  stroke-width: 1.1;
  stroke-linejoin: round;
}

.seal-labyrinth__vein {
  fill: none;
  stroke: rgba(210, 50, 28, 0.55);
  stroke-width: 2.6;
  filter: blur(1.2px);
}

@keyframes exile-pulse {
  50% {
    transform: scale(1.5);
    opacity: 0.5;
  }
}

@media (prefers-reduced-motion: reduce) {
  .seal-labyrinth__exile-glow {
    animation: none;
  }
}
</style>
