<script setup lang="ts">
// The Kalguuran Explorer's runes and recipes, saved together. A rune that is left out or unticked
// is retired, never deleted: players keep the runes they hold. A recipe spends runes for one effect.
import type { EffectPool, ExplorerRecipe, ExplorerRune } from '~/types/seasonAdmin'
import { describeEffect, slugId, sortedParams } from '~/utils/ascendancyEffects'
import EffectFields from '~/components/admin/content/EffectFields.vue'
import EffectSign from '~/components/admin/content/EffectSign.vue'
import AdminNumber from '~/components/admin/AdminNumber.vue'
import AdminStud from '~/components/admin/AdminStud.vue'
import RuneGlyph from '~/components/ascendancy/RuneGlyph.vue'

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
function setCost(recipe: RecipeRow, rune: RuneRow, value: number | null) {
  recipe.costs = { ...recipe.costs, [rune.key]: Math.max(0, Math.min(99, Math.trunc(value ?? 0))) }
}
/** The glyph of a rune is its place in the list, as on the stones of the Labyrinth. */
const glyphOf = (key: number) => Math.max(0, runeRows.value.findIndex(rune => rune.key === key))
const recipeGlyph = (recipe: RecipeRow) => {
  const rune = recipe.params.rune?.startsWith('new_') ? Number(recipe.params.rune.slice(4)) : runeRows.value.find(row => row.id === recipe.params.rune)?.key
  return rune == null ? 0 : glyphOf(rune)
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
  <RunicBox padding="md" :wear="false" class="admin-panel explorer-editor" role="region" :aria-label="t('ascendancy.editor.explorer.title')">
    <header>
      <h2>{{ t('ascendancy.editor.explorer.title') }}</h2>
      <p class="explorer-editor__help">{{ t('ascendancy.editor.explorer.help') }}</p>
    </header>

    <p class="explorer-editor__caption">{{ t('ascendancy.editor.explorer.runes') }}</p>
    <ul class="rune-stones">
      <li v-for="(rune, index) in runeRows" :key="rune.key" class="rune-stone" :class="{ 'is-retired': !rune.enabled }">
        <RuneGlyph :index="index" :size="46" :dim="!rune.enabled" />
        <div class="rune-stone__text">
          <RunicInput :clearable="false" v-model="rune.name" size="sm" :placeholder="t('ascendancy.editor.explorer.runeName')"
            :input-attrs="{ maxlength: 60, disabled: saving, 'aria-label': t('ascendancy.editor.explorer.runeNameAria', { rune: index + 1 }) }" />
          <RunicInput :clearable="false" v-model="rune.help" size="sm" class="rune-stone__help" :placeholder="t('ascendancy.editor.explorer.runeHelp')"
            :input-attrs="{ maxlength: 240, disabled: saving, 'aria-label': t('ascendancy.editor.explorer.runeHelpAria', { rune: index + 1 }) }" />
        </div>
        <label class="explorer-editor__switch" :aria-label="t('ascendancy.editor.explorer.runeActive', { rune: index + 1 })">
          <RunicRadio v-model="rune.enabled" toggle :disabled="saving" />
          {{ rune.enabled ? t('ascendancy.editor.explorer.active') : t('ascendancy.editor.explorer.retired') }}
        </label>
      </li>
    </ul>
    <div><RunicButton size="sm" variant="secondary" :disabled="saving || runeRows.length >= 40" @click="addRune">{{ t('ascendancy.editor.explorer.addRune') }}</RunicButton></div>

    <p class="explorer-editor__caption">{{ t('ascendancy.editor.explorer.recipes') }}</p>
    <div class="recipe-list">
      <article v-for="(recipe, index) in recipeRows" :key="recipe.key" class="recipe" :class="{ 'is-off': !recipe.enabled }">
        <header class="recipe__head">
          <EffectSign :effect="recipe.effect" :rune="recipeGlyph(recipe)" :size="44" />
          <div class="recipe__text">
            <RunicInput :clearable="false" v-model="recipe.name" size="sm" :placeholder="t('ascendancy.editor.explorer.recipeName')"
              :input-attrs="{ maxlength: 60, disabled: saving, 'aria-label': t('ascendancy.editor.explorer.recipeNameAria', { recipe: index + 1 }) }" />
            <RunicInput :clearable="false" v-model="recipe.help" size="sm" :placeholder="t('ascendancy.editor.explorer.recipeHelp')"
              :input-attrs="{ maxlength: 240, disabled: saving, 'aria-label': t('ascendancy.editor.explorer.recipeHelpAria', { recipe: index + 1 }) }" />
            <RunicInput :clearable="false" v-model="recipe.line" size="sm" class="recipe__line" :placeholder="t('ascendancy.editor.linePlaceholder')"
              :input-attrs="{ maxlength: 260, disabled: saving, 'aria-label': t('ascendancy.editor.explorer.recipeLineAria', { recipe: index + 1 }) }" />
          </div>
          <div class="recipe__actions">
            <label class="explorer-editor__switch">
              <RunicRadio v-model="recipe.enabled" toggle :disabled="saving" />
              {{ t('ascendancy.editor.explorer.enabled') }}
            </label>
            <AdminStud icon="remove" :label="t('ascendancy.editor.explorer.removeRecipe')" :disabled="saving" @click="recipeRows.splice(index, 1)" />
          </div>
        </header>
        <div class="recipe__body">
          <div class="recipe__effect">
            <span class="explorer-editor__caption explorer-editor__caption--small">{{ t('ascendancy.editor.explorer.effect') }}</span>
            <EffectFields v-model="recipeRows[index]!" :runes="fieldRunes" :pools="poolOptions" :disabled="saving" :label="t('ascendancy.editor.explorer.recipeRow', { recipe: index + 1 })" />
            <p class="recipe__summary">{{ ['foil_card', 'duplicate', 'ward'].includes(recipe.effect)
              ? t('ascendancy.editor.explorer.onCard', { effect: describeEffect(t, recipe.effect, recipe.amount, recipe.params, names) })
              : describeEffect(t, recipe.effect, recipe.amount, recipe.params, names) }}</p>
          </div>
          <div class="recipe__costs" role="group" :aria-label="t('ascendancy.editor.explorer.costAria', { recipe: index + 1 })">
            <span class="explorer-editor__caption explorer-editor__caption--small">{{ t('ascendancy.editor.explorer.cost') }}</span>
            <div class="recipe__cost-grid">
              <label v-for="rune in activeRunes" :key="rune.key" class="recipe__cost" :class="{ 'is-used': (recipe.costs[rune.key] ?? 0) > 0 }">
                <RuneGlyph :index="glyphOf(rune.key)" :size="26" :dim="!(recipe.costs[rune.key] ?? 0)" />
                <span>{{ rune.name || t('ascendancy.editor.explorer.newRune') }}</span>
                <AdminNumber :model-value="recipe.costs[rune.key] ?? 0" size="sm" :min="0" :max="99" :disabled="saving"
                  :input-attrs="{ 'aria-label': rune.name || t('ascendancy.editor.explorer.newRune') }" @update:model-value="setCost(recipe, rune, $event)" />
              </label>
            </div>
          </div>
        </div>
      </article>
    </div>
    <div><RunicButton size="sm" variant="secondary" :disabled="saving || recipeRows.length >= 40" @click="addRecipe">{{ t('ascendancy.editor.explorer.addRecipe') }}</RunicButton></div>

    <div class="explorer-editor__foot">
      <div>
        <p v-for="problem in problems" :key="problem" class="explorer-editor__error" role="alert">{{ problem }}</p>
        <p v-if="failure" class="explorer-editor__error" role="alert">{{ failure }}</p>
        <p v-else-if="feedback && !pending" class="explorer-editor__ok" role="status">{{ feedback }}</p>
      </div>
      <RunicButton size="sm" variant="secondary" :disabled="saving || !pending" @click="reset">{{ t('ascendancy.editor.cancel') }}</RunicButton>
      <RunicButton :disabled="saving || !pending || problems.length > 0" @click="save">
        {{ saving ? t('ascendancy.editor.saving') : t('ascendancy.editor.explorer.save') }}
      </RunicButton>
    </div>
  </RunicBox>
</template>

<style scoped>
.explorer-editor { display: grid; gap: 14px; }
.explorer-editor__help { margin-top: 4px; color: var(--text-dim); font: italic 1rem/1.38 "Crimson Text", Georgia, serif; }
.explorer-editor__caption {
  display: flex; align-items: center; gap: .7em; margin-top: 6px;
  color: #b48a5c; font: 700 .6rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .24em; text-transform: uppercase;
}
.explorer-editor__caption::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, #8a643f88, transparent); }
.explorer-editor__caption--small { margin: 0; font-size: .54rem; }
.explorer-editor__caption--small::after { display: none; }
.explorer-editor__switch {
  display: inline-flex; align-items: center; gap: .55rem; color: var(--text-body); white-space: nowrap;
  font: 700 .6rem/1 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; cursor: pointer;
}

/* The runes: stones in a row, each with its glyph. */
.rune-stones { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; }
.rune-stone {
  display: grid; grid-template-columns: 46px minmax(0, 1fr); align-items: center; gap: 8px 14px;
  padding: 12px 14px; border: 1px solid rgba(110, 150, 190, .28); border-radius: 5px;
  background: radial-gradient(ellipse at 0% 50%, #1b2a3a55, transparent 60%), linear-gradient(180deg, #0f0c0a99, #0b090866);
}
.rune-stone .explorer-editor__switch { grid-column: 2; }
.rune-stone__text { display: grid; gap: 6px; min-width: 0; }
.rune-stone__help :deep(.runic-input__field) { font-style: italic; color: var(--text-dim); }
.rune-stone.is-retired { border-color: rgba(144, 111, 73, .2); background: linear-gradient(180deg, #0f0c0a99, #0b090866); }
.rune-stone.is-retired .rune-stone__text { opacity: .55; }

/* The recipes: one card each. */
.recipe-list { display: grid; gap: 12px; }
.recipe { display: grid; gap: 12px; padding: 14px; border: 1px solid rgba(144, 111, 73, .26); border-radius: 5px; background: linear-gradient(180deg, #0f0c0a99, #0b090866); }
.recipe.is-off { opacity: .6; }
.recipe__head { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 14px; align-items: start; }
.recipe__text { display: grid; gap: 6px; min-width: 0; }
.recipe__line :deep(.runic-input__field) { font-style: italic; color: var(--text-dim); }
.recipe__actions { display: grid; gap: 10px; justify-items: end; }
.recipe__body { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 16px; padding-left: 58px; }
.recipe__effect, .recipe__costs { display: grid; gap: 7px; align-content: start; min-width: 0; }
.recipe__summary { color: var(--text-dim); font: italic .95rem/1.3 "Crimson Text", Georgia, serif; }
.recipe__cost-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
.recipe__cost { display: grid; grid-template-columns: 26px minmax(0, 1fr); align-items: center; gap: 4px 8px; color: var(--text-faint); font: 700 .66rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .04em; }
.recipe__cost.is-used { color: var(--text-strong); }
.recipe__cost > :last-child { grid-column: 1 / -1; }

.explorer-editor__foot { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: center; }
.explorer-editor__foot p { font: italic .98rem/1.35 "Crimson Text", Georgia, serif; }
.explorer-editor__error { color: #f0a58f; }
.explorer-editor__ok { color: #c9dcb4; }

@media (max-width: 900px) {
  .recipe__body { grid-template-columns: minmax(0, 1fr); padding-left: 0; }
  .recipe__head { grid-template-columns: 44px minmax(0, 1fr); }
  .recipe__actions { grid-column: 1 / -1; grid-auto-flow: column; justify-content: start; }
  .explorer-editor__foot { grid-template-columns: 1fr 1fr; }
  .explorer-editor__foot > div { grid-column: 1 / -1; }
}
</style>
