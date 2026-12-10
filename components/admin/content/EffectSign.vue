<script setup lang="ts">
// The sign of an effect in the admin's tables: the Altar's sigils for what happens to a card, the
// admin's emblems for orbs, boosters and cards, the Explorer's runes for runes and wards.
import type { EffectKind } from '~/types/seasonAdmin'
import AdminEmblem from '~/components/admin/AdminEmblem.vue'
import RuneGlyph from '~/components/ascendancy/RuneGlyph.vue'

const props = withDefaults(defineProps<{ effect: EffectKind, rune?: number, size?: number }>(), { rune: 0, size: 34 })
const sigil = computed(() => ({
  nothing: 'nothing', foil_card: 'foil', duplicate: 'duplicate', destroy_duplicate: 'destroyed',
  destroy_card: 'destroyed', dull_card: 'lose_foil',
} as Partial<Record<EffectKind, string>>)[props.effect])
const emblem = computed(() => ({ orbs: 'vaal', lose_orbs: 'vaal', booster: 'boosters', card: 'cards', pool: 'events' } as const)[props.effect as 'orbs'])
</script>

<template>
  <span class="effect-sign" :class="{ 'effect-sign--loss': effect === 'lose_orbs' }" aria-hidden="true">
    <OutcomeSigil v-if="sigil" :outcome="sigil" :size="size" />
    <RuneGlyph v-else-if="effect === 'rune' || effect === 'ward'" :index="rune" :size="size" />
    <AdminEmblem v-else-if="emblem" :id="emblem" :size="size" />
  </span>
</template>

<style scoped>
.effect-sign { display: inline-grid; place-items: center; flex: none; }
/* Orbs lost: the orb turned to ash. */
.effect-sign--loss { filter: grayscale(.9) brightness(.65); }
</style>
