<script setup lang="ts">
// The seals hung on the left edge of a card or a stack of the Coffre (design/coffre-marques.design,
// direction A): bronze with a balance for the copies set aside (the stall of the Marché, the Temple),
// with their number; blue with the rune of protection for a card under an Explorer's ward.
import RuneGlyph from '~/components/ascendancy/RuneGlyph.vue'

defineProps<{ reserved: number, warded: boolean }>()
const { t } = useI18n()
</script>

<template>
  <div v-if="reserved || warded" class="card-marks">
    <span v-if="reserved" class="card-marks__seal card-marks__seal--stall" role="img"
      :aria-label="t('cards.marks.reserved', { count: reserved }, reserved)" :title="t('cards.marks.reserved', { count: reserved }, reserved)">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M20 9v20M11 13h18M14 30h12" class="card-marks__metal" />
        <path d="M11 13l-4 8h8zM29 13l-4 8h8z" class="card-marks__metal card-marks__pans" />
      </svg>
      <b>{{ reserved }}</b>
    </span>
    <span v-if="warded" class="card-marks__seal card-marks__seal--ward" role="img" :aria-label="t('cards.marks.warded')" :title="t('cards.marks.warded')">
      <RuneGlyph :index="0" :size="26" />
    </span>
  </div>
</template>

<style scoped>
.card-marks { position: absolute; z-index: 120; top: 26px; left: -18px; display: grid; gap: 8px; }
.card-marks__seal { position: relative; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; cursor: help;
  box-shadow: 0 3px 8px rgba(0, 0, 0, .7), inset 0 1px 0 rgba(255, 230, 180, .25); }
.card-marks__seal::before { content: ""; position: absolute; inset: 3px; border-radius: 50%; border: 1px solid rgba(255, 220, 160, .28); }
.card-marks__seal--stall { background: radial-gradient(circle at 35% 30%, #a8743c, #5a3618 70%, #2e1a0c); }
.card-marks__seal--stall svg { width: 26px; height: 26px; }
.card-marks__metal { fill: none; stroke: #f2d29a; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.card-marks__pans { fill: rgba(242, 210, 154, .25); }
.card-marks__seal--stall b { position: absolute; right: -6px; bottom: -4px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px;
  background: #1a120c; border: 1px solid #c9a26a; color: #f2d29a; font: 700 11px/16px "Cinzel", serif; text-align: center; }
.card-marks__seal--ward { background: radial-gradient(circle at 35% 30%, #2c4a6e, #121c2c 70%, #080c14);
  box-shadow: 0 3px 8px rgba(0, 0, 0, .7), 0 0 14px rgba(90, 168, 255, .35); }

/* Phones: smaller seals, kept inside the column */
@media (max-width: 640px) {
  .card-marks { top: 14px; left: -8px; gap: 6px; }
  .card-marks__seal { width: 30px; height: 30px; }
  .card-marks__seal--stall svg { width: 20px; height: 20px; }
  .card-marks__seal--ward :deep(svg) { width: 20px; height: 20px; }
}
</style>
