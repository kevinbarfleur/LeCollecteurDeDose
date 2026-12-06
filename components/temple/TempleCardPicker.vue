<script setup lang="ts">
import type { Card } from '~/types/card'

export type TempleChoice = { key: string, uid: number, foil: boolean, card: Card, available: number, owned: number }

// The cards of the player that can go on the Altar: duplicates first, the last copies flagged.
const props = defineProps<{ choices: TempleChoice[], selected?: string, disabled?: boolean }>()
const emit = defineEmits<{ select: [choice: TempleChoice] }>()
const query = ref('')
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const tiers = ['T0', 'T1', 'T2', 'T3']
const shown = computed(() => props.choices
  .filter(choice => normalize(choice.card.name + ' ' + (choice.card.itemClass ?? '')).includes(normalize(query.value.trim())))
  .sort((a, b) => Number(b.owned > 1) - Number(a.owned > 1) || tiers.indexOf(a.card.tier) - tiers.indexOf(b.card.tier)
    || a.card.name.localeCompare(b.card.name, 'fr'))
  .slice(0, 60))
</script>

<template>
  <div class="temple-picker">
    <input v-model="query" class="temple-picker__search" type="search" placeholder="Fouille ton coffre…" aria-label="Chercher une carte">
    <ul v-if="shown.length" class="temple-picker__list">
      <li v-for="choice in shown" :key="choice.key">
        <button type="button" :disabled="disabled" :aria-pressed="selected === choice.key"
          :class="{ 'temple-picker__choice--selected': selected === choice.key }" @click="emit('select', choice)">
          <span class="temple-picker__name">{{ choice.card.name }}</span>
          <span class="temple-picker__meta">
            {{ choice.foil ? 'Foil' : 'Standard' }} · {{ choice.card.tier }}
            <template v-if="choice.owned > 1"> · doublon</template>
            <template v-else> · dernier exemplaire</template>
          </span>
          <span class="temple-picker__count">×{{ choice.available }}</span>
        </button>
      </li>
    </ul>
    <p v-else class="temple-picker__empty">Aucune carte disponible ne correspond.</p>
  </div>
</template>

<style scoped>
.temple-picker { display: grid; gap: 10px; }
.temple-picker__search {
  width: 100%; min-height: 38px; padding: 0 12px; color: #ede0c4; background: #0c0a08; border: 1px solid #3c3126; border-radius: 2px;
  font: italic 1rem "Crimson Text", Georgia, serif;
}
.temple-picker__list { display: grid; gap: 6px; max-height: 340px; margin: 0; padding: 0 4px 0 0; overflow-y: auto; list-style: none; }
.temple-picker__list button {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; width: 100%; padding: 6px 12px; text-align: left;
  color: #ede0c4; background: #17130f; border: 1px solid #3c3126; border-radius: 2px; cursor: pointer;
  font-family: "Crimson Text", Georgia, serif;
}
.temple-picker__list button:hover:not(:disabled) { border-color: #8a6238; }
.temple-picker__list button:disabled { cursor: default; opacity: .6; }
.temple-picker__choice--selected { background: #241a12 !important; border-color: #b07a45 !important; }
.temple-picker__name { font-weight: 600; font-size: 1rem; }
.temple-picker__meta { grid-column: 1; color: #daa158; font-style: italic; font-size: .85rem; }
.temple-picker__count { grid-row: 1 / 3; grid-column: 2; align-self: center; font-weight: 700; font-size: 1.05rem; }
.temple-picker__empty { color: #7d705f; font-style: italic; }
</style>
