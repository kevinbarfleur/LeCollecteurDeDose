<script setup lang="ts">
/**
 * Sceau du Registre : un anneau partagé en quatre arcs, un par rareté.
 * Chaque arc a la longueur de sa part du Registre et se remplit
 * à mesure que l'exilé arrache les reliques de cette rareté.
 */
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
  }>(),
  { showOwned: true, caption: "", size: 168 }
);

const RADIUS = 70;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 5;

const totals = computed(() => {
  const total = props.segments.reduce((sum, s) => sum + s.total, 0);
  const owned = props.segments.reduce((sum, s) => sum + Math.min(s.owned, s.total), 0);
  return { total, owned, percent: total ? Math.round((owned / total) * 100) : 0 };
});

const arcs = computed(() => {
  const total = totals.value.total;
  if (!total) return [];
  let cursor = 0;
  return props.segments.map((segment) => {
    const share = (segment.total / total) * CIRCUMFERENCE;
    const length = Math.max(0, share - GAP);
    const filled = segment.total ? length * Math.min(1, segment.owned / segment.total) : 0;
    const arc = { key: segment.key, offset: -cursor, length, filled };
    cursor += share;
    return arc;
  });
});
</script>

<template>
  <figure class="registry-seal" :style="{ '--seal-size': `${size}px` }">
    <svg class="registry-seal__ring" viewBox="0 0 180 180" aria-hidden="true">
      <circle class="registry-seal__groove" cx="90" cy="90" :r="RADIUS" />
      <g transform="rotate(-90 90 90)">
        <circle
          v-for="arc in arcs"
          :key="`track-${arc.key}`"
          class="registry-seal__track"
          :class="`registry-seal__arc--${arc.key}`"
          cx="90"
          cy="90"
          :r="RADIUS"
          :stroke-dasharray="`${arc.length} ${CIRCUMFERENCE}`"
          :stroke-dashoffset="arc.offset"
        />
        <!-- sans progression, l'anneau montre la composition du Registre -->
        <circle
          v-for="arc in arcs"
          :key="`fill-${arc.key}`"
          class="registry-seal__fill"
          :class="[`registry-seal__arc--${arc.key}`, { 'registry-seal__fill--composition': !showOwned }]"
          cx="90"
          cy="90"
          :r="RADIUS"
          :stroke-dasharray="`${showOwned ? arc.filled : arc.length} ${CIRCUMFERENCE}`"
          :stroke-dashoffset="arc.offset"
        />
      </g>
    </svg>

    <div class="registry-seal__center">
      <template v-if="showOwned">
        <span class="registry-seal__value">{{ totals.percent }}<small>%</small></span>
        <span class="registry-seal__detail">{{ totals.owned }} / {{ totals.total }}</span>
      </template>
      <template v-else>
        <span class="registry-seal__value">{{ totals.total }}</span>
      </template>
      <span v-if="caption" class="registry-seal__caption">{{ caption }}</span>
    </div>
  </figure>
</template>

<style scoped>
.registry-seal {
  position: relative;
  display: grid;
  place-items: center;
  width: var(--seal-size);
  height: var(--seal-size);
  margin: 0 auto;
}

.registry-seal::before {
  content: "";
  position: absolute;
  inset: 16%;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, rgba(175, 96, 37, 0.16), rgba(0, 0, 0, 0.6) 70%);
  box-shadow: inset 0 0 0 1px rgba(175, 110, 55, 0.35), inset 0 6px 18px rgba(0, 0, 0, 0.8);
}

.registry-seal__ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.registry-seal__groove {
  fill: none;
  stroke: #050505;
  stroke-width: 15;
  filter: drop-shadow(0 1px 0 rgba(255, 236, 212, 0.06));
}

.registry-seal__track,
.registry-seal__fill {
  fill: none;
  stroke-width: 9;
  stroke-linecap: butt;
}

.registry-seal__track {
  stroke: rgba(var(--arc), 0.16);
}

.registry-seal__fill {
  stroke: rgb(var(--arc));
  filter: drop-shadow(0 0 4px rgba(var(--arc), 0.55));
  transition: stroke-dasharray 0.9s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.registry-seal__fill--composition {
  stroke: rgba(var(--arc), 0.7);
  filter: none;
}

.registry-seal__arc--t0 { --arc: 216, 169, 58; }
.registry-seal__arc--t1 { --arc: 160, 127, 208; }
.registry-seal__arc--t2 { --arc: 111, 159, 196; }
.registry-seal__arc--t3 { --arc: 154, 154, 160; }

.registry-seal__center {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.1rem;
  text-align: center;
}

.registry-seal__value {
  font-family: "Cinzel", serif;
  font-size: 2rem;
  font-weight: 700;
  line-height: 1;
  color: var(--text-strong);
  text-shadow: 0 1px 0 #000, 0 0 18px rgba(175, 96, 37, 0.35);
  font-variant-numeric: tabular-nums;
}

.registry-seal__value small {
  margin-left: 1px;
  font-size: 0.55em;
  color: var(--bronze-light);
}

.registry-seal__detail {
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.9375rem;
  color: var(--text-dim);
  font-variant-numeric: tabular-nums;
}

.registry-seal__caption {
  max-width: 7.5rem;
  font-family: "Cinzel", serif;
  font-size: 0.5625rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-mute);
}

@media (prefers-reduced-motion: reduce) {
  .registry-seal__fill {
    transition: none;
  }
}
</style>
