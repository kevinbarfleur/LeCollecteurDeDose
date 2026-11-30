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
}>()

const view = ref('catalog')
const mode = ref<'messages' | 'launch'>('messages')
const filter = ref('all')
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
const allowedVariants = computed(() => variants.value.every(value => validEventTemplate(slotKey.value, value.trim())))
const hasChanges = computed(() => JSON.stringify(variants.value.map(value => value.trim())) !== JSON.stringify(selected.value?.messages[slotKey.value] ?? []))
const phaseOptions = [
  { key: 'all', label: 'Tous' },
  { key: 'solo', label: 'Individuels' },
  { key: 'group', label: 'Collectifs' },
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
  else failure.value = 'La demande n’a pas pu être envoyée.'
}
</script>

<template>
  <div class="season-events">
    <nav class="season-events__switch" aria-label="Vues des événements">
      <button type="button" :aria-pressed="view === 'catalog'" @click="view = 'catalog'">Catalogue <span>{{ scenarios.length }}</span></button>
      <button type="button" :aria-pressed="view === 'history'" @click="view = 'history'">Historique</button>
    </nav>

    <template v-if="view === 'catalog'">
      <div v-if="!ready" class="season-events__notice" role="status">
        <strong>{{ botTitle }}</strong><span>{{ availability }} Les annonces restent modifiables.</span>
        <NuxtLink to="/admin?tab=bot">Voir le bot →</NuxtLink>
      </div>
      <div class="season-events__filters">
        <label>Rechercher un événement <input v-model="search" type="search" placeholder="Nom, carte, effet…"></label>
        <div class="season-events__switch" role="group" aria-label="Filtrer par type de scénario">
          <button v-for="option in phaseOptions" :key="option.key" type="button" :aria-pressed="filter === option.key" @click="filter = option.key">{{ option.label }}</button>
        </div>
      </div>
      <p class="season-events__count" aria-live="polite">{{ catalogs.length }} événement(s)</p>
      <div v-if="catalogs.length" class="season-events__grid">
        <article v-for="scenario in catalogs" :key="scenario.id" class="season-events__card">
          <header>
            <h3>{{ scenario.title }}</h3>
            <span class="season-events__tone" :data-tone="scenario.tone">{{ typeLabel[scenario.tone] }}</span>
          </header>
          <p>{{ scenario.description }}</p>
          <p class="season-events__meta">{{ scenario.group ? 'Collectif · sur déclenchement' : 'Individuel · peut se déclencher en direct' }}<span v-if="scenario.needsPartner"> · exige un partenaire</span></p>
          <footer>
            <button type="button" class="season-events__button"
              :aria-label="'Modifier les messages de ' + scenario.title" @click="open(scenario, 'messages')">Messages<span v-if="Object.keys(scenario.messages).length" class="season-events__custom"> personnalisés</span></button>
            <button type="button" class="season-events__button season-events__button--primary"
              :aria-label="'Préparer le lancement de ' + scenario.title" @click="open(scenario, 'launch')">Préparer le lancement</button>
          </footer>
        </article>
      </div>
      <p v-else class="season-events__notice">Aucun événement ne correspond à ces filtres.</p>
    </template>
    <slot v-else name="history" />

    <dialog ref="modal" class="season-events__dialog" aria-labelledby="event-dialog-title" @cancel.prevent="close">
      <template v-if="selected">
        <header class="season-events__dialog-bar">
          <div>
            <small>{{ mode === 'messages' ? 'Annonces Twitch' : 'Déclenchement manuel' }}</small>
            <h3 id="event-dialog-title">{{ selected.title }}</h3>
          </div>
          <button type="button" class="season-events__button" aria-label="Fermer" :disabled="busy" @click="close"><RunicIcon name="close" size="sm" /></button>
        </header>
        <div class="season-events__dialog-body">
          <p>{{ selected.description }}</p>
          <div v-if="failure" class="season-events__notice" role="alert">{{ failure }}</div>
          <p v-if="feedback" role="status">{{ feedback }}</p>
          <template v-if="mode === 'messages' && slot">
            <label>Moment de l’annonce
              <select :value="slotKey" :disabled="busy" @change="loadSlot(($event.target as HTMLSelectElement).value)">
                <option v-for="entry in selected.slots" :key="entry.key" :value="entry.key">{{ entry.label }}{{ selected.messages[entry.key]?.length ? ' · personnalisé' : '' }}</option>
              </select>
            </label>
            <p v-if="variants.length === 0" class="season-events__meta">{{ slot.text ? 'Le bot utilise le message par défaut.' : 'Aucune annonce supplémentaire pour ce moment.' }}</p>
            <p v-else class="season-events__meta">À chaque annonce, le bot choisit une variante au hasard.</p>
            <div v-for="(_, index) in variants" :key="index" class="season-events__variant">
              <label>Variante {{ index + 1 }}
                <textarea v-model="variants[index]" rows="2" maxlength="260" :disabled="busy" @focus="previewIndex = index" />
              </label>
              <button type="button" class="season-events__button" :aria-label="'Retirer la variante ' + (index + 1)" :disabled="busy" @click="removeVariant(index)">Retirer</button>
            </div>
            <div class="season-events__actions">
              <button type="button" class="season-events__button" :disabled="busy || variants.length >= 8" @click="addVariant()">Ajouter une variante</button>
              <button v-if="variants.length" type="button" class="season-events__button" :disabled="busy" @click="variants = []; previewIndex = 0">Revenir au défaut</button>
            </div>
            <details class="season-events__tokens">
              <summary>Variables disponibles</summary>
              <ul><li v-for="token in slot.tokens" :key="token"><code>{{ '{' + token + '}' }}</code> {{ tokenLabels[token] }}</li></ul>
            </details>
            <p v-if="!allowedVariants" class="season-events__meta">Chaque variante doit contenir du texte et utiliser uniquement les variables proposées.</p>
            <div v-if="preview" class="season-events__preview"><small>Aperçu dans le chat</small><p>{{ preview }}</p></div>
          </template>
          <template v-else>
            <div v-if="!ready" class="season-events__notice"><strong>{{ botTitle }}</strong><span>{{ availability }}</span></div>
            <label>Cible facultative <input v-model="target" placeholder="@pseudo" maxlength="26" :disabled="busy || !ready"></label>
            <p class="season-events__meta">Sans pseudo, le bot choisit parmi les joueurs présents et éligibles. Les effets s’appliquent aux collections réelles.</p>
          </template>
        </div>
        <footer class="season-events__dialog-bar">
          <button type="button" class="season-events__button" :disabled="busy" @click="close">Fermer</button>
          <button v-if="mode === 'messages'" type="button" class="season-events__button season-events__button--primary" :disabled="busy || !hasChanges || !allowedVariants" @click="saveMessage">Enregistrer le message</button>
          <button v-else type="button" class="season-events__button season-events__button--primary" :disabled="busy || !ready" @click="send">Mettre en file</button>
        </footer>
      </template>
    </dialog>
  </div>
</template>

<style scoped>
.season-events {
  --events-border: rgba(144, 111, 73, .31);
  --events-text: var(--text-strong, #ece3d3);
  --events-muted: var(--text-dim, #a89e8f);
  display: grid; gap: .8rem; min-width: 0;
}
.season-events :is(h3, p) { margin: 0; }
.season-events :is(button, input, textarea, select, a):focus-visible { outline: 2px solid #e2a76e; outline-offset: 3px; }
.season-events__switch, .season-events__actions, .season-events__card footer {
  display: flex; flex-wrap: wrap; align-items: center; gap: .45rem;
}
.season-events__switch button, .season-events__button {
  background: #1c1711; color: #edcc9d; border: 1px solid var(--events-border);
  border-radius: 4px; padding: .45rem .67rem; min-height: 2.3rem; font-weight: 650;
}
.season-events__switch button[aria-pressed=true] { border-color: #89633d; background: #302116; color: #ffdeaf; }
.season-events__switch span { margin-inline-start: .2rem; font-size: .75rem; }
.season-events__button--primary { border-color: var(--mat-primary-rim); background: var(--mat-primary-face); color: var(--mat-primary-text); }
.season-events button:disabled { opacity: .52; }
.season-events__notice {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: .28rem .65rem;
  background: #221b13; color: #e9cda6; border: 1px solid #73532f; border-left-width: 3px; border-radius: 4px; padding: .62rem .8rem;
}
.season-events__notice a { color: #f0bf81; }
.season-events__filters { display: flex; flex-wrap: wrap; align-items: end; gap: .65rem; }
.season-events__filters label { flex: 1 1 240px; }
.season-events label { display: grid; gap: .3rem; color: var(--events-text); font-size: .85rem; }
.season-events :is(input, select, textarea) {
  width: 100%; min-width: 0; border: 1px solid var(--events-border); border-radius: 4px;
  min-height: 2.36rem; padding: .45rem .6rem; color-scheme: dark; font: inherit;
  color: var(--events-text); background: var(--mat-groove);
}
.season-events__count, .season-events__meta { color: var(--events-muted); font-size: .82rem; }
.season-events__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
.season-events__card {
  border: 1px solid var(--events-border); background: var(--mat-panel-face);
  border-radius: 6px; padding: .85rem; display: grid; gap: .45rem; align-content: start; min-width: 0;
}
.season-events__card header { display: flex; align-items: baseline; justify-content: space-between; gap: .5rem; }
.season-events__card :is(h3, strong), .season-events__dialog h3 { font: 720 1rem/1.35 Cinzel, serif; color: var(--events-text); }
.season-events__tone { font-size: .72rem; color: #ead09a; border: 1px solid var(--events-border); border-radius: 4px; padding: .1rem .35rem; }
.season-events__tone[data-tone=bonus] { color: #b6d0a6; }
.season-events__tone[data-tone=malus] { color: #f0b09e; }
.season-events__card footer { margin-top: .15rem; }
.season-events__card .season-events__button { font-size: .79rem; }
.season-events__custom { color: #eabc86; }
.season-events__dialog {
  position: fixed; inset: 0; margin: auto; padding: 0; width: min(660px, calc(100vw - 24px));
  max-width: none; max-height: calc(100dvh - 24px); color: var(--events-text);
  border: 1px solid #856241; border-radius: 8px; background: #16120e; box-shadow: 0 24px 80px #000c;
}
.season-events__dialog[open] { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
.season-events__dialog::backdrop { background: rgba(4, 3, 2, .78); }
.season-events__dialog-bar { padding: .75rem .85rem; background: #201810; display: flex; justify-content: space-between; align-items: center; gap: .4rem; }
.season-events__dialog-bar small, .season-events__preview small { color: var(--events-muted); display: block; margin-bottom: .15rem; }
.season-events__dialog > footer { justify-content: flex-end; border-top: 1px solid var(--events-border); }
.season-events__dialog-body { overflow: auto; display: grid; gap: .7rem; padding: .8rem .85rem; overscroll-behavior: contain; }
.season-events__variant { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: .45rem; }
.season-events__preview, .season-events__tokens { border: 1px solid var(--events-border); border-radius: 4px; padding: .55rem .65rem; overflow-wrap: anywhere; }
.season-events__tokens summary { cursor: pointer; }
.season-events__tokens ul { list-style: none; margin: .4rem 0 0; padding: 0; display: flex; gap: .4rem .8rem; flex-wrap: wrap; font-size: .8rem; color: var(--events-muted); }
.season-events__tokens code { color: #edc38d; }
@media (max-width: 900px) { .season-events__grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 360px) {
  .season-events__card, .season-events__dialog-body { padding: .65rem; }
  .season-events__card footer .season-events__button { flex: 1 1 auto; }
}
</style>
