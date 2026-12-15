<script setup lang="ts">
import LegacyAltar from '~/components/altar/LegacyAltar.vue'
import TempleCardTile from '~/components/temple/TempleCardTile.vue'
import TempleAssembly, { type AssemblyEntry } from '~/components/temple/TempleAssembly.vue'
import TempleSatellites from '~/components/temple/TempleSatellites.vue'
import '~/assets/css/temple-room.css'
import GameCard from '~/components/card/GameCard.vue'
import type { Card, CardTier } from '~/types/card'
import type { AnyVaalOutcome, VaalOutcomeNewCard } from '~/types/vaalOutcome'
import { resolveSeasonCard, seasonCards } from '~/utils/staticCardCatalog'
import { templeMovement, templeOutcomeName, templeStatusName, templeTime } from '~/utils/templeOutcomes'

type Entry = { playerId: string, login: string, uid: number, foil: boolean, status: string, outcome: string | null, resultUid: number | null, placedAt: string }
type Temple = {
  id: string, status: 'open' | 'closed' | 'resolved' | 'cancelled', version: number, setId: string,
  openedAt: string, closedAt: string | null, resolvedAt: string | null, openedBy: string | null, entries: Entry[],
  host: { playerId: string, login: string, uid: number, foil: boolean, outcome: string, resultUid: number | null } | null,
  cards: Array<{ uid: number, tier: CardTier, descriptor: Card | null }>,
}
type Room = { temple: Temple, viewer: string | null, canHost: boolean }
type CatalogRow = { uid: number, tier: CardTier, normal: number, foil: number, reservedNormal?: number, reservedFoil?: number, descriptor: Card | null }

// One session of the Temple: the live room on the real Altar while it is open or closed, a
// frozen room (every satellite showing its fate) once judged, and a plain page for visitors who
// are not signed in and for cancelled sessions. The page around it (pages/temple/[[id]].vue)
// puts the door in front; `state` tells it what the session is.
const props = defineProps<{ id: string }>()
const emit = defineEmits<{ state: [state: { status: Temple['status'], signedIn: boolean, canHost: boolean, ready: boolean }] }>()
const route = useRoute()
const { t } = useI18n()
const id = props.id
const dev = import.meta.dev
const { data, error } = await useFetch<Room>(`/api/sets/temple/${id}`, { deep: false })
if (error.value?.statusCode === 404) throw createError({ statusCode: 404, statusMessage: t('temple.errors.unknownSession') })

const room = shallowRef<Room | undefined>(data.value ?? undefined)
const temple = computed(() => room.value?.temple)
const cards = computed(() => new Map((temple.value?.cards ?? []).map(row => [row.uid, resolveSeasonCard(row)])))
const live = computed(() => temple.value?.status === 'open' || temple.value?.status === 'closed')
const host = computed(() => Boolean(room.value?.canHost))
const mine = computed(() => temple.value?.entries.find(entry => entry.playerId === room.value?.viewer))
const placed = computed(() => temple.value?.entries.filter(entry => entry.status !== 'returned') ?? [])
const movement = computed(() => temple.value?.host ? templeMovement(t, temple.value.host.outcome) : undefined)
const tally = computed(() => {
  const counts = new Map<string, number>()
  for (const entry of placed.value) if (entry.outcome) counts.set(entry.outcome, (counts.get(entry.outcome) ?? 0) + 1)
  return [...counts]
})

// While the session is live (and through its verdict on this page), the room is the real Altar.
const witnessed = ref(false)
const onAltar = computed(() => Boolean(room.value?.viewer) && (live.value || witnessed.value))
const altar = ref<InstanceType<typeof LegacyAltar>>()

// The room follows the session by itself: only what changed is reloaded.
async function reload() {
  room.value = await $fetch<Room>(`/api/sets/temple/${id}`)
}
async function refresh() {
  if (!room.value || document.hidden) return
  try {
    const next = await $fetch<Room | { unchanged: true }>(`/api/sets/temple/${id}`, { query: { version: room.value.temple.version } })
    if (!('unchanged' in next)) room.value = next
  } catch { /* the next tick tries again */ }
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => { if (live.value) void refresh() }, 1500)
  void loadCollection()
})
onBeforeUnmount(() => clearInterval(timer))

// The cards of the viewer for the Altar: every free copy, plus the one already in the Temple.
const collection = shallowRef<Card[]>()
const orbs = ref(0)
const playerOrbs = usePlayerOrbs()
async function loadCollection() {
  if (!room.value?.viewer) return
  try {
    const result = await $fetch<{ vaalOrbs?: number, cards: CatalogRow[] }>('/api/sets/catalog', { query: { set: temple.value?.setId } })
    orbs.value = result.vaalOrbs ?? 0
    // The top bar's orbs follow the host's sacrifice too
    playerOrbs.value = orbs.value
    const placedHere = host.value ? undefined : mine.value
    collection.value = result.cards.flatMap(row => {
      const card = resolveSeasonCard(row)
      if (!card) return []
      const back = (foil: boolean) => placedHere && placedHere.uid === row.uid && placedHere.foil === foil && placedHere.status === 'placed' ? 1 : 0
      const normal = row.normal - (row.reservedNormal ?? 0) + back(false)
      const total = normal + row.foil - (row.reservedFoil ?? 0) + back(true)
      return Array.from({ length: total }, (_, copy) => ({ ...card, uid: card.uid + copy / (total + 1), foil: copy >= normal }))
    })
  } catch {
    // Never an empty Altar without a word: the player must know their cards are missing, not gone.
    collection.value = []
    failure.value = t('temple.session.collectionFailed')
  }
}

const busy = ref(false)
const failure = ref('')
const notice = ref('')
/**
 * One action of the room. `reached`: whether the session already shows what the action wanted
 * (doors closed, session cancelled). A repeat after a lost answer is then refused by the server
 * although the action worked: the room reads the session again and says it worked.
 */
async function act(body: Record<string, unknown>, success = '', reached?: () => boolean) {
  busy.value = true
  failure.value = notice.value = ''
  try {
    try {
      await $fetch(`/api/sets/temple/${id}`, { method: 'POST', body, timeout: 20_000 })
    } catch (cause) {
      await refresh().catch(() => {})
      if (reached?.()) { notice.value = success; return true }
      failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? t('temple.session.failed')
      return false
    }
    // Recorded: a reload that fails afterwards must not turn the action into a failure.
    notice.value = success
    await reload().catch(error => console.warn('[Temple] reload after an action:', error))
    return true
  } finally {
    busy.value = false
  }
}

// A player places their card by putting it on the Altar, exactly as at the solo Altar.
let offeringQueue = Promise.resolve()
function offer(card: Card | null) {
  if (host.value || temple.value?.status !== 'open') return
  const target = card ? { uid: Math.floor(card.uid), foil: Boolean(card.foil) } : null
  offeringQueue = offeringQueue.then(async () => {
    const current = mine.value?.status === 'placed' ? { uid: mine.value.uid, foil: mine.value.foil } : null
    if (JSON.stringify(current) === JSON.stringify(target)) return
    await act(target ? { action: 'place', ...target } : { action: 'withdraw' },
      target ? t('temple.session.placed') : t('temple.session.withdrawn'))
  })
}
const closeDoors = () => act({ action: 'close' }, t('temple.session.doorsClosed'), () => temple.value?.status === 'closed')
const { confirm: confirmModal } = useConfirmModal()
async function cancel() {
  const confirmed = await confirmModal({
    title: t('temple.session.cancelDialog.title'), message: t('temple.session.confirmCancel'), variant: 'danger',
    confirmText: t('temple.session.cancelDialog.confirm'), cancelText: t('temple.session.cancelDialog.keep'),
  })
  if (!confirmed) return
  await act({ action: 'cancel' }, t('temple.session.cancelled'), () => temple.value?.status === 'cancelled')
}

function newCardOf(uid: number | null | undefined): VaalOutcomeNewCard | undefined {
  const card = uid ? cards.value.get(uid) : undefined
  return card ? { uid: card.uid, id: card.id, name: card.name, tier: card.tier, game_data: card.gameData } : undefined
}

// The host's orb: the sacrifice is recorded once, even if the request is sent again.
let sacrificeRequest: { id: string, key: string } | undefined
const rehearsal = ref(false)
async function sacrifice(card: Card, forced?: AnyVaalOutcome) {
  const key = `${Math.floor(card.uid)}-${Boolean(card.foil)}`
  if (sacrificeRequest?.key !== key) sacrificeRequest = { id: crypto.randomUUID(), key }
  failure.value = notice.value = ''
  try {
    const result = await $fetch<{ outcome: AnyVaalOutcome, resultUid: number | null, rehearsal?: boolean, temple?: Temple }>(`/api/sets/temple/${id}`, {
      method: 'POST', body: { action: 'sacrifice', uid: Math.floor(card.uid), foil: Boolean(card.foil), requestId: sacrificeRequest.id, outcome: forced },
      retry: 1, retryStatusCodes: [502, 503, 504], timeout: 20_000,
    })
    sacrificeRequest = undefined
    witnessed.value = true
    // A rehearsal (forced outcome, development): the verdict as it would be, nothing recorded.
    if (result.rehearsal && result.temple && room.value) {
      rehearsal.value = true
      room.value = { ...room.value, temple: result.temple }
    } else {
      // Recorded: the verdict plays even if the room cannot be read again right now.
      await reload().catch(error => console.warn('[Temple] reload after the sacrifice:', error))
    }
    orbs.value = Math.max(0, orbs.value - 1)
    return { outcome: result.outcome, vaalOrbs: orbs.value, newCard: newCardOf(result.resultUid) }
  } catch (cause) {
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? t('temple.session.sacrificeFailed')
    throw cause
  }
}

// The verdict reaches the players: their own card undergoes it on their Altar.
watch(() => temple.value?.status, async (status, previous) => {
  notice.value = ''
  if (status !== 'resolved' || previous !== 'closed' || host.value) return
  witnessed.value = true
  const entry = mine.value
  if (!entry?.outcome) return
  await nextTick()
  await altar.value?.templePlay(entry.outcome as AnyVaalOutcome, newCardOf(entry.resultUid))
})

// In the room, a notice floats over the Altar a few seconds; an error stays until the next action.
let noticeTimer: ReturnType<typeof setTimeout> | undefined
watch(notice, text => {
  clearTimeout(noticeTimer)
  if (text && onAltar.value) noticeTimer = setTimeout(() => { notice.value = '' }, 5000)
})

const reloadPage = () => location.reload()
const copied = ref(false)
async function copyLink() {
  await navigator.clipboard.writeText(location.href).catch(() => {})
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}
const statusLine = computed(() => {
  const view = temple.value
  if (!view) return ''
  const count = placed.value.length
  if (view.status === 'open') return t('temple.session.statusLine.open', { id: view.id, time: templeTime(view.openedAt), count }, count)
  if (view.status === 'closed') return t('temple.session.statusLine.closed', { id: view.id, time: templeTime(view.closedAt), count }, count)
  if (view.status === 'resolved') return t('temple.session.statusLine.resolved', { id: view.id, date: templeTime(view.resolvedAt, true), count }, count)
  return t('temple.session.statusLine.cancelled', { id: view.id })
})
const hint = computed(() => {
  if (host.value) return t('temple.session.hint.host')
  if (temple.value?.status === 'closed') return t('temple.session.hint.closed')
  if (temple.value?.status === 'resolved') return t('temple.session.hint.resolved')
  return t('temple.session.hint.open')
})
// The live room: one line for the state of the session, the participants around the Altar.
const roomLine = computed(() => {
  const view = temple.value
  if (!view) return ''
  const count = placed.value.length
  if (view.status === 'open') return host.value ? t('temple.session.roomLine.openHost', { time: templeTime(view.openedAt), count }, count) : t('temple.session.roomLine.open', { time: templeTime(view.openedAt), count }, count)
  if (view.status === 'closed') return host.value ? t('temple.session.roomLine.closedHost', { time: templeTime(view.closedAt) }) : t('temple.session.roomLine.closed', { time: templeTime(view.closedAt), count }, count)
  if (view.status === 'resolved' && view.host && rehearsal.value) {
    return t('temple.session.roomLine.rehearsal', { outcome: templeOutcomeName(t, view.host.outcome) ?? '' })
  }
  if (view.status === 'resolved' && view.host) {
    // The verdict lives in this line: under the Altar it would cover the satellites.
    const before = cards.value.get(view.host.uid)?.name, after = view.host.resultUid ? cards.value.get(view.host.resultUid)?.name : undefined
    return [templeOutcomeName(t, view.host.outcome), after ? `${before} → ${after}` : before, count ? t('temple.session.roomLine.sameFate', { count }, count) : ''].filter(Boolean).join(' · ')
  }
  return statusLine.value
})
const assembly = computed<AssemblyEntry[]>(() => placed.value.map(entry => ({
  login: entry.login, card: cards.value.get(entry.uid), foil: entry.foil, outcome: entry.outcome, mine: entry.playerId === room.value?.viewer,
  result: entry.resultUid ? cards.value.get(entry.resultUid) : undefined,
})))
// A player's own card is on their Altar: the satellites are the others, and the streamer's Altar.
const satellites = computed(() => host.value ? assembly.value : assembly.value.filter(entry => !entry.mine))
const hostAltar = computed(() => {
  const view = temple.value
  if (host.value || !view) return undefined
  const login = view.host?.login ?? view.openedBy
  if (!login) return undefined
  return {
    login, card: view.host ? cards.value.get(view.host.uid) : undefined, foil: view.host?.foil, outcome: view.host?.outcome,
    result: view.host?.resultUid ? cards.value.get(view.host.resultUid) : undefined,
  }
})
const myCard = computed(() => mine.value ? cards.value.get(mine.value.uid) : undefined)

// The judged session, as a frozen room: the streamer's card on the Altar as the verdict left it,
// every participant around it showing the fate of their card.
const hostFinal = computed<Card | null>(() => {
  const view = temple.value?.host
  if (!view || view.outcome === 'destroyed') return null
  const base = view.outcome === 'transform' && view.resultUid ? cards.value.get(view.resultUid) : cards.value.get(view.uid)
  if (!base) return null
  const foil = view.outcome === 'foil' || view.outcome === 'synthesised' ? true : view.outcome === 'lose_foil' ? false : view.foil
  return { ...base, foil, synthesised: view.outcome === 'synthesised' }
})
const archiveInitial = computed(() => hostFinal.value
  ? { uid: hostFinal.value.uid, foil: Boolean(hostFinal.value.foil), synthesised: Boolean(hostFinal.value.synthesised) }
  : undefined)

// The page around tells the door what the session is.
watchEffect(() => {
  if (temple.value) emit('state', { status: temple.value.status, signedIn: Boolean(room.value?.viewer), canHost: host.value, ready: Boolean(collection.value) })
})
</script>

<template>
    <!-- Live session: the real Altar, with the same selection, the same flight and the same verdicts. -->
    <div v-if="onAltar && temple && collection" class="temple-room" :class="host ? 'temple-room--host' : 'temple-room--guest'">
      <!-- In development, the 3D Altar and its ritual (as in /atelier-autel-3d); the 2D seal elsewhere. -->
      <LegacyAltar ref="altar" season-practice carved-socket :header-title="t('temple.title')"
        :header-subtitle="t('temple.roomSubtitle')"
        :offering-hint="hint" :season-cards="collection" :season-catalogue="seasonCards"
        :season-live="host" :season-balance="orbs" :season-hide-orbs="!host"
        :season-orbs-locked="temple.status !== 'closed'" :season-locked="!host && temple.status !== 'open'"
        :season-corrupt="host ? sacrifice : undefined" :season-can-force="dev && host" :season-force-live="dev && host"
        :season-initial="!host && mine?.status === 'placed' ? { uid: mine.uid, foil: mine.foil } : undefined"
        @offering="offer">
        <template #banner>
          <div class="temple-room__bar">
            <h1 class="temple-room__title">{{ t('temple.title') }}</h1>
            <span class="temple-room__chip" :class="`temple-room__chip--${temple.status}`">{{ templeStatusName(t, temple.status) }}</span>
            <p>{{ roomLine }}</p>
            <button v-if="dev && host && temple.status === 'open'" type="button" class="temple-dev" :disabled="busy"
              :title="t('temple.session.crowdTitle')"
              @click="act({ action: 'crowd' }, t('temple.session.crowdNotice'))">{{ t('temple.session.crowd') }}</button>
            <span class="temple-room__spacer" />
            <RunicButton size="sm" variant="secondary" @click="copyLink">{{ copied ? t('temple.linkCopied') : t('temple.copyLink') }}</RunicButton>
            <RunicButton v-if="rehearsal" size="sm" @click="reloadPage">{{ t('temple.session.replay') }}</RunicButton>
            <template v-if="host && live">
              <RunicButton v-if="temple.status === 'open'" size="sm" :disabled="busy" @click="closeDoors">{{ t('temple.session.closeDoors') }}</RunicButton>
              <RunicButton variant="secondary" size="sm" :disabled="busy" :title="t('temple.session.cancelTitle')" @click="cancel">{{ t('temple.session.cancel') }}</RunicButton>
            </template>
          </div>
          <div v-if="failure || notice" class="temple-feedback temple-feedback--float" :class="{ 'temple-feedback--error': failure }" :role="failure ? 'alert' : 'status'">
            {{ failure || notice }}
          </div>
        </template>

        <!-- The others, orbiting the Altar. -->
        <template #altar-note>
          <TempleSatellites :entries="satellites" :status="temple.status" :host="hostAltar" />
        </template>

        <template #after>
          <section class="temple-room__narrow temple-gallery" :aria-label="t('temple.session.gallery')">
            <TempleAssembly :entries="assembly" :status="temple.status" />
            <NuxtLink to="/temple?archives" class="temple-back">{{ t('temple.backToSessions') }}</NuxtLink>
          </section>
        </template>
      </LegacyAltar>
    </div>

    <!-- The room is opening (the player's cards are loading): not the archive in the meantime. -->
    <NuxtLayout v-else-if="onAltar && temple">
      <div class="temple-opening" role="status">{{ t('temple.opening') }}</div>
    </NuxtLayout>

    <!-- A judged session: the room frozen on its verdict. -->
    <div v-else-if="temple && temple.status === 'resolved' && temple.host" class="temple-room temple-room--guest temple-room--archive">
      <LegacyAltar season-practice carved-socket :header-title="t('temple.title')" header-subtitle=""
        :season-cards="hostFinal ? [hostFinal] : []" :season-catalogue="seasonCards" season-hide-orbs season-locked
        :season-initial="archiveInitial">
        <template #banner>
          <div class="temple-room__bar">
            <h1 class="temple-room__title">{{ t('temple.title') }}</h1>
            <span class="temple-room__chip temple-room__chip--resolved">{{ templeStatusName(t, 'resolved') }}</span>
            <p>{{ templeTime(temple.resolvedAt, true) }} · {{ roomLine }}</p>
            <span class="temple-room__spacer" />
            <RunicButton size="sm" variant="secondary" @click="copyLink">{{ copied ? t('temple.linkCopied') : t('temple.copyLink') }}</RunicButton>
            <RunicButton size="sm" variant="secondary" to="/temple?archives" :external="false">{{ t('temple.session.allSessions') }}</RunicButton>
          </div>
        </template>
        <template #side>
          <RunicBox padding="md" class="temple-panel temple-archive__panel">
            <p class="temple-kicker">{{ t('temple.session.sacrifice') }}</p>
            <div class="temple-offering">
              <div class="temple-offering__card">
                <GameCard v-if="cards.get(temple.host.uid)" :card="{ ...cards.get(temple.host.uid)!, foil: temple.host.foil }" owned />
              </div>
              <div>
                <strong>@{{ temple.host.login }}</strong>
                <p class="temple-muted">{{ cards.get(temple.host.uid)?.name }} · {{ temple.host.foil ? t('temple.finish.foil') : t('temple.finish.standard') }}</p>
                <p class="temple-verdict" :class="`temple-verdict--${temple.host.outcome}`">{{ templeOutcomeName(t, temple.host.outcome) }}</p>
                <p class="temple-muted">{{ movement?.label }}</p>
              </div>
            </div>
            <p>{{ movement?.effect }}</p>
            <ul v-if="tally.length" class="temple-tally">
              <li v-for="[outcome, count] in tally" :key="outcome">{{ count }} × {{ templeOutcomeName(t, outcome) }}</li>
            </ul>
            <p v-if="mine && myCard" class="temple-muted">{{ t('temple.session.yourCardOutcome', { name: myCard.name, outcome: templeOutcomeName(t, mine.outcome) ?? '' }) }}</p>
            <p class="temple-muted">{{ t('temple.session.noOrbSpent') }}</p>
          </RunicBox>
        </template>
        <template #altar-note>
          <p v-if="!hostFinal" class="temple-archive__ashes">{{ t('temple.session.ashes') }}</p>
          <TempleSatellites :entries="assembly" status="resolved" />
        </template>
        <template #after>
          <section class="temple-room__narrow temple-gallery" :aria-label="t('temple.session.gallery')">
            <TempleAssembly :entries="assembly" status="resolved" />
            <NuxtLink to="/temple?archives" class="temple-back">{{ t('temple.backToSessions') }}</NuxtLink>
          </section>
        </template>
      </LegacyAltar>
    </div>

    <!-- A cancelled session, or a visitor who is not signed in. -->
    <NuxtLayout v-else>
    <div class="temple-page">
      <RunicHeader :title="t('temple.title')" :subtitle="t('temple.roomSubtitle')" />
      <p v-if="error && !temple" class="temple-muted" role="alert">{{ t('temple.unreachable') }}</p>
      <template v-else-if="temple">
        <div class="temple-status">
          <span class="temple-chip" :class="`temple-chip--${temple.status}`">{{ templeStatusName(t, temple.status) }}</span>
          <p>{{ statusLine }}</p>
          <RunicButton size="sm" variant="secondary" @click="copyLink">{{ copied ? t('temple.linkCopied') : t('temple.copyLink') }}</RunicButton>
        </div>
        <div class="temple-layout">
          <aside class="temple-side">
            <RunicBox v-if="temple.status === 'resolved' && temple.host" padding="md" class="temple-panel">
              <p class="temple-kicker">{{ t('temple.session.sacrifice') }}</p>
              <div class="temple-offering">
                <div class="temple-offering__card">
                  <GameCard v-if="cards.get(temple.host.uid)" :card="{ ...cards.get(temple.host.uid)!, foil: temple.host.foil }" owned />
                </div>
                <div>
                  <strong>@{{ temple.host.login }}</strong>
                  <p class="temple-muted">{{ cards.get(temple.host.uid)?.name }} · {{ temple.host.foil ? t('temple.finish.foil') : t('temple.finish.standard') }}</p>
                  <p class="temple-verdict" :class="`temple-verdict--${temple.host.outcome}`">{{ templeOutcomeName(t, temple.host.outcome) }}</p>
                  <p class="temple-muted">{{ movement?.label }}</p>
                </div>
              </div>
              <p>{{ movement?.effect }}</p>
              <ul v-if="tally.length" class="temple-tally">
                <li v-for="[outcome, count] in tally" :key="outcome">{{ count }} × {{ templeOutcomeName(t, outcome) }}</li>
              </ul>
              <p class="temple-muted">{{ t('temple.session.noOrbSpent') }}</p>
            </RunicBox>
            <RunicBox v-if="!room?.viewer && live" padding="md" class="temple-panel">
              <p class="temple-kicker">{{ t('temple.session.join') }}</p>
              <p class="temple-muted">{{ t('temple.session.joinHint') }}</p>
              <RunicButton href="/auth/twitch/start" :external="false" variant="twitch" icon="twitch" size="sm">{{ t('temple.signInTwitch') }}</RunicButton>
              <RunicButton v-if="dev" :to="`/auth/dev?to=${encodeURIComponent(route.path)}`" :external="false" variant="secondary" size="sm">{{ t('temple.devSignIn') }}</RunicButton>
            </RunicBox>
            <RunicBox v-if="mine && myCard && !live" padding="md" class="temple-panel">
              <p class="temple-kicker">{{ t('temple.session.yourCard') }}</p>
              <div class="temple-offering">
                <div class="temple-offering__card"><GameCard :card="{ ...myCard, foil: mine.foil }" owned /></div>
                <div>
                  <strong>{{ myCard.name }}</strong>
                  <p class="temple-muted">{{ mine.foil ? t('temple.finish.foil') : t('temple.finish.standard') }} · {{ myCard.tier }}</p>
                  <p v-if="mine.outcome" class="temple-verdict" :class="`temple-verdict--${mine.outcome}`">{{ templeOutcomeName(t, mine.outcome) }}</p>
                </div>
              </div>
            </RunicBox>
          </aside>
          <section class="temple-gallery" :aria-label="t('temple.session.gallery')">
            <h2>{{ temple.status === 'resolved' ? t('temple.session.fates', { count: placed.length }) : t('temple.session.placedCards', { count: placed.length }) }}</h2>
            <div v-if="placed.length" class="temple-grid">
              <TempleCardTile v-for="entry in placed" :key="entry.playerId" :card="cards.get(entry.uid)" :login="entry.login"
                :foil="entry.foil" :outcome="entry.outcome" :result="entry.resultUid ? cards.get(entry.resultUid) : undefined"
                :mine="entry.playerId === room?.viewer" />
            </div>
            <p v-else class="temple-muted">{{ temple.status === 'open' ? t('temple.session.emptyOpen') : t('temple.session.empty') }}</p>
            <NuxtLink to="/temple?archives" class="temple-back">{{ t('temple.backToSessions') }}</NuxtLink>
          </section>
        </div>
      </template>
    </div>
    </NuxtLayout>
</template>

<style scoped>
.temple-archive__ashes {
  position: absolute; left: 50%; top: 50%; z-index: 61; margin: 0; width: 220px; transform: translate(-50%, -50%);
  color: #c9a58a; font: italic 1.05rem/1.35 "Crimson Text", Georgia, serif; text-align: center; text-shadow: 0 1px 4px #000;
}
.temple-opening {
  display: grid; place-items: center; min-height: calc(100vh - 200px); color: #a2937c; font: italic 1.2rem/1.4 "Crimson Text", Georgia, serif;
}
.temple-dev {
  padding: 2px 10px; color: #8fb3c9; background: transparent; border: 1px dashed #4a6575; border-radius: 999px; cursor: pointer;
  font: .8rem/1.4 "Crimson Text", Georgia, serif;
}
.temple-dev:disabled { opacity: .5; cursor: default; }
.temple-page { display: grid; gap: 24px; width: min(1360px, 100% - 32px); margin: 0 auto; padding-bottom: 64px; font-family: "Crimson Text", Georgia, serif; }
.temple-status { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px 18px; width: min(1360px, 100% - 32px); margin: 0 auto; }
.temple-status p { margin: 0; color: #c9baa1; font-style: italic; font-size: 1.05rem; }
.temple-chip {
  display: inline-flex; align-items: center; gap: 8px; padding: 4px 14px; border: 1px solid; border-radius: 999px;
  font: 700 .74rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .1em; text-transform: uppercase;
}
.temple-chip::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.temple-chip--open { color: #c7e09a; background: #16200f; border-color: #6f8f3f; }
.temple-chip--closed { color: #f2b98f; background: #241510; border-color: #9a5a35; }
.temple-chip--resolved { color: #f0cf9a; background: #1d1712; border-color: #a37343; }
.temple-chip--cancelled { color: #b9b0c4; background: #18161a; border-color: #5f5866; }
.temple-feedback {
  width: min(900px, 100% - 32px); margin: 10px auto 0; padding: 8px 16px; text-align: center;
  color: #f2d5ae; background: #261b12; border: 1px solid #775735; border-radius: 4px;
}
.temple-feedback--float {
  position: fixed; top: 128px; left: 50%; z-index: 300; width: auto; max-width: min(760px, 100% - 32px); margin: 0;
  transform: translateX(-50%); box-shadow: 0 12px 30px rgba(0, 0, 0, .6);
}
.temple-feedback--error { color: #f0b4a2; background: #2a1412; border-color: #8a3a2c; }
.temple-panel :deep(.runic-box__content) { display: grid; gap: 10px; }
.temple-panel p { margin: 0; color: #c9baa1; }
.temple-kicker { color: #daa158 !important; font: 700 .8rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; }
.temple-muted { color: #a2937c !important; font-style: italic; }
.temple-warning { color: #d9a27a !important; font-style: italic; }
.temple-verdict { font: 700 1.15rem/1.3 "Cinzel", Georgia, serif !important; letter-spacing: .08em; text-transform: uppercase; color: #f0cf9a !important; }
.temple-verdict--synthesised { color: #9fd3e6 !important; }
.temple-verdict--destroyed { color: #e08a6c !important; }
.temple-verdict--nothing, .temple-verdict--lose_foil { color: #c9baa1 !important; }
.temple-verdict--duplicate { color: #a9d1a0 !important; }
.temple-tally { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; color: #ede0c4; }
.temple-gallery { display: grid; gap: 12px; justify-items: start; width: min(1360px, 100% - 32px); margin: 0 auto; }
.temple-gallery h2 { margin: 0; color: #daa158; font: 700 .86rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; }
.temple-grid { display: flex; flex-wrap: wrap; gap: 28px 34px; }
.temple-back { color: #daa158; font-style: italic; }
.temple-layout { display: grid; grid-template-columns: 360px minmax(0, 1fr); gap: 32px; align-items: start; }
.temple-side { display: grid; gap: 20px; }
.temple-offering { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 14px; align-items: start; }
.temple-offering__card { --card-width: 120px; --card-height: 168px; width: 120px; }
.temple-offering > div:last-child { display: grid; gap: 6px; justify-items: start; }
.temple-offering strong { color: #ede0c4; font-size: 1.1rem; }
@media (max-width: 900px) {
  .temple-layout { grid-template-columns: 1fr; }
  .temple-grid { justify-content: center; }
}
</style>
