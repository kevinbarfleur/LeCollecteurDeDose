<script setup lang="ts">
import type { Card, CardTier } from '~/types/card'
import type { SeasonEventDefinition } from '~/types/seasonEvents'
import SeasonEvents from '~/components/admin/SeasonEvents.vue'
import SeasonAdminRoles from '~/components/admin/SeasonAdminRoles.vue'
import SeasonCardPreviews from '~/components/admin/SeasonCardPreviews.vue'
import type { SeasonAdminSummary, SeasonAdminMetrics, SeasonAdminRequest, SeasonAdminBotSignal } from '~/types/seasonAdmin'
import { seasonAdminLink as adminLink, seasonAdminNavigation } from '~/utils/seasonAdminNavigation'
import { ascendancies } from '~/utils/ascendancies'
import SeasonAdminNavigation from './SeasonAdminNavigation.vue'
import SeasonAdminOverview from './SeasonAdminOverview.vue'
import SeasonEventQueue from './SeasonEventQueue.vue'
import SeasonBotConnection from './SeasonBotConnection.vue'
import SeasonDesktopBot from './SeasonDesktopBot.vue'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import type { AscendancyId } from '~/types/ascendancy'

const SeasonAltarTest = defineAsyncComponent(() => import('~/components/admin/SeasonAltarTest.vue'))
const SeasonBalance = defineAsyncComponent(() => import('~/components/admin/SeasonBalance.vue'))
const SeasonLines = defineAsyncComponent(() => import('~/components/admin/SeasonLines.vue'))

type CardRow = Card & { setId: string; enabled: boolean; weight: number }
type Player = { twitch_id: string; login: string; vaal_orbs: number; remaining: number; cards: number; ascendancy?: string | null }
type Dashboard = { state: SeasonAdminSummary; cardCount: number; scenarioTitles: Record<string, string> }
const navigation = seasonAdminNavigation
const views = navigation.flatMap(group => [...group.views] as typeof navigation[number]['views'][number][])
const route = useRoute()
const currentView = computed(() => views.find(entry => entry.value === route.query.tab) ?? navigation[0].views[0])
const tab = computed(() => currentView.value.value)
const workspace = ref<HTMLElement>()
const mobileMenu = ref<HTMLDialogElement>()
const fileInput = ref<HTMLInputElement>()
const restoreDialog = ref<HTMLDialogElement>()
const { user } = useUserSession()
const { prelaunch } = useRuntimeConfig().public
const reads = { lazy: true, server: false, deep: false, dedupe: 'defer' as const }
const sections = { ...reads, immediate: false }
const { data, status, error, refresh } = useFetch<Dashboard>('/api/sets/admin', {
  ...reads, query: { view: 'overview' },
})
const { data: registry, error: registryError, execute: fetchRegistry, clear: clearRegistry } =
  useFetch<{ cards: CardRow[] }>('/api/sets/admin', { ...sections, query: { view: 'registry' } })
const { data: events, error: eventsError, execute: fetchEvents, clear: clearEvents } =
  useFetch<{ scenarios: SeasonEventDefinition[] }>('/api/sets/admin', { ...sections, query: { view: 'events' } })
const state = computed(() => data.value?.state)
const watchesBot = computed(() => tab.value === 'overview' || tab.value === 'bot' || tab.value === 'events')
const liveBot = shallowRef<SeasonAdminBotSignal | null>()
const bot = computed(() => liveBot.value === undefined ? state.value?.bot ?? null : liveBot.value)
const botCheckFailed = ref(false)
let botRequest: AbortController | undefined

async function refreshBotStatus() {
  if (!import.meta.client || !watchesBot.value || document.hidden || botRequest) return
  const request = new AbortController()
  botRequest = request
  try {
    const result = await $fetch<{ bot: SeasonAdminBotSignal | null }>('/api/sets/admin/bot-status', {
      signal: request.signal, timeout: 8000, retry: 0,
    })
    liveBot.value = result.bot
    botCheckFailed.value = false
  } catch {
    if (!request.signal.aborted) botCheckFailed.value = true
  } finally {
    botRequest = undefined
  }
}

watch(watchesBot, (watching) => { if (watching) void refreshBotStatus() })
const { data: metrics, error: metricsError, execute: fetchMetrics } = useFetch<SeasonAdminMetrics>('/api/sets/admin/metrics', {
  ...sections,
})
function loadSection(selected: typeof tab.value, force = false) {
  if (selected === 'overview') return fetchMetrics()
  if (selected === 'registry' && (force || !registry.value)) return fetchRegistry()
  if (selected === 'events' && (force || !events.value)) return fetchEvents()
}
watch(tab, selected => { void loadSection(selected) })
const now = useState('season-admin-clock', () => Date.now())
const calendar = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long' })
const today = computed(() => calendar.format(now.value))
const setName = computed(() => state.value?.setId === 'poe2' ? 'Path of Exile 2' : state.value?.setId === 'poe1' ? 'Path of Exile' : state.value?.setId ?? 'Saison')
function requestStatus(entry: SeasonAdminRequest) {
  return entry.status === 'queued' && now.value - Date.parse(entry.created_at) >= 120_000 ? 'expired' : entry.status
}
const pendingRequests = computed(() => (state.value?.requests ?? []).filter(entry => requestStatus(entry) === 'queued'))
const enabledCardCount = computed(() => data.value?.cardCount ?? 0)

async function refreshDashboard() {
  const selected = tab.value
  if (selected !== 'registry') clearRegistry()
  if (selected !== 'events') clearEvents()
  await Promise.all([refresh(), refreshBotStatus(), loadSection(selected, true)])
}

function showMenu() { mobileMenu.value?.showModal() }
function closeMenu() { mobileMenu.value?.close() }

const query = ref('')
const setFilter = ref('all')
const page = ref(0)
const tiers: CardTier[] = ['T0', 'T1', 'T2', 'T3']
const tierFilter = ref('all')
const drawFilter = ref('all')
const tierOptions = tiers.map(value => ({ value, label: value }))
const rankOptions = [{ value: 'all', label: 'Toutes' }, ...tierOptions]
const originOptions = computed(() => [
  { value: 'all', label: 'Toutes' }, { value: state.value?.setId ?? '', label: 'Set actif' },
  { value: 'community', label: 'Easter eggs' },
])
const drawOptions = [{ value: 'all', label: 'Toutes' }, { value: 'active', label: 'En tirage' }, { value: 'inactive', label: 'Hors tirage' }]
const switchOptions = [{ value: 'on', label: 'Activé' }, { value: 'off', label: 'Désactivé' }]
const commandOptions = [...switchOptions, { value: 'inherit', label: 'Suivre la configuration locale' }]
const inWindowsApp = ref(false)
const refreshInTitlebar = ref(false)
const pageSize = 12
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const cards = computed(() => (registry.value?.cards ?? []).filter(card =>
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
const launchedId = ref('')
const launchedRequest = computed(() => state.value?.requests.find(request => request.id === launchedId.value))
const launchFeedback = computed(() => {
  const request = launchedRequest.value
  if (!request) return ''
  const status = requestStatus(request)
  return `${scenarioNames.value.get(request.scenario) ?? request.scenario} · ${statusLabels[status] ?? status}`
})
const failure = ref('')
const retry = shallowRef<{ id: string; fingerprint: string }>()
const actionLabels: Record<string, string> = {
  card: 'Carte enregistrée', settings: 'Réglages mis à jour', give_boosters: 'Boosters ouverts',
  give_vaals: 'Vaal Orbs créditées', reset_limits: 'Quota du joueur renouvelé', backup: 'Sauvegarde créée',
  restore_inventory: 'Collection restaurée', event: 'Déclenchement manuel', event_messages: 'Annonce Twitch modifiée', admin_role: 'Accès admin modifié',
  game_settings: 'Équilibrage modifié', ascendancy: 'Ascendance attribuée',
}
const statusLabels: Record<string, string> = {
  queued: 'En attente du résultat du bot', applied: 'Appliqué', skipped: 'Aucune cible éligible, aucun effet appliqué', failed: 'Échec du déclenchement', expired: 'Le bot n’a pas confirmé le déclenchement',
}
const settingLabels: Record<string, string> = {
  chat_boosters: 'Commande !boosters', chat_vaals: 'Commande !vaals', chat_events: 'Événements automatiques',
  altar_open: 'Autel réel', activity_visible: 'Chronique de la saison', maintenance: 'Mode maintenance',
}
const dateLabel = (value: string) => new Date(value).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })
const botOnline = computed(() => {
  const signal = bot.value
  const freshness = typeof signal?.automatic_events_enabled === 'boolean' ? 100_000 : signal?.events_available ? 120_000 : 480_000
  return Boolean(signal?.connected && now.value - Date.parse(signal.seen_at) < freshness)
})

const botSettingKeys = ['chat_boosters', 'chat_vaals', 'chat_events'] as const
const botSignalFields = {
  chat_boosters: 'boosters_enabled',
  chat_vaals: 'vaals_enabled',
  chat_events: 'automatic_events_enabled',
} as const
function commandValue(key: typeof botSettingKeys[number]) {
  const value = state.value?.settings[key] ?? bot.value?.[botSignalFields[key]]
  return value == null ? '' : value ? 'on' : 'off'
}
const gameSettingKeys = ['altar_open', 'activity_visible'] as const
const settingDescriptions: Record<string, string> = {
  chat_boosters: 'Récupération du quota de boosters depuis le chat.',
  chat_vaals: 'Récupération des demandes d’orbes depuis le chat.',
  chat_events: 'Sélection et déclenchement de scénarios pendant les lives.',
  altar_open: 'Autorise les corruptions qui modifient de vraies cartes.',
  activity_visible: 'Affiche les événements et les rituels sur le site.',
}
const numberLabel = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4 })
const botTitle = computed(() => botCheckFailed.value ? 'État du bot indisponible' : botOnline.value ? 'Bot en ligne' : 'Bot hors ligne')
const eventsReady = computed(() => Boolean(botOnline.value && bot.value?.events_available && !bot.value.rehearsal))
const eventAvailability = computed(() => {
  if (botCheckFailed.value) return 'La prochaine lecture du signal se fera automatiquement.'
  if (!botOnline.value) return bot.value?.connected ? 'Le dernier signal du bot a expiré.' : 'Le bot est déconnecté du chat Twitch.'
  if (bot.value?.rehearsal) return 'Les événements réels sont suspendus pendant la répétition privée.'
  if (!eventsReady.value) return 'Le moteur d’événements est indisponible sur le bot local.'
  return 'Le bot peut traiter les demandes envoyées depuis le panneau.'
})
const scenarioNames = computed(() => new Map(Object.entries(data.value?.scenarioTitles ?? {})))

watch(() => watchesBot.value && pendingRequests.value.length > 0, (waiting, _, onCleanup) => {
  if (!waiting || !import.meta.client) return
  const timer = setInterval(() => { if (!document.hidden && status.value !== 'pending') void refresh() }, 1500)
  onCleanup(() => clearInterval(timer))
})

watch(tab, async () => {
  closeMenu()
  launchedId.value = ''
  message.value = failure.value = ''
  if (import.meta.client) window.scrollTo(0, 0)
  await nextTick()
  if (!editor.value?.open) workspace.value?.querySelector("h1")?.focus({ preventScroll: true })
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

let stopClock: ReturnType<typeof setInterval> | undefined
let botPoll: ReturnType<typeof setInterval> | undefined
let desktop: MediaQueryList | undefined
function onDesktopChange(event: MediaQueryListEvent) { if (event.matches) closeMenu() }

function refreshFromTitlebar() {
  if (!saving.value && status.value !== 'pending') {
    void refreshDashboard().catch(() => { failure.value = 'L’actualisation a échoué.' })
  }
}

onMounted(() => {
  const bridge = window as Window & {
    __COLLECTEUR_BOT_PANEL__?: boolean
    __COLLECTEUR_REFRESH_IN_TITLEBAR__?: boolean
  }
  inWindowsApp.value = bridge.__COLLECTEUR_BOT_PANEL__ === true
  refreshInTitlebar.value = bridge.__COLLECTEUR_REFRESH_IN_TITLEBAR__ === true
  if (refreshInTitlebar.value) window.addEventListener('collecteur:refresh-admin', refreshFromTitlebar)
  void loadSection(tab.value)
  now.value = Date.now()
  stopClock = setInterval(() => { now.value = Date.now() }, 5000)
  void refreshBotStatus()
  botPoll = setInterval(refreshBotStatus, 20_000)
  document.addEventListener('visibilitychange', refreshBotStatus)
  window.addEventListener('online', refreshBotStatus)
  desktop = window.matchMedia('(min-width: 821px)')
  desktop.addEventListener('change', onDesktopChange)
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
  launchedId.value = ''
  try {
    const fingerprint = JSON.stringify([action, values])
    if (retry.value?.fingerprint !== fingerprint) retry.value = { fingerprint, id: crypto.randomUUID() }
    const requestId = retry.value.id
    const result = await $fetch<Record<string, unknown>>('/api/sets/admin', {
      method: 'POST', body: { action, requestId, data: values },
    })
    retry.value = undefined
    message.value = action === 'give_boosters' ? String(result.boosters) + ' booster(s) ouvert(s)' : actionLabels[action] ?? 'Action enregistrée'
    if (action === 'event') {
      launchedId.value = requestId
      message.value = 'Signal envoyé au bot. Résultat non confirmé.'
    }
    await refreshDashboard()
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

onBeforeUnmount(() => {
  if (localArt.value) URL.revokeObjectURL(localArt.value)
  clearInterval(stopClock)
  clearInterval(botPoll)
  botRequest?.abort()
  document.removeEventListener('visibilitychange', refreshBotStatus)
  window.removeEventListener('online', refreshBotStatus)
  window.removeEventListener('collecteur:refresh-admin', refreshFromTitlebar)
  desktop?.removeEventListener('change', onDesktopChange)
})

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
const backupOptions = computed(() => (state.value?.backups ?? []).map(backup => ({
  value: backup.id, label: dateLabel(backup.created_at),
})))
const playerOptions = computed(() => players.value.map(match => ({
  value: match.twitch_id, label: match.login + ' · ' + match.twitch_id,
})))
function choosePlayer(value: string | string[]) {
  player.value = players.value.find(match => match.twitch_id === value)
}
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
  if (action === 'restore_inventory' && !backupId.value) return
  if (await submit(action, value)) {
    if (action === 'restore_inventory') closeRestore()
    await searchPlayer(id)
  }
}

const ascendancyOptions = [
  { value: 'none', label: 'Aucune' },
  ...ascendancies.map(entry => ({ value: entry.id, label: entry.name + ' · ' + entry.epithet.toLowerCase() })),
]
async function assignAscendancy(value: string | string[]) {
  const id = player.value?.twitch_id
  if (!id || typeof value !== 'string' || value === (player.value?.ascendancy ?? 'none')) return
  if (await submit('ascendancy', { playerId: id, ascendancy: value === 'none' ? null : value })) await searchPlayer(id)
}

function openRestore() {
  failure.value = ''
  backupId.value = ''
  restoreDialog.value?.showModal()
}

function closeRestore() {
  if (!saving.value) restoreDialog.value?.close()
}

async function launchEvent(scenario: string, target: string) {
  return eventsReady.value && Boolean(await submit('event', { scenario, target }))
}

async function saveEventMessages(scenario: string, slot: string, variants: string[]) {
  return Boolean(await submit('event_messages', { scenario, slot, variants }))
}

async function updateSetting(value: string | string[], key: typeof botSettingKeys[number] | typeof gameSettingKeys[number]) {
  if (value !== 'inherit' && value !== 'on' && value !== 'off') return
  await submit('settings', { [key]: value === 'inherit' ? null : value === 'on' })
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
  <NuxtLayout :name="false">
    <div class="season-admin" :class="{ 'season-admin--windows': inWindowsApp, 'season-admin--native-bar': refreshInTitlebar }" data-materiau="forge">
      <CardEffectsFilters />
      <div class="app-atmosphere" aria-hidden="true"><span class="app-atmosphere__walls"></span></div>

      <header v-if="!refreshInTitlebar" class="admin-shell__bar">
        <NuxtLink v-if="!inWindowsApp" class="admin-brand" to="/catalogue" aria-label="Retour au catalogue du Collecteur de Dose">
          <img src="/images/logo.png" width="38" height="38" alt="">
          <span>Le Collecteur <small>de Dose</small></span>
        </NuxtLink>
        <p class="admin-shell__label">Administration</p>
        <div class="admin-shell__actions">
          <RunicButton class="admin-shell__refresh" size="xs" variant="secondary" rune-left="" rune-right=""
            :disabled="saving || status === 'pending'" @click="refreshDashboard">
            <RunicIcon name="refresh" size="xs" /> Actualiser
          </RunicButton>
          <RunicButton class="admin-shell__menu" size="sm" variant="secondary" rune-left="" rune-right=""
            aria-label="Menu de l’administration" aria-haspopup="dialog" aria-controls="admin-mobile-navigation" @click="showMenu">
            <RunicIcon name="menu" size="sm" />
          </RunicButton>
        </div>
        <RunicCornice variant="eave" seed="season-admin-cornice" class="admin-shell__cornice" />
      </header>

      <aside class="admin-sidebar">
        <div class="admin-sidebar__inner">
          <SeasonAdminNavigation :active="tab" :pending="pendingRequests.length" />
          <div class="admin-account">
            <RunicOrnament variant="fleuron" class="admin-account__fleuron" />
            <span class="admin-emblem"><RunicIcon name="shield" size="sm" /></span>
            <div><strong>{{ user?.displayName || user?.login || 'Administrateur' }}</strong><small>Compte Twitch</small></div>
          </div>
        </div>
      </aside>

      <dialog id="admin-mobile-navigation" ref="mobileMenu" class="admin-mobile-menu" aria-labelledby="admin-mobile-title"
        @click.self="closeMenu">
        <RunicBox padding="sm" :wear="false" class="admin-panel">
          <div class="admin-panel__heading">
            <h2 id="admin-mobile-title">Administration</h2>
            <RunicButton size="xs" variant="secondary" icon="close" icon-only aria-label="Fermer le menu" @click="closeMenu" />
          </div>
          <SeasonAdminNavigation :active="tab" :pending="pendingRequests.length" @select="closeMenu" />
          <RunicButton v-if="!refreshInTitlebar" size="xs" variant="secondary" rune-left="" rune-right="" :disabled="saving || status === 'pending'"
            @click="refreshDashboard"><RunicIcon name="refresh" size="xs" /> Actualiser</RunicButton>
        </RunicBox>
      </dialog>

      <main ref="workspace" class="admin-workspace">
        <RunicButton v-if="refreshInTitlebar" class="admin-workspace__menu" size="sm" variant="secondary" rune-left="" rune-right=""
          aria-label="Menu de l’administration" aria-haspopup="dialog" aria-controls="admin-mobile-navigation" @click="showMenu">
          <RunicIcon name="menu" size="sm" />
        </RunicButton>
        <header v-if="tab !== 'events' || !state || !events" class="admin-view-heading">
          <div>
            <h1 tabindex="-1">{{ currentView.label }}</h1>
            <p v-if="currentView.description">{{ currentView.description }}</p>
          </div>
          <span v-if="tab === 'overview'" class="admin-view-date">{{ today }}</span>
        </header>

        <SeasonDesktopBot v-if="tab === 'bot' && !error" />

        <RunicBox v-if="error && !state" padding="sm" :wear="false" class="admin-panel" role="alert">
          <p>Les données d’administration sont indisponibles.</p>
          <RunicButton size="sm" rune-left="" rune-right="" @click="refreshDashboard">Réessayer</RunicButton>
        </RunicBox>
        <p v-else-if="!state" role="status">Chargement de l’administration…</p>
        <template v-else>
          <div v-if="saving || message || failure" class="admin-feedback" :class="{ 'admin-feedback--error': failure }">
            <p v-if="failure" role="alert">{{ failure }}</p>
            <p v-else role="status">{{ saving ? 'Enregistrement en cours…' : launchFeedback || message }}</p>
          </div>

          <SeasonAdminOverview v-if="tab === 'overview'" :summary="state" :metrics="metrics" :metrics-unavailable="Boolean(metricsError)"
            :active-cards="enabledCardCount" :set-name="setName" :prelaunch="prelaunch" :now="now"
            :requests="pendingRequests" :titles="scenarioNames" :action-labels="actionLabels"
            :bot="bot" :bot-online="botOnline" :bot-check-failed="botCheckFailed"
              :events-ready="eventsReady" :event-availability="eventAvailability" />

          <template v-else-if="tab === 'registry'">
            <RunicBox padding="sm" :wear="false" class="admin-panel admin-registry" role="region" aria-labelledby="admin-registry-title">
              <div class="admin-panel__heading">
                <h2 id="admin-registry-title">Cartes <span class="admin-desktop-copy">du Registre</span></h2>
                <RunicButton size="sm" rune-left="" rune-right="" aria-label="Ajouter une carte" @click="editCard()">
                  Ajouter<span class="admin-desktop-copy"> une carte</span>
                </RunicButton>
              </div>
              <div class="admin-filters">
                <div class="admin-field admin-filters__search">
                  <label for="admin-registry-q">Rechercher une carte</label>
                  <RunicInput v-model="query" icon="search" size="sm" placeholder="Nom, type ou identifiant"
                    :input-attrs="{ id: 'admin-registry-q', type: 'search' }" />
                </div>
                <RunicSelect :model-value="setFilter" :options="originOptions" label="Origine" size="sm"
                  @update:model-value="value => setFilter = String(value)" />
                <RunicSelect :model-value="tierFilter" :options="rankOptions" label="Rareté" size="sm"
                  @update:model-value="value => tierFilter = String(value)" />
                <RunicSelect :model-value="drawFilter" :options="drawOptions" label="Disponibilité" size="sm"
                  @update:model-value="value => drawFilter = String(value)" />
              </div>
            </RunicBox>
            <RunicBox padding="sm" :wear="false" class="admin-panel admin-registry">
              <template v-if="registryError && !registry">
                <p role="alert">Impossible de charger le Registre.</p>
                <RunicButton size="sm" rune-left="" rune-right="" @click="fetchRegistry()">Réessayer</RunicButton>
              </template>
              <p v-else-if="!registry" role="status">Chargement des cartes…</p>
              <template v-else-if="visibleCards.length">
                <table class="admin-table" aria-label="Cartes du Registre">
                  <thead><tr><th scope="col">Carte</th><th scope="col" class="admin-table__tier">Rang</th><th scope="col" class="admin-table__weight">Poids</th><th scope="col" class="admin-table__draw">Tirage</th><th scope="col"><span class="sr-only">Action</span></th></tr></thead>
                  <tbody>
                    <tr v-for="card in visibleCards" :key="card.uid">
                      <td>
                        <div class="admin-card-name">
                          <span class="admin-card-name__art"><img :src="card.gameData.img" alt="" width="44" height="44" loading="lazy"></span>
                          <div>
                            <strong>{{ card.name }}</strong>
                            <small><span class="admin-card-name__mobile">{{ card.tier }} · </span>{{ card.setId === 'community' ? 'Easter egg' : card.itemClass }}<span v-if="!card.enabled" class="admin-card-name__mobile"> · Hors tirage</span></small>
                          </div>
                        </div>
                      </td>
                      <td class="admin-table__tier"><span class="admin-rank" :data-tier="card.tier">{{ card.tier }}</span></td>
                      <td class="admin-table__weight">{{ numberLabel.format(card.weight) }}</td>
                      <td class="admin-table__draw"><span class="admin-state" :class="{ 'is-positive': card.enabled }">{{ card.enabled ? 'En tirage' : 'Hors tirage' }}</span></td>
                      <td><RunicButton size="xs" variant="secondary" rune-left="" rune-right=""
                        :aria-label="'Modifier ' + card.name" @click="editCard(card)">Modifier</RunicButton></td>
                    </tr>
                  </tbody>
                </table>
                <div class="admin-pagination">
                  <span aria-live="polite">{{ page * pageSize + 1 }}–{{ Math.min((page + 1) * pageSize, cards.length) }} sur {{ cards.length }} cartes</span>
                  <div>
                    <RunicButton size="xs" variant="secondary" rune-left="" rune-right="" :disabled="page === 0" @click="page--">Précédent</RunicButton>
                    <RunicButton size="xs" variant="secondary" rune-left="" rune-right="" :disabled="(page + 1) * pageSize >= cards.length" @click="page++">Suivant</RunicButton>
                  </div>
                </div>
              </template>
              <div v-else class="admin-empty">
                <strong>Aucune carte trouvée</strong>
                <p>Essaie un autre nom ou enlève les filtres.</p>
                <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" @click="clearFilters">Effacer les filtres</RunicButton>
              </div>
            </RunicBox>
          </template>

          <SeasonAltarTest v-else-if="tab === 'altar'" />

          <template v-else-if="tab === 'players'">
            <RunicBox padding="sm" :wear="false" class="admin-panel" role="region" aria-labelledby="admin-player-search-title">
              <h2 id="admin-player-search-title">Rechercher un joueur</h2>
              <form class="admin-inline" @submit.prevent="searchPlayer()">
                <div class="admin-field admin-grow">
                  <label for="admin-player-query">Compte Twitch</label>
                  <RunicInput v-model="playerQuery" size="sm" placeholder="Pseudo ou identifiant Twitch" icon="search"
                    :input-attrs="{ id: 'admin-player-query', type: 'search', required: true, maxlength: 26 }" />
                </div>
                <RunicButton size="sm" type="submit" rune-left="" rune-right="" :disabled="searching">{{ searching ? 'Recherche…' : 'Rechercher' }}</RunicButton>
              </form>
              <div v-if="playerSearched && !players.length" class="admin-empty">
                <strong>Aucun joueur trouvé</strong><p>Vérifie le pseudo ou essaie l’identifiant Twitch.</p>
              </div>
              <RunicSelect v-else-if="players.length > 1" :model-value="player?.twitch_id ?? ''" :options="playerOptions"
                label="Plusieurs comptes correspondent" placeholder="Choisir le joueur" size="sm" @update:model-value="choosePlayer" />
            </RunicBox>

            <template v-if="player">
              <RunicBox padding="sm" :wear="false" class="admin-panel">
                <div class="admin-panel__heading"><h2>{{ player.login }}</h2><small>Identifiant Twitch {{ player.twitch_id }}</small></div>
                <dl class="admin-metrics">
                  <div><dt>Cartes dans le Coffre</dt><dd>{{ player.cards }}</dd></div>
                  <div><dt>Boosters restants aujourd’hui</dt><dd>{{ player.remaining }}</dd></div>
                  <div><dt>Vaal Orbs</dt><dd>{{ player.vaal_orbs }}</dd></div>
                </dl>
              </RunicBox>
              <div class="admin-panels">
                <RunicBox padding="sm" :wear="false" class="admin-panel">
                  <h2>Ouvrir des boosters</h2>
                  <p class="admin-muted">Les boosters ouverts sont déduits du quota de ce joueur.</p>
                  <div class="admin-inline">
                    <label class="admin-field admin-quantity">Nombre de boosters <input v-model.number="boosterAmount" class="admin-groove" type="number" min="1" :max="Math.max(1, player.remaining)" :disabled="!player.remaining"></label>
                    <RunicButton size="sm" rune-left="" rune-right="" :disabled="saving || !validBoosterAmount" @click="playerAction('give_boosters')">Ouvrir</RunicButton>
                  </div>
                  <p v-if="!player.remaining" class="admin-muted">Le quota du jour est épuisé.</p>
                </RunicBox>
                <RunicBox padding="sm" :wear="false" class="admin-panel">
                  <h2>Créditer des Vaal Orbs</h2>
                  <p class="admin-muted">Les orbes sont ajoutées directement au solde du joueur.</p>
                  <div class="admin-inline">
                    <label class="admin-field admin-quantity">Nombre d’orbes <input v-model.number="orbAmount" class="admin-groove" type="number" min="1" max="100"></label>
                    <RunicButton size="sm" rune-left="" rune-right="" :disabled="saving || !validOrbAmount" @click="playerAction('give_vaals')">Créditer</RunicButton>
                  </div>
                </RunicBox>
              </div>
              <RunicBox padding="sm" :wear="false" class="admin-panel">
                <h2>Quota, ascendance et restauration</h2>
                <div class="admin-settings-row">
                  <div><h3>Renouveler les quotas</h3><p>Rend les quotas du jour à ce joueur en conservant ses cartes et orbes.</p></div>
                  <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving" @click="playerAction('reset_limits')">Renouveler</RunicButton>
                </div>
                <div class="admin-settings-row">
                  <div><h3>Ascendance</h3><p>Débloque et porte aussitôt l’ascendance choisie, sans exploit ni coût. Utile pour tester chaque pouvoir.</p></div>
                  <div style="display: flex; align-items: center; gap: 10px">
                    <AscendancyEmblem v-if="player.ascendancy" :id="player.ascendancy as AscendancyId" :size="30" />
                    <RunicSelect aria-label="Ascendance du joueur" :options="ascendancyOptions" size="sm" :disabled="saving"
                      :model-value="player.ascendancy ?? 'none'" @update:model-value="assignAscendancy" />
                  </div>
                </div>
                <div class="admin-settings-row">
                  <div><h3>Restaurer la collection</h3><p>Réintègre les cartes de la sauvegarde et conserve les acquis récents.</p></div>
                  <RunicButton v-if="state.backups.length" size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving"
                    @click="openRestore">Restaurer</RunicButton>
                  <RunicButton v-else :to="adminLink('backups')" size="sm" variant="secondary" rune-left="" rune-right="">Voir les sauvegardes</RunicButton>
                </div>
              </RunicBox>
            </template>
          </template>

          <RunicBox v-else-if="tab === 'events' && eventsError && !events" padding="sm" :wear="false" class="admin-panel">
            <p role="alert">Impossible de charger les scénarios Twitch.</p>
            <RunicButton size="sm" rune-left="" rune-right="" @click="fetchEvents()">Réessayer</RunicButton>
          </RunicBox>
          <p v-else-if="tab === 'events' && !events" role="status">Chargement des scénarios Twitch…</p>
          <SeasonEvents v-else-if="tab === 'events'" :scenarios="events?.scenarios ?? []"
            :ready="eventsReady" :bot-title="botTitle" :availability="eventAvailability" :busy="saving"
            :save="saveEventMessages" :launch="launchEvent" :launch-error="failure">
            <template #queue>
              <SeasonEventQueue title="Déclenchements en cours" :requests="pendingRequests" :titles="scenarioNames" :now="now"
                :available="eventsReady" :availability="eventAvailability" />
            </template>
            <template #history>
              <div class="admin-panels">
                <RunicBox padding="sm" :wear="false" class="admin-panel">
                  <h2>Suivi des demandes</h2>
                  <ul v-if="state.requests.length" class="admin-log">
                    <li v-for="entry in state.requests" :key="entry.id">
                      <div><strong>{{ scenarioNames.get(entry.scenario) ?? entry.scenario }}</strong><small>{{ entry.target_login ? '@' + entry.target_login : 'Cible automatique' }} · {{ dateLabel(entry.created_at) }}</small></div>
                      <span class="admin-state" :class="{ 'is-positive': entry.status === 'applied', 'is-pending': requestStatus(entry) === 'queued' }">{{ statusLabels[requestStatus(entry)] ?? entry.status }}</span>
                    </li>
                  </ul>
                  <p v-else class="admin-muted">Aucune demande envoyée depuis le panneau.</p>
                </RunicBox>
                <RunicBox padding="sm" :wear="false" class="admin-panel">
                  <h2>Événements appliqués</h2>
                  <ul v-if="state.events.length" class="admin-log">
                    <li v-for="entry in state.events" :key="entry.id"><div><strong>{{ scenarioNames.get(entry.scenario) ?? entry.scenario }}</strong><p>{{ entry.summary }}</p><small>{{ dateLabel(entry.applied_at) }}</small></div></li>
                  </ul>
                  <p v-else class="admin-muted">Aucun événement enregistré pour l’instant.</p>
                </RunicBox>
              </div>
            </template>
          </SeasonEvents>

          <template v-else-if="tab === 'bot'">
            <RunicBox padding="sm" :wear="false" class="admin-panel">
              <h2>Connexion Twitch</h2>
              <SeasonBotConnection :signal="bot" :online="botOnline" :check-failed="botCheckFailed" :now="now" />
              <p class="admin-muted">{{ eventAvailability }}</p>
            </RunicBox>
            <RunicBox padding="sm" :wear="false" class="admin-panel">
              <h2>Commandes et automatisation</h2>
              <div v-for="key in botSettingKeys" :key="key" class="admin-settings-row">
                <div>
                  <h3>{{ settingLabels[key] }}</h3>
                  <p>{{ settingDescriptions[key] }}</p>
                  <small v-if="state.settings[key] === null && commandValue(key)">{{ botOnline ? 'Détecté dans le bot' : 'Dernier état signalé par le bot' }}</small>
                </div>
                <RunicSelect :aria-label="settingLabels[key]" :options="commandOptions" size="sm" placeholder="En attente du bot"
                  :model-value="commandValue(key)"
                  :disabled="saving" @update:model-value="value => updateSetting(value, key)" />
              </div>
            </RunicBox>
          </template>

          <template v-else-if="tab === 'system'">
            <RunicBox padding="sm" :wear="false" class="admin-panel">
              <h2>Disponibilité du jeu</h2>
              <div v-for="key in gameSettingKeys" :key="key" class="admin-settings-row">
                <div><h3>{{ settingLabels[key] }}</h3><p>{{ settingDescriptions[key] }}</p></div>
                <RunicSelect :aria-label="settingLabels[key]" :options="switchOptions" :model-value="state.settings[key] ? 'on' : 'off'"
                  size="sm" :disabled="saving" @update:model-value="value => updateSetting(value, key)" />
              </div>
              <div class="admin-settings-row">
                <div><h3>Maintenance</h3><p>{{ state.settings.maintenance ? 'Les joueurs voient la page de maintenance.' : 'Ferme le jeu aux joueurs pendant une intervention.' }}</p></div>
                <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving" @click="toggleMaintenance()">{{ state.settings.maintenance ? 'Rouvrir le jeu' : 'Mettre en maintenance' }}</RunicButton>
              </div>
            </RunicBox>
          </template>

          <SeasonBalance v-else-if="tab === 'balance'" @change="refreshDashboard()" />

          <SeasonLines v-else-if="tab === 'lines'" />

          <SeasonAdminRoles v-else-if="tab === 'admins'" @change="refreshDashboard()" />

          <RunicBox v-else-if="tab === 'backups'" padding="sm" :wear="false" class="admin-panel">
            <div class="admin-panel__heading">
              <h2>Sauvegardes des collections</h2>
              <RunicButton size="sm" rune-left="" rune-right="" :disabled="saving" @click="submit('backup')">Créer une sauvegarde</RunicButton>
            </div>
            <ul v-if="state.backups.length" class="admin-log">
              <li v-for="entry in state.backups" :key="entry.id">
                <strong><time :datetime="entry.created_at">{{ dateLabel(entry.created_at) }}</time></strong>
                <RunicButton size="xs" variant="secondary" rune-left="" rune-right="" :href="'/api/sets/admin?backup=' + entry.id"
                  :external="false" :download="'collection-' + entry.id + '.json'">Télécharger le JSON</RunicButton>
              </li>
            </ul>
            <p v-else class="admin-muted">Aucune sauvegarde disponible.</p>
            <div class="admin-inline">
              <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :to="adminLink('players')">Restaurer chez un joueur</RunicButton>
            </div>
          </RunicBox>

          <RunicBox v-else padding="sm" :wear="false" class="admin-panel">
            <h2>Dernières actions enregistrées</h2>
            <ul v-if="state.audit.length" class="admin-log admin-log--recent">
              <li v-for="entry in state.audit" :key="entry.request_id">
                <span class="admin-emblem"><RunicIcon :name="entry.action === 'backup' ? 'archive' : 'journal'" size="sm" /></span>
                <div><strong>{{ actionLabels[entry.action] ?? entry.action }}</strong><small>{{ entry.actor === user?.id ? 'Ton compte' : 'Compte Twitch ' + entry.actor }}</small></div>
                <time :datetime="entry.created_at">{{ dateLabel(entry.created_at) }}</time>
              </li>
            </ul>
            <p v-else class="admin-muted">Aucune action enregistrée pour l’instant.</p>
          </RunicBox>
        </template>
      </main>

      <dialog ref="editor" class="admin-dialog admin-dialog--card" aria-labelledby="admin-editor-title" @cancel.prevent="closeEditor()">
        <template v-if="draft">
          <header class="admin-dialog__heading">
            <div><p class="admin-eyebrow">Registre · {{ draft.setId === 'community' ? 'Easter egg' : 'Set actif' }}</p><h2 id="admin-editor-title">{{ draft.uid ? 'Modifier la carte' : 'Ajouter un easter egg' }}</h2></div>
            <div class="admin-dialog__controls">
              <RunicButton size="xs" variant="secondary" rune-left="" rune-right="" class="admin-dialog__jump" @click="jumpToCardEditor(cardPreviews)">Aperçus</RunicButton>
              <RunicButton size="xs" variant="secondary" icon="close" icon-only aria-label="Fermer l’éditeur" :disabled="saving" @click="closeEditor()" />
            </div>
          </header>
          <div class="admin-dialog__body admin-dialog__body--card">
            <form id="admin-card-form" ref="cardForm" :key="draft.uid" class="admin-dialog__form" tabindex="-1" aria-label="Fiche de la carte" @submit.prevent="saveCard">
              <div v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</div>
              <fieldset>
                <legend>Fiche de la carte</legend>
                <div class="admin-form-grid">
                  <div class="admin-field">
                    <label for="admin-card-name">Nom</label>
                    <RunicInput v-model="draft.name" size="sm" :clearable="false" placeholder="Nom de la carte"
                      :input-attrs="{ id: 'admin-card-name', required: true, autofocus: true, maxlength: 140 }" />
                  </div>
                  <div class="admin-field">
                    <label for="admin-card-type">Type</label>
                    <RunicInput v-model="draft.itemClass" size="sm" :clearable="false" placeholder="Classe de l’objet"
                      :input-attrs="{ id: 'admin-card-type', required: true, maxlength: 80 }" />
                  </div>
                  <label class="admin-field admin-span">Description <textarea v-model="draft.flavourText" class="admin-groove" rows="2" maxlength="1500" placeholder="Texte de la carte" /></label>
                  <div v-if="!draft.uid" class="admin-field admin-span">
                    <label for="admin-card-slug">Identifiant personnalisé</label>
                    <RunicInput v-model="slug" size="sm" :clearable="false" placeholder="Facultatif, généré à partir du nom"
                      :input-attrs="{ id: 'admin-card-slug', maxlength: 70 }" />
                  </div>
                </div>
              </fieldset>
              <fieldset>
                <legend>Illustration</legend>
                <input ref="fileInput" type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" @change="chooseArt">
                <div class="admin-inline admin-upload">
                  <RunicButton variant="secondary" size="sm" rune-left="" rune-right="" :disabled="saving" @click="fileInput?.click()">Choisir un fichier</RunicButton>
                  <small class="admin-muted">{{ file?.name ?? 'PNG, JPEG, WebP ou GIF · 2 Mo maximum' }}</small>
                </div>
              </fieldset>
              <fieldset>
                <legend>Règles de tirage</legend>
                <div class="admin-form-grid">
                  <RunicSelect :model-value="draft.tier" label="Rareté" :options="tierOptions" size="sm"
                    @update:model-value="value => { if (draft) draft.tier = value as CardTier }" />
                  <label class="admin-field">Poids de tirage <input v-model.number="draft.weight" class="admin-groove" type="number" step="0.0001" min="0.0001" max="100" required></label>
                  <label class="admin-check admin-span"><input v-model="draft.enabled" type="checkbox"> Inclure dans les prochains tirages</label>
                </div>
              </fieldset>
            </form>
            <section ref="cardPreviews" class="admin-dialog__previews" tabindex="-1" aria-label="Prévisualisations de la carte">
              <RunicButton size="xs" variant="secondary" rune-left="" rune-right="" class="admin-dialog__jump" @click="jumpToCardEditor(cardForm)">Retour à la fiche</RunicButton>
              <SeasonCardPreviews :key="draft.uid" :card="draft" :illustration="localArt" />
            </section>
          </div>
          <footer class="admin-dialog__footer">
            <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving" @click="closeEditor()">Annuler</RunicButton>
            <RunicButton size="sm" type="submit" form="admin-card-form" rune-left="" rune-right="" :disabled="saving || (!draft.uid && !file)">{{ saving ? 'Enregistrement…' : 'Enregistrer la carte' }}</RunicButton>
          </footer>
        </template>
      </dialog>

      <dialog ref="restoreDialog" class="admin-dialog" aria-labelledby="admin-restore-title" @cancel.prevent="closeRestore()">
        <template v-if="player">
          <header class="admin-dialog__heading">
            <div><p class="admin-eyebrow">Joueurs</p><h2 id="admin-restore-title">Restaurer la collection</h2></div>
            <RunicButton size="xs" icon="close" icon-only variant="secondary" aria-label="Fermer" :disabled="saving" @click="closeRestore()" />
          </header>
          <div class="admin-dialog__body">
            <p>Les cartes de la sauvegarde seront réintégrées au Coffre de <strong>{{ player.login }}</strong>. Les cartes récentes seront conservées.</p>
            <RunicSelect :model-value="backupId" label="Sauvegarde" :options="backupOptions" size="sm" placeholder="Choisir une sauvegarde"
              :disabled="saving" @update:model-value="value => backupId = String(value)" />
            <p v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</p>
          </div>
          <footer class="admin-dialog__footer">
            <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving" @click="closeRestore()">Annuler</RunicButton>
            <RunicButton size="sm" rune-left="" rune-right="" :disabled="saving || !backupId" @click="playerAction('restore_inventory')">Restaurer la collection</RunicButton>
          </footer>
        </template>
      </dialog>
      <RunicConfirmModal />
    </div>
  </NuxtLayout>
</template>

<style src="~/assets/css/season-admin.css"></style>
