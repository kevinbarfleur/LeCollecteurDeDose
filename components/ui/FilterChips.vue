<script setup lang="ts">
/**
 * Filtres actifs sous forme de puces : on voit ce qui filtre la liste
 * et on retire chaque filtre d'un clic.
 */
interface Chip {
  key: string;
  label: string;
}

defineProps<{
  chips: Chip[];
}>();

const emit = defineEmits<{
  remove: [key: string];
  clear: [];
}>();

const { t } = useI18n();
</script>

<template>
  <div v-if="chips.length > 0" class="filter-chips" role="group" :aria-label="t('filters.active')">
    <span class="filter-chips__label">{{ t('filters.active') }}</span>
    <button
      v-for="chip in chips"
      :key="chip.key"
      type="button"
      class="filter-chips__chip"
      :aria-label="t('filters.remove', { label: chip.label })"
      @click="emit('remove', chip.key)"
    >
      <span>{{ chip.label }}</span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
        <path stroke-linecap="round" d="M7 7l10 10M17 7L7 17" />
      </svg>
    </button>
    <button v-if="chips.length > 1" type="button" class="filter-chips__clear" @click="emit('clear')">
      {{ t('common.clearAll') }}
    </button>
  </div>
</template>

<style scoped>
.filter-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.filter-chips__label {
  margin-right: 0.25rem;
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-mute);
}

.filter-chips__chip {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 30px;
  padding: 0 0.6rem 0 0.75rem;
  background: rgba(175, 96, 37, 0.1);
  border: 1px solid rgba(175, 110, 55, 0.45);
  border-radius: 999px;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.9375rem;
  color: var(--text-strong);
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
}

.filter-chips__chip svg {
  width: 12px;
  height: 12px;
  color: var(--bronze-light);
}

.filter-chips__chip:hover {
  background: rgba(175, 96, 37, 0.2);
  border-color: var(--bronze-light);
}

.filter-chips__chip:focus-visible,
.filter-chips__clear:focus-visible {
  outline: 2px solid var(--bronze-glow);
  outline-offset: 2px;
}

.filter-chips__clear {
  padding: 0.25rem 0.5rem;
  background: none;
  border: 0;
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--bronze-light);
  cursor: pointer;
}

.filter-chips__clear:hover {
  color: var(--bronze-glow);
}
</style>
