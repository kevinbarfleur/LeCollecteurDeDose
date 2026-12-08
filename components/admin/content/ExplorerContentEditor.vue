<script setup lang="ts">
// The Kalguuran Explorer's runes and recipes, saved together. A rune that is left out or unticked
// is retired, never deleted: players keep the runes they hold. A recipe spends runes for one effect.
import type { EffectPool, ExplorerRecipe, ExplorerRune } from '~/types/seasonAdmin'
import { describeEffect, slugId, sortedParams } from '~/utils/ascendancyEffects'
import EffectFields from '~/components/admin/content/EffectFields.vue'

const props = defineProps<{ runes: ExplorerRune[], recipes: ExplorerRecipe[], pools: EffectPool[], endpoint: string }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
type RuneRow = ExplorerRune & { key: number }
type RecipeRow = Omit<ExplorerRecipe, 'runes'> & { key: number, costs: Record<number, number> }
let next = 0
const runeRows = ref<RuneRow[]>([])
const recipeRows = ref<RecipeRow[]>([])
const saving = ref(false)
const failure = ref('')
const feedback = ref('')
const retry = shallowRef<{ id: string, fingerprint: string }>()

function load() {
  runeRows.value = props.runes.map(rune => ({ ...rune, key: next++ }))
  const keyOf = new Map(runeRows.value.map(rune => [rune.id, rune.key]))
  recipeRows.value = props.recipes.map(({ runes, ...recipe }) => ({
    ...recipe, params: { ...recipe.params }, key: next++,
    costs: Object.fromEntries(Object.entries(runes).map(([id, quantity]) => [keyOf.get(id)!, quantity])),
  }))
}
watch(() => [props.runes, props.recipes], load, { immediate: true })

const activeRunes = computed(() => runeRows.value.filter(rune => rune.enabled))
const fieldRunes = computed(() => activeRunes.value.map(rune => ({ ...rune, id: rune.id || `new_${rune.key}` })))
const poolOptions = computed(() => props.pools.map(({ id, label }) => ({ id, label })))
const names = computed(() => ({
  runes: Object.fromEntries(fieldRunes.value.map(rune => [rune.id, rune.name])),
  pools: Object.fromEntries(props.pools.map(pool => [pool.id, pool.label])),
}))

function payload() {
  const runeIds = new Set(runeRows.value.filter(rune => rune.id).map(rune => rune.id))
  const idOf = new Map<number, string>()
  const runes = runeRows.value.map(rune => {
    const id = rune.id || slugId(rune.name, runeIds, 'rune')
    idOf.set(rune.key, id)
    return { id, name: rune.name.trim(), help: rune.help.trim(), enabled: rune.enabled }
  })
  const recipeIds = new Set(recipeRows.value.filter(recipe => recipe.id).map(recipe => recipe.id))
  const recipes = recipeRows.value.map(recipe => {
    // An effect that gives runes may name a new rune by its temporary id.
    const rune = recipe.params.rune?.startsWith('new_') ? idOf.get(Number(recipe.params.rune.slice(4))) : recipe.params.rune
    return {
      id: recipe.id || slugId(recipe.name, recipeIds, 'recette'), name: recipe.name.trim(), help: recipe.help.trim(),
      line: recipe.line.trim(), enabled: recipe.enabled, effect: recipe.effect, amount: recipe.amount,
      params: sortedParams(rune ? { ...recipe.params, rune } : recipe.params),
      runes: Object.fromEntries(Object.entries(recipe.costs)
        .filter(([key, quantity]) => quantity > 0 && runeRows.value.some(row => row.key === Number(key) && row.enabled))
        .map(([key, quantity]) => [idOf.get(Number(key))!, quantity] as const).sort(([a], [b]) => a.localeCompare(b))),
    }
  })
  return { runes, recipes }
}
const original = computed(() => JSON.stringify({
  runes: props.runes.map(({ id, name, help, enabled }) => ({ id, name, help, enabled })),
  recipes: props.recipes.map(({ id, name, help, line, enabled, effect, amount, params, runes }) =>
    ({ id, name, help, line, enabled, effect, amount, params: sortedParams(params),
      runes: Object.fromEntries(Object.entries(runes).sort(([a], [b]) => a.localeCompare(b))) })),
}))
const pending = computed(() => JSON.stringify(payload()) !== original.value)
const problems = computed(() => {
  const list: string[] = []
  runeRows.value.forEach((rune, index) => { if (!rune.name.trim()) list.push(t('ascendancy.editor.explorer.problems.runeName', { rune: index + 1 })) })
  if (!activeRunes.value.length) list.push(t('ascendancy.editor.explorer.problems.noRune'))
  const { recipes } = payload()
  recipes.forEach((recipe, index) => {
    if (!recipe.name) list.push(t('ascendancy.editor.explorer.problems.recipeName', { recipe: index + 1 }))
    if (!Object.keys(recipe.runes).length) list.push(t('ascendancy.editor.explorer.problems.recipeCost', { recipe: index + 1 }))
    if (!(Number.isInteger(recipe.amount) && recipe.amount >= 1)) list.push(t('ascendancy.editor.explorer.problems.recipeAmount', { recipe: index + 1 }))
  })
  return list
})

function addRune() {
  runeRows.value.push({ key: next++, id: '', name: '', help: '', enabled: true })
}
function addRecipe() {
  recipeRows.value.push({ key: next++, id: '', name: '', help: '', line: '', enabled: true, effect: 'ward', amount: 1, params: {}, costs: {} })
}
function setCost(recipe: RecipeRow, rune: RuneRow, event: Event) {
  const value = Math.max(0, Math.min(99, Math.trunc(Number((event.target as HTMLInputElement).value) || 0)))
  recipe.costs = { ...recipe.costs, [rune.key]: value }
}
function reset() {
  load()
  failure.value = feedback.value = ''
}

async function save() {
  if (!pending.value || problems.value.length || saving.value) return
  const data = payload()
  const fingerprint = JSON.stringify(data)
  const requestId = retry.value?.fingerprint === fingerprint ? retry.value.id : crypto.randomUUID()
  retry.value = { id: requestId, fingerprint }
  saving.value = true
  failure.value = feedback.value = ''
  try {
    await $fetch(props.endpoint, { method: 'POST', body: { action: 'explorer_content', requestId, data } })
    retry.value = undefined
    feedback.value = t('ascendancy.editor.explorer.saved')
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
  <RunicBox padding="sm" :wear="false" class="admin-panel explorer-editor" role="region" :aria-label="t('ascendancy.editor.explorer.title')">
    <header>
      <h2>{{ t('ascendancy.editor.explorer.title') }}</h2>
      <p class="admin-muted">{{ t('ascendancy.editor.explorer.help') }}</p>
    </header>

    <h3 class="explorer-editor__title">{{ t('ascendancy.editor.explorer.runes') }}</h3>
    <div class="rune-list">
      <div v-for="(rune, index) in runeRows" :key="rune.key" class="rune-row" :class="{ 'rune-row--retired': !rune.enabled }">
        <label class="rune-row__check" :title="rune.enabled ? t('ascendancy.editor.explorer.active') : t('ascendancy.editor.explorer.retired')">
          <input v-model="rune.enabled" type="checkbox" :disabled="saving" :aria-label="t('ascendancy.editor.explorer.runeActive', { rune: index + 1 })">
        </label>
        <input v-model="rune.name" class="admin-groove" maxlength="60" :placeholder="t('ascendancy.editor.explorer.runeName')" :disabled="saving" :aria-label="t('ascendancy.editor.explorer.runeNameAria', { rune: index + 1 })">
        <input v-model="rune.help" class="admin-groove" maxlength="240" :placeholder="t('ascendancy.editor.explorer.runeHelp')" :disabled="saving" :aria-label="t('ascendancy.editor.explorer.runeHelpAria', { rune: index + 1 })">
        <code class="admin-muted">{{ rune.id || t('ascendancy.editor.explorer.newId') }}</code>
      </div>
    </div>
    <div><RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving || runeRows.length >= 40" @click="addRune">{{ t('ascendancy.editor.explorer.addRune') }}</RunicButton></div>

    <h3 class="explorer-editor__title">{{ t('ascendancy.editor.explorer.recipes') }}</h3>
    <div class="recipe-list">
      <article v-for="(recipe, index) in recipeRows" :key="recipe.key" class="recipe" :class="{ 'recipe--off': !recipe.enabled }">
        <div class="recipe__text">
          <input v-model="recipe.name" class="admin-groove" maxlength="60" :placeholder="t('ascendancy.editor.explorer.recipeName')" :disabled="saving" :aria-label="t('ascendancy.editor.explorer.recipeNameAria', { recipe: index + 1 })">
          <input v-model="recipe.help" class="admin-groove" maxlength="240" :placeholder="t('ascendancy.editor.explorer.recipeHelp')" :disabled="saving" :aria-label="t('ascendancy.editor.explorer.recipeHelpAria', { recipe: index + 1 })">
          <input v-model="recipe.line" class="admin-groove" maxlength="260" :placeholder="t('ascendancy.editor.linePlaceholder')" :disabled="saving" :aria-label="t('ascendancy.editor.explorer.recipeLineAria', { recipe: index + 1 })">
        </div>
        <div class="recipe__effect">
          <EffectFields v-model="recipeRows[index]!" :runes="fieldRunes" :pools="poolOptions" :disabled="saving" :label="t('ascendancy.editor.explorer.recipeRow', { recipe: index + 1 })" />
          <p class="admin-muted">{{ ['foil_card', 'duplicate', 'ward'].includes(recipe.effect)
            ? t('ascendancy.editor.explorer.onCard', { effect: describeEffect(t, recipe.effect, recipe.amount, recipe.params, names) })
            : describeEffect(t, recipe.effect, recipe.amount, recipe.params, names) }}</p>
        </div>
        <div class="recipe__costs" role="group" :aria-label="t('ascendancy.editor.explorer.costAria', { recipe: index + 1 })">
          <label v-for="rune in activeRunes" :key="rune.key">
            <span>{{ rune.name || t('ascendancy.editor.explorer.newRune') }}</span>
            <input class="admin-groove" type="number" min="0" max="99" step="1" :value="recipe.costs[rune.key] ?? 0"
              :disabled="saving" @input="setCost(recipe, rune, $event)">
          </label>
        </div>
        <div class="recipe__actions">
          <label><input v-model="recipe.enabled" type="checkbox" :disabled="saving"> {{ t('ascendancy.editor.explorer.enabled') }}</label>
          <button type="button" :disabled="saving" :aria-label="t('ascendancy.editor.explorer.removeRecipe')" @click="recipeRows.splice(index, 1)">✕</button>
        </div>
      </article>
    </div>
    <div><RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving || recipeRows.length >= 40" @click="addRecipe">{{ t('ascendancy.editor.explorer.addRecipe') }}</RunicButton></div>

    <div class="explorer-editor__foot">
      <div>
        <p v-for="problem in problems" :key="problem" class="explorer-editor__error" role="alert">{{ problem }}</p>
        <p v-if="failure" class="explorer-editor__error" role="alert">{{ failure }}</p>
        <p v-else-if="feedback && !pending" role="status">{{ feedback }}</p>
      </div>
      <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving || !pending" @click="reset">{{ t('ascendancy.editor.cancel') }}</RunicButton>
      <RunicButton size="sm" rune-left="" rune-right="" :disabled="saving || !pending || problems.length > 0" @click="save">
        {{ saving ? t('ascendancy.editor.saving') : t('ascendancy.editor.explorer.save') }}
      </RunicButton>
    </div>
  </RunicBox>
</template>

<style scoped>
.explorer-editor { display: grid; gap: 12px; }
.explorer-editor header p { font-size: .82rem; }
.explorer-editor__title {
  margin-top: 6px; color: #af926b; font: 500 .7rem/1.2 ui-monospace, monospace; letter-spacing: .1em; text-transform: uppercase;
}

.rune-list { display: grid; gap: 6px; }
.rune-row { display: grid; grid-template-columns: 28px minmax(140px, 1fr) minmax(160px, 2fr) 110px; gap: 8px; align-items: center; }
.rune-row input.admin-groove { min-height: 32px; }
.rune-row code { font-size: .74rem; overflow: hidden; text-overflow: ellipsis; }
.rune-row--retired input.admin-groove { opacity: .5; }
.rune-row__check { display: grid; place-items: center; }

.recipe-list { display: grid; gap: 10px; }
.recipe {
  display: grid; gap: 10px 14px; padding: 10px; background: #15110e; border: 1px solid #2e261e; border-radius: 4px;
  grid-template-columns: minmax(200px, 1.2fr) minmax(220px, 1.2fr) minmax(180px, 1fr) auto;
}
.recipe--off { opacity: .6; }
.recipe__text { display: grid; gap: 4px; }
.recipe__text input { min-height: 30px; }
.recipe__effect p { margin-top: 4px; font-size: .76rem; }
.recipe__costs { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 6px; align-content: start; }
.recipe__costs label { display: grid; gap: 2px; color: #b9ad9c; font-size: .72rem; }
.recipe__costs input { min-height: 30px; text-align: right; font: 500 .88rem/1 ui-monospace, monospace; }
.recipe__actions { display: grid; gap: 8px; justify-items: end; align-content: start; color: #b9ad9c; font-size: .8rem; }
.recipe__actions button {
  width: 28px; height: 28px; color: #c9b9a2; background: #1a1512; border: 1px solid #3a2e23; border-radius: 3px; cursor: pointer;
}

.explorer-editor__foot { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: center; }
.explorer-editor__foot p { font-size: .82rem; }
.explorer-editor__error { color: #e08a6c; }

@media (max-width: 900px) {
  .rune-row { grid-template-columns: 28px minmax(0, 1fr); }
  .rune-row input:nth-of-type(2), .rune-row code { grid-column: 2; }
  .recipe { grid-template-columns: minmax(0, 1fr); }
  .recipe__actions { justify-items: start; grid-auto-flow: column; }
  .explorer-editor__foot { grid-template-columns: 1fr 1fr; }
  .explorer-editor__foot > div { grid-column: 1 / -1; }
}
</style>
