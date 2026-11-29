<script setup lang="ts">
/**
 * Progression du Registre. Trois formes au choix (voir la charte) :
 * - globe : un globe de verre rempli d'un liquide en strates, une par rang
 * - rosace : un vitrail en quatre lobes qui s'illuminent rang par rang
 * - labyrinthe : l'exilé avance dans le dédale, le cœur s'embrase à 100 %
 * Le chiffre est gravé dessous, sur une plaque.
 */
import type { SealStyle } from "~/composables/useSealStyle";

interface Segment {
  key: string; // t0 | t1 | t2 | t3
  total: number;
  owned: number;
}

const props = withDefaults(
  defineProps<{
    segments: Segment[];
    showOwned?: boolean;
    caption?: string;
    size?: number;
    /** Force une forme (charte) ; sinon, celle choisie pour tout le site */
    variant?: SealStyle;
  }>(),
  { showOwned: true, caption: "", size: 188, variant: undefined }
);

const chosen = useSealStyle();
const shape = computed<SealStyle>(() => props.variant || chosen.value);

const totals = computed(() => {
  const total = props.segments.reduce((sum, s) => sum + s.total, 0);
  const owned = props.segments.reduce((sum, s) => sum + Math.min(s.owned, s.total), 0);
  return { total, owned, percent: total ? Math.floor((owned / total) * 100) : 0 };
});
</script>

<template>
  <figure class="registry-seal" :style="{ '--seal-size': `${size}px` }">
    <div class="registry-seal__emblem">
      <SealGlobe v-if="shape === 'globe'" :segments="segments" :show-owned="showOwned" />
      <SealRosace v-else-if="shape === 'rosace'" :segments="segments" :show-owned="showOwned" />
      <SealLabyrinth v-else :segments="segments" :show-owned="showOwned" />
    </div>

    <figcaption class="registry-seal__plaque">
      <span v-if="showOwned" class="registry-seal__value">{{ totals.percent }}<small>%</small></span>
      <span v-else class="registry-seal__value">{{ totals.total }}</span>
      <span class="registry-seal__detail">
        <template v-if="showOwned">{{ totals.owned }} / {{ totals.total }}</template>
        <template v-if="showOwned && caption"> · </template>{{ caption }}
      </span>
    </figcaption>
  </figure>
</template>

<style scoped>
.registry-seal {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: var(--seal-size);
  margin: 0 auto;
}

.registry-seal__emblem {
  width: var(--seal-size);
  height: var(--seal-size);
}

/* Plaque : le chiffre gravé sous l'emblème */
.registry-seal__plaque {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.1rem;
  margin-top: calc(var(--seal-size) * 0.04);
  text-align: center;
}

.registry-seal__value {
  font-family: "Cinzel", serif;
  font-size: max(1.25rem, calc(var(--seal-size) * 0.15));
  font-weight: 700;
  line-height: 1;
  color: var(--text-strong);
  text-shadow: 0 1px 0 #000, 0 0 18px rgba(175, 96, 37, 0.4);
  font-variant-numeric: tabular-nums;
}

.registry-seal__value small {
  margin-left: 2px;
  font-size: 0.5em;
  color: var(--bronze-light);
}

.registry-seal__detail {
  font-family: "Cinzel", serif;
  font-size: max(0.5625rem, calc(var(--seal-size) * 0.05));
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-mute);
  font-variant-numeric: tabular-nums;
}
</style>
