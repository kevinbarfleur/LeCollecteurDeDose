<script setup lang="ts">
import TempleDoor from '~/components/temple/TempleDoor.vue'
import TempleSession from '~/components/temple/TempleSession.vue'
import { templeOutcomeName, templeStatusName, templeTime } from '~/utils/templeOutcomes'

// The Temple: one page for /temple and /temple/<id>, kept alive from one to the other, so that the
// door stays in place while the streamer opens a session and everyone crosses into its room.
// - /temple with a session live goes to that session; without one, the sealed door (the streamer
//   pushes it to open his Temple), and the past sessions under it.
// - /temple/<id> live: the door in front of the room (pushed three times, it opens and lets the
//   visitor cross); once crossed in this tab, the room directly. Judged: the frozen room.
definePageMeta({ key: 'temple', desktopOnly: true })
const { t } = useI18n()
useHead({ title: t('temple.title') })

type Session = { id: string, status: string, openedAt: string, resolvedAt: string | null, hostOutcome: string | null, hostLogin: string | null, entries: number }
const route = useRoute()
const router = useRouter()
const id = computed(() => typeof route.params.id === 'string' && route.params.id ? route.params.id : undefined)
const { data: list, error, refresh } = await useFetch<{ sessions: Session[], canHost: boolean, live: Session | null }>('/api/sets/temple', { deep: false })
if (!id.value && list.value?.live && route.query.archives === undefined) await navigateTo(`/temple/${list.value.live.id}`, { replace: true })
const archives = computed(() => (list.value?.sessions ?? []).filter(session => session.status === 'resolved' || session.status === 'cancelled'))

// ---- The door ----
type SessionState = { status: 'open' | 'closed' | 'resolved' | 'cancelled', signedIn: boolean, canHost: boolean, ready: boolean }
const session = ref<SessionState>()
const crossed = ref(false)
const showArchives = computed(() => route.query.archives !== undefined)
const door = ref<InstanceType<typeof TempleDoor>>()
const opening = ref(false)
const failure = ref('')
// A visitor who already crossed into this session (in this tab) goes straight to the room.
const remembered = (key: string) => import.meta.client && sessionStorage.getItem(`temple:crossed:${key}`) === '1'
const reduced = import.meta.client && matchMedia('(prefers-reduced-motion: reduce)').matches
const live = computed(() => session.value?.status === 'open' || session.value?.status === 'closed')
// The page stays alive from /temple/<id> back to /temple: the list it holds may be from before the
// session opened. Coming back, it is fetched again before the door shows, and a live session (opened
// here, in another tab, or by another streamer) leads to its own door, never to the sealed one.
const stale = ref(false)
watch(id, async (current, previous) => {
  if (current || !previous) return
  stale.value = true
  try { await refresh() } finally { stale.value = false }
})
watch([() => list.value?.live?.id, id, showArchives], ([liveId, current, archives]) => {
  if (liveId && !current && !archives && !opening.value) void router.replace(`/temple/${liveId}`)
})
const doorShown = computed(() => {
  if (!import.meta.client || crossed.value || reduced) return false
  if (!id.value) return !showArchives.value && Boolean(list.value) && !stale.value && !list.value?.live
  return opening.value || (live.value && !remembered(id.value))
})
const doorMode = computed(() => !id.value ? 'sealed' : session.value?.status === 'closed' ? 'closed' : opening.value && !session.value ? 'sealed' : 'open')
// The room stands behind the door only for a signed-in visitor (the others get the plain page).
const roomBehind = computed(() => Boolean(id.value) && live.value && Boolean(session.value?.signedIn))
watch(() => route.params.id, () => { session.value = undefined; crossed.value = false })

/** The streamer pushed the sealed door: the session opens, its room mounts behind, the door opens. */
let openRequest: string | undefined
async function openTemple() {
  if (opening.value) return
  opening.value = true
  failure.value = ''
  openRequest ??= crypto.randomUUID()
  try {
    const { id: created } = await $fetch<{ id: string }>('/api/sets/temple', { method: 'POST', body: { requestId: openRequest } })
    openRequest = undefined
    await router.replace(`/temple/${created}`)
    // The room is mounted behind the door: wait for its cards, then cross.
    for (let tries = 0; tries < 200 && !session.value?.ready; tries++) await new Promise(r => setTimeout(r, 100))
    await door.value?.enter()
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    if (status && status < 500) openRequest = undefined
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? t('temple.list.openFailed')
    opening.value = false
    door.value?.reset()
    await refresh()
  }
}
function onEntered() {
  if (id.value) sessionStorage.setItem(`temple:crossed:${id.value}`, '1')
  crossed.value = true
  opening.value = false
  setTimeout(() => document.documentElement.classList.remove('door-revealed'), 1500)
}
const toArchives = () => router.push('/temple?archives')

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { if (!document.hidden && !id.value) void refresh() }, 5000) })
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div>
    <TempleSession v-if="id" :key="id" :id="id" @state="state => session = state" />
    <NuxtLayout v-else>
      <div class="temples">
        <RunicHeader :title="t('temple.title')" :subtitle="t('temple.subtitle')" />
        <p v-if="error && !list" class="temples__muted" role="alert">{{ t('temple.unreachable') }}</p>
        <template v-else-if="list">
          <RunicBox v-if="list.live" padding="md" class="temples__live">
            <span class="temples__chip" :class="`temples__chip--${list.live.status}`">{{ templeStatusName(t, list.live.status) }}</span>
            <p>{{ t('temple.list.live', { time: templeTime(list.live.openedAt), count: list.live.entries }, list.live.entries) }}</p>
            <RunicButton :to="`/temple/${list.live.id}`" :external="false">{{ t('temple.list.goToDoor') }}</RunicButton>
          </RunicBox>
          <RunicBox v-else padding="md" class="temples__live">
            <p class="temples__muted">{{ t('temple.list.none') }}</p>
            <RunicButton v-if="list.canHost" :disabled="opening" @click="openTemple">{{ opening ? t('temple.list.openingSession') : t('temple.list.openSession') }}</RunicButton>
            <RunicButton to="/temple" :external="false" variant="secondary">{{ t('temple.list.backToDoor') }}</RunicButton>
            <p v-if="failure" class="temples__error" role="alert">{{ failure }}</p>
          </RunicBox>
          <RunicBox padding="md" class="temples__archives">
            <h2>{{ t('temple.list.archives') }}</h2>
            <table v-if="archives.length">
              <thead><tr><th>{{ t('temple.list.columns.date') }}</th><th>{{ t('temple.list.columns.streamer') }}</th><th>{{ t('temple.list.columns.outcome') }}</th><th>{{ t('temple.list.columns.cards') }}</th><th><span class="sr-only">{{ t('temple.list.columns.link') }}</span></th></tr></thead>
              <tbody>
                <tr v-for="item in archives" :key="item.id">
                  <td>{{ templeTime(item.resolvedAt ?? item.openedAt, true) }}</td>
                  <td>{{ item.hostLogin ? '@' + item.hostLogin : '—' }}</td>
                  <td :class="`temples__outcome temples__outcome--${item.status === 'cancelled' ? 'cancelled' : item.hostOutcome}`">
                    {{ item.status === 'cancelled' ? t('temple.list.cancelled') : templeOutcomeName(t, item.hostOutcome) ?? '—' }}
                  </td>
                  <td>{{ item.entries }}</td>
                  <td><NuxtLink :to="`/temple/${item.id}`">{{ t('temple.list.review') }}</NuxtLink></td>
                </tr>
              </tbody>
            </table>
            <p v-else class="temples__muted">{{ t('temple.list.empty') }}</p>
          </RunicBox>
        </template>
      </div>
    </NuxtLayout>
    <ClientOnly>
      <TempleDoor v-if="doorShown" ref="door" :mode="doorMode" :can-open="!id && Boolean(list?.canHost)"
        :signed-in="id ? Boolean(session?.signedIn) : true" :room="roomBehind" :failure="failure"
        :opaque="!roomBehind"
        @open-temple="openTemple" @entered="onEntered" @archives="toArchives" />
    </ClientOnly>
  </div>
</template>

<style scoped>
.temples { display: grid; gap: 24px; width: min(1360px, 100% - 32px); margin: 0 auto; padding-bottom: 64px; font-family: "Crimson Text", Georgia, serif; }
.temples__live :deep(.runic-box__content) { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 20px; }
.temples__live p { flex: 1; min-width: 240px; margin: 0; color: #ede0c4; font-size: 1.1rem; }
.temples__muted { color: #a2937c !important; font-style: italic; }
.temples__error { flex-basis: 100%; color: #f0b4a2 !important; }
.temples__chip {
  display: inline-flex; align-items: center; gap: 8px; padding: 4px 14px; border: 1px solid; border-radius: 999px;
  font: 700 .74rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .1em; text-transform: uppercase;
}
.temples__chip::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.temples__chip--open { color: #c7e09a; background: #16200f; border-color: #6f8f3f; }
.temples__chip--closed { color: #f2b98f; background: #241510; border-color: #9a5a35; }
.temples__archives h2 { margin: 0 0 12px; color: #daa158; font: 700 .86rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; }
table { width: 100%; border-collapse: separate; border-spacing: 0 6px; }
th { padding: 0 14px; color: #af926b; font: 700 .68rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .1em; text-align: left; text-transform: uppercase; }
td { padding: 14px; color: #c9baa1; background: #17130f; border-block: 1px solid #2c241b; font-size: 1.05rem; }
td:first-child { color: #ede0c4; border-left: 1px solid #2c241b; }
td:last-child { border-right: 1px solid #2c241b; text-align: right; }
td a { color: #daa158; font-style: italic; }
.temples__outcome { font: 700 .8rem/1.3 "Cinzel", Georgia, serif; letter-spacing: .08em; text-transform: uppercase; }
.temples__outcome--foil { color: #f0cf9a; }
.temples__outcome--synthesised { color: #9fd3e6; }
.temples__outcome--destroyed { color: #e08a6c; }
.temples__outcome--duplicate { color: #a9d1a0; }
.temples__outcome--cancelled, .temples__outcome--nothing { color: #8f8576; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
@media (max-width: 700px) { th:nth-child(2), td:nth-child(2) { display: none; } }
</style>
