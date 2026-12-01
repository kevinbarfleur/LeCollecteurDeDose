<script setup lang="ts">
import type { Card, CardTier } from '~/types/card'
import type { SeasonEventDefinition } from '~/types/seasonEvents'
import SeasonEvents from '~/components/admin/SeasonEvents.vue'
import SeasonAdminRoles from '~/components/admin/SeasonAdminRoles.vue'
import SeasonCardPreviews from '~/components/admin/SeasonCardPreviews.vue'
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
type Dashboard = { state: State; cards: CardRow[]; scenarios: SeasonEventDefinition[] }

const navigation = [
  { label: '', views: [
    { value: 'overview', label: 'Vue d’ensemble', icon: 'settings', description: '' },
  ] },
  { label: 'Saison', views: [
    { value: 'registry', label: 'Registre', icon: 'filter', description: 'Ajoute une carte ou modifie sa fiche et ses règles de tirage.' },
    { value: 'altar', label: 'Autel de test', icon: 'altar', description: '' },
    { value: 'players', label: 'Joueurs', icon: 'users', description: 'Retrouve un compte Twitch pour gérer son Coffre et ses quotas.' },
    { value: 'events', label: 'Événements Twitch', icon: 'play', description: 'Choisis un scénario et suis les demandes envoyées au bot.' },
  ] },
  { label: 'Exploitation', views: [
    { value: 'bot', label: 'Bot et commandes', icon: 'twitch', description: 'Vérifie la connexion du bot local et règle les commandes du chat.' },
    { value: 'system', label: 'Réglages du jeu', icon: 'settings', description: 'Gère l’accès à l’Autel, la Chronique et la maintenance.' },
    { value: 'backups', label: 'Sauvegardes', icon: null, description: 'Crée ou télécharge une copie des collections de saison.' },
    { value: 'admins', label: 'Comptes admin', icon: 'users', description: 'Accorde et retire des droits d’administration aux comptes Twitch.' },
    { value: 'audit', label: 'Journal admin', icon: null, description: 'Consulte les dernières modifications faites depuis le panneau.' },
  ] },
] as const
const views = navigation.flatMap(group => [...group.views] as typeof navigation[number]['views'][number][])
const adminLink = (tab: string) => tab === 'overview' ? { path: '/admin' } : { path: '/admin', query: { tab } }
const route = useRoute()
const currentView = computed(() => views.find(entry => entry.value === route.query.tab) ?? navigation[0].views[0])
const tab = computed(() => currentView.value.value)
const sectionHeading = ref<HTMLElement>()
const navigationOpen = ref(false)
const { data, status, error, refresh } = await useFetch<Dashboard>('/api/sets/admin')
const state = computed(() => data.value?.state)

const query = ref('')
const setFilter = ref('all')
const page = ref(0)
const tiers: CardTier[] = ['T0', 'T1', 'T2', 'T3']
const tierFilter = ref('all')
const drawFilter = ref('all')
const pageSize = 12
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const cards = computed(() => (data.value?.cards ?? []).filter(card =>
  (setFilter.value === 'all' || card.setId === setFilter.value)
  && (tierFilter.value === 'all' || card.tier === tierFilter.value)
  && (drawFilter.value === 'all' || card.enabled === (drawFilter.value === 'active'))
  && normalize(card.name + ' ' + card.itemClass + ' ' + card.id).includes(normalize(query.value.trim())),
).sort((a,b) => a.name.localeCompare(b.name, 'fr')))
watch([query, setFilter, tierFilter, drawFilter], () => { page.value = 0 })
watch(cards, value => { page.value = Math.min(page.value, Math.max(0, Math.ceil(value.length / pageSize) - 1)) })
const visibleCards = computed(() => cards.value.slice(page.value * pageSize, (page.value + 1) * pageSize))

const draft = ref<CardRow>()
const editor = ref<HTMLDialogElement>()
const cardForm = ref<HTMLFormElement>()
const cardPreviews = ref<HTMLElement>()

function jumpToCardEditor(area: HTMLElement | undefined) {
  area?.focus({ preventScroll: true })
  area?.scrollIntoView({ block: 'start', behavior: 'instant' })
}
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
  restore_inventory: 'Collection restaurée', event: 'Scénario mis en file', event_messages: 'Annonce Twitch modifiée', admin_role: 'Accès admin modifié',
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

const botSettingKeys = ['chat_boosters', 'chat_vaals', 'chat_events'] as const
const gameSettingKeys = ['altar_open', 'activity_visible'] as const
const settingDescriptions: Record<string, string> = {
  chat_boosters: 'Récupération du quota de boosters depuis le chat.',
  chat_vaals: 'Récupération des demandes d’orbes depuis le chat.',
  chat_events: 'Sélection et déclenchement de scénarios pendant les lives.',
  altar_open: 'Autorise les corruptions qui modifient de vraies cartes.',
  activity_visible: 'Affiche les événements et les rituels sur le site.',
}
const numberLabel = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4 })
const botTitle = computed(() => !botOnline.value ? 'Bot hors ligne' : state.value?.bot?.rehearsal ? 'Répétition privée' : 'Bot connecté')
const eventsReady = computed(() => Boolean(botOnline.value && state.value?.bot?.events_available))
const eventAvailability = computed(() => {
  if (!botOnline.value) return 'Le bot local n’a pas envoyé de signal récent.'
  if (state.value?.bot?.rehearsal) return 'Les événements réels sont suspendus pendant la répétition privée.'
  if (!eventsReady.value) return 'Le moteur d’événements est indisponible sur le bot local.'
  return 'Le bot peut traiter les demandes envoyées depuis le panneau.'
})
const scenarioNames = computed(() => new Map(data.value?.scenarios.map(item => [item.id, item.title])))

watch(tab, async () => {
  navigationOpen.value = false
  message.value = failure.value = ''
  if (import.meta.client) window.scrollTo(0, 0)
  await nextTick()
  if (!editor.value?.open) sectionHeading.value?.focus({ preventScroll: true })
})

async function editCard(card?: CardRow) {
  failure.value = ''
  file.value = undefined
  if (localArt.value) URL.revokeObjectURL(localArt.value)
  localArt.value = ''
  slug.value = ''
  draft.value = card ? { ...card, gameData: { ...card.gameData } } : {
    uid: 0, id: '', setId: 'community', name: '', itemClass: '', tier: 'T3', rarity: 'Unique',
    wikiUrl: '', flavourText: '', gameData: { img: '', weight: 0.6 }, weight: 0.6, enabled: true,
  }
  await nextTick()
  if (editor.value && !editor.value.open) editor.value.showModal()
}

onMounted(() => {
  watch(() => route.query.create, (create) => {
    if (tab.value === 'registry' && create === '1') void editCard()
  }, { immediate: true, flush: 'post' })
})

function closeEditor() {
  if (saving.value) return
  editor.value?.close()
  if (route.query.create === '1') void navigateTo(adminLink('registry'), { replace: true })
  draft.value = undefined
  file.value = undefined
  failure.value = ''
  if (localArt.value) URL.revokeObjectURL(localArt.value)
  localArt.value = ''
}

function clearFilters() {
  query.value = ''
  setFilter.value = tierFilter.value = drawFilter.value = 'all'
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
  if (result) {
    closeEditor()
    if (!card.uid) {
      clearFilters()
      query.value = card.name
    }
  }
}

onBeforeUnmount(() => { if (localArt.value) URL.revokeObjectURL(localArt.value) })

const playerQuery = ref('')
const players = ref<Player[]>([])
const playerSearched = ref(false)
const player = ref<Player>()
const boosterAmount = ref(1)
const orbAmount = ref(1)
const searching = ref(false)
const validBoosterAmount = computed(() => Number.isInteger(boosterAmount.value) && boosterAmount.value >= 1 && boosterAmount.value <= (player.value?.remaining ?? 0))
const validOrbAmount = computed(() => Number.isInteger(orbAmount.value) && orbAmount.value >= 1 && orbAmount.value <= 100)
watch(() => player.value?.twitch_id, () => {
  boosterAmount.value = orbAmount.value = 1
  backupId.value = ''
})
const backupId = ref('')
watch(playerQuery, () => {
  player.value = undefined
  players.value = []
  playerSearched.value = false
})
async function searchPlayer(value = playerQuery.value) {
  if (!value.trim() || searching.value) return
  searching.value = true
  failure.value = ''
  const enteredQuery = playerQuery.value
  try {
    const result = await $fetch<{ players: Player[] }>('/api/sets/admin', { query: { player: value } })
    if (playerQuery.value !== enteredQuery) return
    players.value = result.players
    player.value = players.value.length === 1 ? players.value[0] : undefined
    playerSearched.value = true
  } catch {
    players.value = []
    player.value = undefined
    playerSearched.value = false
    failure.value = 'Recherche du joueur indisponible.'
  } finally { searching.value = false }
}

async function playerAction(action: string) {
  const id = player.value?.twitch_id
  if (!id) return
  const value = { playerId: id, amount: action === 'give_boosters' ? boosterAmount.value : orbAmount.value, backupId: backupId.value }
  if (action === 'reset_limits' && !await confirm({
    title: 'Renouveler les quotas', message: 'Redonner les quotas du jour à ' + player.value?.login + ' ?',
    confirmText: 'Renouveler', cancelText: 'Annuler',
  })) return
  if (action === 'restore_inventory' && !await confirm({
    title: 'Restaurer la collection', message: 'Les cartes de la sauvegarde seront réintégrées avec leur quantité maximale. Les cartes récentes seront conservées.',
    confirmText: 'Restaurer', cancelText: 'Annuler',
  })) return
  if (await submit(action, value)) {
    await searchPlayer(id)
  }
}

async function queueEvent(scenario: string, target: string) {
  return eventsReady.value && Boolean(await submit('event', { scenario, target }))
}

async function saveEventMessages(scenario: string, slot: string, variants: string[]) {
  return Boolean(await submit('event_messages', { scenario, slot, variants }))
}

async function updateSetting(event: Event, key: typeof botSettingKeys[number] | typeof gameSettingKeys[number]) {
  const select = event.target as HTMLSelectElement
  const previous = state.value?.settings[key]
  const value = select.value
  if (!await submit('settings', { [key]: value === 'inherit' ? null : value === 'on' })) {
    select.value = previous === null ? 'inherit' : previous ? 'on' : 'off'
  }
}

async function toggleMaintenance() {
  const maintenance = !state.value?.settings.maintenance
  if (!await confirm({
    title: maintenance ? 'Mettre le jeu en maintenance' : 'Rouvrir le jeu',
    message: maintenance ? 'Les joueurs verront la page de maintenance à la place du jeu.' : 'Les joueurs pourront accéder au jeu.',
    confirmText: maintenance ? 'Mettre en maintenance' : 'Rouvrir',
    cancelText: 'Annuler',
  })) return
  await submit('settings', { maintenance })
}
</script>

<template>
  <NuxtLayout>
    <div class="page-container season-admin">
      <header class="admin-heading">
        <div>
          <p class="admin-context">{{ state?.setId === 'poe2' ? 'Saison Path of Exile 2' : 'Gestion de la saison' }}</p>
          <h1>Administration</h1>
        </div>
        <RunicButton size="sm" variant="secondary" :disabled="saving || status === 'pending'" @click="refresh()">Actualiser</RunicButton>
      </header>

      <RunicBox v-if="error && !state" padding="md" variant="error">
        <p>Les données d’administration sont indisponibles.</p>
        <RunicButton size="sm" @click="refresh()">Réessayer</RunicButton>
      </RunicBox>
      <p v-else-if="!state" role="status">Chargement de l’administration…</p>
      <div v-else class="admin-layout">
        <nav class="admin-nav" aria-label="Administration de saison">
          <button type="button" class="admin-nav__toggle" aria-controls="admin-navigation-sections"
            :aria-expanded="navigationOpen" @click="navigationOpen = !navigationOpen">
            <span><small>Sections admin</small><strong>{{ currentView.label }}</strong></span>
            <RunicIcon :name="navigationOpen ? 'chevron-up' : 'chevron-down'" size="sm" />
          </button>
          <div id="admin-navigation-sections" class="admin-nav__sections" :class="{ 'is-expanded': navigationOpen }">
            <div v-for="group in navigation" :key="group.label" class="admin-nav__group">
              <p v-if="group.label">{{ group.label }}</p>
              <NuxtLink v-for="view in group.views" :key="view.value" :to="adminLink(view.value)"
                :aria-current="tab === view.value ? 'page' : undefined" @click="navigationOpen = false">
                <RunicIcon v-if="view.icon" :name="view.icon" size="sm" />
                <span>{{ view.label }}</span>
              </NuxtLink>
            </div>
          </div>
        </nav>

        <div class="admin-workspace">
          <div class="admin-section-heading">
            <div>
              <h2 ref="sectionHeading" tabindex="-1">{{ currentView.label }}</h2>
              <p v-if="currentView.description">{{ currentView.description }}</p>
            </div>
            <RunicButton v-if="tab === 'registry'" size="sm" aria-label="Ajouter une carte" @click="editCard()">Ajouter une carte</RunicButton>
            <RunicButton v-if="tab === 'system'" :to="adminLink('altar')" size="sm" variant="secondary">Autel de test</RunicButton>
          </div>
          <div v-if="saving || message || failure" class="admin-feedback" :class="{ 'admin-feedback--error': failure }">
            <p v-if="failure" role="alert">{{ failure }}</p>
            <p v-else role="status">{{ saving ? 'Enregistrement en cours…' : message }}</p>
          </div>

          <template v-if="tab === 'overview'">
            <div class="admin-actions">
              <NuxtLink class="admin-shortcut" :to="{ path: '/admin', query: { tab: 'registry', create: '1' } }">
                <strong>Ajouter une carte <span aria-hidden="true">→</span></strong>
                <span>Créer un easter egg et choisir son illustration.</span>
              </NuxtLink>
              <NuxtLink class="admin-shortcut" :to="adminLink('players')">
                <strong>Gérer un joueur <span aria-hidden="true">→</span></strong>
                <span>Retrouver sa collection, ses boosters et ses orbes.</span>
              </NuxtLink>
              <NuxtLink class="admin-shortcut" :to="adminLink('events')">
                <strong>Déclencher un événement <span aria-hidden="true">→</span></strong>
                <span>Choisir un scénario et suivre son résultat.</span>
              </NuxtLink>
              <NuxtLink class="admin-shortcut" :to="adminLink('altar')">
                <strong>Autel de test <span aria-hidden="true">→</span></strong>
                <span>Essayer les issues de corruption sur des cartes fictives.</span>
              </NuxtLink>
            </div>
            <section class="admin-panel" aria-labelledby="admin-season-heading">
              <h3 id="admin-season-heading">État de la saison</h3>
              <dl class="admin-metrics">
                <div><dt>Cartes au Registre</dt><dd>{{ data?.cards.length ?? 0 }}</dd></div>
                <div><dt>Autel réel</dt><dd>{{ state.settings.altar_open ? 'Ouvert' : 'Fermé' }}</dd></div>
                <div><dt>Bot Twitch</dt><dd>{{ botTitle }}</dd></div>
              </dl>
            </section>
          </template>

          <section v-else-if="tab === 'registry'" class="admin-panel admin-registry" aria-label="Cartes du Registre">
            <div class="admin-filters">
              <label>Rechercher une carte <input v-model="query" type="search" placeholder="Nom, type ou identifiant"></label>
              <label>Origine
                <select v-model="setFilter"><option value="all">Toutes</option><option :value="state.setId">Set actif</option><option value="community">Easter eggs</option></select>
              </label>
              <label>Rareté
                <select v-model="tierFilter"><option value="all">Toutes</option><option v-for="tier in tiers" :key="tier" :value="tier">{{ tier }}</option></select>
              </label>
              <label>Disponibilité
                <select v-model="drawFilter"><option value="all">Toutes</option><option value="active">En tirage</option><option value="inactive">Hors tirage</option></select>
              </label>
            </div>
            <template v-if="visibleCards.length">
              <table class="admin-table">
                <thead><tr><th scope="col">Carte</th><th scope="col">Rang</th><th scope="col" class="admin-table__weight">Poids</th><th scope="col" class="admin-table__draw">Tirage</th><th scope="col"><span class="sr-only">Action</span></th></tr></thead>
                <tbody>
                  <tr v-for="card in visibleCards" :key="card.uid">
                    <td>
                      <div class="admin-card-name">
                        <span class="admin-card-name__art"><img :src="card.gameData.img" alt="" width="44" height="44" loading="lazy"></span>
                        <div><strong>{{ card.name }}</strong><small>{{ card.setId === 'community' ? 'Easter egg' : card.itemClass }}<span v-if="!card.enabled" class="admin-card-name__mobile-status"> · Hors tirage</span></small></div>
                      </div>
                    </td>
                    <td><span class="admin-rank" :data-tier="card.tier">{{ card.tier }}</span></td>
                    <td class="admin-table__weight">{{ numberLabel.format(card.weight) }}</td>
                    <td class="admin-table__draw"><span :class="['admin-state', card.enabled ? 'is-positive' : '']">{{ card.enabled ? 'En tirage' : 'Hors tirage' }}</span></td>
                    <td><button class="admin-row-action" type="button" :aria-label="'Modifier ' + card.name" @click="editCard(card)">Modifier</button></td>
                  </tr>
                </tbody>
              </table>
              <div class="admin-pagination">
                <span aria-live="polite">{{ page * pageSize + 1 }}–{{ Math.min((page + 1) * pageSize, cards.length) }} sur {{ cards.length }} cartes</span>
                <div>
                  <button type="button" class="admin-row-action" :disabled="page === 0" @click="page--">Précédent</button>
                  <button type="button" class="admin-row-action" :disabled="(page + 1) * pageSize >= cards.length" @click="page++">Suivant</button>
                </div>
              </div>
            </template>
            <div v-else class="admin-empty">
              <strong>Aucune carte trouvée</strong>
              <p>Essaie un autre nom ou enlève les filtres.</p>
              <button type="button" class="admin-row-action" @click="clearFilters">Effacer les filtres</button>
            </div>
          </section>

          <template v-else-if="tab === 'players'">
            <section class="admin-panel" aria-label="Recherche de joueur">
              <form class="admin-inline" @submit.prevent="searchPlayer()">
                <label class="admin-grow">Compte Twitch <input v-model="playerQuery" type="search" placeholder="Pseudo ou identifiant Twitch" required maxlength="26"></label>
                <button type="submit" class="admin-submit" :disabled="searching">{{ searching ? 'Recherche…' : 'Rechercher' }}</button>
              </form>
              <div v-if="playerSearched && !players.length" class="admin-empty">
                <strong>Aucun joueur trouvé</strong><p>Vérifie le pseudo ou essaie l’identifiant Twitch.</p>
              </div>
              <label v-else-if="players.length > 1">Plusieurs comptes correspondent
                <select v-model="player"><option :value="undefined" disabled>Choisir le joueur</option><option v-for="match in players" :key="match.twitch_id" :value="match">{{ match.login }} · {{ match.twitch_id }}</option></select>
              </label>
            </section>
            <template v-if="player">
              <section class="admin-panel admin-player-summary" aria-label="Compte sélectionné">
                <div class="admin-inline admin-inline--between">
                  <h3>{{ player.login }}</h3>
                  <small>Identifiant Twitch {{ player.twitch_id }}</small>
                </div>
                <dl class="admin-metrics">
                  <div><dt>Cartes dans le Coffre</dt><dd>{{ player.cards }}</dd></div>
                  <div><dt>Boosters restants aujourd’hui</dt><dd>{{ player.remaining }}</dd></div>
                  <div><dt>Vaal Orbs</dt><dd>{{ player.vaal_orbs }}</dd></div>
                </dl>
              </section>
              <div class="admin-panels">
                <section class="admin-panel">
                  <h3>Ouvrir des boosters</h3>
                  <p class="admin-muted">Les boosters ouverts sont déduits du quota de ce joueur.</p>
                  <div class="admin-inline">
                    <label class="admin-quantity">Nombre de boosters <input v-model.number="boosterAmount" type="number" min="1" :max="Math.max(1, player.remaining)" :disabled="!player.remaining"></label>
                    <RunicButton size="sm" :disabled="saving || !validBoosterAmount" @click="playerAction('give_boosters')">Ouvrir</RunicButton>
                  </div>
                  <p v-if="!player.remaining" class="admin-muted">Le quota du jour est épuisé.</p>
                </section>
                <section class="admin-panel">
                  <h3>Créditer des Vaal Orbs</h3>
                  <p class="admin-muted">Les orbes sont ajoutées directement au solde du joueur.</p>
                  <div class="admin-inline">
                    <label class="admin-quantity">Nombre d’orbes <input v-model.number="orbAmount" type="number" min="1" max="100"></label>
                    <RunicButton size="sm" :disabled="saving || !validOrbAmount" @click="playerAction('give_vaals')">Créditer</RunicButton>
                  </div>
                </section>
              </div>
              <details class="admin-panel admin-disclosure">
                <summary>Quota et restauration</summary>
                <div class="admin-settings-row">
                  <div><h3>Renouveler les quotas</h3><p>Rend les quotas du jour à ce joueur en conservant ses cartes et orbes.</p></div>
                  <RunicButton size="sm" variant="secondary" :disabled="saving" @click="playerAction('reset_limits')">Renouveler</RunicButton>
                </div>
                <div class="admin-settings-row">
                  <div><h3>Restaurer la collection</h3><p>Réintègre les cartes de la sauvegarde et conserve les acquis récents.</p></div>
                  <div v-if="state.backups.length" class="admin-inline">
                    <label>Sauvegarde <select v-model="backupId"><option value="">Choisir</option><option v-for="backup in state.backups" :key="backup.id" :value="backup.id">{{ dateLabel(backup.created_at) }}</option></select></label>
                    <RunicButton size="sm" variant="secondary" :disabled="saving || !backupId" @click="playerAction('restore_inventory')">Restaurer</RunicButton>
                  </div>
                  <NuxtLink v-else :to="adminLink('backups')">Aller aux sauvegardes →</NuxtLink>
                </div>
              </details>
            </template>
          </template>

          <SeasonEvents v-else-if="tab === 'events'" :scenarios="data?.scenarios ?? []"
            :ready="eventsReady" :bot-title="botTitle" :availability="eventAvailability" :busy="saving"
            :save="saveEventMessages" :launch="queueEvent">
            <template #history>
              <div class="admin-panels">
                <section class="admin-panel">
                  <h3>Suivi des demandes</h3>
                  <ul v-if="state.requests.length" class="admin-log">
                    <li v-for="entry in state.requests" :key="entry.id">
                      <div><strong>{{ scenarioNames.get(entry.scenario) ?? entry.scenario }}</strong><small>{{ entry.target_login ? '@' + entry.target_login : 'Cible automatique' }} · {{ dateLabel(entry.created_at) }}</small></div>
                      <span class="admin-state" :class="{ 'is-positive': entry.status === 'applied', 'is-pending': entry.status === 'queued' }">{{ statusLabels[entry.status] ?? entry.status }}</span>
                    </li>
                  </ul>
                  <p v-else class="admin-muted">Aucune demande envoyée depuis le panneau.</p>
                </section>
                <section class="admin-panel">
                  <h3>Événements appliqués</h3>
                  <ul v-if="state.events.length" class="admin-log">
                    <li v-for="entry in state.events" :key="entry.id"><div><strong>{{ scenarioNames.get(entry.scenario) ?? entry.scenario }}</strong><p>{{ entry.summary }}</p><small>{{ dateLabel(entry.applied_at) }}</small></div></li>
                  </ul>
                  <p v-else class="admin-muted">Aucun événement enregistré pour l’instant.</p>
                </section>
              </div>
            </template>
          </SeasonEvents>

          <template v-else-if="tab === 'bot'">
            <section class="admin-panel">
              <h3>Connexion Twitch</h3>
              <div class="admin-inline"><span class="admin-state" :class="{ 'is-positive': botOnline }">{{ botTitle }}</span>
                <small v-if="state.bot" class="admin-muted">Dernier signal le {{ dateLabel(state.bot.seen_at) }}</small></div>
              <p class="admin-muted">{{ eventAvailability }}</p>
            </section>
            <section class="admin-panel">
              <h3>Commandes et automatisation</h3>
              <label v-for="key in botSettingKeys" :key="key" class="admin-settings-row">
                <span><strong>{{ settingLabels[key] }}</strong><small>{{ settingDescriptions[key] }}</small></span>
                <select :value="state.settings[key] === null ? 'inherit' : state.settings[key] ? 'on' : 'off'" :disabled="saving" @change="updateSetting($event, key)">
                  <option value="inherit">Réglage du bot</option><option value="on">Activé</option><option value="off">Désactivé</option>
                </select>
              </label>
            </section>
          </template>

          <SeasonAdminRoles v-else-if="tab === 'admins'" @change="refresh()" />

          <template v-else-if="tab === 'system'">
            <section class="admin-panel">
              <h3>Disponibilité du jeu</h3>
              <label v-for="key in gameSettingKeys" :key="key" class="admin-settings-row">
                <span><strong>{{ settingLabels[key] }}</strong><small>{{ settingDescriptions[key] }}</small></span>
                <select :value="state.settings[key] ? 'on' : 'off'" :disabled="saving" @change="updateSetting($event, key)">
                  <option value="on">Activé</option><option value="off">Désactivé</option>
                </select>
              </label>
              <div class="admin-settings-row">
                <div><h3>Maintenance</h3><p>{{ state.settings.maintenance ? 'Les joueurs voient la page de maintenance.' : 'Ferme le jeu aux joueurs pendant une intervention.' }}</p></div>
                <RunicButton size="sm" variant="secondary" :disabled="saving" @click="toggleMaintenance()">{{ state.settings.maintenance ? 'Rouvrir le jeu' : 'Mettre en maintenance' }}</RunicButton>
              </div>
            </section>
          </template>

          <section v-else-if="tab === 'backups'" class="admin-panel">
            <div class="admin-inline admin-inline--between">
              <h3>Sauvegardes des collections</h3>
              <RunicButton size="sm" :disabled="saving" @click="submit('backup')">Créer une sauvegarde</RunicButton>
            </div>
            <ul v-if="state.backups.length" class="admin-log">
              <li v-for="entry in state.backups" :key="entry.id">
                <strong>{{ dateLabel(entry.created_at) }}</strong>
                <a class="admin-row-action" :href="'/api/sets/admin?backup=' + entry.id" :download="'collection-' + entry.id + '.json'">Télécharger le JSON</a>
              </li>
            </ul>
            <p v-else class="admin-muted">Aucune sauvegarde disponible.</p>
            <p class="admin-muted">Pour restaurer une collection, <NuxtLink :to="adminLink('players')">retrouve le joueur dans l’onglet Joueurs</NuxtLink>.</p>
          </section>

          <section v-else class="admin-panel">
            <h3>Dernières actions enregistrées</h3>
            <ul v-if="state.audit.length" class="admin-log">
              <li v-for="entry in state.audit" :key="entry.request_id"><strong>{{ actionLabels[entry.action] ?? entry.action }}</strong><small>{{ dateLabel(entry.created_at) }}</small></li>
            </ul>
            <p v-else class="admin-muted">Aucune action enregistrée pour l’instant.</p>
          </section>
        </div>
      </div>

      <dialog ref="editor" class="admin-dialog" aria-labelledby="admin-editor-title" @cancel.prevent="closeEditor()">
        <template v-if="draft">
          <div class="admin-dialog__heading">
            <div><p class="admin-context">Registre · {{ draft.setId === 'community' ? 'Easter egg' : 'Set actif' }}</p><h2 id="admin-editor-title">{{ draft.uid ? 'Modifier la carte' : 'Ajouter un easter egg' }}</h2></div>
            <div class="admin-dialog__controls">
              <button type="button" class="admin-row-action admin-dialog__jump" @click="jumpToCardEditor(cardPreviews)">Aperçus</button>
              <button type="button" class="admin-close" aria-label="Fermer l’éditeur" :disabled="saving" @click="closeEditor()"><RunicIcon name="close" /></button>
            </div>
          </div>
          <div class="admin-dialog__body">
            <form id="admin-card-form" ref="cardForm" :key="draft.uid" class="admin-dialog__form" tabindex="-1" aria-label="Fiche de la carte" @submit.prevent="saveCard">
              <div v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</div>
              <fieldset>
                <legend>Fiche de la carte</legend>
                <div class="admin-form-grid">
                  <label>Nom <input v-model="draft.name" autofocus required maxlength="140"></label>
                  <label>Type <input v-model="draft.itemClass" required maxlength="80"></label>
                  <label class="admin-span">Description <textarea v-model="draft.flavourText" rows="2" maxlength="1500" /></label>
                  <label v-if="!draft.uid" class="admin-span">Identifiant personnalisé <input v-model="slug" placeholder="Facultatif, généré à partir du nom" maxlength="70"></label>
                </div>
              </fieldset>
              <fieldset>
                <legend>Illustration</legend>
                <div class="admin-upload">
                  <span class="admin-upload__preview"><img v-if="localArt || draft.gameData.img" :src="localArt || draft.gameData.img" alt="Aperçu de l’illustration"><span v-else>Sans image</span></span>
                  <label class="admin-file">
                    <span>{{ draft.uid ? 'Remplacer l’illustration' : 'Choisir une illustration' }}</span>
                    <input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif" @change="chooseArt">
                    <span class="admin-file__selection"><span class="admin-row-action" aria-hidden="true">Choisir un fichier</span><small>{{ file?.name ?? 'Aucun fichier sélectionné' }}</small></span>
                    <small>PNG, JPEG, WebP ou GIF · 2 Mo maximum</small>
                  </label>
                </div>
              </fieldset>
              <fieldset>
                <legend>Règles de tirage</legend>
                <div class="admin-form-grid">
                  <label>Rareté <select v-model="draft.tier"><option v-for="tier in tiers" :key="tier">{{ tier }}</option></select></label>
                  <label>Poids de tirage <input v-model.number="draft.weight" type="number" step="0.0001" min="0.0001" max="100" required></label>
                  <label class="admin-check admin-span"><input v-model="draft.enabled" type="checkbox"> Inclure dans les prochains tirages</label>
                </div>
              </fieldset>
            </form>
            <section ref="cardPreviews" class="admin-dialog__previews" tabindex="-1" aria-label="Prévisualisations de la carte">
              <button type="button" class="admin-row-action admin-dialog__jump" @click="jumpToCardEditor(cardForm)">Retour à la fiche</button>
              <SeasonCardPreviews :key="draft.uid" :card="draft" :illustration="localArt" />
            </section>
          </div>
          <div class="admin-dialog__footer">
            <RunicButton size="sm" variant="secondary" :disabled="saving" @click="closeEditor()">Annuler</RunicButton>
            <button type="submit" form="admin-card-form" class="admin-submit" :disabled="saving || (!draft.uid && !file)">{{ saving ? 'Enregistrement…' : 'Enregistrer la carte' }}</button>
          </div>
        </template>
      </dialog>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.season-admin {
  --admin-border: rgba(144, 111, 73, .31);
  --admin-text: var(--text-strong, #ece3d3);
  --admin-muted: var(--text-dim, #a89e8f);
  --admin-accent: var(--bronze-glow, #e8a764);
  --admin-focus: #e2a76e;
  max-width: 1280px;
  color: var(--text-body, #cfc5b5);
  font-family: var(--font-body, system-ui), sans-serif;
  font-size: .92rem;
}
.season-admin :is(h1, h2, h3, strong, legend) { color: var(--admin-text); }
.season-admin :is(p, dl, h1, h2, h3) { margin: 0; }
.season-admin :is(button, a, input, select, textarea):focus-visible {
  outline: 2px solid var(--admin-focus);
  outline-offset: 3px;
}
.admin-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: .75rem;
  padding: .35rem 0 1.15rem;
  border-bottom: 1px solid var(--admin-border);
  margin-bottom: 1.25rem;
}
.admin-context { color: var(--admin-accent); font: 600 .73rem/1.35 Cinzel, serif; letter-spacing: .07em; }
.admin-heading h1 { font: 750 clamp(1.35rem, 3.2vw, 2.45rem)/1.16 Cinzel, serif; margin-top: .32rem; }
.admin-layout {
  display: grid;
  grid-template-columns: minmax(185px, 218px) minmax(0, 1fr);
  align-items: start;
  gap: clamp(1rem, 2.8vw, 2rem);
}
.admin-nav {
  position: sticky;
  top: calc(var(--app-header-height, 64px) + 35px);
  display: grid;
  gap: .85rem;
  min-width: 0;
  padding: .75rem;
  border: 1px solid var(--admin-border);
  border-radius: 6px;
  background: var(--mat-panel-face);
}
.admin-nav__toggle { display: none; }
.admin-nav__sections { display: grid; gap: .85rem; min-width: 0; }
.admin-nav__group { display: grid; gap: .17rem; min-width: 0; }
.admin-nav__group + .admin-nav__group { padding-top: .75rem; border-top: 1px solid var(--admin-border); }
.admin-nav__group p { padding: 0 .58rem .25rem; color: var(--admin-muted); font: 650 .67rem/1.35 Cinzel, serif; letter-spacing: .075em; }
.admin-nav a {
  position: relative;
  min-width: 0;
  min-height: 2.4rem;
  display: grid;
  grid-template-columns: 1rem minmax(0, 1fr);
  align-items: center;
  gap: .55rem;
  padding: .45rem .64rem;
  border: 1px solid transparent;
  border-radius: 4px;
  color: var(--text-body);
  font-weight: 580;
  text-decoration: none;
}
.admin-nav a:hover { background: rgba(172, 117, 62, .1); color: var(--admin-text); }
.admin-nav a[aria-current=page] { border-color: #785334; color: #ffdeaf; background: linear-gradient(90deg, #342518, #251c15); }
.admin-nav :deep(svg) { flex-shrink: 0; opacity: .8; }
.admin-nav a span { grid-column: 2; }
.admin-workspace { display: grid; gap: 1rem; min-width: 0; }
.admin-section-heading { display: flex; justify-content: space-between; align-items: center; gap: .65rem 1rem; flex-wrap: wrap; }
.admin-section-heading h2, .admin-dialog h2 { font: 730 clamp(1.1rem, 2vw, 1.62rem)/1.25 Cinzel, serif; }
.admin-section-heading h2:focus { outline: none; }
.admin-section-heading p { margin-top: .34rem; color: var(--admin-muted); }
.admin-panel, .admin-shortcut {
  min-width: 0;
  padding: clamp(.85rem, 2vw, 1.25rem);
  border: 1px solid var(--admin-border);
  border-radius: 6px;
  background: var(--mat-panel-face);
  box-shadow: inset 0 1px 0 var(--mat-panel-edge, transparent), 0 9px 22px #0003;
}
.admin-panel { display: grid; gap: .65rem; align-content: start; }
.admin-panel h3 { font: 700 1rem/1.35 Cinzel, serif; }
.admin-actions, .admin-panels { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .8rem; }
.admin-shortcut { display: grid; align-content: start; gap: .4rem; text-decoration: none; text-align: left; color: var(--admin-muted); }
.admin-shortcut strong { display: flex; gap: .65rem; align-items: baseline; justify-content: space-between; font: 750 1rem/1.35 Cinzel, serif; }
.admin-shortcut strong span { color: var(--admin-accent); }
.admin-shortcut:hover { border-color: var(--mat-rim-hover); background: linear-gradient(135deg, #2b2117, #181411); }
.admin-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .6rem; }
.admin-metrics > div { background: #0c0b09aa; border: 1px solid var(--admin-border); padding: .7rem .75rem; border-radius: 4px; }
.admin-metrics dt { color: var(--admin-muted); font-size: .78rem; }
.admin-metrics dd { margin: .28rem 0 0; color: var(--admin-text); font-weight: 700; font-size: 1.02rem; }
.admin-player-summary { gap: .45rem; padding-block: .7rem; }
.admin-player-summary .admin-metrics > div { padding-block: .45rem; }
.admin-feedback, .admin-notice {
  display: grid; justify-items: start; gap: .26rem;
  background: #221b13; color: #e9cda6;
  border: 1px solid #73532f; border-left: 3px solid #b27b46;
  border-radius: 4px; padding: .65rem .82rem;
}
.admin-feedback--error { color: #ffb6a4; background: #261615; border-color: #854737; }
.admin-muted, .admin-panel small { color: var(--admin-muted); }
.admin-panel :is(a, small), .admin-notice a { overflow-wrap: anywhere; }
.admin-panel a:not(.admin-row-action), .admin-notice a { color: var(--admin-accent); text-underline-offset: .17em; }
.admin-inline { display: flex; align-items: flex-end; gap: .58rem .7rem; flex-wrap: wrap; min-width: 0; }
.admin-inline--between { justify-content: space-between; align-items: center; }
.admin-grow { flex: 1 1 200px; min-width: 0; }
.admin-quantity { flex: 1 1 130px; }
.season-admin label { display: grid; gap: .3rem; color: var(--admin-text); font-weight: 590; font-size: .83rem; min-width: 0; }
.season-admin :is(input:not([type=checkbox]), select, textarea) {
  color: var(--admin-text); font: inherit; font-weight: 450; color-scheme: dark;
  background: var(--mat-groove); border: 1px solid var(--admin-border); border-radius: 4px;
  width: 100%; min-width: 0; min-height: 2.38rem; padding: .45rem .62rem;
}
.admin-file__selection { display: flex; align-items: center; flex-wrap: wrap; gap: .28rem .5rem; }
.admin-file__selection > small { overflow-wrap: anywhere; }
.admin-file { cursor: pointer; }
.admin-file:focus-within .admin-row-action { outline: 2px solid var(--admin-focus); outline-offset: 3px; }
.season-admin .admin-file input[type=file] { width: 1px; min-height: 0; padding: 0; }
.season-admin input::placeholder { color: var(--admin-muted); opacity: .88; }
.season-admin :is(input, select, button):disabled { opacity: .52; cursor: default; }
.admin-submit, .admin-row-action { min-height: 2.25rem; border-radius: 4px; padding: .4rem .67rem; text-decoration: none; font-weight: 650; }
.admin-submit { color: var(--mat-primary-text); border: 1px solid var(--mat-primary-rim); background: var(--mat-primary-face); }
.admin-submit:hover:not(:disabled) { background: var(--mat-primary-face-hover); }
.admin-row-action { display: inline-flex; align-items: center; color: #edcc9d; border: 1px solid var(--admin-border); background: #1c1711; }
.admin-row-action:hover:not(:disabled) { background: #2d2117; border-color: var(--mat-rim-hover); }
.admin-filters { display: grid; grid-template-columns: minmax(0, 2fr) repeat(3, minmax(0, 1fr)); gap: .55rem; margin-bottom: .25rem; }
.admin-table { width: 100%; border-collapse: collapse; text-align: left; }
.admin-table :is(th, td) { padding: .44rem .5rem; border-bottom: 1px solid var(--admin-border); }
.admin-table th { font-weight: 650; font-size: .75rem; color: var(--admin-muted); }
.admin-table tbody tr:hover { background: rgba(157, 105, 45, .065); }
.admin-table td:last-child { text-align: right; width: 1%; }
.admin-card-name { display: flex; align-items: center; gap: .55rem; overflow-wrap: anywhere; }
.admin-card-name small { display: block; font-size: .73rem; }
.admin-card-name__art {
  display: grid; place-items: center; border: 1px solid #57412b;
  background: #0c0b0a; width: 42px; height: 42px; border-radius: 4px; flex: 0 0 42px;
}
.admin-card-name__art img { max-width: 90%; max-height: 90%; object-fit: contain; }
.admin-card-name__mobile-status { display: none; }
.admin-rank, .admin-state { display: inline-block; font-size: .73rem; border: 1px solid var(--admin-border); border-radius: 4px; padding: .18rem .42rem; }
.admin-rank[data-tier=T0] { color: #f0c05e; border-color: #6b5229; background: #2c2313; }
.admin-rank[data-tier=T1] { color: #d7b1f3; border-color: #533c64; background: #23182e; }
.admin-rank[data-tier=T2] { color: #add5f2; border-color: #375570; background: #14222b; }
.admin-state { color: var(--admin-muted); background: #0d0b09; }
.admin-state.is-positive { color: #b6d0a6; border-color: #485e3e; background: #1a2518; }
.admin-state.is-pending { color: #eac280; border-color: #715432; background: #2a1e12; }
.admin-pagination { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .45rem .75rem; }
.admin-pagination > div { display: flex; gap: .35rem; }
.admin-pagination > span { font-size: .78rem; color: var(--admin-muted); }
.admin-empty { padding: 1.25rem .25rem; display: grid; justify-items: start; gap: .45rem; }
.admin-empty p, .admin-settings-row :is(small, p) { color: var(--admin-muted); }
.admin-settings-row {
  display: flex !important; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .5rem 1.25rem;
  padding-block: .7rem; border-top: 1px solid var(--admin-border);
}
.admin-settings-row :is(small, p) { display: block; margin-top: .2rem; }
.admin-settings-row select { width: auto; min-width: 9.5rem; }
.admin-settings-row h3 { font-size: .89rem; }
.admin-disclosure summary { cursor: pointer; color: var(--admin-text); font-weight: 675; }
.admin-disclosure[open] summary { margin-bottom: .5rem; }
.admin-log { margin: 0; padding: 0; list-style: none; }
.admin-log li {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
  gap: .4rem .7rem; padding: .65rem 0; border-top: 1px solid var(--admin-border);
}
.admin-log small { display: block; }
.admin-log p { overflow-wrap: anywhere; }
.admin-dialog {
  color: var(--admin-text);
  border: 1px solid #856241;
  border-radius: 8px;
  width: min(1210px, calc(100vw - 28px));
  max-width: none;
  max-height: calc(100dvh - 24px);
  padding: 0;
  inset: 0;
  margin: auto;
  background: #16120e;
  box-shadow: 0 24px 80px #000c;
}
.admin-dialog[open] { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
.admin-dialog::backdrop { background: rgba(4, 3, 2, .78); }
.admin-dialog__heading, .admin-dialog__footer { display: flex; align-items: center; min-width: 0; gap: .6rem; padding: .85rem 1rem; background: #201810; }
.admin-dialog__heading { justify-content: space-between; border-bottom: 1px solid var(--admin-border); }
.admin-dialog__heading h2 { margin-top: .22rem; }
.admin-dialog__footer { justify-content: flex-end; border-top: 1px solid var(--admin-border); }
.admin-close { display: grid; place-items: center; border: 1px solid var(--admin-border); border-radius: 4px; aspect-ratio: 1; width: 2.35rem; color: var(--admin-text); }
.admin-dialog__body {
  display: grid;
  grid-template-columns: minmax(0, .86fr) minmax(0, 1.14fr);
  align-items: start;
  gap: clamp(.85rem, 2vw, 1.45rem);
  overflow: auto;
  padding: 1rem;
  overscroll-behavior: contain;
}
.admin-dialog__form { display: grid; align-content: start; gap: .85rem; min-width: 0; }
.admin-dialog__previews { position: sticky; top: 0; min-width: 0; }
.admin-dialog__controls { display: flex; align-items: center; gap: .45rem; }
.admin-dialog .admin-dialog__jump { display: none; }
@media (max-width: 850px) {
  .admin-dialog__body { grid-template-columns: minmax(0, 1fr); align-content: start; }
  .admin-dialog__previews { position: static; }
  .admin-dialog .admin-dialog__jump { display: inline-flex; }
  .admin-dialog__previews .admin-dialog__jump { margin-bottom: .6rem; }
}
@media (max-height: 695px) {
  .admin-dialog__previews { position: static; }
}
.admin-dialog fieldset { border: 1px solid var(--admin-border); min-width: 0; border-radius: 4px; padding: .6rem .75rem .75rem; }
.admin-dialog legend { padding: 0 .35rem; font: 700 .82rem/1.3 Cinzel, serif; }
.admin-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .65rem; }
.admin-span { grid-column: 1 / -1; }
.admin-upload { display: grid; grid-template-columns: 90px minmax(0, 1fr); align-items: center; gap: .75rem; }
.admin-upload__preview {
  display: grid; place-items: center; width: 90px; height: 75px;
  background: #0b0907; border: 1px solid var(--admin-border);
  border-radius: 4px; color: var(--admin-muted); font-size: .76rem;
}
.admin-upload__preview img { width: 100%; height: 73px; object-fit: contain; }
.admin-upload small { font-size: .74rem; color: var(--admin-muted); }
.season-admin .admin-check { display: flex; align-items: center; gap: .5rem; }
.admin-check input { accent-color: #ba8049; }
@media (max-width: 820px) {
  .admin-layout { grid-template-columns: minmax(0, 1fr); gap: 1rem; }
  .admin-nav { position: static; gap: 0; padding: .3rem; }
  .admin-nav__toggle { display: flex; justify-content: space-between; align-items: center; gap: .7rem; width: 100%; padding: .5rem .65rem; text-align: left; }
  .admin-nav__toggle small { display: block; color: var(--admin-muted); margin-bottom: .14rem; }
  .admin-nav__sections { display: none; padding: .2rem .25rem .4rem; }
  .admin-nav__sections.is-expanded { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: .5rem; }
  .admin-nav__group { align-content: start; }
  .admin-nav__group:first-child { grid-column: 1/-1; }
  .admin-nav__group + .admin-nav__group { padding-top: .45rem; }
  .admin-nav a { min-height: 2.55rem; }
}
@media (max-width: 550px) {
  .admin-panels { grid-template-columns: minmax(0, 1fr); }
  .admin-filters { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .admin-table__weight, .admin-table__draw { display: none; }
  .admin-card-name__mobile-status { display: inline; }
  .admin-table :is(th, td) { padding-inline: .24rem; }
  .admin-table .admin-row-action { padding-inline: .38rem; font-size: .77rem; }
  .admin-card-name__art { width: 30px; height: 34px; flex-basis: 30px; }
  .admin-actions { gap: .5rem; }
  .admin-shortcut { padding: .6rem; }
  .admin-shortcut strong { font-size: .83rem; gap: .3rem; }
  .admin-shortcut > span { font-size: .78rem; }
  .admin-metrics { gap: .35rem; }
  .admin-metrics > div { padding: .45rem; }
  .admin-metrics dt { font-size: .7rem; }
  .admin-metrics dd { font-size: .87rem; }
  .admin-heading { margin-bottom: .85rem; }
  .admin-heading :deep(.runic-button) { padding-inline: .5rem; }
  .admin-dialog .admin-dialog__heading,
  .admin-dialog .admin-dialog__footer { padding: .62rem .7rem; }
  .admin-dialog__body { padding: .7rem; }
  .admin-dialog .admin-dialog__jump { padding-inline: .5rem; }
}
@media (max-width: 360px) {
  .admin-card-name__art { display: none; }
  .admin-nav a { font-size: .83rem; padding-inline: .4rem; grid-template-columns: minmax(0,1fr); }
  .admin-nav a span { grid-column: 1; }
  .admin-nav a :deep(svg) { display: none; }
}
</style>
