<script setup lang="ts">
import AdminEmblem from './AdminEmblem.vue'
import type { SeasonEventDefinition } from '~/types/seasonEvents'
import { formatEventTemplate, validEventTemplate } from '~/twitch-bot/season-event-messages.mjs'

const props = defineProps<{
  scenarios: SeasonEventDefinition[]
  ready: boolean
  botTitle: string
  availability: string
  busy: boolean
  save: (scenario: string, slot: string, variants: string[]) => Promise<boolean>
  launch: (scenario: string, target: string) => Promise<boolean>
  launchError: string
}>()

const { t, te } = useI18n()
const view = ref('catalog')
const mode = ref<'messages' | 'launch'>('messages')
// The bolt of each scenario takes the colour of what it does to the players.
const toneHues: Record<string, string> = { bonus: '#6fae6a', malus: '#c8463a', mixed: '#d9a35f' }
const filter = ref<string | boolean>('all')
const search = ref('')
const modal = ref<HTMLDialogElement>()
const currentId = ref('')
const slotKey = ref('')
const target = ref('')
const variants = ref<string[]>([])
const previewIndex = ref(0)
const failure = ref('')
const feedback = ref('')
const selected = computed(() => props.scenarios.find(scenario => scenario.id === currentId.value))
const slot = computed(() => selected.value?.slots.find(entry => entry.key === slotKey.value))
const scenarioOptions = computed(() => props.scenarios.map(scenario => ({ value: scenario.id, label: scenario.title })))
const slotOptions = computed(() => (selected.value?.slots ?? []).map(entry => ({
  value: entry.key, label: selected.value?.messages[entry.key]?.length ? t('adminEvents.dialog.customSlot', { label: entry.label }) : entry.label,
})))
const allowedVariants = computed(() => variants.value.every(value => validEventTemplate(slotKey.value, value.trim())))
const hasChanges = computed(() => JSON.stringify(variants.value.map(value => value.trim())) !== JSON.stringify(selected.value?.messages[slotKey.value] ?? []))
const phaseOptions = computed(() => (['all', 'solo', 'group'] as const).map(value => ({ value, label: t(`adminEvents.phases.${value}`) })))
const tokenLabel = (token: string) => te(`adminEvents.tokens.${token}`) ? t(`adminEvents.tokens.${token}`) : ''
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const catalogs = computed(() => {
  const match = normalize(search.value.trim())
  return props.scenarios.filter(scenario =>
    (filter.value === 'all' || scenario.group === (filter.value === 'group'))
    && normalize(scenario.title + ' ' + scenario.description + ' ' + scenario.id).includes(match),
  )
})
const preview = computed(() => {
  if (!slot.value || !selected.value) return ''
  const input = variants.value[previewIndex.value]?.trim() || slot.value.text
  return input ? selected.value.title + ' · ' + formatEventTemplate(input, slot.value.example) : ''
})

function loadSlot(key: string) {
  slotKey.value = key
  variants.value = [...(selected.value?.messages[key] ?? [])]
  previewIndex.value = 0
  failure.value = feedback.value = ''
}

async function open(scenario: SeasonEventDefinition, kind: 'messages' | 'launch') {
  currentId.value = scenario.id
  mode.value = kind
  target.value = ''
  loadSlot(scenario.slots[1]?.key ?? 'start')
  await nextTick()
  if (modal.value && !modal.value.open) modal.value.showModal()
}

function openLaunch() {
  const scenario = catalogs.value[0] ?? props.scenarios[0]
  if (scenario) void open(scenario, 'launch')
}

function selectLaunchScenario(value: string) {
  if (!props.scenarios.some(scenario => scenario.id === value)) return
  currentId.value = value
  failure.value = ''
}

function close() {
  if (props.busy) return
  modal.value?.close()
  currentId.value = ''
}

function addVariant() {
  if (!slot.value || variants.value.length >= 8) return
  variants.value.push(variants.value.length ? '' : slot.value.text ?? '')
  previewIndex.value = variants.value.length - 1
}

function removeVariant(index: number) {
  variants.value.splice(index, 1)
  previewIndex.value = Math.max(0, Math.min(previewIndex.value, variants.value.length - 1))
}

async function saveMessage() {
  if (!selected.value || !slot.value || !allowedVariants.value) return
  failure.value = feedback.value = ''
  if (await props.save(selected.value.id, slot.value.key, variants.value.map(value => value.trim()))) {
    loadSlot(slot.value.key)
    feedback.value = t(variants.value.length ? 'adminEvents.feedback.saved' : 'adminEvents.feedback.restored')
  } else {
    failure.value = t('adminEvents.feedback.saveFailed')
  }
}

async function send() {
  if (!props.ready || !selected.value) return
  const login = target.value.trim()
  if (login && !/^@?[a-z0-9_]{1,25}$/i.test(login)) {
    failure.value = t('adminEvents.feedback.invalidLogin')
    return
  }
  if (await props.launch(selected.value.id, login)) close()
  else failure.value = props.launchError || t('adminEvents.feedback.launchFailed')
}
</script>

<template>
  <div class="season-events">
    <header class="admin-view-heading">
      <div>
        <h1 tabindex="-1">{{ t('adminEvents.heading.title') }}</h1>
        <p>{{ t('adminEvents.heading.lead') }}</p>
      </div>
      <div class="admin-inline">
        <RunicButton v-if="view === 'catalog'" size="sm" :disabled="!scenarios.length || busy"
          @click="openLaunch">{{ t('adminEvents.heading.prepareLaunch') }}</RunicButton>
        <RunicButton size="sm" variant="secondary"
          @click="view = view === 'catalog' ? 'history' : 'catalog'">{{ t(view === 'catalog' ? 'adminEvents.heading.history' : 'adminEvents.heading.catalog') }}</RunicButton>
      </div>
    </header>

    <template v-if="view === 'catalog'">
      <div class="admin-overview__grid">
        <slot name="queue" />
        <RunicBox padding="sm" :wear="false" class="admin-panel">
          <div class="admin-panel__heading admin-panel__heading--emblem"><AdminEmblem id="players" :size="40" /><h2>{{ t('adminEvents.rules.title') }}</h2></div>
          <div class="season-events__rules">
            <p><strong>{{ t('adminEvents.rules.cooldown') }}</strong></p>
            <p class="admin-muted">{{ t('adminEvents.rules.priority') }}</p>
          </div>
        </RunicBox>
      </div>

      <RunicBox padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading">
          <div><h2>{{ t('adminEvents.catalog.title') }}</h2><p class="admin-muted" aria-live="polite">{{ t('adminEvents.catalog.count', { shown: catalogs.length, total: scenarios.length }) }}</p></div>
          <div class="admin-inline season-events__filters">
            <RunicInput v-model="search" size="sm" icon="search" :placeholder="t('adminEvents.catalog.search')"
              :input-attrs="{ 'aria-label': t('adminEvents.catalog.search') }" />
            <RunicRadio v-model="filter" :options="phaseOptions" size="sm" :aria-label="t('adminEvents.catalog.filterLabel')" />
          </div>
        </div>
        <ul v-if="catalogs.length" class="season-events__catalog">
          <li v-for="scenario in catalogs" :key="scenario.id" class="season-events__tile" :data-tone="scenario.tone">
            <AdminEmblem id="events" :size="46" :hue="toneHues[scenario.tone] ?? toneHues.mixed" />
            <div class="season-events__description">
              <h3>{{ scenario.title }}</h3>
              <small>{{ t(scenario.group ? 'adminEvents.scope.group' : 'adminEvents.scope.solo') }}<span v-if="scenario.needsPartner"> · {{ t('adminEvents.catalog.needsPartner') }}</span></small>
              <p>{{ scenario.description }}</p>
            </div>
            <span class="admin-state season-events__tone" :data-tone="scenario.tone">{{ t(`adminEvents.tones.${scenario.tone}`) }}</span>
            <div class="season-events__actions">
              <RunicButton size="xs" variant="secondary"
                :aria-label="t('adminEvents.catalog.editMessages', { title: scenario.title })" @click="open(scenario, 'messages')">
                {{ t('adminEvents.catalog.messages') }}<span v-if="Object.keys(scenario.messages).length" class="season-events__custom" :title="t('adminEvents.catalog.customTitle')" :aria-label="t('adminEvents.catalog.customLabel')">◆</span>
              </RunicButton>
              <RunicButton size="xs" :disabled="busy" :aria-label="t('adminEvents.catalog.launchLabel', { title: scenario.title })"
                @click="open(scenario, 'launch')">{{ t('adminEvents.catalog.launch') }}</RunicButton>
            </div>
          </li>
        </ul>
        <p v-else class="admin-muted">{{ t('adminEvents.catalog.empty') }}</p>
      </RunicBox>
    </template>
    <slot v-else name="history" />

    <dialog ref="modal" class="admin-dialog admin-dialog--event" aria-labelledby="event-dialog-title" @cancel.prevent="close">
      <template v-if="selected">
        <header class="admin-dialog__heading">
          <div>
            <p class="admin-eyebrow">{{ t(mode === 'messages' ? 'adminEvents.dialog.messagesEyebrow' : 'adminEvents.dialog.launchEyebrow') }}</p>
            <h2 id="event-dialog-title">{{ selected.title }}</h2>
          </div>
          <RunicButton size="xs" variant="secondary" icon="close" icon-only :aria-label="t('adminEvents.dialog.close')" :disabled="busy" @click="close" />
        </header>
        <div class="admin-dialog__body">
          <p v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</p>
          <p v-if="feedback" class="admin-feedback" role="status">{{ feedback }}</p>
          <template v-if="mode === 'messages' && slot">
            <RunicSelect :model-value="slotKey" :label="t('adminEvents.dialog.slot')" :options="slotOptions" size="sm" :disabled="busy"
              @update:model-value="key => loadSlot(String(key))" />
            <p v-if="variants.length === 0" class="admin-muted">{{ t(slot.text ? 'adminEvents.dialog.defaultUsed' : 'adminEvents.dialog.noExtra') }}</p>
            <p v-else class="admin-muted">{{ t('adminEvents.dialog.randomVariant') }}</p>
            <div v-for="(_, index) in variants" :key="index" class="season-events__variant">
              <label class="admin-field admin-grow">{{ t('adminEvents.dialog.variant', { number: index + 1 }) }}
                <textarea v-model="variants[index]" class="admin-groove" rows="2" maxlength="260" :disabled="busy" @focus="previewIndex = index" />
              </label>
              <RunicButton size="xs" variant="secondary"
                :aria-label="t('adminEvents.dialog.removeLabel', { number: index + 1 })" :disabled="busy" @click="removeVariant(index)">{{ t('adminEvents.dialog.remove') }}</RunicButton>
            </div>
            <div class="admin-inline">
              <RunicButton size="xs" variant="secondary" :disabled="busy || variants.length >= 8" @click="addVariant()">{{ t('adminEvents.dialog.addVariant') }}</RunicButton>
              <RunicButton v-if="variants.length" size="xs" variant="secondary"
                :disabled="busy" @click="variants = []; previewIndex = 0">{{ t('adminEvents.dialog.resetDefault') }}</RunicButton>
            </div>
            <details class="season-events__tokens">
              <summary>{{ t('adminEvents.dialog.tokens') }}</summary>
              <div><span v-for="token in slot.tokens" :key="token"><code>{{ '{' + token + '}' }}</code> {{ tokenLabel(token) }}</span></div>
            </details>
            <p v-if="!allowedVariants" class="admin-muted">{{ t('adminEvents.dialog.invalidVariants') }}</p>
            <RunicBox v-if="preview" padding="sm" :wear="false" class="admin-panel season-events__preview">
              <h3>{{ t('adminEvents.dialog.preview') }}</h3><p>{{ preview }}</p>
            </RunicBox>
          </template>
          <template v-else>
            <RunicSelect :model-value="currentId" :label="t('adminEvents.dialog.scenario')" :options="scenarioOptions" searchable size="sm" :disabled="busy"
              @update:model-value="value => selectLaunchScenario(String(value))" />
            <p>{{ selected.description }}</p>
            <p v-if="!ready" class="admin-feedback">{{ botTitle }} · {{ availability }}</p>
            <div class="admin-field">
              <label for="admin-event-target">{{ t('adminEvents.dialog.target') }}</label>
              <RunicInput v-model="target" size="sm" :placeholder="t('adminEvents.dialog.targetPlaceholder')" :clearable="false"
                :input-attrs="{ id: 'admin-event-target', maxlength: 26, disabled: busy || !ready }" />
            </div>
            <p class="admin-muted">{{ t('adminEvents.dialog.targetHelp') }}</p>
          </template>
        </div>
        <footer class="admin-dialog__footer">
          <RunicButton size="sm" variant="secondary" :disabled="busy" @click="close">{{ t('adminEvents.dialog.cancel') }}</RunicButton>
          <RunicButton v-if="mode === 'messages'" size="sm" :disabled="busy || !hasChanges || !allowedVariants"
            @click="saveMessage">{{ t('adminEvents.dialog.saveMessage') }}</RunicButton>
          <RunicButton v-else size="sm" :disabled="busy || !ready" @click="send">{{ t(busy ? 'adminEvents.dialog.launching' : 'adminEvents.dialog.launch') }}</RunicButton>
        </footer>
      </template>
    </dialog>
  </div>
</template>
