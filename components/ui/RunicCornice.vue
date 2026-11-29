<script setup lang="ts">
/**
 * Corniche et plinthe d'une chapelle corrompue, sculptées d'une seule pièce.
 * - eave : bordure basse du faîte (en-tête). Une arcature gothique pend sur la page ;
 *   certaines pointes sont cassées, des arcs se sont affaissés, des fissures
 *   et des veines de corruption courent dans la pierre.
 * - plinth : haut du socle (pied de page). Une rangée de denticules,
 *   écornés, fendus ou tombés, entre deux filets.
 * Le dessin fait 2400 px de large, centré : aucune répétition visible.
 */
import { seededRandom, between, crackStrokes, chippedDash, type CrackStroke } from "~/utils/wear";

const props = withDefaults(
  defineProps<{
    variant?: "eave" | "plinth";
    seed?: string;
  }>(),
  { variant: "eave", seed: "cornice" }
);

const W = 2400;
const clipId = `lc-cornice-${useId()}`;
const r1 = (n: number) => Math.round(n * 10) / 10;

interface Crack {
  key: string;
  x: number;
  y: number;
  rotate: number;
  strokes: CrackStroke[];
  corrupted: boolean;
}

const eave = computed(() => {
  const rand = seededRandom(`${props.seed}-eave`);
  const S = 44;
  const count = Math.ceil(W / S);
  const offset = (W - count * S) / 2;
  let fill = `M0 0 L0 28`;
  let arches = "";
  const finials: { x: number; y: number }[] = [];

  for (let i = 0; i <= count; i++) {
    const x0 = offset + i * S;
    // pilier : sa pointe est parfois cassée net
    const broken = rand() < 0.22;
    const tip = broken ? between(rand, 26.5, 29.5) : between(rand, 33, 35);
    fill += ` L${r1(x0 - 3)} 28 L${r1(x0 - (broken ? 1.8 : 0))} ${r1(tip)}${broken ? ` L${r1(x0 + 1.4)} ${r1(tip - between(rand, 0.5, 1.8))}` : ""} L${r1(x0 + 3)} 28`;
    if (!broken) finials.push({ x: r1(x0), y: r1(tip - 3) });
    if (i === count) break;
    // arc : légèrement affaissé ou ébréché selon l'âge de la pierre
    const cx = x0 + S / 2;
    const apex = between(rand, 11.6, 13.4) + (rand() < 0.12 ? between(rand, 1, 3) : 0);
    const spring = between(rand, 21.5, 23);
    fill += ` L${r1(x0 + 3)} ${r1(spring)} C${r1(x0 + 3)} ${r1(apex + 5)} ${r1(cx - 9)} ${r1(apex + 0.7)} ${r1(cx)} ${r1(apex)} C${r1(cx + 9)} ${r1(apex + 0.7)} ${r1(x0 + S - 3)} ${r1(apex + 5)} ${r1(x0 + S - 3)} ${r1(spring)}`;
    arches += ` M${r1(x0 + 1.9)} ${r1(spring + 0.8)} C${r1(x0 + 1.9)} ${r1(apex + 4)} ${r1(cx - 9.5)} ${r1(apex - 0.5)} ${r1(cx)} ${r1(apex - 1.1)} C${r1(cx + 9.5)} ${r1(apex - 0.5)} ${r1(x0 + S - 1.9)} ${r1(apex + 4)} ${r1(x0 + S - 1.9)} ${r1(spring + 0.8)}`;
  }
  fill += ` L${W} 28 L${W} 0 Z`;

  const cracks: Crack[] = [];
  for (let i = 0; i < 16; i++) {
    const nearKeystone = i < 4;
    const x = nearKeystone ? W / 2 + (i % 2 ? 1 : -1) * between(rand, 70, 260) : between(rand, 30, W - 30);
    cracks.push({
      key: `c${i}`,
      x: r1(x),
      y: 0,
      rotate: r1(between(rand, -30, 30)),
      strokes: crackStrokes(rand, between(rand, 12, 26), 0.6),
      corrupted: nearKeystone || rand() < 0.12,
    });
  }

  return {
    fill,
    arches,
    finials,
    cracks,
    lineDash: chippedDash(rand, W, 0.35),
    archDash: chippedDash(rand, W * 3, 0.3),
  };
});

const plinth = computed(() => {
  const rand = seededRandom(`${props.seed}-plinth`);
  const blockW = 20;
  const gap = 5;
  const step = blockW + gap;
  const count = Math.ceil(W / step);
  const offset = (W - count * step) / 2;
  const blocks: string[] = [];
  const blockLights: string[] = [];
  for (let i = 0; i < count; i++) {
    if (rand() < 0.04) continue; // denticule tombé
    const x = offset + i * step + gap / 2;
    const top = 6;
    const bottom = 15;
    // coins écornés au hasard
    const tl = rand() < 0.25 ? between(rand, 1.5, 4) : 0;
    const tr = rand() < 0.25 ? between(rand, 1.5, 4) : 0;
    const bl = rand() < 0.12 ? between(rand, 1, 3) : 0;
    const sag = rand() < 0.15 ? between(rand, 0.6, 1.8) : 0;
    blocks.push(
      `M${r1(x + tl)} ${top} L${r1(x + blockW - tr)} ${r1(top + sag * 0.3)} L${r1(x + blockW)} ${r1(top + tr)} L${r1(x + blockW)} ${bottom} L${r1(x + bl)} ${bottom} L${x} ${r1(bottom - bl)} L${x} ${r1(top + tl)} Z`
    );
    blockLights.push(`M${r1(x + tl + 0.5)} ${top + 0.6} L${r1(x + blockW - tr - 0.5)} ${r1(top + 0.6 + sag * 0.3)}`);
  }
  const cracks: Crack[] = Array.from({ length: 14 }, (_, i) => ({
    key: `p${i}`,
    x: r1(between(rand, 20, W - 20)),
    y: rand() < 0.5 ? 6 : 15,
    rotate: 0,
    strokes: crackStrokes(rand, between(rand, 5, 12), 0.5),
    corrupted: rand() < 0.1,
  })).map((crack) => ({ ...crack, rotate: crack.y === 15 ? 180 + between(rand, -20, 20) : between(rand, -20, 20) }));
  return {
    blocks: blocks.join(" "),
    lights: blockLights.join(" "),
    cracks,
    topDash: chippedDash(rand, W, 0.3),
    bottomDash: chippedDash(rand, W, 0.3),
  };
});
</script>

<template>
  <svg
    v-if="variant === 'eave'"
    class="runic-cornice runic-cornice--eave"
    :viewBox="`0 0 ${W} 36`"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <clipPath :id="clipId"><path :d="eave.fill" /></clipPath>
    </defs>
    <path class="runic-cornice__stone" :d="eave.fill" />
    <!-- filet supérieur et arcatures, gravés -->
    <g class="runic-cornice__engraving runic-cornice__engraving--shadow" transform="translate(0 1)">
      <path :d="`M0 4.2 H${W}`" :stroke-dasharray="eave.lineDash" />
      <path :d="`M0 8 H${W}`" :stroke-dasharray="eave.archDash" stroke-width="0.6" />
      <path :d="eave.arches" :stroke-dasharray="eave.archDash" />
    </g>
    <g class="runic-cornice__engraving runic-cornice__engraving--metal">
      <path :d="`M0 4.2 H${W}`" :stroke-dasharray="eave.lineDash" />
      <path :d="`M0 8 H${W}`" :stroke-dasharray="eave.archDash" stroke-width="0.6" />
      <path :d="eave.arches" :stroke-dasharray="eave.archDash" />
    </g>
    <circle v-for="(f, i) in eave.finials" :key="`f${i}`" class="runic-cornice__finial" :cx="f.x" :cy="f.y" r="0.9" />
    <g :clip-path="`url(#${clipId})`">
      <g
        v-for="crack in eave.cracks"
        :key="crack.key"
        :transform="`translate(${crack.x} ${crack.y}) rotate(${crack.rotate})`"
        class="runic-cornice__crack"
      >
        <template v-if="crack.corrupted">
          <path v-for="(s, i) in crack.strokes" :key="`v${i}`" class="runic-cornice__vein" :d="s.d" />
        </template>
        <path v-for="(s, i) in crack.strokes" :key="`f${i}`" class="runic-cornice__fissure" :d="s.outline" />
      </g>
    </g>
  </svg>

  <svg
    v-else
    class="runic-cornice runic-cornice--plinth"
    :viewBox="`0 0 ${W} 22`"
    aria-hidden="true"
    focusable="false"
  >
    <rect class="runic-cornice__base" x="0" y="0" :width="W" height="22" />
    <path class="runic-cornice__blocks" :d="plinth.blocks" />
    <path class="runic-cornice__block-light" :d="plinth.lights" />
    <path class="runic-cornice__rule" :d="`M0 1.5 H${W}`" :stroke-dasharray="plinth.topDash" />
    <path class="runic-cornice__rule runic-cornice__rule--low" :d="`M0 18 H${W}`" :stroke-dasharray="plinth.bottomDash" />
    <g
      v-for="crack in plinth.cracks"
      :key="crack.key"
      :transform="`translate(${crack.x} ${crack.y}) rotate(${crack.rotate})`"
      class="runic-cornice__crack"
    >
      <template v-if="crack.corrupted">
        <path v-for="(s, i) in crack.strokes" :key="`v${i}`" class="runic-cornice__vein" :d="s.d" />
      </template>
      <path v-for="(s, i) in crack.strokes" :key="`f${i}`" class="runic-cornice__fissure" :d="s.outline" />
    </g>
  </svg>
</template>

<style scoped>
.runic-cornice {
  display: block;
  overflow: visible;
  pointer-events: none;
}

.runic-cornice--eave {
  width: var(--cornice-width, 2400px);
  height: auto;
  aspect-ratio: 2400 / 36;
}

.runic-cornice--plinth {
  width: var(--cornice-width, 2400px);
  height: auto;
  aspect-ratio: 2400 / 22;
}

.runic-cornice__stone {
  fill: #0d0c0a;
}

.runic-cornice__engraving path {
  fill: none;
  stroke-width: 1;
  stroke-linecap: round;
}

.runic-cornice__engraving--shadow path {
  stroke: rgba(0, 0, 0, 0.9);
}

.runic-cornice__engraving--metal path {
  stroke: var(--orn-metal);
  opacity: 0.6;
}

.runic-cornice__finial {
  fill: var(--orn-metal);
  opacity: 0.75;
}

.runic-cornice__fissure {
  fill: rgba(0, 0, 0, 0.92);
}

.runic-cornice__vein {
  fill: none;
  stroke: rgba(210, 50, 28, 0.5);
  stroke-width: 2.2;
  filter: blur(1.2px);
}

.runic-cornice__base {
  fill: #0b0a09;
}

.runic-cornice__blocks {
  fill: #1c1915;
  stroke: #040403;
  stroke-width: 0.8;
}

.runic-cornice__block-light {
  fill: none;
  stroke: rgba(255, 236, 212, 0.09);
  stroke-width: 0.8;
}

.runic-cornice__rule {
  fill: none;
  stroke: var(--orn-metal);
  stroke-width: 1;
  opacity: 0.55;
}

.runic-cornice__rule--low {
  opacity: 0.35;
}
</style>
