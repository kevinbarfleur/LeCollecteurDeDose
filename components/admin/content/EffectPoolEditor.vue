<script setup lang="ts">
// One weighted table: the Gambler's machine, the rune pack, an event. Lines are added, removed,
// reordered and weighted freely; a staked table shows its average gain against the stake.
import type { EffectPool, EffectPoolEntry, ExplorerRune } from '~/types/seasonAdmin'
import { countedEffects, describeEffect, effectValue, slugId, sortedParams } from '~/utils/ascendancyEffects'
import EffectFields from '~/components/admin/content/EffectFields.vue'
import EffectSign from '~/components/admin/content/EffectSign.vue'
import AdminNumber from '~/components/admin/AdminNumber.vue'
import AdminStud from '~/components/admin/AdminStud.vue'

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
// The colour of a line in the band of chances: what it gives, what it takes, or nothing.
const losses = ['lose_orbs', 'destroy_duplicate', 'destroy_card', 'dull_card']
const tone = (row: Row) => row.effect === 'nothing' ? '#8a7f70' : losses.includes(row.effect) ? '#a8452f' : row.effect === 'orbs' ? '#c98a3a' : '#4f9a8a'
const runeIndex = (row: Row) => Math.max(0, props.runes.findIndex(rune => rune.id === row.params.rune))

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
  <RunicBox padding="md" :wear="false" class="admin-panel pool-editor" role="region" :aria-label="pool.label">
    <header class="pool-editor__head">
      <div>
        <h2>{{ pool.label }}</h2>
        <p v-if="pool.help" class="pool-editor__help">{{ pool.help }}</p>
      </div>
      <!-- What the machine gives back on average, against what it costs. -->
      <div v-if="staked" class="pool-editor__expectation" :class="{ 'is-wrong': expectation >= pool.stake! }">
        <span class="pool-editor__caption">{{ t('ascendancy.editor.pool.average') }}</span>
        <strong>{{ format(expectation) }} <small>/ {{ format(pool.stake!) }}</small></strong>
        <span class="pool-editor__meter"><span :style="{ width: Math.min(100, expectation / pool.stake! * 100) + '%' }" /></span>
        <em>{{ t('ascendancy.editor.pool.recovered', { percent: format(expectation / pool.stake! * 100, 0) }) }}</em>
      </div>
    </header>

    <!-- The chances of the table, as one band. -->
    <div v-if="total > 0" class="pool-band" aria-hidden="true">
      <span v-for="row in rows.filter(entry => entry.weight > 0)" :key="row.key" :style="{ flexGrow: row.weight, '--tone': tone(row) }"
        :title="`${row.label} · ${format(chance(row), 1)} %`" />
    </div>

    <ol class="pool-lots">
      <li v-for="(row, index) in rows" :key="row.key" class="pool-lot">
        <EffectSign :effect="row.effect" :rune="runeIndex(row)" :size="40" class="pool-lot__sign" />
        <div class="pool-lot__text">
          <RunicInput :clearable="false" v-model="row.label" size="sm" :placeholder="t('ascendancy.editor.pool.labelPlaceholder')"
            :input-attrs="{ maxlength: 80, disabled: saving, 'aria-label': t('ascendancy.editor.pool.labelAria', { line: index + 1 }) }" />
          <RunicInput :clearable="false" v-model="row.line" size="sm" class="pool-lot__line" :placeholder="t('ascendancy.editor.linePlaceholder')"
            :input-attrs="{ maxlength: 260, disabled: saving, 'aria-label': t('ascendancy.editor.pool.lineAria', { line: index + 1 }) }" />
        </div>
        <div class="pool-lot__effect">
          <EffectFields v-model="rows[index]!" :runes="runes" :pools="otherPools" :disabled="saving" :label="t('ascendancy.editor.pool.row', { line: index + 1 })" />
          <p class="pool-lot__summary">{{ describeEffect(t, row.effect, row.amount, row.params, names) }}</p>
        </div>
        <div class="pool-lot__odds">
          <span class="pool-editor__caption">{{ t('ascendancy.editor.pool.columns.weight') }}</span>
          <AdminNumber v-model="row.weight" size="sm" :min="0" :disabled="saving"
            :input-attrs="{ 'aria-label': t('ascendancy.editor.pool.weightAria', { line: index + 1 }) }" />
          <span class="pool-lot__chance"><b>{{ format(chance(row), 1) }} %</b></span>
        </div>
        <div v-if="staked" class="pool-lot__value">
          <span class="pool-editor__caption" :title="t('ascendancy.editor.pool.valueTitle')">{{ t('ascendancy.editor.pool.columns.value') }}</span>
          <span v-if="row.effect === 'nothing' || row.effect === 'orbs' || row.effect === 'lose_orbs'" class="pool-lot__counted"
            :title="t('ascendancy.editor.pool.counted')">{{ format(effectValue(row.effect, row.amount, 0)) }}</span>
          <AdminNumber v-else v-model="row.valueOrbs" size="sm" :step="0.5" :min="-1000" :max="1000" :disabled="saving"
            :input-attrs="{ 'aria-label': t('ascendancy.editor.pool.valueAria', { line: index + 1 }) }" />
        </div>
        <div class="pool-lot__actions">
          <AdminStud icon="up" :label="t('ascendancy.editor.pool.up')" :disabled="saving || index === 0" @click="move(index, -1)" />
          <AdminStud icon="down" :label="t('ascendancy.editor.pool.down')" :disabled="saving || index === rows.length - 1" @click="move(index, 1)" />
          <AdminStud icon="remove" :label="t('ascendancy.editor.pool.remove')" :disabled="saving" @click="rows.splice(index, 1)" />
        </div>
      </li>
    </ol>

    <div class="pool-editor__foot">
      <RunicButton size="sm" variant="secondary" :disabled="saving || rows.length >= 60" @click="add">{{ t('ascendancy.editor.pool.add') }}</RunicButton>
      <div class="pool-editor__status">
        <p v-for="problem in problems" :key="problem" class="pool-editor__error" role="alert">{{ problem }}</p>
        <p v-if="failure" class="pool-editor__error" role="alert">{{ failure }}</p>
        <p v-else-if="feedback && !pending" class="pool-editor__ok" role="status">{{ feedback }}</p>
      </div>
      <RunicButton size="sm" variant="secondary" :disabled="saving || !pending" @click="reset">{{ t('ascendancy.editor.cancel') }}</RunicButton>
      <RunicButton :disabled="saving || !pending || problems.length > 0" @click="save">
        {{ saving ? t('ascendancy.editor.saving') : t('ascendancy.editor.pool.save') }}
      </RunicButton>
    </div>
  </RunicBox>
</template>

<style scoped>
.pool-editor { display: grid; gap: 14px; }
.pool-editor__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px 28px; align-items: flex-start; }
.pool-editor__help { margin-top: 4px; color: var(--text-dim); font: italic 1rem/1.38 "Crimson Text", Georgia, serif; }
.pool-editor__caption { color: #b48a5c; font: 700 .56rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .2em; text-transform: uppercase; }

.pool-editor__expectation {
  display: grid; gap: 5px; min-width: 220px; padding: 10px 14px;
  border: 1px solid #4f6a43; border-radius: 5px; background: #121a0e99; text-align: right;
}
.pool-editor__expectation strong { color: #d7e8c3; font: 700 1.5rem/1 "Cinzel", Georgia, serif; }
.pool-editor__expectation strong small { color: var(--text-dim); font-size: .8rem; }
.pool-editor__expectation em { color: var(--text-dim); font: italic .95rem/1.2 "Crimson Text", Georgia, serif; }
.pool-editor__meter { display: block; height: 5px; border-radius: 3px; background: #0b0908; box-shadow: inset 0 0 0 1px #3a2e23; overflow: hidden; }
.pool-editor__meter span { display: block; height: 100%; background: linear-gradient(90deg, #6f9a4f, #b8d07a); }
.pool-editor__expectation.is-wrong { border-color: #8a4433; background: #2a120d99; }
.pool-editor__expectation.is-wrong strong { color: #f0b3a2; }
.pool-editor__expectation.is-wrong .pool-editor__meter span { background: linear-gradient(90deg, #a8452f, #e08a6c); }

.pool-band {
  display: flex; gap: 2px; height: 14px; padding: 3px;
  border: 1px solid var(--mat-groove-border); border-radius: 4px; background: var(--mat-groove); box-shadow: var(--mat-groove-shadow);
}
.pool-band span { min-width: 2px; border-radius: 1px; background: linear-gradient(180deg, color-mix(in srgb, var(--tone) 85%, #fff 8%), color-mix(in srgb, var(--tone) 60%, #000)); transition: flex-grow .3s ease; }

.pool-lots { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.pool-lot {
  display: grid; align-items: start; gap: 12px 16px;
  grid-template-columns: 44px minmax(170px, 1fr) minmax(300px, 1.6fr) 132px auto 100px;
  padding: 12px 14px; border: 1px solid rgba(144, 111, 73, .24); border-radius: 5px;
  background: linear-gradient(180deg, #0f0c0a99, #0b090866);
}
.pool-lot__sign { padding-top: 2px; }
.pool-lot__text, .pool-lot__effect, .pool-lot__odds, .pool-lot__value { display: grid; gap: 6px; min-width: 0; }
.pool-lot__line :deep(.runic-input__field) { font-style: italic; color: var(--text-dim); }
.pool-lot__summary { color: var(--text-dim); font: italic .95rem/1.3 "Crimson Text", Georgia, serif; }
.pool-lot__chance { justify-self: end; }
.pool-lot__chance b { color: var(--text-strong); font: 700 .95rem/1 "Cinzel", Georgia, serif; }
.pool-lot__value { width: 120px; }
.pool-lot__counted { padding-top: 9px; text-align: right; color: var(--text-dim); font: 700 .95rem/1 "Cinzel", Georgia, serif; }
.pool-lot__actions { display: flex; gap: 4px; justify-content: end; padding-top: 18px; }

.pool-editor__foot { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; gap: 10px; align-items: center; }
.pool-editor__status p { font: italic .98rem/1.35 "Crimson Text", Georgia, serif; }
.pool-editor__error { color: #f0a58f; }
.pool-editor__ok { color: #c9dcb4; }

@media (max-width: 1200px) {
  .pool-lot { grid-template-columns: 44px minmax(0, 1fr) minmax(0, 1fr); }
  .pool-lot__odds, .pool-lot__value { grid-column: auto; }
  .pool-lot__actions { grid-column: 1 / -1; padding-top: 0; }
}
@media (max-width: 760px) {
  .pool-lot { grid-template-columns: 40px minmax(0, 1fr); }
  .pool-lot__effect, .pool-lot__odds, .pool-lot__value { grid-column: 2; }
  .pool-editor__foot { grid-template-columns: 1fr 1fr; }
  .pool-editor__status { grid-column: 1 / -1; grid-row: 1; }
}
</style>
