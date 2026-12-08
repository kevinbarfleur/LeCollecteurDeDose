<script setup lang="ts">
// The effect of a pool line or of a recipe: what it does, how much, and its few parameters.
import type { EffectKind, EffectParams, ExplorerRune } from '~/types/seasonAdmin'
import { cardEffects, effectKinds } from '~/utils/ascendancyEffects'

type EffectDraft = { effect: EffectKind, amount: number, params: EffectParams }
const row = defineModel<EffectDraft>({ required: true })
const props = defineProps<{ runes: ExplorerRune[], pools: { id: string, label: string }[], disabled?: boolean, label: string }>()

const { t } = useI18n()
const help = computed(() => {
  const key = effectKinds.find(kind => kind.value === row.value.effect)?.helpKey
  return key ? t(key) : ''
})
const fixedAmount = computed(() => row.value.effect === 'nothing' || cardEffects.includes(row.value.effect) || row.value.effect === 'pool')

function setEffect(event: Event) {
  const effect = (event.target as HTMLSelectElement).value as EffectKind
  row.value.effect = effect
  row.value.params = effect === 'rune' ? { rune: props.runes.find(rune => rune.enabled)?.id }
    : effect === 'pool' ? { pool: props.pools[0]?.id } : {}
  if (effect === 'nothing' || effect === 'pool' || cardEffects.includes(effect)) row.value.amount = 1
}
function setTier(event: Event) {
  const tier = (event.target as HTMLSelectElement).value
  const { tier: _, ...rest } = row.value.params
  row.value.params = tier ? { ...rest, tier: tier as EffectParams['tier'] } : rest
}
function setFoil(event: Event) {
  const { foil: _, ...rest } = row.value.params
  row.value.params = (event.target as HTMLInputElement).checked ? { ...rest, foil: true } : rest
}
</script>

<template>
  <div class="effect-fields" :title="help">
    <select class="admin-groove" :value="row.effect" :disabled="disabled" :aria-label="t('ascendancy.editor.effect.effect', { label })" @change="setEffect">
      <option v-for="kind in effectKinds" :key="kind.value" :value="kind.value">{{ t(kind.labelKey) }}</option>
    </select>
    <input v-if="!fixedAmount" v-model.number="row.amount" class="admin-groove effect-fields__amount" type="number" min="1"
      :max="row.effect === 'booster' || row.effect === 'card' ? 10 : 1000" step="1" :disabled="disabled" :aria-label="t('ascendancy.editor.effect.amount', { label })">
    <template v-if="row.effect === 'card'">
      <select class="admin-groove" :value="row.params.tier ?? ''" :disabled="disabled" :aria-label="t('ascendancy.editor.effect.tier', { label })" @change="setTier">
        <option value="">{{ t('ascendancy.editor.effect.anyTier') }}</option>
        <option v-for="tier in ['T0', 'T1', 'T2', 'T3']" :key="tier" :value="tier">{{ tier }}</option>
      </select>
      <label class="effect-fields__check"><input type="checkbox" :checked="row.params.foil === true" :disabled="disabled" @change="setFoil"> {{ t('ascendancy.editor.effect.foil') }}</label>
    </template>
    <select v-else-if="row.effect === 'rune'" v-model="row.params.rune" class="admin-groove" :disabled="disabled" :aria-label="t('ascendancy.editor.effect.rune', { label })">
      <option v-for="rune in runes.filter(entry => entry.enabled)" :key="rune.id" :value="rune.id">{{ rune.name }}</option>
    </select>
    <select v-else-if="row.effect === 'pool'" v-model="row.params.pool" class="admin-groove" :disabled="disabled" :aria-label="t('ascendancy.editor.effect.pool', { label })">
      <option v-for="pool in pools" :key="pool.id" :value="pool.id">{{ pool.label }}</option>
    </select>
  </div>
</template>

<style scoped>
.effect-fields { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; min-width: 0; }
.effect-fields select { flex: 1 1 9rem; width: auto; min-width: 0; min-height: 32px; }
.effect-fields__amount { flex: 0 0 5.5rem; width: 5.5rem; min-height: 32px; text-align: right; font: 500 .9rem/1 ui-monospace, monospace; }
.effect-fields__check { display: inline-flex; gap: 4px; align-items: center; color: #b9ad9c; font-size: .82rem; }
</style>
