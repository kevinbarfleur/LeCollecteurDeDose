<script setup lang="ts">
/**
 * Sceau gravé d'une issue de l'Autel, à la place des émojis :
 * chaque verdict de la corruption a son signe, dans sa couleur.
 */
const props = withDefaults(
  defineProps<{
    outcome: string;
    size?: number;
  }>(),
  { size: 30 }
);

const KNOWN = ["destroyed", "foil", "transform", "duplicate", "nothing", "synthesised", "lose_foil", "corrupted"];
const kind = computed(() => (KNOWN.includes(props.outcome) ? props.outcome : "nothing"));
</script>

<template>
  <span
    class="outcome-sigil"
    :class="`outcome-sigil--${kind}`"
    :style="{ '--sigil-size': `${size}px` }"
    aria-hidden="true"
  >
    <svg viewBox="0 0 32 32" focusable="false">
      <circle class="outcome-sigil__ring" cx="16" cy="16" r="14.5" />
      <circle class="outcome-sigil__ring outcome-sigil__ring--inner" cx="16" cy="16" r="12" />

      <!-- Détruite : le losange s'est brisé en deux -->
      <g v-if="kind === 'destroyed'" class="outcome-sigil__mark">
        <path d="M16 7.5 L19.6 12.2 L17.6 15 L19.4 17.6 L16 24.5 L12.4 16 Z" />
        <path d="M21.2 13.4 L23.6 16 L20.4 20.6 L19.2 18.4 Z" class="outcome-sigil__shard" />
      </g>

      <!-- Foil : un éclat à quatre branches -->
      <g v-else-if="kind === 'foil'" class="outcome-sigil__mark">
        <path d="M16 6.5 C16.8 12.4 19.6 15.2 25.5 16 C19.6 16.8 16.8 19.6 16 25.5 C15.2 19.6 12.4 16.8 6.5 16 C12.4 15.2 15.2 12.4 16 6.5 Z" />
        <circle cx="22.5" cy="9.5" r="1.1" />
      </g>

      <!-- Transformée : deux flèches qui se poursuivent -->
      <g v-else-if="kind === 'transform'" class="outcome-sigil__mark outcome-sigil__mark--line">
        <path d="M9.4 13.6 A7 7 0 0 1 21.6 11" />
        <path d="M22.6 18.4 A7 7 0 0 1 10.4 21" />
        <path d="M21.9 7.6 L21.6 11 L18.3 11.3" />
        <path d="M10.1 24.4 L10.4 21 L13.7 20.7" />
      </g>

      <!-- Dupliquée : deux losanges jumeaux -->
      <g v-else-if="kind === 'duplicate'" class="outcome-sigil__mark">
        <path d="M12.6 9.5 L17.6 16 L12.6 22.5 L7.6 16 Z" />
        <path d="M19.4 9.5 L24.4 16 L19.4 22.5 L14.4 16 Z" class="outcome-sigil__echo" />
      </g>

      <!-- Synthétisée : l'hexagone de la mémoire -->
      <g v-else-if="kind === 'synthesised'" class="outcome-sigil__mark outcome-sigil__mark--line">
        <path d="M16 7.5 L23.4 11.75 V20.25 L16 24.5 L8.6 20.25 V11.75 Z" />
        <path d="M16 11.6 L19.8 13.8 V18.2 L16 20.4 L12.2 18.2 V13.8 Z" class="outcome-sigil__fill" />
      </g>

      <!-- Corrupted: the empty circle of « rien », split by a vein that bleeds (db/neon/036) -->
      <g v-else-if="kind === 'corrupted'" class="outcome-sigil__mark outcome-sigil__mark--line">
        <circle cx="16" cy="16" r="5.5" />
        <path d="M16 6.8 L14.6 10.6 L16.8 13.4 L15.2 16.6 L17.2 19.8 L15.6 25.2" />
        <circle cx="15.6" cy="25.6" r="1" class="outcome-sigil__fill" />
      </g>

      <!-- Ternie : l'éclat s'est éteint -->
      <g v-else-if="kind === 'lose_foil'" class="outcome-sigil__mark outcome-sigil__mark--line">
        <path d="M16 7.5 C16.7 12.6 19.4 15.3 24.5 16 C19.4 16.7 16.7 19.4 16 24.5 C15.3 19.4 12.6 16.7 7.5 16 C12.6 15.3 15.3 12.6 16 7.5 Z" />
        <path d="M9.5 22.5 L22.5 9.5" />
      </g>

      <!-- Rien : un cercle vide, la corruption a haussé les épaules -->
      <g v-else class="outcome-sigil__mark outcome-sigil__mark--line">
        <circle cx="16" cy="16" r="5.5" />
        <circle cx="16" cy="16" r="1" class="outcome-sigil__fill" />
      </g>
    </svg>
  </span>
</template>

<style scoped>
.outcome-sigil {
  --accent: 154, 154, 160;
  position: relative;
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
  width: var(--sigil-size);
  height: var(--sigil-size);
  border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, rgba(var(--accent), 0.16), #0b0a09 70%);
  box-shadow:
    0 0 0 1px #050404,
    0 2px 6px rgba(0, 0, 0, 0.7),
    0 0 12px rgba(var(--accent), 0.18);
}

.outcome-sigil--destroyed { --accent: 214, 74, 54; }
.outcome-sigil--foil { --accent: 233, 198, 106; }
.outcome-sigil--transform { --accent: 168, 132, 222; }
.outcome-sigil--duplicate { --accent: 111, 159, 196; }
.outcome-sigil--synthesised { --accent: 79, 216, 208; }
.outcome-sigil--lose_foil { --accent: 160, 128, 96; }
.outcome-sigil--nothing { --accent: 140, 136, 130; }
.outcome-sigil--corrupted { --accent: 226, 52, 36; }

.outcome-sigil svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}

.outcome-sigil__ring {
  fill: none;
  stroke: var(--orn-metal);
  stroke-width: 1;
  opacity: 0.75;
}

.outcome-sigil__ring--inner {
  stroke: rgba(var(--accent), 0.35);
  stroke-width: 0.6;
  opacity: 1;
}

.outcome-sigil__mark {
  fill: rgb(var(--accent));
  stroke: none;
  filter: drop-shadow(0 0 2px rgba(var(--accent), 0.6));
}

.outcome-sigil__mark--line {
  fill: none;
  stroke: rgb(var(--accent));
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.outcome-sigil__mark--line .outcome-sigil__fill {
  fill: rgba(var(--accent), 0.45);
  stroke-width: 1;
}

.outcome-sigil__shard {
  opacity: 0.75;
}

.outcome-sigil__echo {
  opacity: 0.55;
}
</style>
