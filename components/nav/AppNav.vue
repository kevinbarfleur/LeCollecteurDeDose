<script setup lang="ts">
// The top bar of the site (layouts/default.vue), as validated in design/navigation.design.
// The entries are gold lettering on the band, two on each side of the Labyrinth's seal, each over
// a whole number of arches of the cornice (one every 44 px, the seal on the middle one): the entry
// in use lights its arches. « Jouer » lets down a triptych of gothic windows hung from the cornice,
// one per place (Altar, Temple, Labyrinth), each drawn by hand. On the right, the player's values
// and their emblem, which opens their account. Under 1024 px, the entries go to AppTabbar.vue.
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import AltarArt from '~/components/nav/art/AltarArt.vue'
import TempleArt from '~/components/nav/art/TempleArt.vue'
import LabyrinthArt from '~/components/nav/art/LabyrinthArt.vue'
import { ascendancyById } from '~/utils/ascendancies'
import { levelShort } from '~/utils/noBalls'
import { useNavPlaces } from '~/composables/useNavPlaces'

const { t } = useI18n()
const route = useRoute()
const { cardSets, setsTwitchLogin } = useRuntimeConfig().public
const { user, loggedIn, clear } = useUserSession()
const { state, orbs, refresh } = useNavState()
const { places, playOpen, closePlay, entryOf } = useNavPlaces()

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
// « Jouer » opens under the pointer and closes as soon as it leaves the entry and the windows (a
// short grace lets it cross the cornice). A click (touch, keyboard) opens it too; it closes on
// Escape, when the focus leaves, and on any change of page.
const canHover = ref(false)
let openTimer: ReturnType<typeof setTimeout> | undefined
let closeTimer: ReturnType<typeof setTimeout> | undefined
const openedByHover = ref(false)
function hoverIn() {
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
function togglePlay() {
  clearTimeout(openTimer)
  clearTimeout(closeTimer)
  accountOpen.value = false
  // Opened by the pointer a moment ago: the click confirms it, it does not close it.
  if (playOpen.value && openedByHover.value) openedByHover.value = false
  else playOpen.value = !playOpen.value
}
function onPlayFocusOut(event: FocusEvent) {
  const zone = root.value?.querySelector('.nav__play-zone')
  if (!(event.relatedTarget instanceof Node && zone?.contains(event.relatedTarget))) closePlay()
}
// The windows: their centre from the middle of the page, so that their chains hang from the
// piers of the cornice (one every 44 px, half an arch from the seal).
const windowAt = (index: number) => {
  const middle = (places.value.length - 1) / 2
  return { '--x-full': `${-154 + (index - middle) * 264}px`, '--x-compact': `${-132 + (index - middle) * 220}px` }
}
function toggleAccount() {
  closePlay()
  accountOpen.value = !accountOpen.value
}
const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeAll() }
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
  void refresh()
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', onKey)
  document.addEventListener('pointerdown', onPointer)
})
onBeforeUnmount(() => {
  clearTimeout(openTimer)
  clearTimeout(closeTimer)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', onKey)
  document.removeEventListener('pointerdown', onPointer)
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

            <!-- « Jouer »: three windows let down on chains from the arches -->
            <Transition name="triptych">
              <div v-if="playOpen" id="nav-places" class="triptych" role="group" :aria-label="t('nav.places.label')">
                <NuxtLink v-for="(place, index) in places" :key="place.id" :to="place.to" class="window" :class="{ 'is-live': place.live }" :style="windowAt(index)" @click="closeAll">
                  <span class="window__chains" aria-hidden="true"><i /><i /></span>
                  <span class="window__arch" aria-hidden="true">
                    <AltarArt v-if="place.id === 'altar'" />
                    <TempleArt v-else-if="place.id === 'temple'" :live="place.live" />
                    <LabyrinthArt v-else :worn="player?.ascendancy ?? null" />
                    <span class="window__shade" />
                    <svg class="window__frame" viewBox="0 0 230 300" preserveAspectRatio="none">
                      <path d="M2 300V113C2 52 52 2 115 2s113 50 113 111v187" />
                      <path class="window__inner" d="M10 300V115C10 58 57 10 115 10s105 48 105 105v185" />
                    </svg>
                    <span class="window__gem" />
                  </span>
                  <span class="window__plate">
                    <b>{{ place.name }}</b>
                    <small>{{ place.line }}</small>
                    <em><i v-if="place.live" />{{ place.state }}</em>
                  </span>
                </NuxtLink>
              </div>
            </Transition>
          </div>
        </template>
      </nav>

      <div class="nav__account account-zone">
        <template v-if="loggedIn">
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
            <AscendancyEmblem v-if="ascendancy" :id="ascendancy.id" :size="30" />
            <img v-else-if="user?.avatar && !avatarFailed" :src="user.avatar" alt="" class="nav__avatar" @error="avatarFailed = true">
            <span v-else class="nav__initial" aria-hidden="true">{{ initial }}</span>
            <span class="sr-only">{{ t('nav.account.open') }}</span>
          </button>

          <Transition name="account">
            <div v-if="accountOpen" id="nav-account" class="account">
              <div class="account__head">
                <AscendancyEmblem v-if="ascendancy" :id="ascendancy.id" :size="44" />
                <img v-else-if="user?.avatar && !avatarFailed" :src="user.avatar" alt="" class="account__avatar">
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
    <div v-if="playOpen" class="nav__veil" aria-hidden="true" @click="closePlay" />

    <!-- The cornice of the chapel, its arches and the seal: the entry in use lights its arches -->
    <div class="nav__cornice" aria-hidden="true">
      <RunicCornice variant="eave" seed="app-header" class="nav__eave" />
      <span v-if="lit" class="nav__mark" :style="geometry(lit)"><i class="nav__rail" /><i class="nav__glow" /></span>
      <LabyrinthKeystone class="nav__keystone" />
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
  z-index: 3;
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
  z-index: 2;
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

/* « Jouer » open: the page darkens from the band down, behind the cornice */
.nav__veil {
  position: absolute;
  top: var(--app-header-height);
  right: 0;
  left: 0;
  z-index: 1;
  height: 100vh;
  background: linear-gradient(180deg, rgba(5, 4, 3, 0.9), rgba(5, 4, 3, 0.82) 45%, rgba(5, 4, 3, 0.7));
  animation: veil-in 0.25s ease both;
}
@keyframes veil-in { from { opacity: 0; } }

/* The triptych, hung under the cornice by chains. Each window is placed from the middle of the
   page so that its two chains hang from piers of the cornice (--chain: their distance from the
   window's centre; --drop: how far the arch has fallen away from its top there). */
.triptych {
  --w: 200px;
  --h: 261px;
  --chain: 66px;
  --drop: 24px;
  position: absolute;
  top: calc(var(--app-header-height) + 52px);
  right: 0;
  left: 0;
  height: 0;
}
.window {
  --x: var(--x-compact);
  position: absolute;
  top: 0;
  left: calc(50% + var(--x));
  display: grid;
  justify-items: center;
  gap: 10px;
  width: var(--w);
  transform: translateX(-50%);
  text-decoration: none;
  cursor: pointer;
}
/* the gap between the band and the window still counts as « over the menu » */
.window::before { content: ""; position: absolute; top: -54px; right: 0; left: 0; height: 56px; }
.window__chains { position: absolute; top: calc(-19px - var(--drop)); right: 0; left: 0; height: calc(21px + var(--drop)); pointer-events: none; }
.window__chains i { position: absolute; top: 0; width: 2px; height: 100%; margin-left: -1px; background: repeating-linear-gradient(180deg, #d8b07a 0 3px, #5b3d22 3px 4px, transparent 4px 6px); filter: drop-shadow(0 1px 1px #000); }
.window__chains i:first-child { left: calc(50% - var(--chain)); }
.window__chains i:last-child { left: calc(50% + var(--chain)); }
.window__arch { position: relative; width: var(--w); height: var(--h); overflow: hidden; clip-path: inset(0 round 50% 50% 0 0 / 37.7% 37.7% 0 0); background: #0b0908; transition: filter 0.3s ease; }
.window__arch > :first-child { position: absolute; inset: 0; }
.window__shade { position: absolute; inset: 0; background: radial-gradient(ellipse 95% 80% at 50% 45%, transparent 62%, rgba(8, 6, 5, 0.5)); pointer-events: none; transition: opacity 0.3s ease; }
.window__frame { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; }
.window__frame path { stroke: #c9a26b; stroke-width: 3; transition: stroke 0.3s ease; }
.window__frame .window__inner { stroke: rgba(240, 207, 154, 0.35); stroke-width: 1; }
.window__gem { position: absolute; top: 9px; left: 50%; width: 12px; height: 12px; transform: translateX(-50%) rotate(45deg); background: radial-gradient(circle at 35% 35%, #ffd793, #b9773a); box-shadow: 0 0 10px rgba(240, 176, 106, 0.8); transition: box-shadow 0.3s ease; }
.window.is-live .window__gem { background: radial-gradient(circle at 35% 35%, #ffb09c, #c2321e); box-shadow: 0 0 14px #e0563f; }
.window.is-live .window__frame path:first-child { stroke: #e7895f; }
/* under the pointer: the window lights up, its frame turns to gold, its gem flares */
.window:hover .window__arch, .window:focus-visible .window__arch { filter: brightness(1.18) saturate(1.08); }
.window:hover .window__shade, .window:focus-visible .window__shade { opacity: 0.4; }
.window:hover .window__frame path:first-child, .window:focus-visible .window__frame path:first-child { stroke: #ffd793; }
.window:hover .window__gem, .window:focus-visible .window__gem { box-shadow: 0 0 18px #ffd793; }
.window:hover .window__plate, .window:focus-visible .window__plate { border-top-color: #ffd793; }
.window:hover .window__plate b, .window:focus-visible .window__plate b { color: #fff3dc; }
.window:focus-visible { outline: none; }
.window__plate { display: grid; grid-template-rows: auto 2.4em 1.1em; align-content: center; justify-items: center; gap: 3px; width: calc(var(--w) - 16px); box-sizing: border-box; padding: 9px 10px 10px; border-top: 1px solid rgba(201, 122, 58, 0.5); border-bottom: 1px solid rgba(201, 122, 58, 0.2); background: linear-gradient(180deg, rgba(24, 20, 17, 0.95), rgba(12, 10, 9, 0.95)); text-align: center; transition: border-color 0.3s ease; }
.window__plate b { color: #f6e8d2; font: 700 1rem "Cinzel", serif; letter-spacing: 0.06em; }
.window__plate small { display: grid; place-items: center; color: #b3a48d; font-size: 0.95rem; line-height: 1.2; }
.window__plate em { display: flex; align-items: center; justify-content: center; gap: 6px; color: #d2a06b; font: normal 600 0.64rem "Cinzel", serif; letter-spacing: 0.14em; text-transform: uppercase; }
.window.is-live .window__plate em { color: #f08a72; }
.window__plate em i { width: 7px; height: 7px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }
@media (min-width: 1440px) {
  .triptych { --w: 230px; --h: 300px; --chain: 44px; --drop: 9px; }
  .window { --x: var(--x-full); }
}
/* The windows come down one after the other, as if let down by their chains */
.triptych-enter-active .window { animation: window-down 0.4s cubic-bezier(0.2, 0.9, 0.3, 1.1) both; }
.triptych-enter-active .window:nth-child(2) { animation-delay: 0.05s; }
.triptych-enter-active .window:nth-child(3) { animation-delay: 0.1s; }
.triptych-leave-active { transition: opacity 0.15s ease; }
.triptych-leave-to { opacity: 0; }
@keyframes window-down { from { opacity: 0; translate: 0 -30px; } }

/* Compact desktop: the values move to the account panel */
@media (max-width: 1279px) {
  .nav__brand-text, .nav__values { display: none; }
  .nav__signin span { display: none; }
  .nav__signin { width: 38px; padding: 0; justify-content: center; }
}

/* Phone and tablet: the entries go under the thumb (AppTabbar.vue) */
@media (max-width: 1023px) {
  .nav__entries, .nav__veil { display: none; }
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
  .nav__mark { display: none; }
  .account { position: fixed; top: calc(var(--app-header-height) + 10px); right: 10px; width: min(290px, calc(100vw - 20px)); }
}
@media (max-width: 479px) {
  .nav__brand-text { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .nav__keystone, .nav__mark, .window__arch { transition: none; }
  .triptych-enter-active .window, .nav__veil { animation: none; }
}
</style>
