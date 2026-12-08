<script setup lang="ts">
// One weighted table: the Gambler's machine, the rune pack, an event. Lines are added, removed,
// reordered and weighted freely; a staked table shows its average gain against the stake.
import type { EffectPool, EffectPoolEntry, ExplorerRune } from '~/types/seasonAdmin'
import { countedEffects, describeEffect, effectValue, slugId, sortedParams } from '~/utils/ascendancyEffects'
import EffectFields from '~/components/admin/content/EffectFields.vue'

const props = defineProps<{ pool: EffectPool, pools: EffectPool[], runes: ExplorerRune[], endpoint: string }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
type Row = EffectPoolEntry & { key: number }
let next = 0
const rows = ref<Row[]>([])
const saving = ref(false)
const failure = ref('')
const feedback = ref('')
const retry = shallowRef<{ id: string, fingerprint: string }>()

const copy = () => props.pool.entries.map(entry => ({ ...entry, params: { ...entry.params }, key: next++ }))
watch(() => props.pool, () => { rows.value = copy() }, { immediate: true })

const otherPools = computed(() => props.pools.filter(pool => pool.id !== props.pool.id).map(({ id, label }) => ({ id, label })))
const names = computed(() => ({
  runes: Object.fromEntries(props.runes.map(rune => [rune.id, rune.name])),
  pools: Object.fromEntries(props.pools.map(pool => [pool.id, pool.label])),
}))
const total = computed(() => rows.value.reduce((sum, row) => sum + (row.weight > 0 ? row.weight : 0), 0))
const chance = (row: Row) => total.value > 0 && row.weight > 0 ? row.weight / total.value * 100 : 0
const expectation = computed(() => total.value > 0
  ? rows.value.reduce((sum, row) => sum + (row.weight > 0 ? row.weight * effectValue(row.effect, row.amount, row.valueOrbs) : 0), 0) / total.value
  : 0)
const staked = computed(() => props.pool.stake !== null)
const format = (value: number, digits = 2) => value.toLocaleString('fr-FR', { maximumFractionDigits: digits })

// One shape, keys in a fixed order: the database returns them in its own order.
const shape = (entry: Omit<EffectPoolEntry, 'id'> & { id: string }) => ({
  id: entry.id, label: entry.label.trim(), line: entry.line.trim(), weight: entry.weight, effect: entry.effect,
  amount: entry.amount, params: sortedParams(entry.params), valueOrbs: countedEffects.includes(entry.effect) ? 0 : entry.valueOrbs,
})
const payload = () => {
  const taken = new Set(rows.value.filter(row => row.id).map(row => row.id))
  return rows.value.map(row => shape({ ...row, id: row.id || slugId(row.label, taken) }))
}
const pending = computed(() => JSON.stringify(payload()) !== JSON.stringify(props.pool.entries.map(shape)))
const problems = computed(() => {
  const list: string[] = []
  rows.value.forEach((row, index) => {
    if (!row.label.trim()) list.push(t('ascendancy.editor.pool.problems.label', { line: index + 1 }))
    if (!(row.weight >= 0)) list.push(t('ascendancy.editor.pool.problems.weight', { line: index + 1 }))
    if (!(Number.isInteger(row.amount) && row.amount >= 1)) list.push(t('ascendancy.editor.pool.problems.amount', { line: index + 1 }))
  })
  if (!rows.value.length) list.push(t('ascendancy.editor.pool.problems.empty'))
  else if (total.value <= 0) list.push(t('ascendancy.editor.pool.problems.noWeight'))
  if (staked.value && expectation.value >= props.pool.stake!) {
    list.push(t('ascendancy.editor.pool.problems.stake', { gain: format(expectation.value), stake: format(props.pool.stake!) }))
  }
  return list
})

function add() {
  rows.value.push({ key: next++, id: '', label: '', line: '', weight: 1, effect: 'nothing', amount: 1, params: {}, valueOrbs: 0 })
}
function move(index: number, step: number) {
  const target = index + step
  if (target < 0 || target >= rows.value.length) return
  const list = [...rows.value]
  ;[list[index], list[target]] = [list[target]!, list[index]!]
  rows.value = list
}
function reset() {
  rows.value = copy()
  failure.value = feedback.value = ''
}

async function save() {
  if (!pending.value || problems.value.length || saving.value) return
  const entries = payload()
  const fingerprint = JSON.stringify(entries)
  const requestId = retry.value?.fingerprint === fingerprint ? retry.value.id : crypto.randomUUID()
  retry.value = { id: requestId, fingerprint }
  saving.value = true
  failure.value = feedback.value = ''
  try {
    await $fetch(props.endpoint, { method: 'POST', body: { action: 'effect_pool', requestId, data: { pool: props.pool.id, entries } } })
    retry.value = undefined
    feedback.value = t('ascendancy.editor.pool.saved')
    emit('saved')
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    if (status && status < 500) retry.value = undefined
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage
      ?? t('ascendancy.editor.saveFailed')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <RunicBox padding="sm" :wear="false" class="admin-panel pool-editor" role="region" :aria-label="pool.label">
    <header class="pool-editor__head">
      <div>
        <h2>{{ pool.label }}</h2>
        <p v-if="pool.help" class="admin-muted">{{ pool.help }}</p>
      </div>
      <p v-if="staked" class="pool-editor__expectation" :class="{ 'pool-editor__expectation--error': expectation >= pool.stake! }">
        <i18n-t scope="global" keypath="ascendancy.editor.pool.expectation">
          <template #gain><strong>{{ format(expectation) }}</strong></template>
          <template #stake>{{ format(pool.stake!) }}</template>
        </i18n-t>
        <small>{{ t('ascendancy.editor.pool.recovered', { percent: format(expectation / pool.stake! * 100, 0) }) }}</small>
      </p>
    </header>

    <div class="pool-table" role="table" :aria-label="pool.label">
      <div class="pool-row pool-row--head" role="row">
        <span role="columnheader">{{ t('ascendancy.editor.pool.columns.text') }}</span><span role="columnheader">{{ t('ascendancy.editor.pool.columns.effect') }}</span>
        <span role="columnheader">{{ t('ascendancy.editor.pool.columns.weight') }}</span><span role="columnheader">{{ t('ascendancy.editor.pool.columns.chance') }}</span>
        <span role="columnheader">{{ staked ? t('ascendancy.editor.pool.columns.value') : '' }}</span><span role="columnheader" />
      </div>
      <div v-for="(row, index) in rows" :key="row.key" class="pool-row" role="row">
        <div role="cell" class="pool-row__text">
          <input v-model="row.label" class="admin-groove" maxlength="80" :placeholder="t('ascendancy.editor.pool.labelPlaceholder')"
            :disabled="saving" :aria-label="t('ascendancy.editor.pool.labelAria', { line: index + 1 })">
          <input v-model="row.line" class="admin-groove pool-row__line" maxlength="260" :placeholder="t('ascendancy.editor.linePlaceholder')"
            :disabled="saving" :aria-label="t('ascendancy.editor.pool.lineAria', { line: index + 1 })">
        </div>
        <div role="cell">
          <EffectFields v-model="rows[index]!" :runes="runes" :pools="otherPools" :disabled="saving" :label="t('ascendancy.editor.pool.row', { line: index + 1 })" />
          <p class="admin-muted pool-row__summary">{{ describeEffect(t, row.effect, row.amount, row.params, names) }}</p>
        </div>
        <label role="cell" class="pool-row__number">
          <input v-model.number="row.weight" class="admin-groove" type="number" min="0" step="any" :disabled="saving"
            :aria-label="t('ascendancy.editor.pool.weightAria', { line: index + 1 })">
        </label>
        <div role="cell" class="pool-row__chance">
          <span class="pool-row__bar"><span :style="{ width: Math.min(100, chance(row)) + '%' }" /></span>
          {{ format(chance(row), 1) }} %
        </div>
        <div role="cell" class="pool-row__number">
          <template v-if="staked">
            <span v-if="row.effect === 'nothing' || row.effect === 'orbs' || row.effect === 'lose_orbs'" class="admin-muted"
              :title="t('ascendancy.editor.pool.counted')">{{ format(effectValue(row.effect, row.amount, 0)) }}</span>
            <input v-else v-model.number="row.valueOrbs" class="admin-groove" type="number" step="0.5" min="-1000" max="1000"
              :disabled="saving" :aria-label="t('ascendancy.editor.pool.valueAria', { line: index + 1 })" :title="t('ascendancy.editor.pool.valueTitle')">
          </template>
        </div>
        <div role="cell" class="pool-row__actions">
          <button type="button" :disabled="saving || index === 0" :aria-label="t('ascendancy.editor.pool.up')" @click="move(index, -1)">↑</button>
          <button type="button" :disabled="saving || index === rows.length - 1" :aria-label="t('ascendancy.editor.pool.down')" @click="move(index, 1)">↓</button>
          <button type="button" :disabled="saving" :aria-label="t('ascendancy.editor.pool.remove')" @click="rows.splice(index, 1)">✕</button>
        </div>
      </div>
    </div>

    <div class="pool-editor__foot">
      <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving || rows.length >= 60" @click="add">{{ t('ascendancy.editor.pool.add') }}</RunicButton>
      <div class="pool-editor__status">
        <p v-for="problem in problems" :key="problem" class="pool-editor__error" role="alert">{{ problem }}</p>
        <p v-if="failure" class="pool-editor__error" role="alert">{{ failure }}</p>
        <p v-else-if="feedback && !pending" role="status">{{ feedback }}</p>
      </div>
      <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving || !pending" @click="reset">{{ t('ascendancy.editor.cancel') }}</RunicButton>
      <RunicButton size="sm" rune-left="" rune-right="" :disabled="saving || !pending || problems.length > 0" @click="save">
        {{ saving ? t('ascendancy.editor.saving') : t('ascendancy.editor.pool.save') }}
      </RunicButton>
    </div>
  </RunicBox>
</template>

<style scoped>
.pool-editor { display: grid; gap: 12px; }
.pool-editor__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 24px; align-items: end; }
.pool-editor__head p { font-size: .82rem; }
.pool-editor__expectation { color: #a9b98d; text-align: right; }
.pool-editor__expectation strong { font: 600 1.05rem/1 ui-monospace, monospace; }
.pool-editor__expectation small { display: block; color: #8f8576; }
.pool-editor__expectation--error { color: #e08a6c; }

.pool-table { display: grid; }
.pool-row {
  display: grid; align-items: start; gap: 12px; padding: 8px 0; border-bottom: 1px solid #2a221b;
  grid-template-columns: minmax(180px, 1.3fr) minmax(220px, 1.4fr) 84px 110px 84px 92px;
}
.pool-row--head {
  padding: 0 0 8px; border-bottom: 1px solid #4a3828; color: #af926b;
  font: 500 .64rem/1.2 ui-monospace, monospace; letter-spacing: .1em; text-transform: uppercase;
}
.pool-row__text { display: grid; gap: 4px; }
.pool-row__text input { min-height: 32px; }
.pool-row__line { font-size: .8rem; color: #b9ad9c; }
.pool-row__summary { margin-top: 4px; font-size: .76rem; }
.pool-row__number input { width: 100%; min-height: 32px; text-align: right; font: 500 .9rem/1 ui-monospace, monospace; }
.pool-row__number span { display: block; padding-top: 8px; text-align: right; font: 500 .9rem/1 ui-monospace, monospace; }
.pool-row__chance { display: grid; gap: 4px; padding-top: 4px; text-align: right; font: 500 .85rem/1 ui-monospace, monospace; color: #d9c7ae; }
.pool-row__bar { display: block; height: 6px; border-radius: 3px; background: #231d17; overflow: hidden; }
.pool-row__bar span { display: block; height: 100%; background: #d6a85a; }
.pool-row__actions { display: flex; gap: 4px; justify-content: end; padding-top: 2px; }
.pool-row__actions button {
  width: 28px; height: 28px; color: #c9b9a2; background: #1a1512; border: 1px solid #3a2e23; border-radius: 3px; cursor: pointer;
}
.pool-row__actions button:disabled { opacity: .35; cursor: default; }

.pool-editor__foot { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; gap: 10px; align-items: center; }
.pool-editor__status p { font-size: .82rem; }
.pool-editor__error { color: #e08a6c; }

@media (max-width: 900px) {
  .pool-row { grid-template-columns: minmax(0, 1fr) 84px; }
  .pool-row--head { display: none; }
  .pool-row__text, .pool-row > div:nth-child(2) { grid-column: 1 / -1; }
  .pool-editor__foot { grid-template-columns: 1fr 1fr; }
  .pool-editor__status { grid-column: 1 / -1; grid-row: 1; }
}
</style>
