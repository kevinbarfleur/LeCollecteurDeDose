<script setup lang="ts">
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
const depthId = `lc-globe-depth-${uid}`;
const shineId = `lc-globe-shine-${uid}`;
const causticId = `lc-globe-caustic-${uid}`;
const groundId = `lc-globe-ground-${uid}`;

const CENTER = 100;
const RADIUS = 74;
const TOP = CENTER - RADIUS;
const BOTTOM = CENTER + RADIUS;
const HEIGHT = 2 * RADIUS;
const motion = usePreferredReducedMotion();
const mounted = useMounted();

// Ambre, améthyste, encre bleue et étain. La lumière change de teinte
// entre la surface et le fond pour donner de l'épaisseur à chaque strate.
const PALETTE = {
  t0: { rim: "#ffdc97", light: "#c68843", body: "#8d492b", dark: "#451e1b" },
  t1: { rim: "#e5b5e2", light: "#a36eac", body: "#643e76", dark: "#2e203e" },
  t2: { rim: "#9fdfde", light: "#5398aa", body: "#275979", dark: "#172d4d" },
  t3: { rim: "#aebdbb", light: "#657d82", body: "#3c4f59", dark: "#1d252a" },
};

function liquidOutline(y: number, bend: number, amplitude: number, phase: number) {
  const crest = Math.cos(phase) * amplitude;
  const trough = Math.sin(phase) * amplitude;
  const at = (offset = 0) => (y + offset).toFixed(2);
  // Les points extrêmes se raccordent au verre hors de l'ouverture.
  return `M20 ${at()}
    C46 ${at(bend + crest)} 65 ${at(-bend + trough)} 88 ${at(trough * 0.65)}
    S125 ${at(-bend - crest)} 146 ${at(-trough * 0.75)}
    Q166 ${at(bend - trough)} 180 ${at()}
    V176 H20 Z`;
}

const layers = computed(() => {
  const total = props.segments.reduce((sum, segment) => sum + segment.total, 0) || 1;
  let bottom = BOTTOM;
  const fromBottom = [...props.segments].reverse().map((segment) => {
    const amount = props.showOwned ? Math.min(segment.owned, segment.total) : segment.total;
    const height = amount / total * HEIGHT;
    const top = bottom - height;
    bottom = top;
    return {
      key: segment.key,
      height,
      top,
      color: PALETTE[segment.key as keyof typeof PALETTE] ?? PALETTE.t3,
    };
  }).filter(layer => layer.height > 0);

  // Peindre du haut vers le bas permet aux ménisques irréguliers de se
  // recouvrir naturellement. Les strates fines gardent leur place.
  return fromBottom.reverse().map((layer, index, visible) => {
    const y = layer.top;
    const meniscus = y > TOP + 0.5;
    const bend = meniscus ? Math.min(1.6, layer.height / 5, (visible[index - 1]?.height ?? 16) / 5) : 0;
    // Une même houle traverse les couches, y compris les strates très fines.
    const amplitude = Math.min(4.4, (y - TOP) / 5, (BOTTOM - y) / 5);
    const wave = Array.from({ length: 9 }, (_, step) =>
      liquidOutline(y, bend, amplitude, (step % 8) * Math.PI / 4)
    ).join(";");
    return {
      ...layer,
      shape: liquidOutline(y, bend, 0, 0),
      meniscus,
      wave,
      shapeId: `${uid}-${layer.key}-volume`,
      fillId: `${uid}-${layer.key}-color`,
      maskId: `${uid}-${layer.key}-clip`,
    };
  });
});
</script>

<template>
  <svg class="seal-globe" viewBox="0 0 200 200" aria-hidden="true" focusable="false" shape-rendering="geometricPrecision">
    <defs>
      <clipPath :id="clipId"><circle cx="100" :cy="CENTER" :r="RADIUS" /></clipPath>
      <radialGradient :id="groundId">
        <stop stop-color="#050302" stop-opacity=".55" />
        <stop offset="1" stop-color="#050302" stop-opacity="0" />
      </radialGradient>
      <radialGradient :id="glassId" cx=".37" cy=".29" r=".78">
        <stop stop-color="#322826" />
        <stop offset=".53" stop-color="#161313" />
        <stop offset="1" stop-color="#08090b" />
      </radialGradient>
      <radialGradient :id="depthId" cx=".46" cy=".41" r=".59">
        <stop offset=".38" stop-color="#09090e" stop-opacity="0" />
        <stop offset=".75" stop-color="#09090e" stop-opacity=".18" />
        <stop offset="1" stop-color="#050506" stop-opacity=".87" />
      </radialGradient>
      <radialGradient :id="shineId" cx=".48" cy=".42" r=".52">
        <stop stop-color="#fff4d7" stop-opacity=".3" />
        <stop offset=".65" stop-color="#ffe0b5" stop-opacity=".085" />
        <stop offset="1" stop-color="#ffe0b5" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="causticId">
        <stop stop-color="#fff3dd" stop-opacity="0" />
        <stop offset=".3" stop-color="#ffe8ca" stop-opacity=".48" />
        <stop offset=".62" stop-color="#fff3e6" stop-opacity=".12" />
        <stop offset="1" stop-color="#fff3dd" stop-opacity="0" />
      </linearGradient>
      <template v-for="layer in layers" :key="layer.key">
        <linearGradient :id="layer.fillId" gradientUnits="userSpaceOnUse"
          x1="78" :y1="layer.top" x2="112" :y2="layer.top + layer.height + 3">
          <stop :stop-color="layer.color.light" />
          <stop offset=".36" :stop-color="layer.color.body" />
          <stop offset="1" :stop-color="layer.color.dark" />
        </linearGradient>
        <path :id="layer.shapeId" :d="layer.shape">
          <animate
            v-if="mounted && layer.meniscus && motion !== 'reduce'"
            attributeName="d"
            :values="layer.wave"
            dur="7.8s"
            repeatCount="indefinite"
          />
        </path>
        <clipPath :id="layer.maskId"><use :href="`#${layer.shapeId}`" /></clipPath>
      </template>
    </defs>

    <ellipse cx="100" cy="183" rx="97" ry="19" :fill="`url(#${groundId})`" />
    <g transform="translate(100 92) scale(0.91) translate(-100 -100)">
      <circle cx="100" :cy="CENTER" :r="RADIUS" :fill="`url(#${glassId})`" />
      <g :clip-path="`url(#${clipId})`">
        <g v-for="layer in layers" :key="layer.key" :data-tier="layer.key">
          <use :href="`#${layer.shapeId}`" :fill="`url(#${layer.fillId})`" />
          <g :clip-path="`url(#${layer.maskId})`">
            <g :transform="`translate(25 ${layer.top}) scale(1 ${layer.height / 47})`">
              <g class="seal-globe__current">
                <path d="M-8 21 C21 1 37 29 65 16 S121 4 155 17
                  C117 8 98 37 68 27 S19 11 -8 26 Z"
                  :fill="`url(#${causticId})`" />
                <path d="M-4 41 C22 35 40 16 64 28 S110 43 154 27"
                  fill="none" :stroke="layer.color.rim" stroke-width="1.1" opacity=".16" />
              </g>
            </g>
          </g>
          <use v-if="layer.meniscus" class="seal-globe__meniscus"
            :href="`#${layer.shapeId}`" :stroke="layer.color.rim" />
        </g>
        <g v-if="layers.length" :clip-path="`url(#${layers[0].maskId})`">
          <g class="seal-globe__motes">
            <circle cx="71" cy="154" r="1.15" />
            <circle cx="111" cy="163" r="0.85" />
            <circle cx="129" cy="146" r="1.4" />
            <circle cx="96" cy="160" r="0.8" />
          </g>
        </g>
        <circle cx="100" :cy="CENTER" :r="RADIUS" :fill="`url(#${depthId})`" />
        <ellipse cx="65" cy="63" rx="38" ry="18" transform="rotate(-44 65 63)" :fill="`url(#${shineId})`" />
      </g>

      <path class="seal-globe__shine" d="M46 84 A57 57 0 0 1 83 43 M52 153 A67 67 0 0 0 98 168" />
      <path class="seal-globe__crack" d="M147 56 L141 63 L143 69 L137 75 M142 63 L135 62" />
    </g>
    <SealGlobeMount />
  </svg>
</template>

<style scoped>
.seal-globe {
  display: block;
  width: 100%;
  height: 100%;
}

.seal-globe__meniscus {
  fill: none;
  stroke-width: 1.15;
  stroke-opacity: 0.62;
}

.seal-globe__current {
  animation: globe-current 10s ease-in-out infinite alternate;
}

[data-tier="t1"] .seal-globe__current,
[data-tier="t3"] .seal-globe__current {
  animation-direction: alternate-reverse;
  animation-duration: 14s;
}

.seal-globe__motes circle {
  fill: #fff0da;
  animation: globe-mote 6s ease-in-out infinite;
}

.seal-globe__motes circle:nth-child(2) { animation-delay: -1.3s; }
.seal-globe__motes circle:nth-child(3) { animation-delay: -4.1s; }
.seal-globe__motes circle:nth-child(4) { animation-delay: -2.6s; }

.seal-globe__shine,
.seal-globe__crack {
  fill: none;
  stroke-linecap: round;
}

.seal-globe__shine {
  stroke: #fff2d9;
  stroke-width: 1.3;
  opacity: 0.28;
}

.seal-globe__crack {
  stroke: #e3b188;
  opacity: 0.2;
  stroke-width: 1.15;
}

@keyframes globe-current {
  from { transform: translate(-5px, 1px); opacity: 0.55; }
  to { transform: translate(6px, -1px); opacity: 0.95; }
}

@keyframes globe-mote {
  0% { transform: translateY(0); opacity: 0; }
  30% { opacity: 0.46; }
  100% { transform: translate(2px, -46px); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .seal-globe__current { animation: none; opacity: 0.75; }
  .seal-globe__motes circle { animation: none; opacity: 0.28; }
}
</style>
