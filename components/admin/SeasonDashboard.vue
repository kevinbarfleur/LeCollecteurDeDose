<script setup lang="ts">
import type { Card, CardTier } from '~/types/card'
import type { SeasonSettings } from '~/server/utils/seasonSettings'

type CardRow = Card & { setId: string; enabled: boolean; weight: number }
type Player = { twitch_id: string; login: string; vaal_orbs: number; remaining: number; cards: number }
type State = {
  setId: string
  settings: SeasonSettings
  bot: { seen_at: string; connected: boolean; rehearsal: boolean; events_available: boolean; boosters_enabled: boolean; vaals_enabled: boolean } | null
  events: { id: string; scenario: string; source: string; summary: string; applied_at: string }[]
  requests: { id: string; scenario: string; target_login: string | null; status: string; created_at: string }[]
  audit: { request_id: string; action: string; created_at: string }[]
  backups: { id: string; created_at: string }[]
}
type Dashboard = { state: State; cards: CardRow[]; scenarios: { id: string; title: string }[] }

const tabs = [
  { value: 'registry', label: 'Registre' },
  { value: 'players', label: 'Joueurs' },
  { value: 'bot', label: 'Bot et événements' },
  { value: 'system', label: 'Système' },
]
const route = useRoute()
const tab = computed(() => tabs.find(entry => entry.value === route.query.tab)?.value ?? 'registry')
const { data, status, error, refresh } = await useFetch<Dashboard>('/api/sets/admin')
const state = computed(() => data.value?.state)

const query = ref('')
const setFilter = ref('all')
const page = ref(0)
const pageSize = 24
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const cards = computed(() => (data.value?.cards ?? []).filter(card =>
  (setFilter.value === 'all' || card.setId === setFilter.value)
  && normalize(card.name + ' ' + card.itemClass).includes(normalize(query.value.trim())),
).sort((a,b) => a.name.localeCompare(b.name, 'fr')))
watch([query, setFilter], () => { page.value = 0 })
watch(cards, value => { page.value = Math.min(page.value, Math.max(0, Math.ceil(value.length / pageSize) - 1)) })
const visibleCards = computed(() => cards.value.slice(page.value * pageSize, (page.value + 1) * pageSize))

const draft = ref<CardRow>()
const file = shallowRef<File>()
const localArt = ref('')
const slug = ref('')
const saving = ref(false)
const message = ref('')
const failure = ref('')
const retry = shallowRef<{ id: string; fingerprint: string }>()
const actionLabels: Record<string, string> = {
  card: 'Carte enregistrée', settings: 'Réglages mis à jour', give_boosters: 'Boosters ouverts',
  give_vaals: 'Vaal Orbs créditées', reset_limits: 'Quota du joueur renouvelé', backup: 'Sauvegarde créée',
  restore_inventory: 'Collection restaurée', event: 'Scénario mis en file',
}
const statusLabels: Record<string, string> = {
  queued: 'En attente', applied: 'Appliqué', skipped: 'Aucune cible éligible', failed: 'Échec', expired: 'Expiré',
}
const settingLabels: Record<string, string> = {
  chat_boosters: 'Commande !booster', chat_vaals: 'Commande !vaals', chat_events: 'Événements automatiques',
  altar_open: 'Autel réel', activity_visible: 'Chronique de la saison', maintenance: 'Mode maintenance',
}
const dateLabel = (value: string) => new Date(value).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })
const botOnline = computed(() => Boolean(state.value?.bot?.connected && Date.now() - Date.parse(state.value.bot.seen_at) < (state.value.bot.events_available ? 120_000 : 480_000)))

function editCard(card?: CardRow) {
  file.value = undefined
  if (localArt.value) URL.revokeObjectURL(localArt.value)
  localArt.value = ''
  slug.value = ''
  draft.value = card ? { ...card, gameData: { ...card.gameData } } : {
    uid: 0, id: '', setId: 'community', name: '', itemClass: '', tier: 'T3', rarity: 'Unique',
    wikiUrl: '', flavourText: '', gameData: { img: '', weight: 0.6 }, weight: 0.6, enabled: true,
  }
}

function chooseArt(event: Event) {
  const input = event.target as HTMLInputElement
  const chosen = input.files?.[0]
  if (!chosen) return
  if (chosen.size > 2 * 1024 * 1024) {
    failure.value = 'Choisis une image de 2 Mo maximum.'
    input.value = ''
    return
  }
  file.value = chosen
  if (localArt.value) URL.revokeObjectURL(localArt.value)
  localArt.value = URL.createObjectURL(chosen)
  failure.value = ''
}

function encodeFile(value: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.readAsDataURL(value)
  })
}

async function submit(action: string, values: Record<string, unknown> = {}) {
  if (saving.value) return
  saving.value = true
  failure.value = message.value = ''
  try {
    const fingerprint = JSON.stringify([action, values])
    if (retry.value?.fingerprint !== fingerprint) retry.value = { fingerprint, id: crypto.randomUUID() }
    const result = await $fetch<Record<string, unknown>>('/api/sets/admin', {
      method: 'POST', body: { action, requestId: retry.value.id, data: values },
    })
    retry.value = undefined
    message.value = action === 'give_boosters' ? String(result.boosters) + ' booster(s) ouvert(s)' : actionLabels[action] ?? 'Action enregistrée'
    await refresh()
    return result
  } catch (error) {
    failure.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'Action indisponible. Tu peux réessayer.'
  } finally {
    saving.value = false
  }
}

async function saveCard() {
  const card = draft.value
  if (!card || saving.value) return
  const fallbackSlug = normalize(card.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  let image: string | undefined
  try { image = file.value ? await encodeFile(file.value) : undefined }
  catch { failure.value = 'Impossible de lire l’illustration.'; return }
  const result = await submit('card', {
    uid: card.uid || null, name: card.name, slug: slug.value || fallbackSlug, itemClass: card.itemClass,
    flavourText: card.flavourText, tier: card.tier, weight: card.weight, enabled: card.enabled, image,
  })
  if (result) editCard(data.value?.cards.find(candidate => candidate.uid === result.uid))
}

onBeforeUnmount(() => { if (localArt.value) URL.revokeObjectURL(localArt.value) })

const playerQuery = ref('')
const players = ref<Player[]>([])
const playerSearched = ref(false)
const player = ref<Player>()
const amount = ref(1)
const backupId = ref('')
async function searchPlayer() {
  if (!playerQuery.value.trim()) return
  failure.value = ''
  try {
    const result = await $fetch<{ players: Player[] }>('/api/sets/admin', { query: { player: playerQuery.value } })
    players.value = result.players
    player.value = players.value.length === 1 ? players.value[0] : undefined
    playerSearched.value = true
  } catch { failure.value = 'Recherche du joueur indisponible.' }
}

async function playerAction(action: string) {
  const id = player.value?.twitch_id
  if (!id) return
  const value = { playerId: id, amount: amount.value, backupId: backupId.value }
  if (action === 'reset_limits' && !await confirm({
    title: 'Renouveler les quotas', message: 'Redonner les quotas du jour à ' + player.value?.login + ' ?',
    confirmText: 'Renouveler', cancelText: 'Annuler',
  })) return
  if (action === 'restore_inventory' && !await confirm({
    title: 'Restaurer la collection', message: 'Les cartes de la sauvegarde seront réintégrées avec leur quantité maximale. Les cartes récentes seront conservées.',
    confirmText: 'Restaurer', cancelText: 'Annuler',
  })) return
  if (await submit(action, value)) {
    playerQuery.value = id
    await searchPlayer()
  }
}

const scenario = ref('')
const target = ref('')
async function queueEvent() {
  if (!scenario.value || !await confirm({
    title: 'Déclencher un événement Twitch',
    message: 'Le bot vérifiera la présence et les protections avant d’appliquer cet événement à la collection des joueurs.',
    confirmText: 'Mettre en file', cancelText: 'Annuler',
  })) return
  await submit('event', { scenario: scenario.value, target: target.value })
}

function updateSetting(event: Event, key: string) {
  const value = (event.target as HTMLSelectElement).value
  void submit('settings', { [key]: value === 'inherit' ? null : value === 'on' })
}
</script>

<template>
  <NuxtLayout>
    <div class="page-container season-admin">
      <RunicHeader title="Administration" :subtitle="state?.setId === 'poe2' ? 'Saison Path of Exile 2' : 'Gestion de la saison'" />
      <RunicBox v-if="error" padding="md" variant="error">
        <p>Les données d’administration sont indisponibles.</p>
        <RunicButton size="sm" @click="refresh()">Réessayer</RunicButton>
      </RunicBox>
      <p v-else-if="!state" role="status">Chargement de l’administration…</p>
      <template v-else>
        <RunicTabs :model-value="tab" :tabs="tabs" label="Administration de saison"
          @update:model-value="navigateTo({ query: { tab: $event } })" />
        <RunicBox padding="lg" attached>
          <div class="season-admin__toolbar">
            <RunicButton size="xs" variant="secondary" :disabled="saving || status === 'pending'" @click="refresh()">Actualiser</RunicButton>
            <span v-if="saving" role="status">Enregistrement…</span>
            <span v-else-if="message" role="status">{{ message }}</span>
            <span v-if="failure" role="alert" class="season-admin__error">{{ failure }}</span>
          </div>

          <section v-if="tab === 'registry'" class="season-admin__split" role="tabpanel">
            <div class="season-admin__stack">
              <div class="season-admin__toolbar">
                <label>Rechercher <input v-model="query" type="search" placeholder="Nom ou type de carte"></label>
                <label>Origine <select v-model="setFilter"><option value="all">Toutes</option><option :value="state.setId">Set actif</option><option value="community">Easter eggs</option></select></label>
                <RunicButton size="sm" @click="editCard()">Nouvelle carte</RunicButton>
              </div>
              <p>{{ cards.length }} carte(s)</p>
              <ul class="season-admin__cards">
                <li v-for="card in visibleCards" :key="card.uid">
                  <button type="button" class="season-admin__card" :aria-pressed="draft?.uid === card.uid" @click="editCard(card)">
                    <img :src="card.gameData.img" alt="" width="42" height="42" loading="lazy">
                    <span><strong>{{ card.name }}</strong><small>{{ card.setId === 'community' ? 'Easter egg' : card.itemClass }}</small></span>
                    <span :data-tier="card.tier">{{ card.tier }}</span>
                    <small v-if="!card.enabled">Hors tirage</small>
                  </button>
                </li>
              </ul>
              <div class="season-admin__toolbar">
                <RunicButton size="xs" variant="secondary" :disabled="page === 0" @click="page--">Précédent</RunicButton>
                <span>Page {{ page + 1 }} sur {{ Math.max(1, Math.ceil(cards.length / pageSize)) }}</span>
                <RunicButton size="xs" variant="secondary" :disabled="(page + 1) * pageSize >= cards.length" @click="page++">Suivant</RunicButton>
              </div>
            </div>
            <form v-if="draft" :key="draft.uid" class="season-admin__stack season-admin__editor" @submit.prevent="saveCard">
              <h2>{{ draft.uid ? 'Modifier la carte' : 'Nouvel easter egg' }}</h2>
              <img v-if="localArt || draft.gameData.img" class="season-admin__art" :src="localArt || draft.gameData.img" alt="Aperçu de l’illustration">
              <label>Nom <input v-model="draft.name" required maxlength="140"></label>
              <label v-if="!draft.uid">Identifiant <input v-model="slug" placeholder="Généré à partir du nom" maxlength="70"></label>
              <label>Type <input v-model="draft.itemClass" required maxlength="80"></label>
              <label>Description <textarea v-model="draft.flavourText" rows="3" maxlength="1500" /></label>
              <div class="season-admin__fields">
                <label>Rareté <select v-model="draft.tier"><option v-for="tier in (['T0','T1','T2','T3'] as CardTier[])" :key="tier">{{ tier }}</option></select></label>
                <label>Poids de tirage <input v-model.number="draft.weight" type="number" step="0.0001" min="0.0001" max="100" required></label>
              </div>
              <label>Illustration <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" @change="chooseArt"></label>
              <label class="season-admin__check"><input v-model="draft.enabled" type="checkbox"> Disponible dans les futurs tirages</label>
              <button type="submit" class="season-admin__primary" :disabled="saving || (!draft.uid && !file)">Enregistrer</button>
            </form>
            <p v-else class="season-admin__help">Sélectionne une carte ou ajoute un easter egg.</p>
          </section>

          <section v-else-if="tab === 'players'" class="season-admin__stack" role="tabpanel">
            <h2>Collections et quotas</h2>
            <form class="season-admin__toolbar" @submit.prevent="searchPlayer">
              <label>Pseudo ou identifiant Twitch <input v-model="playerQuery" required maxlength="26"></label>
              <button type="submit" class="season-admin__primary">Rechercher</button>
            </form>
            <p v-if="playerSearched && !players.length">Aucun joueur enregistré.</p>
            <label v-if="players.length > 1">Choisir le compte
              <select v-model="player"><option v-for="match in players" :key="match.twitch_id" :value="match">{{ match.login }} · {{ match.twitch_id }}</option></select>
            </label>
            <template v-if="player">
              <p><strong>{{ player.login }}</strong> · {{ player.cards }} cartes · {{ player.vaal_orbs }} Vaal Orbs · {{ player.remaining }} boosters restants</p>
              <div class="season-admin__toolbar">
                <label>Quantité <input v-model.number="amount" type="number" min="1" max="100"></label>
                <RunicButton size="sm" :disabled="saving || amount < 1 || amount > 10" @click="playerAction('give_boosters')">Ouvrir des boosters du quota</RunicButton>
                <RunicButton size="sm" :disabled="saving || amount < 1 || amount > 100" @click="playerAction('give_vaals')">Créditer des Vaal Orbs</RunicButton>
                <RunicButton size="sm" variant="secondary" :disabled="saving" @click="playerAction('reset_limits')">Renouveler les quotas</RunicButton>
              </div>
              <div v-if="state.backups.length" class="season-admin__toolbar">
                <label>Sauvegarde <select v-model="backupId"><option value="">Choisir</option><option v-for="backup in state.backups" :key="backup.id" :value="backup.id">{{ dateLabel(backup.created_at) }}</option></select></label>
                <RunicButton size="sm" variant="secondary" :disabled="saving || !backupId" @click="playerAction('restore_inventory')">Restaurer la collection</RunicButton>
              </div>
            </template>
          </section>

          <section v-else-if="tab === 'bot'" class="season-admin__stack" role="tabpanel">
            <h2>Bot Twitch</h2>
            <p>{{ botOnline ? (state.bot?.rehearsal ? 'Connecté en répétition privée' : 'Connecté') : 'Aucun signal récent du bot local' }}<span v-if="state.bot"> · dernier signal {{ dateLabel(state.bot.seen_at) }}</span></p>
            <div class="season-admin__fields">
              <label v-for="key in (['chat_boosters', 'chat_vaals', 'chat_events'] as const)" :key="key">{{ settingLabels[key] }}
                <select :value="state.settings[key] === null ? 'inherit' : state.settings[key] ? 'on' : 'off'" :disabled="saving" @change="updateSetting($event, key)">
                  <option value="inherit">Réglage du bot</option><option value="on">Activé</option><option value="off">Désactivé</option>
                </select>
              </label>
            </div>
            <h2>Déclencher un scénario</h2>
            <div class="season-admin__toolbar">
              <label>Scénario <select v-model="scenario"><option value="">Choisir</option><option v-for="entry in data?.scenarios" :key="entry.id" :value="entry.id">{{ entry.title }}</option></select></label>
              <label>Cible facultative <input v-model="target" placeholder="@pseudo" maxlength="26"></label>
              <RunicButton size="sm" :disabled="saving || !scenario || !botOnline || !state.bot?.events_available" @click="queueEvent">Déclencher</RunicButton>
            </div>
            <p v-if="!state.bot?.events_available" class="season-admin__help">Le moteur d’événements doit être disponible sur le bot local.</p>
            <ul v-if="state.requests.length" class="season-admin__log">
              <li v-for="entry in state.requests" :key="entry.id">
                <strong>{{ data?.scenarios.find(item => item.id === entry.scenario)?.title ?? entry.scenario }}</strong>
                <small>{{ statusLabels[entry.status] ?? entry.status }} · {{ dateLabel(entry.created_at) }}</small>
              </li>
            </ul>
            <h2>Derniers événements appliqués</h2>
            <ul v-if="state.events.length" class="season-admin__log">
              <li v-for="entry in state.events" :key="entry.id"><span>{{ entry.summary }}</span><small>{{ dateLabel(entry.applied_at) }}</small></li>
            </ul>
            <p v-else>Aucun événement enregistré.</p>
          </section>

          <section v-else class="season-admin__stack" role="tabpanel">
            <h2>Réglages de saison</h2>
            <div class="season-admin__fields">
              <label v-for="key in (['altar_open', 'activity_visible', 'maintenance'] as const)" :key="key">{{ settingLabels[key] }}
                <select :value="state.settings[key] ? 'on' : 'off'" :disabled="saving" @change="updateSetting($event, key)">
                  <option value="on">Activé</option><option value="off">Désactivé</option>
                </select>
              </label>
            </div>
            <RunicButton to="/altar" size="sm" variant="secondary">Tester les issues à l’Autel</RunicButton>
            <h2>Sauvegardes des collections</h2>
            <RunicButton size="sm" :disabled="saving" @click="submit('backup')">Créer une sauvegarde</RunicButton>
            <ul v-if="state.backups.length" class="season-admin__log">
              <li v-for="entry in state.backups" :key="entry.id">
                <span>{{ dateLabel(entry.created_at) }}</span><a :href="'/api/sets/admin?backup=' + entry.id" :download="'collection-' + entry.id + '.json'">Exporter en JSON</a>
              </li>
            </ul>
            <h2>Journal des actions administrateur</h2>
            <ul v-if="state.audit.length" class="season-admin__log">
              <li v-for="entry in state.audit" :key="entry.request_id"><span>{{ actionLabels[entry.action] ?? entry.action }}</span><small>{{ dateLabel(entry.created_at) }}</small></li>
            </ul>
            <p v-else>Aucune action enregistrée.</p>
          </section>
        </RunicBox>
      </template>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.season-admin { max-width: 1240px; }
.season-admin :is(h2, strong) { color: var(--text-strong, #eadcc4); }
.season-admin h2 { font-family: Cinzel, serif; margin: 0.3rem 0 0; font-size: 1.1rem; }
.season-admin__split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 360px); gap: 1.5rem; }
.season-admin__stack { display: grid; align-content: start; justify-items: start; gap: 0.9rem; min-width: 0; }
.season-admin__toolbar, .season-admin__fields { display: flex; align-items: end; flex-wrap: wrap; gap: 0.75rem; }
.season-admin__toolbar:first-child { margin-bottom: 0.75rem; }
.season-admin__fields > label { flex: 1 1 130px; }
.season-admin__editor { width: 100%; padding: 1rem; border: 1px solid var(--mat-panel-border); background: rgba(8, 7, 6, 0.44); border-radius: var(--mat-radius); }
.season-admin__editor > label, .season-admin__editor > .season-admin__fields { width: 100%; }
.season-admin label { display: grid; gap: 0.3rem; font-size: 0.88rem; color: var(--text-dim, #c0b09a); }
.season-admin :is(input:not([type=checkbox]), select, textarea) {
  width: 100%; min-width: 0; padding: 0.55rem 0.62rem; color: var(--text-strong, #eadcc4);
  background: #100e0b; border: 1px solid var(--mat-panel-border, #59472f); border-radius: 4px; font: inherit;
}
.season-admin .season-admin__check { display: flex; align-items: center; gap: 0.6rem; }
.season-admin__primary { font-family: Cinzel, serif; color: #f3ddbc; padding: 0.6rem 0.85rem; border-radius: 4px; background: #41290f; border: 1px solid #906736; cursor: pointer; }
.season-admin__primary:disabled { opacity: 0.55; cursor: default; }
.season-admin__cards, .season-admin__log { width: 100%; padding: 0; margin: 0; list-style: none; }
.season-admin__card, .season-admin__log li {
  width: 100%; display: flex; align-items: center; gap: 0.65rem; text-align: left; padding: 0.4rem 0.55rem;
  border-bottom: 1px solid var(--mat-panel-border, #493b28); min-height: 48px;
}
.season-admin__card { background: transparent; color: inherit; cursor: pointer; }
.season-admin__card:hover, .season-admin__card[aria-pressed=true] { background: rgba(174, 106, 52, 0.15); }
.season-admin__card img { object-fit: contain; flex: 0 0 42px; }
.season-admin__card small { display: block; color: var(--text-dim, #b6a48b); }
.season-admin__card [data-tier], .season-admin__log :last-child { margin-inline-start: auto; }
.season-admin__card [data-tier=T0] { color: #e6ba58; }
.season-admin__card [data-tier=T1] { color: #c3a2eb; }
.season-admin__card [data-tier=T2] { color: #8dbedf; }
.season-admin__art { width: min(100%, 170px); max-height: 130px; object-fit: contain; }
.season-admin__error { color: #ffad9a; }
.season-admin__help, .season-admin__log small { color: var(--text-dim, #b6a48b); }
@media (max-width: 800px) { .season-admin__split { grid-template-columns: minmax(0, 1fr); } .season-admin__editor { grid-row: 1; } }
</style>
