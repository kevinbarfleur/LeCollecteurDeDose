<script setup lang="ts">
// The top bar of the site (layouts/default.vue), as validated in design/navigation.design.
// The entries are gold lettering on the band, two on each side of the Labyrinth's seal, each over
// a whole number of arches of the cornice (one every 44 px, the seal on the middle one): the entry
// in use lights its arches. « Jouer » lets down a retable from behind the cornice (PlayRetable.vue,
// design/menu-jouer.design): a niche per place (Altar, Temple, Labyrinth), its illustration, its
// name. On the right, the player's values and their emblem, which opens their account. Under 1024 px, the entries go to AppTabbar.vue.
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import DailyHarvest from '~/components/nav/DailyHarvest.vue'
// The retable is loaded on its own (its illustrations weigh), then mounted out of sight once the
// page has settled, so that the first « Jouer » opens it at once.
const PlayRetable = defineAsyncComponent(() => import('~/components/nav/PlayRetable.vue'))
import { ascendancyById } from '~/utils/ascendancies'
import { levelShort } from '~/utils/noBalls'
import { useNavPlaces } from '~/composables/useNavPlaces'

const { t } = useI18n()
const route = useRoute()
const { cardSets, setsTwitchLogin } = useRuntimeConfig().public
const { user, loggedIn, clear } = useUserSession()
const { state, orbs, refresh } = useNavState()
const { places, playOpen, closePlay, entryOf } = useNavPlaces()
const preload = useScenePreload()
const handheld = useHandheld()
// The preparation of the 3D places, shown in the seal of the cornice (design/chargement.design,
// proposal B): its maze fills with gold, a runic panel says what is being prepared, then both go.
const RING = 2 * Math.PI * 22.8
const preloadShown = ref(false)
const preloadRatio = computed(() => preload.progress.value?.ratio ?? 0)
const preloadStatus = computed(() => preload.progress.value
  ? t('nav.preload.status', { step: t(`nav.preload.steps.${preload.progress.value.step}`), percent: Math.round(preloadRatio.value * 100) })
  : '')
let preloadTimer: ReturnType<typeof setTimeout> | undefined
watch(() => preload.progress.value, value => {
  clearTimeout(preloadTimer)
  if (!value) return
  if (!value.finished) preloadShown.value = true
  // Finished: the ring stays full a moment, then the seal is itself again.
  else preloadTimer = setTimeout(() => { preloadShown.value = false }, 700)
}, { immediate: true })

// Each entry: its centre from the middle of the page and the arches it covers, at full width
// (from 1440 px) and compact (1024 to 1439 px). An entry always covers whole arches.
const entries = computed(() => [
  { id: 'vault', to: '/collection', label: t('nav.vault'), full: [-352, 5], compact: [-286, 4] },
  { id: 'play', to: places.value.length > 1 ? null : '/altar', label: t('nav.play'), full: [-154, 4], compact: [-132, 3] },
  { id: 'ladder', to: '/ladder', label: t('nav.ladder'), full: [154, 4], compact: [132, 3] },
  { id: 'guide', to: '/guide', label: t('nav.guide'), full: [352, 5], compact: [286, 4] },
] as const)
const geometry = (entry: { full: readonly number[], compact: readonly number[] }) => ({
  '--c-full': `${entry.full[0]}px`, '--w-full': `${entry.full[1]! * 44}px`,
  '--c-compact': `${entry.compact[0]}px`, '--w-compact': `${entry.compact[1]! * 44}px`,
})
const active = computed(() => entryOf(route.path))
const lit = computed(() => entries.value.find(entry => entry.id === (playOpen.value ? 'play' : active.value)))

// The account
const accountOpen = ref(false)
const player = computed(() => state.value?.player ?? null)
const ascendancy = computed(() => player.value?.ascendancy ? ascendancyById[player.value.ascendancy] : null)
const avatarFailed = ref(false)
const initial = computed(() => (user.value?.displayName || user.value?.login || '?').trim().charAt(0).toUpperCase())
const canSignIn = !cardSets || setsTwitchLogin
const signInUrl = cardSets ? '/auth/twitch/start' : '/auth/twitch'

async function logout() {
  accountOpen.value = false
  if (!cardSets) await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/')
}

// Admin link: only for the season's admins.
const isAdmin = ref(false)
const { checkIsAdmin } = useDataSource()
const fetchAdminAccess = useRequestFetch()
watch(() => user.value?.id, async (twitchUserId, _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  isAdmin.value = false
  if (!twitchUserId || !loggedIn.value) return
  const allowed = cardSets
    ? (await fetchAdminAccess('/api/sets/admin/access').catch(() => null))?.allowed ?? false
    : await checkIsAdmin(twitchUserId)
  if (current) isAdmin.value = allowed
}, { immediate: true })

// The seal goes up into the cornice as soon as the page scrolls.
const scrolled = ref(false)
const onScroll = () => { scrolled.value = window.scrollY > 24 }

const root = ref<HTMLElement | null>(null)
// « Jouer » opens under the pointer and closes as soon as it leaves the entry and the retable (a
// short grace lets it cross the cornice). A click (touch, keyboard) opens it too; it closes on
// Escape, when the focus leaves, and on any change of page.
const canHover = ref(false)
let openTimer: ReturnType<typeof setTimeout> | undefined
let closeTimer: ReturnType<typeof setTimeout> | undefined
const openedByHover = ref(false)
function hoverIn() {
  retableMounted.value = true
  if (!canHover.value) return
  clearTimeout(closeTimer)
  if (playOpen.value) return
  openTimer = setTimeout(() => {
    accountOpen.value = false
    playOpen.value = true
    openedByHover.value = true
  }, 90)
}
function hoverOut() {
  if (!canHover.value) return
  clearTimeout(openTimer)
  closeTimer = setTimeout(closePlay, 240)
}
function closeAll() {
  clearTimeout(openTimer)
  clearTimeout(closeTimer)
  closePlay()
  accountOpen.value = false
}
const retable = ref<{ focusFirst(): void } | null>(null)
const retableMounted = ref(false)
function togglePlay(event: MouseEvent) {
  retableMounted.value = true
  clearTimeout(openTimer)
  clearTimeout(closeTimer)
  accountOpen.value = false
  // Opened by the pointer a moment ago: the click confirms it, it does not close it.
  if (playOpen.value && openedByHover.value) openedByHover.value = false
  else playOpen.value = !playOpen.value
  // From the keyboard (Enter, Space): the focus goes into the retable, on its first place.
  if (playOpen.value && event.detail === 0) void nextTick(() => retable.value?.focusFirst())
}
/** The focus left « Jouer » and its retable altogether: it closes. */
function onPlayFocusOut(event: FocusEvent) {
  const next = event.relatedTarget
  if (next instanceof Element && next.closest('.nav__play-zone, .nav__retable')) return
  closePlay()
}
function toggleAccount() {
  closePlay()
  accountOpen.value = !accountOpen.value
}
const onKey = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  // Escape from inside the retable gives the focus back to « Jouer ».
  const inside = document.activeElement?.closest('.nav__retable')
  closeAll()
  if (inside) root.value?.querySelector<HTMLElement>('.nav__play-zone button')?.focus()
}
const onPointer = (event: PointerEvent) => {
  if (accountOpen.value && !(event.target instanceof Node && root.value?.querySelector('.account-zone')?.contains(event.target))) accountOpen.value = false
}

watch(() => route.fullPath, () => {
  closeAll()
  void refresh()
})
watch(loggedIn, () => void refresh())
onMounted(() => {
  // The layout is built again on each page: « Jouer » never stays open from the previous one.
  closeAll()
  canHover.value = matchMedia('(hover: hover) and (pointer: fine)').matches
  const idle = (run: () => void) => 'requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 500)
  // On a phone or a tablet, nothing is played: neither the retable nor the 3D places are prepared.
  if (handheld.value) {
    void refresh()
  } else {
    idle(() => { retableMounted.value = true })
    // Once the bar knows the player, the 3D places are prepared in the background (once per visit).
    void refresh().then(() => preload.start(player.value?.ascendancy ?? null))
  }
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', onKey)
  document.addEventListener('pointerdown', onPointer)
})
function unlisten() {
  clearTimeout(openTimer)
  clearTimeout(closeTimer)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', onKey)
  document.removeEventListener('pointerdown', onPointer)
}
onBeforeUnmount(unlisten)
// A page kept alive (the Labyrinth, definePageMeta keepalive) keeps its bar: asleep while another
// page shows, and on its return closed and up to date, as a new one would be.
let asleep = false
onDeactivated(() => { asleep = true; closeAll(); unlisten() })
onActivated(() => {
  if (!asleep) return
  asleep = false
  // The preparation may have ended while it slept: its ring shows only if it still runs.
  preloadShown.value = Boolean(preload.progress.value && !preload.progress.value.finished)
  void refresh()
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', onKey)
  document.addEventListener('pointerdown', onPointer)
})
</script>

<template>
  <!-- .app-header: the full-screen scenes start under it, the Vaal's glitch shakes it -->
  <header ref="root" class="nav app-header" :class="{ 'nav--scrolled': scrolled, 'nav--play': playOpen }">
    <div class="nav__band">
      <RunicWear seed="app-header" :frame="false" :intensity="0.5" class="nav__wear" />

      <NuxtLink to="/" class="nav__brand" :aria-label="t('nav.home')">
        <img src="/images/logo.png" alt="" class="nav__logo">
        <span class="nav__brand-text">
          <span class="nav__name">{{ t('app.brand') }}</span>
          <span class="nav__tag">{{ t('app.tagline') }}</span>
        </span>
      </NuxtLink>

      <nav class="nav__entries" :aria-label="t('nav.label')">
        <template v-for="entry in entries" :key="entry.id">
          <NuxtLink
            v-if="entry.to"
            :to="entry.to"
            class="nav__entry"
            :class="{ 'is-lit': lit?.id === entry.id }"
            :style="geometry(entry)"
            :aria-current="active === entry.id ? 'page' : undefined"
          >
            <span class="nav__label">{{ entry.label }}</span>
          </NuxtLink>
          <div v-else class="nav__play-zone" @pointerenter="hoverIn" @pointerleave="hoverOut" @focusout="onPlayFocusOut">
            <button
              type="button"
              class="nav__entry"
              :class="{ 'is-lit': lit?.id === entry.id }"
              :style="geometry(entry)"
              :aria-expanded="playOpen"
              aria-controls="nav-places"
              @click="togglePlay"
            >
              <span class="nav__label">{{ entry.label }}</span>
              <svg class="nav__chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
              <i v-if="state?.templeLive" class="nav__live" :title="t('nav.templeLive')" />
              <span v-if="state?.templeLive" class="sr-only">{{ t('nav.templeLive') }}</span>
            </button>

          </div>
        </template>
      </nav>

      <div class="nav__account account-zone">
        <template v-if="loggedIn">
          <DailyHarvest v-if="player?.daily" :daily="player.daily" live />
          <span v-if="orbs !== null || player" class="nav__values">
            <span v-if="orbs !== null" class="nav__value" :title="t('nav.values.orbs', { count: orbs }, orbs)">
              <img src="/images/vaal-risitas.png" alt=""><b>{{ orbs }}</b>
              <span class="sr-only">{{ t('nav.values.orbs', { count: orbs }, orbs) }}</span>
            </span>
            <span v-if="player" class="nav__value" :title="t('nav.values.cards', { owned: player.owned, total: player.total })">
              <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="2.5" width="10" height="14" rx="1.5" /><path d="M7 18h8.5a1.5 1.5 0 0 0 1.5-1.5V6" /></svg>
              <b>{{ player.owned }}</b><small aria-hidden="true">/{{ player.total }}</small>
              <span class="sr-only">{{ t('nav.values.cards', { owned: player.owned, total: player.total }) }}</span>
            </span>
          </span>
          <button type="button" class="nav__me" :class="{ 'is-open': accountOpen }" :aria-expanded="accountOpen" aria-controls="nav-account" :title="user?.displayName" @click="toggleAccount">
            <!-- The player's Twitch picture; their emblem only when Twitch gives none. -->
            <img v-if="user?.avatar && !avatarFailed" :src="user.avatar" alt="" class="nav__avatar" @error="avatarFailed = true">
            <AscendancyEmblem v-else-if="ascendancy" :id="ascendancy.id" :size="30" />
            <span v-else class="nav__initial" aria-hidden="true">{{ initial }}</span>
            <span class="sr-only">{{ t('nav.account.open') }}</span>
          </button>

          <Transition name="account">
            <div v-if="accountOpen" id="nav-account" class="account">
              <div class="account__head">
                <img v-if="user?.avatar && !avatarFailed" :src="user.avatar" alt="" class="account__avatar" @error="avatarFailed = true">
                <AscendancyEmblem v-else-if="ascendancy" :id="ascendancy.id" :size="44" />
                <span v-else class="account__avatar account__avatar--initial" aria-hidden="true">{{ initial }}</span>
                <span class="account__who">
                  <b>{{ user?.displayName }}</b>
                  <small>{{ ascendancy ? `${t(ascendancy.nameKey)} · ${t(ascendancy.epithetKey)}` : t('nav.account.noAscendancy') }}</small>
                </span>
              </div>
              <div v-if="player" class="account__stats">
                <span><b>{{ orbs ?? player.orbs }}</b><small>{{ t('nav.account.orbs') }}</small></span>
                <span><b>{{ player.owned }} / {{ player.total }}</b><small>{{ t('nav.account.cards') }}</small></span>
                <span v-if="player.noBalls.enabled"><b>{{ levelShort(t, player.noBalls.level) }}</b><small>{{ t('nav.account.noBalls') }}</small></span>
              </div>
              <NuxtLink to="/collection" class="account__link">{{ t('nav.account.vault') }}</NuxtLink>
              <NuxtLink v-if="places.some(place => place.id === 'labyrinth')" to="/ascendances" class="account__link">{{ t('nav.account.ascendancy') }}</NuxtLink>
              <NuxtLink v-if="places.some(place => place.id === 'temple')" to="/trades" class="account__link">{{ t('nav.account.trades') }}</NuxtLink>
              <NuxtLink v-if="isAdmin" to="/admin" class="account__link account__link--admin">{{ t('nav.account.admin') }}</NuxtLink>
              <button type="button" class="account__link account__link--quiet" @click="logout">{{ t('nav.account.logout') }}</button>
            </div>
          </Transition>
        </template>
        <a v-else-if="canSignIn" :href="signInUrl" class="nav__signin" :aria-label="t('nav.signInLabel')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.3 3 3 6.4v13.3h4.6V22h2.6l2.4-2.3h3.7L21 15V3H4.3Zm15 11.2-2.9 2.9h-4.6l-2.4 2.3v-2.3H5.6V4.7h13.7v9.5ZM16.3 8v4.8h-1.7V8h1.7Zm-4.6 0v4.8H10V8h1.7Z" /></svg>
          <span>{{ t('nav.signIn') }}</span>
        </a>
      </div>
    </div>

    <!-- « Jouer » open: the page darkens from the band down, behind the cornice -->
    <Transition name="veil">
      <div v-if="playOpen" class="nav__veil" aria-hidden="true" @click="closePlay" />
    </Transition>

    <!-- « Jouer »: the retable, let down from behind the cornice (between the veil and the cornice) -->
    <Transition name="retable">
      <div v-if="retableMounted" v-show="playOpen" id="nav-places" class="nav__retable" @pointerenter="hoverIn" @pointerleave="hoverOut" @focusout="onPlayFocusOut">
        <PlayRetable ref="retable" :places="places" :worn="player?.ascendancy ?? null" :label="t('nav.places.label')" @choose="closeAll" />
      </div>
    </Transition>

    <!-- The cornice of the chapel, its arches and the seal: the entry in use lights its arches -->
    <div class="nav__cornice" aria-hidden="true">
      <RunicCornice variant="eave" seed="app-header" class="nav__eave" />
      <span v-if="lit" class="nav__mark" :style="geometry(lit)"><i class="nav__rail" /><i class="nav__glow" /></span>
      <LabyrinthKeystone class="nav__keystone" />
      <Transition name="preload">
        <div v-if="preloadShown" class="nav__preload" role="status">
          <svg class="nav__keystone nav__preload-ring" viewBox="0 0 120 68" aria-hidden="true">
            <circle cx="60" cy="34" r="22.8" class="nav__preload-track" />
            <circle cx="60" cy="34" r="22.8" transform="rotate(-90 60 34)" class="nav__preload-fill" :style="{ strokeDasharray: `${RING}`, strokeDashoffset: `${RING * (1 - preloadRatio)}` }" />
          </svg>
          <RunicBox padding="sm" class="nav__preload-tip" :class="{ 'is-away': scrolled }" seed="preload-tip">
            <b>{{ t('nav.preload.title') }}</b>
            <small>{{ preloadStatus }}</small>
          </RunicBox>
        </div>
      </Transition>
    </div>
  </header>
</template>

<style scoped>
.nav {
  position: sticky;
  top: 0;
  z-index: 50;
  font-family: "Crimson Text", Georgia, serif;
}

/* The band: iron or stone after the charter, worn */
.nav__band {
  position: relative;
  z-index: 4;
  height: var(--app-header-height);
  isolation: isolate;
  background: linear-gradient(180deg, #1b1916 0%, #13110f 60%, #0e0d0b 100%);
  box-shadow: inset 0 1px 0 rgba(255, 236, 212, 0.06);
}
.nav__band::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--mat-panel-texture) 0 0 / 300px;
  mix-blend-mode: overlay;
  opacity: 0.45;
  pointer-events: none;
}
.nav__band::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: radial-gradient(ellipse 40% 140% at 50% 120%, rgba(201, 122, 58, 0.07), transparent 70%);
  pointer-events: none;
}
.nav__wear { inset: 0; z-index: -1; }

.nav__brand {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 24px;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  text-decoration: none;
}
.nav__logo {
  width: 38px;
  height: 38px;
  object-fit: contain;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.8));
  transition: transform 0.3s ease;
}
.nav__brand:hover .nav__logo { transform: rotate(-6deg) scale(1.06); }
.nav__brand-text { display: flex; flex-direction: column; line-height: 1.05; white-space: nowrap; }
.nav__name { color: var(--text-strong, #f1e6d2); font: 700 1.0625rem "Cinzel", serif; letter-spacing: 0.04em; text-shadow: 0 1px 0 #000; }
.nav__tag { color: var(--bronze-light, #c9a26b); font-size: 0.875rem; font-style: italic; }

/* The entries: gold leaf on the band, no box */
.nav__entry {
  position: absolute;
  top: 0;
  left: calc(50% + var(--c-compact));
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  width: var(--w-compact);
  height: var(--app-header-height);
  padding: 0;
  border: 0;
  background: none;
  transform: translateX(-50%);
  cursor: pointer;
  text-decoration: none;
}
.nav__label {
  color: #b6a68c;
  font: 600 0.78rem "Cinzel", serif;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  white-space: nowrap;
  text-shadow: 0 1px 0 #000;
  transition: color 0.2s ease;
}
.nav__entry:hover .nav__label,
.nav__entry:focus-visible .nav__label { color: #eadcc4; }
.nav__entry:focus-visible { outline: 1px solid rgba(240, 176, 106, 0.7); outline-offset: -10px; }
.nav__entry.is-lit .nav__label {
  background: linear-gradient(180deg, #ffe7b3 0%, #e0a95c 55%, #b9773a 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  text-shadow: none;
  filter: drop-shadow(0 0 10px rgba(240, 176, 106, 0.45)) drop-shadow(0 1px 0 #000);
}
.nav__chevron { width: 10px; height: 10px; fill: none; stroke: #b6a68c; stroke-width: 1.6; transition: transform 0.25s ease; }
.nav__entry.is-lit .nav__chevron { stroke: #f0b06a; }
.nav--play .nav__chevron { transform: rotate(180deg); }
.nav__live { position: relative; top: -7px; left: -3px; width: 6px; height: 6px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 9px #e0563f; }

@media (min-width: 1440px) {
  .nav__entry { left: calc(50% + var(--c-full)); width: var(--w-full); }
  .nav__label { font-size: 0.84rem; letter-spacing: 0.16em; }
}

/* The account: values, emblem */
.nav__account {
  position: absolute;
  top: 0;
  right: 24px;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}
.nav__values { display: flex; height: 38px; border: 1px solid rgba(201, 122, 58, 0.3); border-radius: 19px; background: rgba(10, 8, 7, 0.55); }
.nav__value + .nav__value { border-left: 1px solid rgba(201, 122, 58, 0.22); }
.nav__value { display: flex; align-items: center; gap: 6px; padding: 0 12px 0 8px; color: #f0cf9a; font: 700 0.92rem "Cinzel", serif; font-variant-numeric: tabular-nums; }
.nav__value img { width: 24px; height: 24px; object-fit: contain; filter: drop-shadow(0 0 6px rgba(210, 74, 54, 0.55)); }
.nav__value svg { width: 18px; margin-left: 3px; fill: none; stroke: #c9a26b; stroke-width: 1.5; }
.nav__value small { color: #8f8270; font: 600 0.75rem "Cinzel", serif; }
.nav__me {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgba(201, 122, 58, 0.35);
  border-radius: 50%;
  background: radial-gradient(circle, #241d17, #0c0a08);
  cursor: pointer;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.nav__me:hover, .nav__me.is-open { border-color: rgba(240, 176, 106, 0.7); box-shadow: 0 0 14px rgba(201, 122, 58, 0.3); }
.nav__me:focus-visible { outline: 2px solid rgba(240, 176, 106, 0.8); outline-offset: 2px; }
.nav__avatar { width: 100%; height: 100%; object-fit: cover; }
.nav__initial { color: #e8dcc6; font: 700 1rem "Cinzel", serif; }
.nav__signin {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 14px 0 11px;
  border: 1px solid rgba(145, 70, 255, 0.55);
  border-radius: 19px;
  background: linear-gradient(180deg, rgba(60, 34, 98, 0.75), rgba(28, 16, 46, 0.85));
  color: #e9defc;
  font: 600 0.78rem "Cinzel", serif;
  letter-spacing: 0.06em;
  text-decoration: none;
  white-space: nowrap;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.nav__signin:hover, .nav__signin:focus-visible { border-color: #a970ff; box-shadow: 0 0 14px rgba(145, 70, 255, 0.35); outline: none; }
.nav__signin svg { width: 17px; height: 17px; fill: currentColor; }

/* The account panel */
.account {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  width: 290px;
  padding: 10px;
  border: 1px solid rgba(120, 90, 60, 0.45);
  border-radius: 4px;
  background: linear-gradient(180deg, #1a1714, #0f0d0b);
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.7);
}
.account__head { display: flex; align-items: center; gap: 12px; padding: 6px 6px 12px; border-bottom: 1px solid rgba(120, 90, 60, 0.2); }
.account__avatar { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; }
.account__avatar--initial { display: grid; place-items: center; color: #e8dcc6; font: 700 1.2rem "Cinzel", serif; background: radial-gradient(circle at 50% 35%, #2a2018, #0e0c0a); }
.account__who { display: grid; min-width: 0; }
.account__who b { overflow: hidden; color: #f1e2cc; font: 700 1rem "Cinzel", serif; text-overflow: ellipsis; white-space: nowrap; }
.account__who small { color: #a99a84; font-size: 0.95rem; }
.account__stats { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; padding: 12px 4px; border-bottom: 1px solid rgba(120, 90, 60, 0.2); text-align: center; }
.account__stats span { display: grid; }
.account__stats b { color: #f0cf9a; font: 700 0.95rem "Cinzel", serif; font-variant-numeric: tabular-nums; }
.account__stats small { color: #8f8270; font-size: 0.85rem; }
.account__link {
  display: block;
  width: 100%;
  margin-top: 2px;
  padding: 8px 10px;
  border: 0;
  border-radius: 3px;
  background: none;
  color: #e0d3bd;
  font: 600 0.8rem "Cinzel", serif;
  letter-spacing: 0.06em;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.account__link:first-of-type { margin-top: 8px; }
.account__link:hover, .account__link:focus-visible { background: rgba(201, 122, 58, 0.1); color: #f6e8d2; outline: none; }
.account__link.router-link-active { background: rgba(201, 122, 58, 0.08); }
.account__link--admin { color: #c97a3a; }
.account__link--quiet { margin-top: 6px; padding-top: 10px; border-top: 1px solid rgba(120, 90, 60, 0.2); border-radius: 0; color: #8f8270; }
.account-enter-active, .account-leave-active { transition: opacity 0.18s ease, transform 0.18s ease; }
.account-enter-from, .account-leave-to { opacity: 0; transform: translateY(-6px); }

/* The cornice, its lit arches and the seal */
.nav__cornice {
  position: absolute;
  top: 100%;
  right: 0;
  left: 0;
  z-index: 3;
  height: var(--app-cornice-height);
  overflow-x: clip;
  pointer-events: none;
  filter: drop-shadow(0 7px 7px rgba(0, 0, 0, 0.6));
}
.nav--scrolled .nav__cornice { background: linear-gradient(180deg, #0e0d0b, #14100d 37%, #0a0a0c); }
.nav__eave { position: absolute; top: 0; left: 50%; transform: translateX(-50%); }
/* the gold of the rail under the entry, and its light caught in the arches: never past the cornice */
.nav__mark { position: absolute; top: 0; left: calc(50% + var(--c-compact)); width: var(--w-compact); height: 36px; overflow: hidden; transform: translateX(-50%); transition: left 0.35s ease, width 0.35s ease; }
@media (min-width: 1440px) {
  .nav__mark { left: calc(50% + var(--c-full)); width: var(--w-full); }
}
.nav__rail { position: absolute; top: 1px; right: 8%; left: 8%; height: 3px; border-radius: 2px; background: linear-gradient(90deg, transparent, #ffd793 20%, #fff1c6 50%, #ffd793 80%, transparent); box-shadow: 0 0 8px #f0b06a; }
.nav__glow { position: absolute; inset: 0; background: radial-gradient(ellipse 55% 90% at 50% 0%, rgba(255, 200, 120, 0.55), rgba(224, 140, 60, 0.15) 60%, transparent 85%); mix-blend-mode: screen; }
.nav__keystone {
  position: absolute;
  top: -3px;
  left: 50%;
  width: 120px;
  height: 68px;
  overflow: visible;
  transform: translateX(-50%);
  transform-origin: 50% 0;
  transition: transform 0.4s ease;
}
.nav--scrolled:not(.nav--play) .nav__keystone { transform: translateX(-50%) scale(0.45); }

/* The preparation of the places: a ring of gold over the maze of the seal, a runic panel under it */
.nav__preload { position: absolute; inset: 0; }
.nav__preload-ring { pointer-events: none; }
.nav__preload-track { fill: none; stroke: rgba(255, 215, 147, 0.18); stroke-width: 2.2; }
.nav__preload-fill { fill: none; stroke: #ffd793; stroke-width: 2.2; stroke-linecap: round; filter: drop-shadow(0 0 3px rgba(255, 200, 120, 0.9)); transition: stroke-dashoffset 0.6s ease; }
.nav__preload-tip { position: absolute; top: 74px; left: 50%; width: 250px; transform: translateX(-50%); text-align: center; transition: opacity 0.3s ease; }
.nav__preload-tip :deep(.runic-box__content) { display: grid; justify-items: center; gap: 2px; padding: 2px 8px; }
.nav__preload-tip b { color: #f0cf9a; font: 700 0.7rem "Cinzel", serif; letter-spacing: 0.14em; text-transform: uppercase; }
.nav__preload-tip small { color: #b9aa92; font: italic 0.9rem "Crimson Text", serif; }
.nav__preload-tip.is-away { opacity: 0; }
.preload-enter-active, .preload-leave-active { transition: opacity 0.4s ease; }
.preload-enter-from, .preload-leave-to { opacity: 0; }

/* « Jouer » open: the page darkens from the band down, behind the cornice */
.nav__veil {
  position: absolute;
  top: var(--app-header-height);
  right: 0;
  left: 0;
  z-index: 1;
  height: 100vh;
  background: linear-gradient(180deg, rgba(5, 4, 3, 0.9), rgba(5, 4, 3, 0.82) 45%, rgba(5, 4, 3, 0.7));
}
.veil-enter-active { transition: opacity 0.22s ease-out; }
.veil-leave-active { transition: opacity 0.16s ease-in; }
.veil-enter-from, .veil-leave-to { opacity: 0; }

/* « Jouer »: the retable hangs from behind the cornice, its dentils under the arches; it appears
   and goes with a soft fade */
.nav__retable {
  position: absolute;
  top: calc(var(--app-header-height) + 28px);
  left: max(calc(50% - 132px), 355px);
  z-index: 2;
  transform: translateX(-50%) scale(0.86);
  transform-origin: 50% 0;
}
@media (min-width: 1440px) {
  .nav__retable { left: calc(50% - 154px); transform: translateX(-50%); }
}
.retable-enter-active { transition: opacity 0.22s ease-out; }
.retable-leave-active { transition: opacity 0.16s ease-in; }
.retable-enter-from, .retable-leave-to { opacity: 0; }

/* Compact desktop: the values move to the account panel */
@media (max-width: 1279px) {
  .nav__brand-text, .nav__values { display: none; }
  .nav__signin span { display: none; }
  .nav__signin { width: 38px; padding: 0; justify-content: center; }
}

/* Phone and tablet: the entries go under the thumb (AppTabbar.vue) */
@media (max-width: 1023px) {
  .nav__entries, .nav__veil, .nav__retable { display: none; }
  .nav__brand { left: 14px; }
  .nav__brand-text { display: flex; }
  .nav__account { right: 12px; gap: 8px; }
  .nav__values { display: flex; height: 34px; }
  .nav__value { padding: 0 10px 0 7px; font-size: 0.85rem; }
  .nav__value img { width: 20px; height: 20px; }
  .nav__me { width: 38px; height: 38px; }
  .nav__signin span { display: inline; }
  .nav__signin { width: auto; padding: 0 12px 0 10px; }
  .nav__eave { --cornice-width: 1760px; }
  .nav__keystone { width: 84px; height: 48px; }
  .nav__preload-tip { top: 52px; width: 220px; }
  .nav__mark { display: none; }
  .account { position: fixed; top: calc(var(--app-header-height) + 10px); right: 10px; width: min(290px, calc(100vw - 20px)); }
}
@media (max-width: 479px) {
  .nav__brand-text { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .nav__keystone, .nav__mark { transition: none; }
  .retable-enter-active, .retable-leave-active, .veil-enter-active, .veil-leave-active { transition: none; }
}
</style>
