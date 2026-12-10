<script setup lang="ts">
// One number of the game in the Équilibrage: what it is, what it does to the players, its value in a
// carved field and its default, restored in one click. A slot before the title takes its sign (an
// outcome sigil, an emblem).
import type { GameSetting } from '~/types/seasonAdmin'
import AdminNumber from '~/components/admin/AdminNumber.vue'

const props = defineProps<{
  setting: GameSetting
  modelValue: number | null
  label: string
  help?: string
  unit?: string
  disabled?: boolean
  invalid?: boolean
  /** A card standing in a grid (the outcomes of a roll) rather than a row. */
  card?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: number | null] }>()
const { t } = useI18n()

const format = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
const changed = computed(() => props.modelValue !== props.setting.value)
const atDefault = computed(() => props.modelValue === props.setting.defaultValue)
const step = computed(() => props.setting.unit === 'percent' || props.setting.maximum <= 20 ? 1 : props.setting.maximum >= 500 ? 5 : 1)
const fieldId = useId()
</script>

<template>
  <div class="balance-setting" :class="{ 'is-changed': changed, 'is-invalid': invalid, 'balance-setting--card': card }">
    <div class="balance-setting__text">
      <div class="balance-setting__title">
        <slot name="sign" />
        <label :for="fieldId">{{ label }}</label>
      </div>
      <p v-if="help">{{ help }}</p>
    </div>
    <div class="balance-setting__value">
      <AdminNumber :model-value="modelValue" :min="setting.minimum" :max="setting.maximum" :step="step" :unit="unit"
        :reference="setting.value" :disabled="disabled" :input-attrs="{ id: fieldId }"
        @update:model-value="emit('update:modelValue', $event)" />
      <button v-if="!atDefault" type="button" class="balance-setting__default" :disabled="disabled"
        @click="emit('update:modelValue', setting.defaultValue)">
        {{ t('adminBalance.restore', { value: format(setting.defaultValue), unit: unit ?? '' }) }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.balance-setting {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 168px;
  align-items: start;
  gap: 8px 22px;
  padding: 14px 0;
}
.balance-setting + .balance-setting { border-top: 1px solid rgba(144, 111, 73, .22); }
.balance-setting.is-changed::before {
  content: "";
  position: absolute;
  left: -14px;
  top: 16px;
  width: 5px;
  height: 5px;
  background: #e1a35c;
  box-shadow: 0 0 8px #e1a35c;
  transform: rotate(45deg);
}
.balance-setting__title { display: flex; align-items: center; gap: 10px; }
.balance-setting__title label {
  color: var(--text-strong);
  font: 700 .9rem/1.3 "Cinzel", Georgia, serif;
  letter-spacing: .03em;
  cursor: pointer;
}
.balance-setting__text p { margin-top: 4px; color: var(--text-dim); font: italic 1rem/1.38 "Crimson Text", Georgia, serif; }
.balance-setting__value { display: grid; gap: 5px; }
.balance-setting__default {
  justify-self: end;
  padding: 0;
  color: #d9a86a;
  background: none;
  border: 0;
  font: italic .92rem/1.2 "Crimson Text", Georgia, serif;
  cursor: pointer;
}
.balance-setting__default:hover:not(:disabled) { color: #ffd9a6; text-decoration: underline; text-underline-offset: 3px; }
.balance-setting.is-invalid :deep(.admin-number) { border-color: #c46a4c; }

/* A card: the sign above, the field across the bottom. */
.balance-setting--card {
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 10px;
  padding: 14px 14px 12px;
  border: 1px solid rgba(144, 111, 73, .26);
  border-radius: 5px;
  background: linear-gradient(180deg, #0f0c0a99, #0b090866);
}
.balance-setting--card + .balance-setting--card { border-top: 1px solid rgba(144, 111, 73, .26); }
.balance-setting--card.is-changed { border-color: rgba(225, 163, 92, .6); }
.balance-setting--card.is-changed::before { left: auto; right: 10px; top: 10px; }
.balance-setting--card .balance-setting__title { flex-direction: column; align-items: flex-start; gap: 8px; }
.balance-setting--card .balance-setting__value { align-self: end; }
.balance-setting--card .balance-setting__default { justify-self: start; }

@media (max-width: 620px) {
  .balance-setting { grid-template-columns: minmax(0, 1fr); }
  .balance-setting__default { justify-self: start; }
}
</style>
