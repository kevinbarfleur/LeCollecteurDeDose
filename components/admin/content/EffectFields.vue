<script setup lang="ts">
// The effect of a pool line or of a recipe: what it does, how much, and its few parameters, in the
// site's own controls (runic list, carved number, tier selector, foil switch).
import type { EffectKind, EffectParams, ExplorerRune } from '~/types/seasonAdmin'
import { cardEffects, effectKinds } from '~/utils/ascendancyEffects'
import AdminNumber from '~/components/admin/AdminNumber.vue'

type EffectDraft = { effect: EffectKind, amount: number, params: EffectParams }
const row = defineModel<EffectDraft>({ required: true })
const props = defineProps<{ runes: ExplorerRune[], pools: { id: string, label: string }[], disabled?: boolean, label: string }>()

const { t } = useI18n()
const effectOptions = computed(() => effectKinds.map(kind => ({ value: kind.value, label: t(kind.labelKey), description: t(kind.helpKey) })))
const tierOptions = computed(() => [{ value: '', label: t('ascendancy.editor.effect.anyTier') },
  ...(['T0', 'T1', 'T2', 'T3'] as const).map(tier => ({ value: tier, label: tier, color: tier.toLowerCase() }))])
const runeOptions = computed(() => props.runes.filter(rune => rune.enabled).map(rune => ({ value: rune.id, label: rune.name })))
const poolOptions = computed(() => props.pools.map(pool => ({ value: pool.id, label: pool.label })))
const fixedAmount = computed(() => row.value.effect === 'nothing' || cardEffects.includes(row.value.effect) || row.value.effect === 'pool')

function setEffect(value: string | string[]) {
  const effect = String(value) as EffectKind
  row.value.effect = effect
  row.value.params = effect === 'rune' ? { rune: props.runes.find(rune => rune.enabled)?.id }
    : effect === 'pool' ? { pool: props.pools[0]?.id } : {}
  if (effect === 'nothing' || effect === 'pool' || cardEffects.includes(effect)) row.value.amount = 1
}
function setTier(value: string | boolean) {
  const { tier: _, ...rest } = row.value.params
  row.value.params = value ? { ...rest, tier: value as EffectParams['tier'] } : rest
}
function setFoil(value: string | boolean) {
  const { foil: _, ...rest } = row.value.params
  row.value.params = value ? { ...rest, foil: true } : rest
}
const setParam = (key: 'rune' | 'pool') => (value: string | string[]) => { row.value.params = { ...row.value.params, [key]: String(value) } }
</script>

<template>
  <div class="effect-fields">
    <div class="effect-fields__main">
      <RunicSelect :model-value="row.effect" :options="effectOptions" size="sm" :disabled="disabled"
        :aria-label="t('ascendancy.editor.effect.effect', { label })" @update:model-value="setEffect" />
      <AdminNumber v-if="!fixedAmount" v-model="row.amount" class="effect-fields__amount" size="sm" :min="1"
        :max="row.effect === 'booster' || row.effect === 'card' ? 10 : 1000" :disabled="disabled"
        :input-attrs="{ 'aria-label': t('ascendancy.editor.effect.amount', { label }) }" />
    </div>
    <div v-if="row.effect === 'card'" class="effect-fields__extra">
      <RunicRadio :model-value="row.params.tier ?? ''" :options="tierOptions" size="sm" :disabled="disabled" @update:model-value="setTier" />
      <label class="effect-fields__switch">
        <RunicRadio :model-value="row.params.foil === true" toggle :disabled="disabled" @update:model-value="setFoil" />
        {{ t('ascendancy.editor.effect.foil') }}
      </label>
    </div>
    <RunicSelect v-else-if="row.effect === 'rune'" :model-value="row.params.rune ?? ''" :options="runeOptions" size="sm"
      :disabled="disabled" :aria-label="t('ascendancy.editor.effect.rune', { label })" @update:model-value="setParam('rune')($event)" />
    <RunicSelect v-else-if="row.effect === 'pool'" :model-value="row.params.pool ?? ''" :options="poolOptions" size="sm"
      :disabled="disabled" :aria-label="t('ascendancy.editor.effect.pool', { label })" @update:model-value="setParam('pool')($event)" />
  </div>
</template>

<style scoped>
.effect-fields { display: grid; gap: 8px; min-width: 0; }
.effect-fields__main { display: flex; gap: 8px; align-items: center; min-width: 0; }
.effect-fields__main > :first-child { flex: 1 1 10rem; min-width: 0; }
.effect-fields__amount { flex: 0 0 6.6rem; }
.effect-fields__extra { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; min-width: 0; }
.effect-fields__switch {
  display: inline-flex; align-items: center; gap: .55rem; color: var(--text-body);
  font: 700 .62rem/1 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; cursor: pointer;
}
</style>
