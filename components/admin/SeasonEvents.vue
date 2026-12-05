<script setup lang="ts">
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

const view = ref('catalog')
const mode = ref<'messages' | 'launch'>('messages')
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
  value: entry.key, label: entry.label + (selected.value?.messages[entry.key]?.length ? ' · personnalisé' : ''),
})))
const allowedVariants = computed(() => variants.value.every(value => validEventTemplate(slotKey.value, value.trim())))
const hasChanges = computed(() => JSON.stringify(variants.value.map(value => value.trim())) !== JSON.stringify(selected.value?.messages[slotKey.value] ?? []))
const phaseOptions = [
  { value: 'all', label: 'Tous' },
  { value: 'solo', label: 'Individuels' },
  { value: 'group', label: 'Collectifs' },
]
const typeLabel = { bonus: 'Bonus', malus: 'Malus', mixed: 'Mixte' }
const tokenLabels: Record<string, string> = {
  title: 'titre du scénario', username: 'joueur ciblé', targetUsername: 'bénéficiaire',
  card: 'carte concernée', oldCard: 'carte d’origine', newCard: 'carte obtenue',
  variant: 'finition de la carte', count: 'nombre', boostPercent: 'bonus de chance de foil', result: 'résultat détaillé',
}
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
    feedback.value = variants.value.length ? 'Message enregistré.' : 'Message par défaut rétabli.'
  } else {
    failure.value = 'Enregistrement indisponible. Tes variantes restent dans le formulaire.'
  }
}

async function send() {
  if (!props.ready || !selected.value) return
  const login = target.value.trim()
  if (login && !/^@?[a-z0-9_]{1,25}$/i.test(login)) {
    failure.value = 'Indique un pseudo Twitch valide.'
    return
  }
  if (await props.launch(selected.value.id, login)) close()
  else failure.value = props.launchError || 'Le bot ne peut pas lancer cet événement.'
}
</script>

<template>
  <div class="season-events">
    <header class="admin-view-heading">
      <div>
        <h1 tabindex="-1">Événements Twitch</h1>
        <p>Suis les déclenchements et retrouve les règles de chaque scénario.</p>
      </div>
      <div class="admin-inline">
        <RunicButton v-if="view === 'catalog'" size="sm" rune-left="" rune-right="" :disabled="!scenarios.length || busy"
          @click="openLaunch">Préparer le lancement</RunicButton>
        <RunicButton size="sm" variant="secondary" rune-left="" rune-right=""
          @click="view = view === 'catalog' ? 'history' : 'catalog'">{{ view === 'catalog' ? 'Historique' : 'Catalogue' }}</RunicButton>
      </div>
    </header>

    <template v-if="view === 'catalog'">
      <div class="admin-overview__grid">
        <slot name="queue" />
        <RunicBox padding="sm" :wear="false" class="admin-panel">
          <h2>Règles de ciblage</h2>
          <div class="season-events__rules">
            <p><strong>Un joueur ciblé est exclu pendant 4 h.</strong></p>
            <p class="admin-muted">Le bot donne la priorité aux personnes actives dans le chat parmi les joueurs éligibles.</p>
          </div>
        </RunicBox>
      </div>

      <RunicBox padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading">
          <div><h2>Catalogue des scénarios</h2><p class="admin-muted" aria-live="polite">{{ catalogs.length }} sur {{ scenarios.length }} scénarios</p></div>
          <div class="admin-inline season-events__filters">
            <RunicInput v-model="search" size="sm" icon="search" placeholder="Rechercher un événement"
              :input-attrs="{ type: 'search' }" />
            <RunicRadio v-model="filter" :options="phaseOptions" size="sm" aria-label="Filtrer par type de scénario" />
          </div>
        </div>
        <ul v-if="catalogs.length" class="season-events__catalog">
          <li v-for="scenario in catalogs" :key="scenario.id" class="season-events__row">
            <div class="season-events__description">
              <h3>{{ scenario.title }}</h3>
              <p>{{ scenario.description }}</p>
              <small>{{ scenario.group ? 'Collectif' : 'Individuel' }}<span v-if="scenario.needsPartner"> · exige un partenaire</span></small>
            </div>
            <span class="admin-state season-events__tone" :data-tone="scenario.tone">{{ typeLabel[scenario.tone] }}</span>
            <RunicButton size="xs" variant="secondary" rune-left="" rune-right=""
              :aria-label="'Modifier les messages de ' + scenario.title" @click="open(scenario, 'messages')">
              Messages<span v-if="Object.keys(scenario.messages).length" class="season-events__custom" title="Messages personnalisés" aria-label="Personnalisés">◆</span>
            </RunicButton>
          </li>
        </ul>
        <p v-else class="admin-muted">Aucun événement ne correspond à ces filtres.</p>
      </RunicBox>
    </template>
    <slot v-else name="history" />

    <dialog ref="modal" class="admin-dialog admin-dialog--event" aria-labelledby="event-dialog-title" @cancel.prevent="close">
      <template v-if="selected">
        <header class="admin-dialog__heading">
          <div>
            <p class="admin-eyebrow">{{ mode === 'messages' ? 'Annonces Twitch' : 'Déclenchement manuel' }}</p>
            <h2 id="event-dialog-title">{{ selected.title }}</h2>
          </div>
          <RunicButton size="xs" variant="secondary" icon="close" icon-only aria-label="Fermer" :disabled="busy" @click="close" />
        </header>
        <div class="admin-dialog__body">
          <p v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</p>
          <p v-if="feedback" class="admin-feedback" role="status">{{ feedback }}</p>
          <template v-if="mode === 'messages' && slot">
            <RunicSelect :model-value="slotKey" label="Moment de l’annonce" :options="slotOptions" size="sm" :disabled="busy"
              @update:model-value="key => loadSlot(String(key))" />
            <p v-if="variants.length === 0" class="admin-muted">{{ slot.text ? 'Le bot utilise le message par défaut.' : 'Aucune annonce supplémentaire pour ce moment.' }}</p>
            <p v-else class="admin-muted">Le bot choisit une variante au hasard à chaque annonce.</p>
            <div v-for="(_, index) in variants" :key="index" class="season-events__variant">
              <label class="admin-field admin-grow">Variante {{ index + 1 }}
                <textarea v-model="variants[index]" class="admin-groove" rows="2" maxlength="260" :disabled="busy" @focus="previewIndex = index" />
              </label>
              <RunicButton size="xs" variant="secondary" rune-left="" rune-right=""
                :aria-label="'Retirer la variante ' + (index + 1)" :disabled="busy" @click="removeVariant(index)">Retirer</RunicButton>
            </div>
            <div class="admin-inline">
              <RunicButton size="xs" variant="secondary" rune-left="" rune-right="" :disabled="busy || variants.length >= 8" @click="addVariant()">Ajouter une variante</RunicButton>
              <RunicButton v-if="variants.length" size="xs" variant="secondary" rune-left="" rune-right=""
                :disabled="busy" @click="variants = []; previewIndex = 0">Revenir au défaut</RunicButton>
            </div>
            <details class="season-events__tokens">
              <summary>Variables disponibles</summary>
              <div><span v-for="token in slot.tokens" :key="token"><code>{{ '{' + token + '}' }}</code> {{ tokenLabels[token] }}</span></div>
            </details>
            <p v-if="!allowedVariants" class="admin-muted">Chaque variante doit contenir du texte et utiliser uniquement les variables proposées.</p>
            <RunicBox v-if="preview" padding="sm" :wear="false" class="admin-panel season-events__preview">
              <h3>Aperçu dans le chat</h3><p>{{ preview }}</p>
            </RunicBox>
          </template>
          <template v-else>
            <RunicSelect :model-value="currentId" label="Scénario" :options="scenarioOptions" searchable size="sm" :disabled="busy"
              @update:model-value="value => selectLaunchScenario(String(value))" />
            <p>{{ selected.description }}</p>
            <p v-if="!ready" class="admin-feedback">{{ botTitle }} · {{ availability }}</p>
            <div class="admin-field">
              <label for="admin-event-target">Cible facultative</label>
              <RunicInput v-model="target" size="sm" placeholder="@pseudo" :clearable="false"
                :input-attrs="{ id: 'admin-event-target', maxlength: 26, disabled: busy || !ready }" />
            </div>
            <p class="admin-muted">Sans pseudo, le bot choisit parmi les joueurs présents et éligibles. Les effets s’appliquent aux collections réelles.</p>
          </template>
        </div>
        <footer class="admin-dialog__footer">
          <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="busy" @click="close">Annuler</RunicButton>
          <RunicButton v-if="mode === 'messages'" size="sm" rune-left="" rune-right="" :disabled="busy || !hasChanges || !allowedVariants"
            @click="saveMessage">Enregistrer le message</RunicButton>
          <RunicButton v-else size="sm" rune-left="" rune-right="" :disabled="busy || !ready" @click="send">{{ busy ? 'Déclenchement…' : 'Déclencher maintenant' }}</RunicButton>
        </footer>
      </template>
    </dialog>
  </div>
</template>
