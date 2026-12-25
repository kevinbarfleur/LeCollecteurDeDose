<script setup lang="ts">
import type { Card, CardTier } from '~/types/card'
import type { SeasonEventDefinition } from '~/types/seasonEvents'
import SeasonEvents from '~/components/admin/SeasonEvents.vue'
import SeasonAdminRoles from '~/components/admin/SeasonAdminRoles.vue'
import SeasonCardPreviews from '~/components/admin/SeasonCardPreviews.vue'
import type { SeasonAdminSummary, SeasonAdminMetrics, SeasonAdminRequest, SeasonAdminBotSignal, SeasonAdminBotHolder } from '~/types/seasonAdmin'
import { seasonAdminLink as adminLink, seasonAdminNavigation } from '~/utils/seasonAdminNavigation'
import { ascendancies } from '~/utils/ascendancies'
import SeasonAdminNavigation from './SeasonAdminNavigation.vue'
import SeasonAdminOverview from './SeasonAdminOverview.vue'
import SeasonEventQueue from './SeasonEventQueue.vue'
import SeasonDesktopBot from './SeasonDesktopBot.vue'
import SeasonBotCockpit from './bot/SeasonBotCockpit.vue'
import SeasonBotHero from './bot/SeasonBotHero.vue'
import { botView } from '~/utils/botView'
import SeasonBotJournal from './bot/journal/SeasonBotJournal.vue'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import SeasonPlayerSheet from '~/components/admin/SeasonPlayerSheet.vue'
import AdminEmblem from '~/components/admin/AdminEmblem.vue'
import AdminNumber from '~/components/admin/AdminNumber.vue'
import type { AscendancyId } from '~/types/ascendancy'

const { t } = useI18n()
const SeasonAltarTest = defineAsyncComponent(() => import('~/components/admin/SeasonAltarTest.vue'))
const SeasonBalance = defineAsyncComponent(() => import('~/components/admin/SeasonBalance.vue'))
const SeasonLines = defineAsyncComponent(() => import('~/components/admin/SeasonLines.vue'))
const SeasonTemples = defineAsyncComponent(() => import('~/components/admin/SeasonTemples.vue'))
const SeasonMarket = defineAsyncComponent(() => import('~/components/admin/SeasonMarket.vue'))
const SeasonGifts = defineAsyncComponent(() => import('~/components/admin/SeasonGifts.vue'))
const SeasonJournal = defineAsyncComponent(() => import('~/components/admin/SeasonJournal.vue'))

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
// Loaded in the browser only: the page drawn by the server knows no load in progress, so the
// buttons only show it once mounted (else the hydration of the page would not match).
const mounted = ref(false)
onMounted(() => { mounted.value = true })
const { data, status, error, refresh } = useFetch<Dashboard>('/api/sets/admin', {
  ...reads, query: { view: 'overview' },
})
const { data: registry, error: registryError, execute: fetchRegistry, clear: clearRegistry } =
  useFetch<{ cards: CardRow[] }>('/api/sets/admin', { ...sections, query: { view: 'registry' } })
const { data: events, error: eventsError, execute: fetchEvents, clear: clearEvents } =
  useFetch<{ scenarios: SeasonEventDefinition[] }>('/api/sets/admin', { ...sections, query: { view: 'events' } })
const state = computed(() => data.value?.state)
// The bot's box sits in the sidebar of every page: its state is followed everywhere
const watchesBot = computed(() => true)
const liveBot = shallowRef<SeasonAdminBotSignal | null>()
const bot = computed(() => liveBot.value === undefined ? state.value?.bot ?? null : liveBot.value)
// Where the bot runs, from its lease (a sign of life every ten seconds): known at the first refresh
const botHolder = shallowRef<SeasonAdminBotHolder | null>(null)
const botCheckFailed = ref(false)
let botRequest: AbortController | undefined

async function refreshBotStatus() {
  if (!import.meta.client || !watchesBot.value || document.hidden || botRequest) return
  const request = new AbortController()
  botRequest = request
  try {
    const result = await $fetch<{ bot: SeasonAdminBotSignal | null, holder?: SeasonAdminBotHolder | null }>('/api/sets/admin/bot-status', {
      signal: request.signal, timeout: 8000, retry: 0,
    })
    liveBot.value = result.bot
    botHolder.value = result.holder ?? null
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
const setName = computed(() => state.value?.setId === 'poe2' ? t('seasonAdmin.setName.poe2') : state.value?.setId === 'poe1' ? t('seasonAdmin.setName.poe1') : state.value?.setId ?? t('seasonAdmin.setName.fallback'))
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
const tierRadio = (['T0', 'T1', 'T2', 'T3'] as const).map(tier => ({ value: tier, label: tier, color: tier.toLowerCase() }))
const rankOptions = [{ value: 'all', label: t('seasonAdmin.registry.filters.all') }, ...tierOptions]
const originOptions = computed(() => [
  { value: 'all', label: t('seasonAdmin.registry.filters.all') }, { value: state.value?.setId ?? '', label: t('seasonAdmin.registry.activeSet') },
  { value: 'community', label: t('seasonAdmin.registry.filters.community') },
])
const drawOptions = [{ value: 'all', label: t('seasonAdmin.registry.filters.all') }, { value: 'active', label: t('seasonAdmin.registry.drawActive') }, { value: 'inactive', label: t('seasonAdmin.registry.drawInactive') }]
const commandOptions = [{ value: 'on', label: t('seasonAdmin.settings.on') }, { value: 'off', label: t('seasonAdmin.settings.off') },
  { value: 'inherit', label: t('seasonAdmin.settings.inherit') }]
// The sign of each switch of the game and of the bot.
const settingEmblems = { chat_boosters: 'boosters', chat_vaals: 'vaal', chat_events: 'events', altar_open: 'altar', activity_visible: 'audit' } as const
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
  return t('seasonAdmin.events.launchFeedback', { scenario: scenarioNames.value.get(request.scenario) ?? request.scenario, status: statusLabels[status] ?? status })
})
const failure = ref('')
const retry = shallowRef<{ id: string; fingerprint: string }>()
const labelsOf = (group: string, ids: string[]): Record<string, string> =>
  Object.fromEntries(ids.map(id => [id, t(`seasonAdmin.${group}.${id}`)]))
const actionLabels = labelsOf('actions', ['card', 'settings', 'give_boosters', 'give_vaals', 'reset_limits', 'backup',
  'restore_inventory', 'event', 'event_messages', 'admin_role', 'game_settings', 'ascendancy', 'player_power', 'temple_cancel', 'event_gift',
  'ascendancy_lines', 'temple_lines', 'effect_pool', 'explorer_content'])
const statusLabels = labelsOf('requestStatus', ['queued', 'applied', 'skipped', 'failed', 'expired'])
const settingLabels = labelsOf('settings.labels', ['chat_boosters', 'chat_vaals', 'chat_events', 'altar_open', 'activity_visible', 'maintenance'])
const dateLabel = (value: string) => new Date(value).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })
// A lease answers at once: a bot that stops lets go of it, one that starts writes it. A lease silent for
// thirty seconds (three signs of life) is a bot gone. Without a lease (a bot before version 0.4.17, or
// none started since), what the bot last reported decides, as before.
const BOT_SILENT_S = 30
const botOnline = computed(() => {
  const holder = botHolder.value
  if (holder) return holder.silent_s < BOT_SILENT_S && bot.value?.connected !== false
  const signal = bot.value
  const freshness = typeof signal?.automatic_events_enabled === 'boolean' ? 100_000 : signal?.events_available ? 120_000 : 480_000
  return Boolean(signal?.connected && now.value - Date.parse(signal.seen_at) < freshness)
})

// The bot of this PC (the desktop app), and the state the admin sees, in the sidebar and on the bot's tab
const desktopBot = useDesktopBot()
const cockpit = computed(() => botView({
  desktop: { mode: desktopBot.mode.value, snapshot: desktopBot.snapshot.value, lines: desktopBot.lines.value, runFrom: desktopBot.runFrom.value },
  holder: botHolder.value, signal: bot.value, now: now.value,
}))
let botFollowUps: ReturnType<typeof setTimeout>[] = []
function botAct(action: 'start' | 'stop' | 'configure') {
  if (action === 'configure') { void desktopBot.configure(); return }
  void (action === 'start' ? desktopBot.start() : desktopBot.stop())
  // The lease and the report follow the local process within seconds: looked at again soon
  botFollowUps.forEach(clearTimeout)
  botFollowUps = [2500, 8000, 15000].map(delay => setTimeout(() => void refreshBotStatus(), delay))
}
onBeforeUnmount(() => botFollowUps.forEach(clearTimeout))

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
const settingDescriptions = labelsOf('settings.descriptions', ['chat_boosters', 'chat_vaals', 'chat_events', 'altar_open', 'activity_visible'])
const numberLabel = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4 })
const botTitle = computed(() => botCheckFailed.value ? t('seasonAdmin.bot.title.unavailable') : botOnline.value ? t('seasonAdmin.bot.title.online') : t('seasonAdmin.bot.title.offline'))
const eventsReady = computed(() => Boolean(botOnline.value && bot.value?.events_available && !bot.value.rehearsal))
const eventAvailability = computed(() => {
  if (botCheckFailed.value) return t('seasonAdmin.bot.availability.checkFailed')
  if (!botOnline.value) return bot.value?.connected ? t('seasonAdmin.bot.availability.expired') : t('seasonAdmin.bot.availability.disconnected')
  if (bot.value?.rehearsal) return t('seasonAdmin.bot.availability.rehearsal')
  if (!eventsReady.value) return t('seasonAdmin.bot.availability.engineMissing')
  return t('seasonAdmin.bot.availability.ready')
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
let lastBotPoll = 0
let desktop: MediaQueryList | undefined
function onDesktopChange(event: MediaQueryListEvent) { if (event.matches) closeMenu() }

function refreshFromTitlebar() {
  if (!saving.value && status.value !== 'pending') {
    void refreshDashboard().catch(() => { failure.value = t('seasonAdmin.feedback.refreshFailed') })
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
  // Every five seconds on the bot's tab, where an admin starts or stops it; every twenty elsewhere.
  botPoll = setInterval(() => { if (tab.value === 'bot' || Date.now() - lastBotPoll >= 20_000) { lastBotPoll = Date.now(); void refreshBotStatus() } }, 5_000)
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
    failure.value = t('seasonAdmin.registry.editor.imageTooLarge')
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
    message.value = action === 'give_boosters' ? t('seasonAdmin.feedback.boostersOpened', { amount: String(result.boosters) }) : actionLabels[action] ?? t('seasonAdmin.feedback.actionSaved')
    if (action === 'event') {
      launchedId.value = requestId
      message.value = t('seasonAdmin.feedback.eventSent')
    }
    await refreshDashboard()
    return result
  } catch (error) {
    failure.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage ?? t('seasonAdmin.feedback.actionFailed')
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
  catch { failure.value = t('seasonAdmin.registry.editor.readImageFailed'); return }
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
const boosterAmount = ref<number | null>(1)
const orbAmount = ref<number | null>(1)
const searching = ref(false)
const validBoosterAmount = computed(() => Number.isInteger(boosterAmount.value) && boosterAmount.value! >= 1 && boosterAmount.value! <= (player.value?.remaining ?? 0))
const validOrbAmount = computed(() => Number.isInteger(orbAmount.value) && orbAmount.value! >= 1 && orbAmount.value! <= 100)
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
    failure.value = t('seasonAdmin.players.search.failed')
  } finally { searching.value = false }
}

async function playerAction(action: string) {
  const id = player.value?.twitch_id
  if (!id) return
  const value = { playerId: id, amount: action === 'give_boosters' ? boosterAmount.value : orbAmount.value, backupId: backupId.value }
  if (action === 'reset_limits' && !await confirm({
    title: t('seasonAdmin.players.reset.title'), message: t('seasonAdmin.players.reset.confirmMessage', { login: String(player.value?.login) }),
    confirmText: t('seasonAdmin.players.reset.action'), cancelText: t('common.cancel'),
  })) return
  if (action === 'restore_inventory' && !backupId.value) return
  if (await submit(action, value)) {
    if (action === 'restore_inventory') closeRestore()
    await searchPlayer(id)
  }
}

const ascendancyOptions = [
  { value: 'none', label: t('seasonAdmin.players.ascendancy.none') },
  ...ascendancies.map(entry => ({ value: entry.id, label: t(entry.nameKey) + ' · ' + t(entry.epithetKey).toLowerCase() })),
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
    title: maintenance ? t('seasonAdmin.system.maintenance.enableTitle') : t('seasonAdmin.system.maintenance.reopenGame'),
    message: maintenance ? t('seasonAdmin.system.maintenance.enableMessage') : t('seasonAdmin.system.maintenance.reopenMessage'),
    confirmText: maintenance ? t('seasonAdmin.system.maintenance.enable') : t('seasonAdmin.system.maintenance.reopen'),
    cancelText: t('common.cancel'),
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
        <NuxtLink v-if="!inWindowsApp" class="admin-brand" to="/" :aria-label="t('seasonAdmin.shell.brandLabel')">
          <img src="/images/logo.png" width="38" height="38" alt="">
          <i18n-t scope="global" keypath="seasonAdmin.shell.brand" tag="span"><template #suffix><small>{{ t('seasonAdmin.shell.brandSuffix') }}</small></template></i18n-t>
        </NuxtLink>
        <p class="admin-shell__label">{{ t('seasonAdmin.shell.title') }}</p>
        <div class="admin-shell__actions">
          <RunicButton class="admin-shell__refresh" size="xs" variant="secondary"
            :disabled="saving || (mounted && status === 'pending')" @click="refreshDashboard">
            <RunicIcon name="refresh" size="xs" /> {{ t('seasonAdmin.shell.refresh') }}
          </RunicButton>
          <RunicButton class="admin-shell__menu" size="sm" variant="secondary"
            :aria-label="t('seasonAdmin.shell.menu')" aria-haspopup="dialog" aria-controls="admin-mobile-navigation" @click="showMenu">
            <RunicIcon name="menu" size="sm" />
          </RunicButton>
        </div>
        <RunicCornice variant="eave" seed="season-admin-cornice" class="admin-shell__cornice" />
      </header>

      <aside class="admin-sidebar">
        <div class="admin-sidebar__inner">
          <div class="admin-sidebar__top">
            <SeasonBotCockpit :view="cockpit" :now="now" :mode="desktopBot.mode.value" :busy="desktopBot.busy.value" @act="botAct" />
            <SeasonAdminNavigation :active="tab" :pending="pendingRequests.length" />
          </div>
          <div class="admin-account">
            <RunicOrnament variant="fleuron" class="admin-account__fleuron" />
            <span class="admin-avatar">
              <img v-if="user?.avatar" :src="user.avatar" alt="" width="38" height="38" />
              <AdminEmblem v-else id="admins" :size="30" />
            </span>
            <div class="admin-account__who"><strong :title="user?.displayName || user?.login">{{ user?.displayName || user?.login || t('seasonAdmin.shell.accountFallback') }}</strong><small>{{ t('seasonAdmin.shell.accountKind') }}</small></div>
          </div>
        </div>
      </aside>

      <dialog id="admin-mobile-navigation" ref="mobileMenu" class="admin-mobile-menu" aria-labelledby="admin-mobile-title"
        @click.self="closeMenu">
        <RunicBox padding="sm" :wear="false" class="admin-panel">
          <div class="admin-panel__heading">
            <h2 id="admin-mobile-title">{{ t('seasonAdmin.shell.title') }}</h2>
            <RunicButton size="xs" variant="secondary" icon="close" icon-only :aria-label="t('seasonAdmin.shell.closeMenu')" @click="closeMenu" />
          </div>
          <SeasonBotCockpit class="admin-mobile-menu__bot" :view="cockpit" :now="now" :mode="desktopBot.mode.value" :busy="desktopBot.busy.value"
            @act="botAct" @select="closeMenu" />
          <SeasonAdminNavigation :active="tab" :pending="pendingRequests.length" @select="closeMenu" />
          <RunicButton v-if="!refreshInTitlebar" size="xs" variant="secondary" :disabled="saving || (mounted && status === 'pending')"
            @click="refreshDashboard"><RunicIcon name="refresh" size="xs" /> {{ t('seasonAdmin.shell.refresh') }}</RunicButton>
        </RunicBox>
      </dialog>

      <main ref="workspace" class="admin-workspace">
        <RunicButton v-if="refreshInTitlebar" class="admin-workspace__menu" size="sm" variant="secondary"
          :aria-label="t('seasonAdmin.shell.menu')" aria-haspopup="dialog" aria-controls="admin-mobile-navigation" @click="showMenu">
          <RunicIcon name="menu" size="sm" />
        </RunicButton>
        <header v-if="tab !== 'events' || !state || !events" class="admin-view-heading">
          <div>
            <h1 tabindex="-1">{{ t(currentView.labelKey) }}</h1>
            <p v-if="currentView.descriptionKey">{{ t(currentView.descriptionKey) }}</p>
          </div>
          <span v-if="tab === 'overview'" class="admin-view-date">{{ today }}</span>
        </header>

        <SeasonBotHero v-if="tab === 'bot'" :view="cockpit" :now="now" :mode="desktopBot.mode.value" :busy="desktopBot.busy.value"
          :failure="desktopBot.failure.value" :lines="desktopBot.lines.value" :channel="desktopBot.snapshot.value?.channel ?? null"
          :version="bot?.version ?? null" :this-host="desktopBot.snapshot.value?.host ?? null" @act="botAct" />
        <!-- An app before 0.4.18 lays its own panel over the page -->
        <SeasonDesktopBot v-if="tab === 'bot' && !error && desktopBot.mode.value === 'legacy'" />

        <RunicBox v-if="error && !state" padding="sm" :wear="false" class="admin-panel" role="alert">
          <p>{{ t('seasonAdmin.feedback.unavailable') }}</p>
          <RunicButton size="sm" @click="refreshDashboard">{{ t('seasonAdmin.feedback.retry') }}</RunicButton>
        </RunicBox>
        <p v-else-if="!state" role="status">{{ t('seasonAdmin.feedback.loading') }}</p>
        <template v-else>
          <div v-if="saving || message || failure" class="admin-feedback" :class="{ 'admin-feedback--error': failure }">
            <p v-if="failure" role="alert">{{ failure }}</p>
            <p v-else role="status">{{ saving ? t('seasonAdmin.feedback.saving') : launchFeedback || message }}</p>
          </div>

          <SeasonAdminOverview v-if="tab === 'overview'" :summary="state" :metrics="metrics" :metrics-unavailable="Boolean(metricsError)"
            :active-cards="enabledCardCount" :set-name="setName" :prelaunch="prelaunch" :now="now"
            :requests="pendingRequests" :titles="scenarioNames" :action-labels="actionLabels"
            :bot="bot" :bot-holder="botHolder" :bot-online="botOnline" :bot-check-failed="botCheckFailed"
              :events-ready="eventsReady" :event-availability="eventAvailability" />

          <template v-else-if="tab === 'registry'">
            <RunicBox padding="sm" :wear="false" class="admin-panel admin-registry" role="region" aria-labelledby="admin-registry-title">
              <div class="admin-panel__heading">
                <h2 id="admin-registry-title"><i18n-t scope="global" keypath="seasonAdmin.registry.title"><template #desktop><span class="admin-desktop-copy">{{ t('seasonAdmin.registry.titleDesktop') }}</span></template></i18n-t></h2>
                <RunicButton size="sm" :aria-label="t('seasonAdmin.registry.addLabel')" @click="editCard()">
                  <i18n-t scope="global" keypath="seasonAdmin.registry.add"><template #desktop><span class="admin-desktop-copy">{{ t('seasonAdmin.registry.addDesktop') }}</span></template></i18n-t>
                </RunicButton>
              </div>
              <div class="admin-filters">
                <div class="admin-field admin-filters__search">
                  <label for="admin-registry-q">{{ t('seasonAdmin.registry.filters.searchLabel') }}</label>
                  <RunicInput v-model="query" icon="search" size="sm" :placeholder="t('seasonAdmin.registry.filters.searchPlaceholder')"
                    :input-attrs="{ id: 'admin-registry-q', type: 'search' }" />
                </div>
                <RunicSelect :model-value="setFilter" :options="originOptions" :label="t('seasonAdmin.registry.filters.origin')" size="sm"
                  @update:model-value="value => setFilter = String(value)" />
                <RunicSelect :model-value="tierFilter" :options="rankOptions" :label="t('seasonAdmin.registry.tier')" size="sm"
                  @update:model-value="value => tierFilter = String(value)" />
                <RunicSelect :model-value="drawFilter" :options="drawOptions" :label="t('seasonAdmin.registry.filters.draw')" size="sm"
                  @update:model-value="value => drawFilter = String(value)" />
              </div>
            </RunicBox>
            <RunicBox padding="sm" :wear="false" class="admin-panel admin-registry">
              <template v-if="registryError && !registry">
                <p role="alert">{{ t('seasonAdmin.registry.loadFailed') }}</p>
                <RunicButton size="sm" @click="fetchRegistry()">{{ t('seasonAdmin.feedback.retry') }}</RunicButton>
              </template>
              <p v-else-if="!registry" role="status">{{ t('seasonAdmin.registry.loading') }}</p>
              <template v-else-if="visibleCards.length">
                <table class="admin-table" :aria-label="t('seasonAdmin.registry.tableLabel')">
                  <thead><tr><th scope="col">{{ t('seasonAdmin.registry.columns.card') }}</th><th scope="col" class="admin-table__tier">{{ t('seasonAdmin.registry.columns.rank') }}</th><th scope="col" class="admin-table__weight">{{ t('seasonAdmin.registry.columns.weight') }}</th><th scope="col" class="admin-table__draw">{{ t('seasonAdmin.registry.columns.draw') }}</th><th scope="col"><span class="sr-only">{{ t('seasonAdmin.registry.columns.action') }}</span></th></tr></thead>
                  <tbody>
                    <tr v-for="card in visibleCards" :key="card.uid">
                      <td>
                        <div class="admin-card-name">
                          <span class="admin-card-name__art"><img :src="card.gameData.img" alt="" width="44" height="44" loading="lazy"></span>
                          <div>
                            <strong>{{ card.name }}</strong>
                            <small><span class="admin-card-name__mobile">{{ card.tier }} · </span>{{ card.setId === 'community' ? t('seasonAdmin.registry.easterEgg') : card.itemClass }}<span v-if="!card.enabled" class="admin-card-name__mobile"> · {{ t('seasonAdmin.registry.drawInactive') }}</span></small>
                          </div>
                        </div>
                      </td>
                      <td class="admin-table__tier"><span class="admin-rank" :data-tier="card.tier">{{ card.tier }}</span></td>
                      <td class="admin-table__weight">{{ numberLabel.format(card.weight) }}</td>
                      <td class="admin-table__draw"><span class="admin-state" :class="{ 'is-positive': card.enabled }">{{ card.enabled ? t('seasonAdmin.registry.drawActive') : t('seasonAdmin.registry.drawInactive') }}</span></td>
                      <td><RunicButton size="xs" variant="secondary"
                        :aria-label="t('seasonAdmin.registry.editLabel', { name: card.name })" @click="editCard(card)">{{ t('seasonAdmin.registry.edit') }}</RunicButton></td>
                    </tr>
                  </tbody>
                </table>
                <div class="admin-pagination">
                  <span aria-live="polite">{{ t('seasonAdmin.registry.pagination', { from: page * pageSize + 1, to: Math.min((page + 1) * pageSize, cards.length), total: cards.length }) }}</span>
                  <div>
                    <RunicButton size="xs" variant="secondary" :disabled="page === 0" @click="page--">{{ t('seasonAdmin.registry.previous') }}</RunicButton>
                    <RunicButton size="xs" variant="secondary" :disabled="(page + 1) * pageSize >= cards.length" @click="page++">{{ t('seasonAdmin.registry.next') }}</RunicButton>
                  </div>
                </div>
              </template>
              <div v-else class="admin-empty">
                <strong>{{ t('seasonAdmin.registry.empty.title') }}</strong>
                <p>{{ t('seasonAdmin.registry.empty.text') }}</p>
                <RunicButton size="sm" variant="secondary" @click="clearFilters">{{ t('seasonAdmin.registry.empty.clear') }}</RunicButton>
              </div>
            </RunicBox>
          </template>

          <SeasonAltarTest v-else-if="tab === 'altar'" />

          <template v-else-if="tab === 'players'">
            <RunicBox padding="sm" :wear="false" class="admin-panel" role="region" aria-labelledby="admin-player-search-title">
              <div class="admin-panel__heading admin-panel__heading--emblem">
                <AdminEmblem id="players" :size="44" />
                <h2 id="admin-player-search-title">{{ t('seasonAdmin.players.search.title') }}</h2>
              </div>
              <form class="admin-inline" @submit.prevent="searchPlayer()">
                <div class="admin-field admin-grow">
                  <label for="admin-player-query">{{ t('seasonAdmin.players.search.label') }}</label>
                  <RunicInput v-model="playerQuery" :placeholder="t('seasonAdmin.players.search.placeholder')" icon="search"
                    :input-attrs="{ id: 'admin-player-query', required: true, maxlength: 26 }" />
                </div>
                <RunicButton type="submit" :disabled="searching">{{ searching ? t('seasonAdmin.players.search.searching') : t('seasonAdmin.players.search.submit') }}</RunicButton>
              </form>
              <div v-if="playerSearched && !players.length" class="admin-empty">
                <strong>{{ t('seasonAdmin.players.search.emptyTitle') }}</strong><p>{{ t('seasonAdmin.players.search.emptyText') }}</p>
              </div>
              <RunicSelect v-else-if="players.length > 1" :model-value="player?.twitch_id ?? ''" :options="playerOptions"
                :label="t('seasonAdmin.players.search.several')" :placeholder="t('seasonAdmin.players.search.choose')" size="sm" @update:model-value="choosePlayer" />
            </RunicBox>

            <template v-if="player">
              <!-- The player: their name in a gilded ring, and what they hold right now. -->
              <RunicBox padding="md" :wear="false" class="admin-panel admin-player-card">
                <div class="admin-player-card__who">
                  <span class="admin-medallion admin-medallion--large" aria-hidden="true">{{ player.login.charAt(0).toUpperCase() }}</span>
                  <div>
                    <h2>{{ player.login }}</h2>
                    <small>{{ t('seasonAdmin.players.twitchId', { id: player.twitch_id }) }}</small>
                  </div>
                  <AscendancyEmblem v-if="player.ascendancy" :id="player.ascendancy as AscendancyId" :size="54" class="admin-player-card__ascendancy" />
                </div>
                <div class="admin-player-card__counts">
                  <RunicNumber :value="player.cards" :label="t('seasonAdmin.players.metrics.cards')" size="md" />
                  <RunicNumber :value="player.remaining" :label="t('seasonAdmin.players.metrics.remaining')" size="md" />
                  <RunicNumber :value="player.vaal_orbs" :label="t('seasonAdmin.players.metrics.vaalOrbs')" color="vaal" size="md" />
                </div>
              </RunicBox>
              <div class="admin-panels">
                <RunicBox padding="md" :wear="false" class="admin-panel">
                  <div class="admin-panel__heading admin-panel__heading--emblem">
                    <AdminEmblem id="boosters" :size="44" />
                    <div><h2>{{ t('seasonAdmin.players.boosters.title') }}</h2><p class="admin-muted">{{ t('seasonAdmin.players.boosters.help') }}</p></div>
                  </div>
                  <div class="admin-give">
                    <AdminNumber v-model="boosterAmount" :min="1" :max="Math.max(1, player.remaining)" :disabled="!player.remaining"
                      :unit="t('seasonAdmin.players.boosters.unit')" :input-attrs="{ 'aria-label': t('seasonAdmin.players.boosters.amount') }" />
                    <RunicButton :disabled="saving || !validBoosterAmount" @click="playerAction('give_boosters')">{{ t('seasonAdmin.players.boosters.submit') }}</RunicButton>
                  </div>
                  <p v-if="!player.remaining" class="admin-muted">{{ t('seasonAdmin.players.boosters.exhausted') }}</p>
                </RunicBox>
                <RunicBox padding="md" :wear="false" class="admin-panel">
                  <div class="admin-panel__heading admin-panel__heading--emblem">
                    <AdminEmblem id="vaal" :size="44" />
                    <div><h2>{{ t('seasonAdmin.players.orbs.title') }}</h2><p class="admin-muted">{{ t('seasonAdmin.players.orbs.help') }}</p></div>
                  </div>
                  <div class="admin-give">
                    <AdminNumber v-model="orbAmount" :min="1" :max="100" :unit="t('seasonAdmin.players.orbs.unit')"
                      :input-attrs="{ 'aria-label': t('seasonAdmin.players.orbs.amount') }" />
                    <RunicButton :disabled="saving || !validOrbAmount" @click="playerAction('give_vaals')">{{ t('seasonAdmin.players.orbs.submit') }}</RunicButton>
                  </div>
                </RunicBox>
              </div>
              <RunicBox padding="md" :wear="false" class="admin-panel">
                <h2>{{ t('seasonAdmin.players.account.title') }}</h2>
                <div class="admin-settings-row admin-settings-row--emblem">
                  <AdminEmblem id="players" :size="40" />
                  <div><h3>{{ t('seasonAdmin.players.reset.title') }}</h3><p>{{ t('seasonAdmin.players.reset.help') }}</p></div>
                  <RunicButton size="sm" variant="secondary" :disabled="saving" @click="playerAction('reset_limits')">{{ t('seasonAdmin.players.reset.action') }}</RunicButton>
                </div>
                <div class="admin-settings-row admin-settings-row--emblem">
                  <AscendancyEmblem :id="(player.ascendancy as AscendancyId) ?? null" :size="40" :hidden="!player.ascendancy" />
                  <div><h3>{{ t('seasonAdmin.players.ascendancy.title') }}</h3><p>{{ t('seasonAdmin.players.ascendancy.help') }}</p></div>
                  <RunicSelect :aria-label="t('seasonAdmin.players.ascendancy.label')" :options="ascendancyOptions" size="sm" :disabled="saving"
                    class="admin-player-ascendancy" :model-value="player.ascendancy ?? 'none'" @update:model-value="assignAscendancy" />
                </div>
                <div class="admin-settings-row admin-settings-row--emblem">
                  <AdminEmblem id="backups" :size="40" />
                  <div><h3>{{ t('seasonAdmin.players.restore.title') }}</h3><p>{{ t('seasonAdmin.players.restore.help') }}</p></div>
                  <RunicButton v-if="state.backups.length" size="sm" variant="secondary" :disabled="saving"
                    @click="openRestore">{{ t('seasonAdmin.players.restore.open') }}</RunicButton>
                  <RunicButton v-else :to="adminLink('backups')" size="sm" variant="secondary">{{ t('seasonAdmin.players.restore.seeBackups') }}</RunicButton>
                </div>
              </RunicBox>
              <SeasonPlayerSheet :player-id="player.twitch_id" :busy="saving" :submit="submit" @changed="searchPlayer(player.twitch_id)" />
            </template>
          </template>

          <RunicBox v-else-if="tab === 'events' && eventsError && !events" padding="sm" :wear="false" class="admin-panel">
            <p role="alert">{{ t('seasonAdmin.events.loadFailed') }}</p>
            <RunicButton size="sm" @click="fetchEvents()">{{ t('seasonAdmin.feedback.retry') }}</RunicButton>
          </RunicBox>
          <p v-else-if="tab === 'events' && !events" role="status">{{ t('seasonAdmin.events.loading') }}</p>
          <SeasonEvents v-else-if="tab === 'events'" :scenarios="events?.scenarios ?? []"
            :ready="eventsReady" :bot-title="botTitle" :availability="eventAvailability" :busy="saving"
            :save="saveEventMessages" :launch="launchEvent" :launch-error="failure">
            <template #queue>
              <SeasonEventQueue :title="t('seasonAdmin.events.queueTitle')" :requests="pendingRequests" :titles="scenarioNames" :now="now"
                :available="eventsReady" :availability="eventAvailability" />
            </template>
            <template #history>
              <div class="admin-panels">
                <RunicBox padding="sm" :wear="false" class="admin-panel">
                  <h2>{{ t('seasonAdmin.events.requests.title') }}</h2>
                  <ul v-if="state.requests.length" class="admin-log">
                    <li v-for="entry in state.requests" :key="entry.id">
                      <div><strong>{{ scenarioNames.get(entry.scenario) ?? entry.scenario }}</strong><small>{{ entry.target_login ? '@' + entry.target_login : t('seasonAdmin.events.requests.automaticTarget') }} · {{ dateLabel(entry.created_at) }}</small></div>
                      <span class="admin-state" :class="{ 'is-positive': entry.status === 'applied', 'is-pending': requestStatus(entry) === 'queued' }">{{ statusLabels[requestStatus(entry)] ?? entry.status }}</span>
                    </li>
                  </ul>
                  <p v-else class="admin-muted">{{ t('seasonAdmin.events.requests.empty') }}</p>
                </RunicBox>
                <RunicBox padding="sm" :wear="false" class="admin-panel">
                  <h2>{{ t('seasonAdmin.events.applied.title') }}</h2>
                  <ul v-if="state.events.length" class="admin-log">
                    <li v-for="entry in state.events" :key="entry.id"><div><strong>{{ scenarioNames.get(entry.scenario) ?? entry.scenario }}</strong><p>{{ entry.summary }}</p><small>{{ dateLabel(entry.applied_at) }}</small></div></li>
                  </ul>
                  <p v-else class="admin-muted">{{ t('seasonAdmin.events.applied.empty') }}</p>
                </RunicBox>
              </div>
            </template>
          </SeasonEvents>

          <template v-else-if="tab === 'bot'">
            <SeasonBotJournal :now="now" :online="botOnline" />
            <RunicBox padding="sm" :wear="false" class="admin-panel">
              <h2>{{ t('seasonAdmin.bot.commands') }}</h2>
              <div v-for="key in botSettingKeys" :key="key" class="admin-settings-row admin-settings-row--emblem">
                <AdminEmblem :id="settingEmblems[key]" :size="40" :dim="commandValue(key) === 'off'" />
                <div>
                  <h3>{{ settingLabels[key] }}</h3>
                  <p>{{ settingDescriptions[key] }}</p>
                  <small v-if="state.settings[key] === null">{{ commandValue(key) ? (botOnline ? t('seasonAdmin.bot.detected') : t('seasonAdmin.bot.lastReported')) : t('seasonAdmin.bot.waiting') }}</small>
                </div>
                <RunicRadio :options="commandOptions" size="sm" :model-value="state.settings[key] === null ? 'inherit' : commandValue(key)"
                  :disabled="saving" :aria-label="settingLabels[key]" @update:model-value="value => updateSetting(String(value), key)" />
              </div>
            </RunicBox>
          </template>

          <template v-else-if="tab === 'system'">
            <RunicBox padding="sm" :wear="false" class="admin-panel">
              <h2>{{ t('seasonAdmin.system.title') }}</h2>
              <div v-for="key in gameSettingKeys" :key="key" class="admin-settings-row admin-settings-row--emblem">
                <AdminEmblem :id="settingEmblems[key]" :size="40" :dim="!state.settings[key]" />
                <div><h3>{{ settingLabels[key] }}</h3><p>{{ settingDescriptions[key] }}</p></div>
                <label class="admin-switch">
                  <RunicRadio :model-value="Boolean(state.settings[key])" toggle :disabled="saving" :aria-label="settingLabels[key]"
                    @update:model-value="value => updateSetting(value ? 'on' : 'off', key)" />
                  {{ state.settings[key] ? t('seasonAdmin.settings.on') : t('seasonAdmin.settings.off') }}
                </label>
              </div>
              <div class="admin-settings-row admin-settings-row--emblem">
                <AdminEmblem id="system" :size="40" />
                <div><h3>{{ t('seasonAdmin.system.maintenance.title') }}</h3><p>{{ state.settings.maintenance ? t('seasonAdmin.system.maintenance.active') : t('seasonAdmin.system.maintenance.help') }}</p></div>
                <RunicButton size="sm" variant="secondary" :disabled="saving" @click="toggleMaintenance()">{{ state.settings.maintenance ? t('seasonAdmin.system.maintenance.reopenGame') : t('seasonAdmin.system.maintenance.enable') }}</RunicButton>
              </div>
            </RunicBox>
          </template>

          <SeasonBalance v-else-if="tab === 'balance'" @change="refreshDashboard()" />

          <SeasonLines v-else-if="tab === 'lines'" />

          <SeasonTemples v-else-if="tab === 'temple'" :busy="saving" :submit="submit" />

          <SeasonMarket v-else-if="tab === 'market'" :busy="saving" :submit="submit" />

          <SeasonGifts v-else-if="tab === 'gifts'" :busy="saving" :submit="submit" />

          <SeasonAdminRoles v-else-if="tab === 'admins'" @change="refreshDashboard()" />

          <RunicBox v-else-if="tab === 'backups'" padding="sm" :wear="false" class="admin-panel">
            <div class="admin-panel__heading">
              <div class="admin-panel__heading admin-panel__heading--emblem">
                <AdminEmblem id="backups" :size="48" />
                <div><h2>{{ t('seasonAdmin.backups.title') }}</h2><p class="admin-muted">{{ t('seasonAdmin.backups.help') }}</p></div>
              </div>
              <RunicButton :disabled="saving" @click="submit('backup')">{{ t('seasonAdmin.backups.create') }}</RunicButton>
            </div>
            <ul v-if="state.backups.length" class="admin-log">
              <li v-for="entry in state.backups" :key="entry.id">
                <span class="admin-service__who"><AdminEmblem id="backups" :size="30" /><strong><time :datetime="entry.created_at">{{ dateLabel(entry.created_at) }}</time></strong></span>
                <RunicButton size="xs" variant="secondary" :href="'/api/sets/admin?backup=' + entry.id"
                  :external="false" :download="'collection-' + entry.id + '.json'">{{ t('seasonAdmin.backups.download') }}</RunicButton>
              </li>
            </ul>
            <div v-else class="admin-empty-state"><AdminEmblem id="backups" :size="58" dim /><p>{{ t('seasonAdmin.backups.empty') }}</p></div>
            <div class="admin-inline">
              <RunicButton size="sm" variant="secondary" :to="adminLink('players')">{{ t('seasonAdmin.backups.restore') }}</RunicButton>
            </div>
          </RunicBox>

          <SeasonJournal v-else :titles="scenarioNames" :action-labels="actionLabels" />
        </template>
      </main>

      <dialog ref="editor" class="admin-dialog admin-dialog--card" aria-labelledby="admin-editor-title" @cancel.prevent="closeEditor()">
        <template v-if="draft">
          <header class="admin-dialog__heading">
            <div><p class="admin-eyebrow">{{ t('seasonAdmin.registry.editor.eyebrow', { origin: draft.setId === 'community' ? t('seasonAdmin.registry.easterEgg') : t('seasonAdmin.registry.activeSet') }) }}</p><h2 id="admin-editor-title">{{ draft.uid ? t('seasonAdmin.registry.editor.editTitle') : t('seasonAdmin.registry.editor.createTitle') }}</h2></div>
            <div class="admin-dialog__controls">
              <RunicButton size="xs" variant="secondary" class="admin-dialog__jump" @click="jumpToCardEditor(cardPreviews)">{{ t('seasonAdmin.registry.editor.jumpToPreviews') }}</RunicButton>
              <RunicButton size="xs" variant="secondary" icon="close" icon-only :aria-label="t('seasonAdmin.registry.editor.close')" :disabled="saving" @click="closeEditor()" />
            </div>
          </header>
          <div class="admin-dialog__body admin-dialog__body--card">
            <form id="admin-card-form" ref="cardForm" :key="draft.uid" class="admin-dialog__form" tabindex="-1" :aria-label="t('seasonAdmin.registry.editor.sheet')" @submit.prevent="saveCard">
              <div v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</div>
              <fieldset>
                <legend>{{ t('seasonAdmin.registry.editor.sheet') }}</legend>
                <div class="admin-form-grid">
                  <div class="admin-field">
                    <label for="admin-card-name">{{ t('seasonAdmin.registry.editor.name') }}</label>
                    <RunicInput v-model="draft.name" size="sm" :clearable="false" :placeholder="t('seasonAdmin.registry.editor.namePlaceholder')"
                      :input-attrs="{ id: 'admin-card-name', required: true, autofocus: true, maxlength: 140 }" />
                  </div>
                  <div class="admin-field">
                    <label for="admin-card-type">{{ t('seasonAdmin.registry.editor.type') }}</label>
                    <RunicInput v-model="draft.itemClass" size="sm" :clearable="false" :placeholder="t('seasonAdmin.registry.editor.typePlaceholder')"
                      :input-attrs="{ id: 'admin-card-type', required: true, maxlength: 80 }" />
                  </div>
                  <label class="admin-field admin-span">{{ t('seasonAdmin.registry.editor.description') }} <textarea v-model="draft.flavourText" class="admin-groove" rows="2" maxlength="1500" :placeholder="t('seasonAdmin.registry.editor.descriptionPlaceholder')" /></label>
                  <div v-if="!draft.uid" class="admin-field admin-span">
                    <label for="admin-card-slug">{{ t('seasonAdmin.registry.editor.slug') }}</label>
                    <RunicInput v-model="slug" size="sm" :clearable="false" :placeholder="t('seasonAdmin.registry.editor.slugPlaceholder')"
                      :input-attrs="{ id: 'admin-card-slug', maxlength: 70 }" />
                  </div>
                </div>
              </fieldset>
              <fieldset>
                <legend>{{ t('seasonAdmin.registry.editor.image') }}</legend>
                <input ref="fileInput" type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" @change="chooseArt">
                <div class="admin-inline admin-upload">
                  <span class="admin-upload__thumb"><img v-if="localArt || draft.gameData.img" :src="localArt || draft.gameData.img" alt=""><AdminEmblem v-else id="cards" :size="28" dim /></span>
                  <RunicButton variant="secondary" size="sm" :disabled="saving" @click="fileInput?.click()">{{ t('seasonAdmin.registry.editor.chooseFile') }}</RunicButton>
                  <small class="admin-muted">{{ file?.name ?? t('seasonAdmin.registry.editor.fileHint') }}</small>
                </div>
              </fieldset>
              <fieldset>
                <legend>{{ t('seasonAdmin.registry.editor.drawRules') }}</legend>
                <div class="admin-form-grid">
                  <div class="admin-field">
                    <span class="admin-field__label">{{ t('seasonAdmin.registry.tier') }}</span>
                    <RunicRadio :model-value="draft.tier" :options="tierRadio" size="sm" :aria-label="t('seasonAdmin.registry.tier')"
                      @update:model-value="value => { if (draft) draft.tier = value as CardTier }" />
                  </div>
                  <div class="admin-field">
                    <label for="admin-card-weight">{{ t('seasonAdmin.registry.editor.weight') }}</label>
                    <AdminNumber v-model="draft.weight" size="sm" :min="0.0001" :max="100" :step="0.05" :input-attrs="{ id: 'admin-card-weight', required: true }" />
                  </div>
                  <label class="admin-switch admin-span">
                    <RunicRadio v-model="draft.enabled" toggle />
                    {{ t('seasonAdmin.registry.editor.enabled') }}
                  </label>
                </div>
              </fieldset>
            </form>
            <section ref="cardPreviews" class="admin-dialog__previews" tabindex="-1" :aria-label="t('seasonAdmin.registry.editor.previews')">
              <RunicButton size="xs" variant="secondary" class="admin-dialog__jump" @click="jumpToCardEditor(cardForm)">{{ t('seasonAdmin.registry.editor.jumpToSheet') }}</RunicButton>
              <SeasonCardPreviews :key="draft.uid" :card="draft" :illustration="localArt" />
            </section>
          </div>
          <footer class="admin-dialog__footer">
            <RunicButton size="sm" variant="secondary" :disabled="saving" @click="closeEditor()">{{ t('common.cancel') }}</RunicButton>
            <RunicButton size="sm" type="submit" form="admin-card-form" :disabled="saving || (!draft.uid && !file)">{{ saving ? t('seasonAdmin.registry.editor.saving') : t('seasonAdmin.registry.editor.save') }}</RunicButton>
          </footer>
        </template>
      </dialog>

      <dialog ref="restoreDialog" class="admin-dialog" aria-labelledby="admin-restore-title" @cancel.prevent="closeRestore()">
        <template v-if="player">
          <header class="admin-dialog__heading">
            <div><p class="admin-eyebrow">{{ t('seasonAdmin.nav.views.players.label') }}</p><h2 id="admin-restore-title">{{ t('seasonAdmin.players.restore.title') }}</h2></div>
            <RunicButton size="xs" icon="close" icon-only variant="secondary" :aria-label="t('common.close')" :disabled="saving" @click="closeRestore()" />
          </header>
          <div class="admin-dialog__body">
            <i18n-t scope="global" keypath="seasonAdmin.players.restore.text" tag="p"><template #login><strong>{{ player.login }}</strong></template></i18n-t>
            <RunicSelect :model-value="backupId" :label="t('seasonAdmin.players.restore.backup')" :options="backupOptions" size="sm" :placeholder="t('seasonAdmin.players.restore.choose')"
              :disabled="saving" @update:model-value="value => backupId = String(value)" />
            <p v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</p>
          </div>
          <footer class="admin-dialog__footer">
            <RunicButton size="sm" variant="secondary" :disabled="saving" @click="closeRestore()">{{ t('common.cancel') }}</RunicButton>
            <RunicButton size="sm" :disabled="saving || !backupId" @click="playerAction('restore_inventory')">{{ t('seasonAdmin.players.restore.title') }}</RunicButton>
          </footer>
        </template>
      </dialog>
      <RunicConfirmModal />
    </div>
  </NuxtLayout>
</template>

<style src="~/assets/css/season-admin.css"></style>
