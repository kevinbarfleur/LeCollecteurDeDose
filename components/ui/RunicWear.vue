<script setup lang="ts">
/**
 * Usure d'un panneau : le temps et la corruption sont passés par là.
 * - un filet gravé intérieur, ébréché par endroits
 * - des fissures qui partent des bords et se ramifient
 * - des veines de corruption qui suintent depuis les gemmes rougeoyantes
 * - des taches de suie, de sang séché, des zones polies par l'usage
 * - des éclats arrachés au bord
 * Tout est tiré d'une graine : même rendu côté serveur et navigateur.
 */
import { seededRandom, crackStrokes, chippedDash, between, pick, type CrackStroke } from "~/utils/wear";

type Corner = "tl" | "tr" | "bl" | "br";
type Edge = "top" | "right" | "bottom" | "left";

const props = withDefaults(
  defineProps<{
    seed: string;
    corrupted?: Corner[];
    intensity?: number; // 0 … 1
    frame?: boolean;
  }>(),
  { corrupted: () => [], intensity: 0.75, frame: true }
);

const EDGE_ROTATION: Record<Edge, number> = { top: 0, right: 90, bottom: 180, left: -90 };
const CORNER_ROTATION: Record<Corner, number> = { tl: -45, tr: 45, bl: -135, br: 135 };
// la gemme d'un écoinçon de 56px est à ~16px du bord du panneau
const CORNER_ANCHOR: Record<Corner, { left: string; top: string }> = {
  tl: { left: "16px", top: "16px" },
  tr: { left: "calc(100% - 16px)", top: "16px" },
  bl: { left: "16px", top: "calc(100% - 16px)" },
  br: { left: "calc(100% - 16px)", top: "calc(100% - 16px)" },
};

function edgeAnchor(edge: Edge, along: number) {
  const pct = `${Math.round(along * 1000) / 10}%`;
  if (edge === "top") return { left: pct, top: "0px" };
  if (edge === "bottom") return { left: pct, top: "100%" };
  if (edge === "left") return { left: "0px", top: pct };
  return { left: "100%", top: pct };
}

interface Crack {
  key: string;
  style: Record<string, string>;
  strokes: CrackStroke[];
  corrupted: boolean;
}

const wear = computed(() => {
  const rand = seededRandom(props.seed);
  const k = Math.max(0, Math.min(1, props.intensity));

  // Fissures depuis les bords
  const cracks: Crack[] = [];
  const crackCount = Math.round(between(rand, 0.6, 2.4) * k + 0.4);
  for (let i = 0; i < crackCount; i++) {
    const edge = pick(rand, ["top", "right", "bottom", "left", "bottom", "top"] as const);
    const along = between(rand, 0.12, 0.88);
    cracks.push({
      key: `c${i}`,
      style: { ...edgeAnchor(edge, along), transform: `rotate(${EDGE_ROTATION[edge]}deg)` },
      strokes: crackStrokes(rand, between(rand, 30, 120) * (0.6 + k * 0.6)),
      corrupted: rand() < 0.22,
    });
  }

  // Veines de corruption depuis les gemmes qui rougeoient encore
  props.corrupted.forEach((corner, i) => {
    cracks.push({
      key: `v${i}`,
      style: { ...CORNER_ANCHOR[corner], transform: `rotate(${CORNER_ROTATION[corner]}deg)` },
      strokes: crackStrokes(rand, between(rand, 40, 95), 0.65),
      corrupted: true,
    });
  });

  // Taches : suie, sang séché, métal poli par les mains
  const stains = Array.from({ length: Math.round(2 + rand() * 3 * k) }, (_, i) => {
    const kind = pick(rand, ["soot", "soot", "soot", "rust", "worn"] as const);
    // la crasse s'accumule près des bords
    const nearEdge = rand() < 0.7;
    const x = nearEdge ? pick(rand, [between(rand, -8, 14), between(rand, 86, 108)]) : between(rand, 10, 90);
    const y = nearEdge ? between(rand, -8, 108) : pick(rand, [between(rand, -8, 18), between(rand, 82, 108)]);
    return {
      key: `s${i}`,
      kind,
      style: {
        left: `${x}%`,
        top: `${y}%`,
        width: `${Math.round(between(rand, 70, 220))}px`,
        height: `${Math.round(between(rand, 40, 140))}px`,
        transform: `translate(-50%, -50%) rotate(${Math.round(between(rand, -40, 40))}deg)`,
        opacity: `${(between(rand, 0.45, 1) * (0.5 + k * 0.5)).toFixed(2)}`,
      },
    };
  });

  // Éclats arrachés au bord du panneau
  const chips = Array.from({ length: rand() < 0.35 * k + 0.25 ? 1 + Math.floor(rand() * 2) : 0 }, (_, i) => {
    const edge = pick(rand, ["top", "right", "bottom", "left"] as const);
    const w = between(rand, 5, 12);
    const h = between(rand, 2, 4.5);
    const points = [
      [-w / 2, -1],
      [-w / 2 + between(rand, 0.5, 2), h * between(rand, 0.4, 0.8)],
      [between(rand, -1.5, 1.5), h],
      [w / 2 - between(rand, 0.5, 2), h * between(rand, 0.3, 0.9)],
      [w / 2, -1],
    ]
      .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
      .join(" ");
    return {
      key: `e${i}`,
      style: { ...edgeAnchor(edge, between(rand, 0.15, 0.85)), transform: `rotate(${EDGE_ROTATION[edge]}deg)` },
      points,
    };
  });

  // Craquelé de vieux vernis, posé par plaques
  const patches = Array.from({ length: 2 + Math.floor(rand() * 3) }, () => {
    const x = Math.round(pick(rand, [between(rand, -10, 25), between(rand, 75, 110), between(rand, 20, 80)]));
    const y = Math.round(pick(rand, [between(rand, -10, 25), between(rand, 75, 110), between(rand, 20, 80)]));
    const rx = Math.round(between(rand, 140, 360));
    const ry = Math.round(between(rand, 90, 260));
    return `radial-gradient(${rx}px ${ry}px at ${x}% ${y}%, #000 0%, rgba(0,0,0,0.55) 45%, transparent 100%)`;
  });
  const craquelure = {
    backgroundPosition: `${Math.round(rand() * 512)}px ${Math.round(rand() * 512)}px`,
    backgroundSize: `${Math.round(between(rand, 380, 620))}px`,
    opacity: (between(rand, 0.75, 1) * (0.7 + k * 0.3)).toFixed(2),
    maskImage: patches.join(", "),
    WebkitMaskImage: patches.join(", "),
  };

  return {
    cracks,
    stains,
    chips,
    craquelure,
    frameDash: chippedDash(rand, 4000, 0.4),
  };
});
</script>

<template>
  <div class="runic-wear" aria-hidden="true">
    <span class="runic-wear__craquelure" :style="wear.craquelure"></span>
    <span
      v-for="stain in wear.stains"
      :key="stain.key"
      class="runic-wear__stain"
      :class="`runic-wear__stain--${stain.kind}`"
      :style="stain.style"
    ></span>

    <svg v-if="frame" class="runic-wear__frame">
      <rect class="runic-wear__frame-light" x="0" y="1" width="100%" height="100%" rx="2" :stroke-dasharray="wear.frameDash" />
      <rect class="runic-wear__frame-groove" x="0" y="0" width="100%" height="100%" rx="2" :stroke-dasharray="wear.frameDash" />
    </svg>

    <svg
      v-for="crack in wear.cracks"
      :key="crack.key"
      class="runic-wear__crack"
      :class="{ 'runic-wear__crack--corrupted': crack.corrupted }"
      :style="crack.style"
      width="1"
      height="1"
    >
      <g v-if="crack.corrupted" class="runic-wear__vein">
        <path v-for="(stroke, i) in crack.strokes" :key="`g${i}`" :d="stroke.d" :stroke-width="3.2 - stroke.depth" />
      </g>
      <g class="runic-wear__lip" transform="translate(0.6 1)">
        <path v-for="(stroke, i) in crack.strokes" :key="`l${i}`" :d="stroke.outline" />
      </g>
      <g class="runic-wear__fissure">
        <path v-for="(stroke, i) in crack.strokes" :key="`f${i}`" :d="stroke.outline" />
      </g>
      <g v-if="crack.corrupted" class="runic-wear__ember">
        <path v-for="(stroke, i) in crack.strokes.filter((s) => s.depth === 0)" :key="`e${i}`" :d="stroke.d" />
      </g>
    </svg>

    <svg
      v-for="chip in wear.chips"
      :key="chip.key"
      class="runic-wear__chip"
      :style="chip.style"
      width="1"
      height="1"
    >
      <polygon :points="chip.points" />
    </svg>
  </div>
</template>

<style scoped>
.runic-wear {
  position: absolute;
  inset: -1px;
  overflow: hidden;
  border-radius: inherit;
  pointer-events: none;
}

/* Craquelé : le vernis du panneau a cédé par endroits */
.runic-wear__craquelure {
  position: absolute;
  inset: 0;
  background-image: url("/textures/craquelure.webp");
  background-repeat: repeat;
  mix-blend-mode: var(--wear-craquelure-blend, normal);
}

/* Taches */
.runic-wear__stain {
  position: absolute;
  border-radius: 50%;
  filter: blur(6px);
}

.runic-wear__stain--soot {
  background: radial-gradient(closest-side, rgba(0, 0, 0, 0.7), rgba(0, 0, 0, 0.3) 55%, transparent);
}

/* sang séché, rouille : la corruption a laissé des traces */
.runic-wear__stain--rust {
  background: radial-gradient(closest-side, rgba(110, 28, 14, 0.38), rgba(70, 20, 10, 0.16) 60%, transparent);
}

/* métal poli par les mains des exilés */
.runic-wear__stain--worn {
  background: radial-gradient(closest-side, rgba(255, 236, 212, 0.07), transparent);
}

/* Filet gravé intérieur, ébréché */
.runic-wear__frame {
  position: absolute;
  inset: 7px;
  width: calc(100% - 14px);
  height: calc(100% - 14px);
  overflow: visible;
}

.runic-wear__frame rect {
  fill: none;
  stroke-width: 1;
}

.runic-wear__frame-groove {
  stroke: var(--mat-frame-groove);
}

.runic-wear__frame-light {
  stroke: var(--mat-frame-light);
}

/* Fissures */
.runic-wear__crack,
.runic-wear__chip {
  position: absolute;
  overflow: visible;
  transform-origin: 0 0;
}

.runic-wear__crack path {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.runic-wear__fissure path {
  fill: rgba(0, 0, 0, 0.88);
  stroke: none;
}

.runic-wear__lip path {
  fill: rgba(255, 236, 212, 0.07);
  stroke: none;
}

/* Veine de corruption : une lueur rouge qui suinte de la fissure */
.runic-wear__vein path {
  stroke: rgba(196, 40, 22, 0.32);
  filter: blur(2px);
}

.runic-wear__ember path {
  stroke: rgba(255, 96, 50, 0.35);
  stroke-width: 0.5;
}

.runic-wear__crack--corrupted .runic-wear__vein {
  animation: vein-breathe 6s ease-in-out infinite;
}

@keyframes vein-breathe {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}

/* Éclats : un morceau de bord arraché */
.runic-wear__chip polygon {
  fill: #09090a;
  stroke: rgba(255, 236, 212, 0.07);
  stroke-width: 0.6;
}

@media (prefers-reduced-motion: reduce) {
  .runic-wear__crack--corrupted .runic-wear__vein {
    animation: none;
  }
}
</style>
