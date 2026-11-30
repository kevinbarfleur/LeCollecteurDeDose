<script setup lang="ts">
/**
 * Ornements gravés du Collecteur, abîmés par le temps et la corruption.
 * - corner : écoinçon de rinceaux (médaillon serti, volutes, feuilles d'acanthe)
 * - fleuron : frise horizontale symétrique autour d'un médaillon
 * Chaque motif est tracé deux fois : une ombre décalée (le creux de la gravure)
 * puis le métal. Un filtre de turbulence ronge les traits, des tirets irréguliers
 * les ébrèchent ; avec une graine (`seed`), chaque ornement perd ses propres
 * feuilles et sa gemme peut rougeoyer, s'éteindre, se fendre ou manquer.
 * Couleurs : --orn-metal, --orn-shadow, --orn-gem-* (materials.css).
 */
import { ornamentWear, type OrnamentWear } from "~/utils/wear";

const props = withDefaults(
  defineProps<{
    variant?: "corner" | "fleuron";
    position?: "tl" | "tr" | "bl" | "br";
    seed?: string;
  }>(),
  { variant: "corner", position: "tl", seed: undefined }
);

const LAYERS = ["shadow", "metal"] as const;

const filterId = `lc-erode-${useId()}`;

const PRISTINE: OrnamentWear = {
  gem: "dull",
  leaves: [true, true, true, true],
  frameDash: "none",
  scrollDash: "none",
  erosion: 1.2,
  turbulenceSeed: 7,
};

const wear = computed<OrnamentWear>(() => (props.seed ? ornamentWear(props.seed) : PRISTINE));
</script>

<template>
  <svg
    v-if="variant === 'corner'"
    class="runic-ornament runic-ornament--corner"
    :class="[`runic-ornament--${position}`, `runic-ornament--gem-${wear.gem}`]"
    viewBox="0 0 96 96"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <filter :id="filterId" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.42" numOctaves="2" :seed="wear.turbulenceSeed" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" :scale="wear.erosion" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>

    <g :filter="`url(#${filterId})`">
      <g
        v-for="layer in LAYERS"
        :key="layer"
        :class="`runic-ornament__${layer}`"
        :transform="layer === 'shadow' ? 'translate(0 1.4)' : undefined"
      >
        <g class="runic-ornament__lines">
          <path d="M4 66 V17 C4 9.5 9.5 4 17 4 H66" stroke-width="1.6" :stroke-dasharray="wear.frameDash" />
          <path d="M11 42 V21 C11 15.5 15.5 11 21 11 H42" :stroke-dasharray="wear.scrollDash" />
          <circle cx="22.5" cy="22.5" r="8" />
          <path d="M29.5 18.5 C 36 13.5, 45 13, 52 15.5 C 58 17.8, 62.5 16.2, 62 12.6 C 61.5 9.4, 57 9.6, 57.4 12.8" stroke-width="1.25" :stroke-dasharray="wear.scrollDash" />
          <path d="M18.5 29.5 C 13.5 36, 13 45, 15.5 52 C 17.8 58, 16.2 62.5, 12.6 62 C 9.4 61.5, 9.6 57, 12.8 57.4" stroke-width="1.25" />
          <path d="M29 29 L 38.5 38.5" />
          <path d="M36 15 C 35.5 19, 33 22, 30 24" stroke-width="0.9" />
          <path d="M15 36 C 19 35.5, 22 33, 24 30" stroke-width="0.9" />
        </g>
        <g class="runic-ornament__fills">
          <path v-if="wear.leaves[0]" d="M41 13.9 C 43 9.8, 47 8.4, 50.5 8.8 C 47.5 10.2, 44.5 12, 41 13.9 Z" />
          <path v-if="wear.leaves[1]" d="M45 15 C 47.5 19.2, 51.5 20.6, 54.5 20 C 51.5 18.8, 48.5 17.2, 45 15 Z" />
          <path v-if="wear.leaves[2]" d="M13.9 41 C 9.8 43, 8.4 47, 8.8 50.5 C 10.2 47.5, 12 44.5, 13.9 41 Z" />
          <path v-if="wear.leaves[3]" d="M15 45 C 19.2 47.5, 20.6 51.5, 20 54.5 C 18.8 51.5, 17.2 48.5, 15 45 Z" />
          <path d="M40.5 38 L 43 40.5 L 40.5 43 L 38 40.5 Z" />
          <circle cx="72" cy="4" r="1.3" />
          <circle cx="78" cy="4" r="0.9" />
          <circle cx="83" cy="4" r="0.55" />
          <circle cx="4" cy="72" r="1.3" />
          <circle cx="4" cy="78" r="0.9" />
          <circle cx="4" cy="83" r="0.55" />
        </g>
      </g>
    </g>

    <!-- la gemme : sertie, éteinte, fendue ou arrachée -->
    <path class="runic-ornament__gem" d="M22.5 17.5 L27.5 22.5 L22.5 27.5 L17.5 22.5 Z" />
    <path
      v-if="wear.gem === 'cracked'"
      class="runic-ornament__gem-crack"
      d="M20 18.6 L22.8 21.4 L21.6 23 L24.6 26"
    />
  </svg>

  <svg
    v-else
    class="runic-ornament runic-ornament--fleuron"
    :class="`runic-ornament--gem-${wear.gem}`"
    viewBox="0 0 220 28"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <filter :id="filterId" x="-5%" y="-30%" width="110%" height="160%">
        <feTurbulence type="fractalNoise" baseFrequency="0.42" numOctaves="2" :seed="wear.turbulenceSeed" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" :scale="wear.erosion" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>

    <g :filter="`url(#${filterId})`">
      <g
        v-for="layer in LAYERS"
        :key="layer"
        :class="`runic-ornament__${layer}`"
        :transform="layer === 'shadow' ? 'translate(0 1.3)' : undefined"
      >
        <g class="runic-ornament__lines">
          <circle cx="110" cy="14" r="7.5" />
          <path d="M117.5 12 C 124 6, 134 5.5, 141 9.5 C 146 12.5, 151 11, 150.5 7.6 C 150 5, 146.4 5.4, 146.8 8.2" stroke-width="1.2" :stroke-dasharray="wear.scrollDash" />
          <path d="M117 16.5 C 125 21.5, 137 21.5, 146 17" />
          <path d="M156 14 H 196" stroke-width="1.1" :stroke-dasharray="wear.frameDash" />
          <path d="M102.5 12 C 96 6, 86 5.5, 79 9.5 C 74 12.5, 69 11, 69.5 7.6 C 70 5, 73.6 5.4, 73.2 8.2" stroke-width="1.2" />
          <path d="M103 16.5 C 95 21.5, 83 21.5, 74 17" :stroke-dasharray="wear.scrollDash" />
          <path d="M64 14 H 24" stroke-width="1.1" />
        </g>
        <g class="runic-ornament__fills">
          <path v-if="wear.leaves[0]" d="M128 8 C 131 4, 135.5 3, 139 3.6 C 135.5 4.8, 132 6.2, 128 8 Z" />
          <path v-if="wear.leaves[1]" d="M92 8 C 89 4, 84.5 3, 81 3.6 C 84.5 4.8, 88 6.2, 92 8 Z" />
          <path d="M152 14 L 155 11 L 158 14 L 155 17 Z" />
          <path d="M68 14 L 65 11 L 62 14 L 65 17 Z" />
          <circle cx="201" cy="14" r="1.2" />
          <circle cx="207" cy="14" r="0.8" />
          <circle cx="212" cy="14" r="0.5" />
          <circle cx="19" cy="14" r="1.2" />
          <circle cx="13" cy="14" r="0.8" />
          <circle cx="8" cy="14" r="0.5" />
        </g>
      </g>
    </g>

    <path class="runic-ornament__gem" d="M110 9.5 L114.5 14 L110 18.5 L105.5 14 Z" />
    <path
      v-if="wear.gem === 'cracked'"
      class="runic-ornament__gem-crack"
      d="M107.6 11 L110.4 13.8 L109.2 15.4 L112.2 18.4"
    />
  </svg>
</template>

<style scoped>
.runic-ornament {
  display: block;
  overflow: visible;
  pointer-events: none;
}

.runic-ornament--corner {
  width: var(--orn-size, 60px);
  height: var(--orn-size, 60px);
}

.runic-ornament--tr { transform: scaleX(-1); }
.runic-ornament--bl { transform: scaleY(-1); }
.runic-ornament--br { transform: scale(-1, -1); }

.runic-ornament--fleuron {
  width: var(--orn-width, 220px);
  height: auto;
  aspect-ratio: 220 / 28;
}

.runic-ornament__lines {
  fill: none;
  stroke-width: 1;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.runic-ornament__shadow .runic-ornament__lines { stroke: var(--orn-shadow); }
.runic-ornament__shadow .runic-ornament__fills { fill: var(--orn-shadow); }
.runic-ornament__metal .runic-ornament__lines { stroke: var(--orn-metal); }
.runic-ornament__metal .runic-ornament__fills { fill: var(--orn-metal); }

/* Gemme éteinte : un caillou sombre dans son serti */
.runic-ornament__gem {
  fill: #2a1210;
  stroke: var(--orn-metal);
  stroke-width: 1;
}

/* Gemme corrompue : elle couve encore, la braise du Vaal respire */
.runic-ornament--gem-lit .runic-ornament__gem {
  fill: var(--orn-gem-fill);
  stroke: var(--orn-gem-edge);
  filter: drop-shadow(0 0 2.5px var(--orn-gem-glow));
  animation: gem-smoulder 4.5s ease-in-out infinite;
}

.runic-ornament--gem-cracked .runic-ornament__gem {
  fill: #3a1410;
}

/* Gemme arrachée : il ne reste que le creux du serti */
.runic-ornament--gem-empty .runic-ornament__gem {
  fill: #050404;
  stroke: var(--orn-shadow);
}

.runic-ornament__gem-crack {
  fill: none;
  stroke: #050404;
  stroke-width: 0.9;
  stroke-linecap: round;
}

@keyframes gem-smoulder {
  0%,
  100% {
    filter: drop-shadow(0 0 1.5px var(--orn-gem-glow));
  }
  50% {
    filter: drop-shadow(0 0 4px var(--orn-gem-glow));
  }
}

@media (prefers-reduced-motion: reduce) {
  .runic-ornament--gem-lit .runic-ornament__gem {
    animation: none;
  }
}
</style>
