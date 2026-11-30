<script setup lang="ts">
import { useDataSource } from "~/composables/useDataSourceStore";
const { t } = useI18n();
const { cardSets, setsTwitchLogin } = useRuntimeConfig().public;
const route = useRoute();
const { user, loggedIn } = useUserSession();
const { checkIsAdmin, isSupabaseData } = useDataSource();
const seasonPresentation = cardSets ? useFetch('/api/sets/settings') : null;
const activityLogsEnabled = cardSets
  ? computed(() => seasonPresentation?.data.value?.activityVisible !== false)
  : useAppSettings().activityLogsEnabled;
const shouldShowOfflineMessage = cardSets ? ref(false) : useApiStatus().shouldShowOfflineMessage;

const navItems = computed(() => [
  { path: "/catalogue", label: t("nav.catalogue"), icon: "cards" },
  { path: "/collection", label: t("nav.collection"), short: t("nav.collectionShort"), icon: "user" },
  { path: "/altar", label: t("nav.altar"), icon: "altar" },
  { path: "/ladder", label: t("nav.ladder"), icon: "trophy" },
  { path: "/about", label: t("nav.about"), icon: "info" },
]);

const isActive = (path: string) => route.path === path || route.path.startsWith(`${path}/`);

const playerOrbs = usePlayerOrbs();
watch(loggedIn, (value) => {
  if (!value) playerOrbs.value = null;
});

// La clef pendante remonte dans la corniche dès qu'on descend dans la page
const scrolled = ref(false);
function onScroll() {
  scrolled.value = window.scrollY > 24;
}
onMounted(() => {
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
});
onBeforeUnmount(() => window.removeEventListener("scroll", onScroll));

const showLegalModal = ref(false);

// Check if current user is an admin (uses Twitch user ID from Supabase)
const isAdmin = ref(false);
const fetchAdminAccess = useRequestFetch();

// Watch for user changes and check admin status
watch(
  () => user.value?.id,
  async (twitchUserId, _, onCleanup) => {
    let current = true;
    onCleanup(() => { current = false; });
    isAdmin.value = false;
    if (!twitchUserId || !loggedIn.value) return;
    const allowed = cardSets
      ? (await fetchAdminAccess('/api/sets/admin/access').catch(() => null))?.allowed ?? false
      : await checkIsAdmin(twitchUserId);
    if (current) isAdmin.value = allowed;
  },
  { immediate: true }
);

// Computed for template usage
const canSeeAdminLink = computed(() => loggedIn.value && isAdmin.value);

// Show game offline message when API is offline or maintenance mode is enabled, but NOT on admin, about, or home pages
const showGameOfflineMessage = computed(() => {
  // Never show on admin, about, or home pages
  if (route.path === '/admin' || route.path === '/about' || route.path === '/') return false;
  // Show if API mode is active and (API is offline OR maintenance mode is enabled)
  return isSupabaseData.value && shouldShowOfflineMessage.value;
});
</script>

<template>
  <div id="app-wrapper" class="min-h-screen flex flex-col forged-metal">
    <!-- Filtres partagés des cartes : la nébuleuse naît de la silhouette de la relique -->
    <svg class="sr-only" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <SynthDustFilter />
        <filter id="lc-nebula" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
          <feColorMatrix type="saturate" values="0" result="mono" />
          <feTurbulence type="fractalNoise" baseFrequency="0.018 0.026" numOctaves="3" seed="11" result="noise" />
          <feDisplacementMap in="mono" in2="noise" scale="46" xChannelSelector="R" yChannelSelector="G" result="warped" />
          <feGaussianBlur in="warped" stdDeviation="9" />
        </filter>
        <!-- reflets du foil : la même nébuleuse, étirée en traînées par un autre bruit -->
        <filter id="lc-nebula-shine" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
          <feColorMatrix type="saturate" values="0" result="mono" />
          <feTurbulence type="fractalNoise" baseFrequency="0.006 0.034" numOctaves="2" seed="4" result="noise" />
          <feDisplacementMap in="mono" in2="noise" scale="56" xChannelSelector="R" yChannelSelector="G" result="warped" />
          <feGaussianBlur in="warped" stdDeviation="8" />
        </filter>
        <!-- synthétisées : la relique irisée comme une pellicule d'huile, sa luminance devient des franges de couleur -->
        <filter id="lc-prism" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
          <feColorMatrix type="saturate" values="0" result="mono" />
          <feGaussianBlur in="mono" stdDeviation="3.5" result="soft" />
          <feComponentTransfer in="soft" result="film">
            <feFuncR type="table" tableValues="1.000 0.905 0.655 0.345 0.095 0.000 0.095 0.345 0.655 0.905 1.000 0.905 0.655 0.345 0.095 0.000 0.095" />
            <feFuncG type="table" tableValues="0.250 0.043 0.011 0.165 0.448 0.750 0.957 0.989 0.835 0.552 0.250 0.043 0.011 0.165 0.448 0.750 0.957" />
            <feFuncB type="table" tableValues="0.250 0.552 0.835 0.989 0.957 0.750 0.448 0.165 0.011 0.043 0.250 0.552 0.835 0.989 0.957 0.750 0.448" />
          </feComponentTransfer>
          <!-- seuls les éclats de la relique s'irisent : les franges sont pondérées par sa lumière -->
          <feComponentTransfer in="mono" result="glint">
            <feFuncR type="gamma" amplitude="1.6" exponent="2.4" offset="0" />
            <feFuncG type="gamma" amplitude="1.6" exponent="2.4" offset="0" />
            <feFuncB type="gamma" amplitude="1.6" exponent="2.4" offset="0" />
          </feComponentTransfer>
          <feComposite in="film" in2="glint" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" />
        </filter>
        <!-- synthétisées : la projection se désynchronise ; la carte, trous compris, se déchire
             en tranches horizontales et ses couleurs se dédoublent (six formes d'accroc) -->
        <filter id="lc-tear-1" x="-8%" y="-2%" width="116%" height="104%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.00001 0.045" numOctaves="1" seed="7" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="flat" />
          <feComponentTransfer in="flat" result="bands">
            <feFuncR type="discrete" tableValues="0.5 0.3 0.5 0.15 0.5 0.5 0.5 0.85 0.5 0.5 0.7 0.5" />
          </feComponentTransfer>
          <feDisplacementMap in="SourceGraphic" in2="bands" scale="30" xChannelSelector="R" yChannelSelector="G" result="torn" />
          <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feOffset in="red" dx="-4" result="redShift" />
          <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
          <feOffset in="cyan" dx="3" result="cyanShift" />
          <feBlend in="redShift" in2="cyanShift" mode="screen" />
        </filter>
        <filter id="lc-tear-2" x="-8%" y="-2%" width="116%" height="104%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.00001 0.11" numOctaves="1" seed="21" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="flat" />
          <feComponentTransfer in="flat" result="bands">
            <feFuncR type="discrete" tableValues="0.5 0.5 0.2 0.5 0.9 0.5 0.35 0.5 0.5 0.08 0.5 0.65" />
          </feComponentTransfer>
          <feDisplacementMap in="SourceGraphic" in2="bands" scale="32" xChannelSelector="R" yChannelSelector="G" result="torn" />
          <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feOffset in="red" dx="-4" result="redShift" />
          <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
          <feOffset in="cyan" dx="3" result="cyanShift" />
          <feBlend in="redShift" in2="cyanShift" mode="screen" />
          <feComponentTransfer>
            <feFuncR type="linear" slope="1.1" />
            <feFuncG type="linear" slope="1.1" />
            <feFuncB type="linear" slope="1.1" />
          </feComponentTransfer>
        </filter>
        <filter id="lc-tear-3" x="-8%" y="-2%" width="116%" height="104%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.00001 0.022" numOctaves="1" seed="3" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="flat" />
          <feComponentTransfer in="flat" result="bands">
            <feFuncR type="discrete" tableValues="0.5 0.5 0.5 0.38 0.5 0.5 0.62 0.5 0.5 0.5 0.5 0.5" />
          </feComponentTransfer>
          <feDisplacementMap in="SourceGraphic" in2="bands" scale="18" xChannelSelector="R" yChannelSelector="G" result="torn" />
          <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feOffset in="red" dx="-2" result="redShift" />
          <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
          <feOffset in="cyan" dx="2" result="cyanShift" />
          <feBlend in="redShift" in2="cyanShift" mode="screen" />
        </filter>
        <!-- des blocs entiers de la carte sautent de côté -->
        <filter id="lc-tear-4" x="-8%" y="-4%" width="116%" height="108%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.00001 0.07" numOctaves="1" seed="13" result="h" />
          <feComponentTransfer in="h" result="hb">
            <feFuncR type="discrete" tableValues="0 0 0 1 0 0 1 0 0 0" />
            <feFuncA type="discrete" tableValues="1" />
          </feComponentTransfer>
          <feTurbulence type="fractalNoise" baseFrequency="0.05 0.00001" numOctaves="1" seed="5" result="v" />
          <feComponentTransfer in="v" result="vb">
            <feFuncR type="discrete" tableValues="0 0 0 1 1 0 0 1 0 0" />
            <feFuncA type="discrete" tableValues="1" />
          </feComponentTransfer>
          <feComposite in="hb" in2="vb" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result="blocks" />
          <feColorMatrix in="blocks" type="matrix" values="0.36 0 0 0 0.5  -0.15 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="disp" />
          <feDisplacementMap in="SourceGraphic" in2="disp" scale="30" xChannelSelector="R" yChannelSelector="G" result="torn" />
          <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feOffset in="red" dx="-3" dy="0" result="redShift" />
          <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
          <feOffset in="cyan" dx="3" dy="0" result="cyanShift" />
          <feBlend in="redShift" in2="cyanShift" mode="screen" />
        </filter>
        <!-- un éclat de rayonnement : la carte ne bouge pas, ses couleurs se séparent -->
        <filter id="lc-tear-5" x="-4%" y="-2%" width="108%" height="104%" color-interpolation-filters="sRGB">
          <feOffset in="SourceGraphic" dx="0" dy="0" result="torn" />
          <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feOffset in="red" dx="-5" dy="1" result="redShift" />
          <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
          <feOffset in="cyan" dx="4" dy="-1" result="cyanShift" />
          <feBlend in="redShift" in2="cyanShift" mode="screen" />
          <feComponentTransfer>
            <feFuncR type="linear" slope="1.15" />
            <feFuncG type="linear" slope="1.15" />
            <feFuncB type="linear" slope="1.15" />
          </feComponentTransfer>
        </filter>
        <!-- quelques larges bandes glissent loin, dans un flash -->
        <filter id="lc-tear-6" x="-14%" y="-2%" width="128%" height="104%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.00001 0.018" numOctaves="1" seed="29" result="noise" />
          <feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0  0 0 0 0 1" result="flat" />
          <feComponentTransfer in="flat" result="bands">
            <feFuncR type="discrete" tableValues="0.5 0.5 0.5 0.5 0.08 0.5 0.5 0.5 0.92 0.5 0.5 0.5" />
          </feComponentTransfer>
          <feDisplacementMap in="SourceGraphic" in2="bands" scale="64" xChannelSelector="R" yChannelSelector="G" result="torn" />
          <feColorMatrix in="torn" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feOffset in="red" dx="-5" dy="0" result="redShift" />
          <feColorMatrix in="torn" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
          <feOffset in="cyan" dx="4" dy="0" result="cyanShift" />
          <feBlend in="redShift" in2="cyanShift" mode="screen" />
          <feComponentTransfer>
            <feFuncR type="linear" slope="1.2" />
            <feFuncG type="linear" slope="1.2" />
            <feFuncB type="linear" slope="1.2" />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
    <!-- Atmosphère de la page (assets/css/atmosphere.css) -->
    <div class="app-atmosphere" aria-hidden="true">
      <span class="app-atmosphere__walls"></span>
    </div>

    <!-- Le faîte de la chapelle : une corniche corrompue par le Vaal -->
    <header class="app-header" :class="{ 'app-header--scrolled': scrolled }">
      <RunicWear seed="app-header" :frame="false" :intensity="0.5" class="app-header__wear" />

      <nav class="app-header__bar" :aria-label="t('nav.label')">
        <NuxtLink to="/" class="app-header__brand" :aria-label="t('nav.home')">
          <img src="/images/logo.png" alt="" class="app-header__brand-logo" />
          <span class="app-header__brand-text">
            <span class="app-header__brand-name">Le Collecteur</span>
            <span class="app-header__brand-tag">{{ t("app.tagline") }}</span>
          </span>
        </NuxtLink>

        <div class="app-header__nav-groove">
          <NuxtLink
            v-for="item in navItems"
            :key="item.path"
            :to="item.path"
            class="app-header__nav-item"
            :class="{ 'app-header__nav-item--active': isActive(item.path) }"
            :aria-current="isActive(item.path) ? 'page' : undefined"
          >
            <span class="app-header__nav-rune" aria-hidden="true">◆</span>
            <span class="app-header__nav-label">{{ item.label }}</span>
            <span class="app-header__nav-rune" aria-hidden="true">◆</span>
          </NuxtLink>
        </div>

        <div class="app-header__account">
          <ClientOnly>
            <NuxtLink
              v-if="!cardSets && loggedIn && playerOrbs !== null"
              to="/altar"
              class="app-orbs"
              :title="t('nav.orbs', { count: playerOrbs })"
            >
              <img src="/images/vaal-risitas.png" alt="" class="app-orbs__icon" />
              <span class="app-orbs__count">{{ playerOrbs }}</span>
              <span class="sr-only">{{ t("nav.orbs", { count: playerOrbs }) }}</span>
            </NuxtLink>
          </ClientOnly>
          <TwitchLoginBtn v-if="!cardSets || setsTwitchLogin" />
          <!-- Admin link - only visible for admin users -->
          <NuxtLink
            v-if="canSeeAdminLink"
            to="/admin"
            class="admin-link"
            :title="cardSets ? 'Administration' : t('admin.title')"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              class="w-5 h-5"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 010 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 010-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28z"
              />
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
          </NuxtLink>
        </div>
      </nav>

      <!-- Corniche : arcatures gothiques et clef pendante au labyrinthe -->
      <div class="app-cornice" aria-hidden="true">
        <RunicCornice variant="eave" seed="app-header" class="app-cornice__eave" />
        <LabyrinthKeystone class="app-cornice__keystone" />
      </div>
    </header>

    <!-- Mobile : la navigation descend sous le pouce -->
    <nav class="app-tabbar" :aria-label="t('nav.label')">
      <NuxtLink
        v-for="item in navItems"
        :key="item.path"
        :to="item.path"
        class="app-tabbar__item"
        :class="{ 'app-tabbar__item--active': isActive(item.path) }"
        :aria-current="isActive(item.path) ? 'page' : undefined"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <template v-if="item.icon === 'cards'">
            <rect x="4" y="3" width="11" height="15" rx="1.5" />
            <path d="M9 21h9.5A1.5 1.5 0 0 0 20 19.5V7" />
            <path d="M7.5 8h4M7.5 11h4" />
          </template>
          <template v-else-if="item.icon === 'user'">
            <path d="M3 10.5 5 6h14l2 4.5V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
            <path d="M3 10.5h18M10 10.5v3h4v-3" />
          </template>
          <template v-else-if="item.icon === 'altar'">
            <path d="M12 3c2.5 3 4 5.2 4 7.5a4 4 0 0 1-8 0C8 8.2 9.5 6 12 3z" />
            <path d="M5 17h14M7 17v4M17 17v4M4 21h16" />
          </template>
          <template v-else-if="item.icon === 'trophy'">
            <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
            <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7l-1-3h-5z" />
          </template>
          <template v-else>
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 11v5M12 7.6v.4" />
          </template>
        </svg>
        <span>{{ item.short || item.label }}</span>
      </NuxtLink>
    </nav>

    <main class="flex-1 main-content">
      <div class="main-content__inner">
        <!-- Game Offline Message (shown on all pages except admin when API is offline or maintenance mode) -->
        <ClientOnly>
          <GameOfflineMessage v-if="showGameOfflineMessage" />
        </ClientOnly>
        <!-- Hide slot content when maintenance/offline message is shown -->
        <div v-if="!showGameOfflineMessage">
          <slot />
        </div>
      </div>
    </main>

    <!-- Le socle du bâtiment : plinthe à denticules, pierre de fondation -->
    <footer class="app-footer">
      <div class="app-plinth" aria-hidden="true">
        <RunicCornice variant="plinth" seed="app-footer" class="app-plinth__stone" />
      </div>
      <RunicWear seed="app-footer" :frame="false" :intensity="0.45" class="app-footer__wear" />

      <div class="app-footer__inner">
        <div class="app-footer__grid">
          <NuxtLink to="/" class="app-footer__brand">
            <img src="/images/logo.png" alt="" class="app-footer__brand-logo" />
            <span class="app-footer__brand-text">
              <span class="app-footer__brand-name">Le Collecteur <em>{{ t("app.tagline") }}</em></span>
              <span class="app-footer__brand-tag">{{ t("footer.tagline") }}</span>
            </span>
          </NuxtLink>

          <!-- La devise, gravée à même la pierre du socle -->
          <div class="app-footer__inscription">
            <p class="app-footer__motto">
              <span class="app-footer__motto-line" aria-hidden="true"></span>
              <img src="/images/vaal-risitas.png" alt="" class="app-footer__orb" />
              <span class="app-footer__motto-text">{{ t("app.footer") }}</span>
              <img src="/images/vaal-risitas.png" alt="" class="app-footer__orb app-footer__orb--flip" />
              <span class="app-footer__motto-line app-footer__motto-line--end" aria-hidden="true"></span>
            </p>
            <RunicOrnament variant="fleuron" seed="app-footer-fleuron" class="app-footer__fleuron" />
          </div>

          <nav class="app-footer__links" :aria-label="t('footer.linksLabel')">
            <a href="https://www.twitch.tv/les_doseurs" target="_blank" rel="noopener noreferrer" class="app-footer__link">
              {{ t("footer.twitch") }} <span aria-hidden="true">↗</span>
            </a>
            <a href="https://www.youtube.com/@LesDoseurs" target="_blank" rel="noopener noreferrer" class="app-footer__link">
              {{ t("footer.youtube") }} <span aria-hidden="true">↗</span>
            </a>
            <NuxtLink to="/about" class="app-footer__link">{{ t("nav.about") }}</NuxtLink>
          </nav>
        </div>

        <div class="footer-disclaimer">
          <span class="footer-disclaimer__rune">◆</span>
          <p class="footer-disclaimer__text">
            {{ t("footer.disclaimer") }}
          </p>
          <span class="footer-disclaimer__separator">·</span>
          <button
            type="button"
            class="footer-disclaimer__link"
            @click="showLegalModal = true"
          >
            {{ t("footer.legal_link") }}
          </button>
          <span class="footer-disclaimer__rune">◆</span>
        </div>
      </div>
    </footer>

    <!-- Legal Modal -->
    <LegalModal v-model="showLegalModal" />

    <!-- Activity Logs Panel -->
    <ClientOnly>
      <ActivityLogsPanel v-if="activityLogsEnabled && !route.path.startsWith('/admin')" />
      <template #fallback>
        <div v-if="!cardSets && activityLogsEnabled" style="display: none;"></div>
      </template>
    </ClientOnly>

    <!-- Activity Notifications (toast notifications when panel is closed) -->
    <ClientOnly>
      <ActivityNotifications v-if="!cardSets && activityLogsEnabled" />
      <template #fallback>
        <div v-if="!cardSets && activityLogsEnabled" style="display: none;"></div>
      </template>
    </ClientOnly>

    <!-- Global Confirmation Modal -->
    <RunicConfirmModal />
    
    <!-- Global Reload Modal for Critical Errors -->
    <ReloadModal />
  </div>
</template>

<style scoped>
/* ==========================================================================
   Le faîte : corniche d'une chapelle corrompue par le Vaal
   ========================================================================== */

.forged-metal {
  --app-header-height: 64px;
  --app-cornice-height: 36px;
  --vault-sticky-top: calc(var(--app-header-height) + var(--app-cornice-height));
  position: relative;
  background: #0a0a0c;
}

.app-header {
  position: sticky;
  top: 0;
  z-index: 50;
  isolation: isolate;
  background: linear-gradient(180deg, #1b1916 0%, #13110f 60%, #0e0d0b 100%);
  box-shadow: inset 0 1px 0 rgba(255, 236, 212, 0.06);
}

/* la matière : fer ou pierre selon la charte */
.app-header::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--mat-panel-texture) 0 0 / 300px;
  mix-blend-mode: overlay;
  opacity: 0.45;
  pointer-events: none;
}

.app-header__wear {
  inset: 0;
  z-index: 0;
}

.app-header__bar {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  max-width: 1480px;
  height: var(--app-header-height);
  margin: 0 auto;
  padding: 0 24px;
}

/* Marque : le petit ours et le titre */
.app-header__brand {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  justify-self: start;
  min-width: 0;
  text-decoration: none;
}

.app-header__brand-logo {
  width: 38px;
  height: 38px;
  object-fit: contain;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.8));
  transition: transform 0.3s ease;
}

.app-header__brand:hover .app-header__brand-logo {
  transform: rotate(-6deg) scale(1.06);
}

.app-header__brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.05;
  white-space: nowrap;
}

.app-header__brand-name {
  font-family: "Cinzel", serif;
  font-size: 1.0625rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--text-strong);
  text-shadow: 0 1px 0 #000;
  transition: color 0.2s ease;
}

.app-header__brand-tag {
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.875rem;
  font-style: italic;
  color: var(--bronze-light);
}

.app-header__brand:hover .app-header__brand-name {
  color: #fff3e0;
}

/* Rainure de navigation (style d'origine conservé) */
.app-header__nav-groove {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 4px;
  background: linear-gradient(180deg, rgba(8, 8, 10, 0.9) 0%, rgba(14, 14, 16, 0.85) 50%, rgba(10, 10, 12, 0.9) 100%);
  border-radius: 4px;
  box-shadow:
    inset 0 2px 6px rgba(0, 0, 0, 0.7),
    inset 0 1px 2px rgba(0, 0, 0, 0.8),
    inset 0 -1px 1px rgba(60, 55, 50, 0.06),
    0 1px 0 rgba(45, 40, 35, 0.25);
  border: 1px solid rgba(35, 32, 28, 0.7);
  border-top-color: rgba(25, 22, 18, 0.8);
  border-bottom-color: rgba(55, 50, 45, 0.3);
}

.app-header__nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.5rem 0.85rem;
  font-family: "Cinzel", serif;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  text-decoration: none;
  white-space: nowrap;
  border: 1px solid transparent;
  border-radius: 3px;
  color: rgba(168, 158, 144, 0.88);
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.5);
  transition: color 0.25s ease, background 0.25s ease;
}

.app-header__nav-rune {
  font-size: 0.4rem;
  opacity: 0;
  transform: scale(0.5);
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.app-header__nav-item:hover {
  color: #e6dccb;
}

.app-header__nav-item:hover .app-header__nav-rune {
  opacity: 0.4;
  transform: scale(1);
}

.app-header__nav-item:focus-visible {
  outline: 1px solid rgba(201, 122, 58, 0.8);
  outline-offset: 2px;
  color: #e6dccb;
}

.app-header__nav-item--active {
  color: #c97a3a;
  background: linear-gradient(180deg, rgba(45, 40, 35, 0.9) 0%, rgba(32, 28, 24, 0.95) 50%, rgba(28, 24, 20, 0.9) 100%);
  box-shadow:
    0 1px 3px rgba(0, 0, 0, 0.4),
    0 2px 5px rgba(0, 0, 0, 0.25),
    inset 0 1px 0 rgba(100, 85, 65, 0.2),
    inset 0 -1px 0 rgba(0, 0, 0, 0.3);
  border-color: rgba(80, 65, 50, 0.4);
  text-shadow: 0 0 10px rgba(175, 96, 37, 0.3), 0 1px 2px rgba(0, 0, 0, 0.5);
}

.app-header__nav-item--active .app-header__nav-rune {
  opacity: 0.6;
  transform: scale(1);
  color: #af6025;
}

/* Corniche : la bordure basse du faîte, en arcatures qui pendent sur la page */
.app-cornice {
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  height: var(--app-cornice-height);
  overflow-x: clip;
  pointer-events: none;
  filter: drop-shadow(0 7px 7px rgba(0, 0, 0, 0.6));
}

.app-header--scrolled .app-cornice {
  background: linear-gradient(180deg, #0e0d0b, #14100d 37%, #0a0a0c);
  pointer-events: auto;
}

.app-cornice__eave {
  position: absolute;
  left: 50%;
  top: 0;
  transform: translateX(-50%);
}

/* Clef pendante : le labyrinthe de l'empereur, rongé par le Vaal */
.app-cornice__keystone {
  position: absolute;
  left: 50%;
  top: -3px;
  width: 120px;
  height: 68px;
  overflow: visible;
  transform: translateX(-50%);
  transform-origin: 50% 0;
  transition: transform 0.4s ease;
}

.app-header--scrolled .app-cornice__keystone {
  transform: translateX(-50%) scale(0.45);
}

/* Compte : réserve d'orbes, identité, admin */
.app-header__account {
  display: flex;
  align-items: center;
  justify-self: end;
  gap: 0.75rem;
}

.app-orbs {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  height: 34px;
  padding: 0 0.75rem 0 0.25rem;
  border: 1px solid var(--mat-groove-border);
  border-radius: 999px;
  background: var(--mat-groove);
  box-shadow: var(--mat-groove-shadow);
  font-family: "Cinzel", serif;
  font-size: 0.9375rem;
  font-weight: 700;
  color: var(--text-strong);
  text-decoration: none;
  font-variant-numeric: tabular-nums;
  transition: border-color 0.2s ease, color 0.2s ease;
}

.app-orbs:hover {
  border-color: rgba(201, 122, 58, 0.7);
  color: #fff3e0;
}

.app-orbs__icon {
  width: 26px;
  height: 26px;
  object-fit: contain;
  filter: drop-shadow(0 0 6px rgba(210, 74, 54, 0.55));
  transition: transform 0.3s ease;
}

.app-orbs:hover .app-orbs__icon {
  transform: rotate(-12deg) scale(1.08);
}

@media (max-width: 1279px) {
  .app-header__brand-text {
    display: none;
  }

  .app-header__account :deep(.twitch-auth__name) {
    display: none;
  }
}

/* Contenu : laisse respirer la corniche et sa clef */
.main-content {
  position: relative;
  z-index: 1;
  padding-top: 48px;
}

@media (max-width: 720px) {
  .main-content { overflow-x: clip; }
}

.main-content__inner {
  position: relative;
}

/* Barre d'onglets mobile */
.app-tabbar {
  display: none;
}

@media (max-width: 1023px) {
  .forged-metal {
    --app-header-height: 58px;
    --app-cornice-height: 27px;
  }

  .app-header__bar {
    grid-template-columns: minmax(0, 1fr) auto;
    padding: 0 14px;
  }

  .app-header__nav-groove {
    display: none;
  }

  .app-header__brand-text {
    display: flex;
  }

  .app-cornice__eave {
    --cornice-width: 1760px;
  }

  .app-cornice__keystone {
    width: 84px;
    height: 48px;
  }

  .main-content {
    padding-top: 32px;
  }

  .app-tabbar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 60;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 2px;
    padding: 6px 6px calc(6px + env(safe-area-inset-bottom));
    background: linear-gradient(180deg, #171513, #0b0a09);
    border-top: 1px solid #000;
    box-shadow: inset 0 1px 0 rgba(175, 110, 55, 0.35), 0 -10px 30px rgba(0, 0, 0, 0.7);
  }

  .app-tabbar__item {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 6px 2px 4px;
    border-radius: 4px;
    font-family: "Cinzel", serif;
    font-size: 0.5625rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    text-align: center;
    color: var(--text-mute);
    text-decoration: none;
    white-space: nowrap;
  }

  .app-tabbar__item span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .app-tabbar__item svg {
    width: 22px;
    height: 22px;
  }

  .app-tabbar__item--active {
    color: var(--bronze-glow);
    background: radial-gradient(ellipse 80% 90% at 50% 0%, rgba(175, 96, 37, 0.22), transparent 70%);
  }

  .app-tabbar__item--active::before {
    content: "";
    position: absolute;
    top: -10px;
    left: 50%;
    width: 7px;
    height: 7px;
    transform: translateX(-50%) rotate(45deg);
    background: var(--bronze-glow);
    box-shadow: 0 0 10px 2px rgba(255, 122, 40, 0.55);
  }

  #app-wrapper {
    padding-bottom: calc(68px + env(safe-area-inset-bottom));
  }
}

/* ==========================================================================
   Le socle : plinthe à denticules et pierre de fondation
   ========================================================================== */

.app-footer {
  position: relative;
  z-index: 10;
  isolation: isolate;
  margin-top: 3rem;
  background: linear-gradient(180deg, #141210 0%, #0d0c0b 100%);
  box-shadow: 0 -12px 30px rgba(0, 0, 0, 0.55);
}

.app-footer::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--mat-panel-texture) 0 0 / 300px;
  mix-blend-mode: overlay;
  opacity: 0.4;
  pointer-events: none;
}

/* Plinthe : filet de bronze, rangée de denticules écornés, larmier */
.app-plinth {
  position: relative;
  height: 22px;
  overflow: hidden;
  box-shadow: inset 0 -1px 0 rgba(0, 0, 0, 0.8);
}

.app-plinth__stone {
  position: absolute;
  left: 50%;
  top: 0;
  transform: translateX(-50%);
}

.app-footer__wear {
  inset: 22px 0 0;
}

.app-footer__inner {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 1.75rem 1rem 1.5rem;
}

.app-footer__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  justify-items: center;
  gap: 1.5rem;
  width: 100%;
  max-width: 1480px;
}

@media (min-width: 1024px) {
  .app-footer__grid {
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    gap: 2rem;
  }

  .app-footer__brand {
    justify-self: start;
  }

  .app-footer__links {
    justify-self: end;
  }
}

.app-footer__brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  text-decoration: none;
}

.app-footer__brand-logo {
  width: 40px;
  height: 40px;
  object-fit: contain;
  opacity: 0.85;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.8)) grayscale(0.25);
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.app-footer__brand:hover .app-footer__brand-logo {
  opacity: 1;
  transform: rotate(-6deg);
}

.app-footer__brand-text {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}

.app-footer__brand-name {
  font-family: "Cinzel", serif;
  font-size: 0.9375rem;
  font-weight: 700;
  color: var(--text-body);
}

.app-footer__brand-name em {
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-weight: 400;
  color: var(--bronze-light);
}

.app-footer__brand-tag {
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.875rem;
  font-style: italic;
  color: var(--text-mute);
}

/* Inscription : lettres creusées et dorées, sans cadre ni relief de bouton */
.app-footer__inscription {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.4rem;
}

.app-footer__motto {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin: 0;
}

.app-footer__motto-line {
  width: clamp(24px, 6vw, 90px);
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(184, 124, 70, 0.6));
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.9);
}

.app-footer__motto-line--end {
  background: linear-gradient(270deg, transparent, rgba(184, 124, 70, 0.6));
}

.app-footer__motto-text {
  font-family: "Cinzel", serif;
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  white-space: nowrap;
  color: #a8763f;
  /* gravure : ombre dans le creux en haut, lumière sur la lèvre basse */
  text-shadow: 0 -1px 0 rgba(0, 0, 0, 0.95), 0 1px 0 rgba(255, 236, 212, 0.12);
}

.app-footer__orb {
  width: 22px;
  height: 22px;
  object-fit: contain;
  opacity: 0.7;
  filter: drop-shadow(0 0 4px rgba(210, 74, 54, 0.4));
}

.app-footer__orb--flip {
  transform: scaleX(-1);
}

.app-footer__fleuron {
  --orn-width: 200px;
  opacity: var(--orn-opacity);
}

.app-footer__links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem 1.25rem;
}

.app-footer__link {
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-mute);
  text-decoration: none;
  transition: color 0.2s ease;
}

.app-footer__link span {
  color: var(--bronze-light);
}

.app-footer__link:hover,
.app-footer__link:focus-visible {
  color: var(--bronze-glow);
  outline: none;
}

@media (max-width: 639px) {
  .app-footer__motto {
    gap: 0.5rem;
  }

  .app-footer__motto-text {
    font-size: 0.75rem;
    letter-spacing: 0.14em;
  }

  .app-footer__orb {
    width: 18px;
    height: 18px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-cornice__keystone {
    transition: none;
  }
}

/* Admin Link */
.admin-link {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  background: linear-gradient(
    180deg,
    rgba(35, 32, 28, 0.9) 0%,
    rgba(25, 22, 18, 0.95) 100%
  );
  border: 1px solid rgba(80, 70, 60, 0.4);
  border-radius: 4px;
  color: rgba(175, 96, 37, 0.7);
  text-decoration: none;
  transition: all 0.2s ease;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(100, 85, 65, 0.1);
}

.admin-link:hover {
  background: linear-gradient(
    180deg,
    rgba(45, 40, 35, 0.95) 0%,
    rgba(35, 30, 25, 0.98) 100%
  );
  border-color: rgba(175, 96, 37, 0.5);
  color: #c97a3a;
  box-shadow: 0 0 10px rgba(175, 96, 37, 0.2), 0 2px 6px rgba(0, 0, 0, 0.4);
}

.admin-link svg {
  transition: transform 0.3s ease;
}

.admin-link:hover svg {
  transform: rotate(45deg);
}


/* Footer Disclaimer */
.footer-disclaimer {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  justify-content: center;
}

.footer-disclaimer__rune {
  font-size: 0.375rem;
  color: rgba(80, 70, 60, 0.4);
  display: none;
}

@media (min-width: 640px) {
  .footer-disclaimer__rune {
    display: inline;
  }
}

.footer-disclaimer__text {
  margin: 0;
  font-family: "Crimson Text", serif;
  font-size: 0.6875rem;
  color: rgba(100, 95, 90, 0.6);
  text-align: center;
}

@media (min-width: 640px) {
  .footer-disclaimer__text {
    font-size: 0.75rem;
  }
}

.footer-disclaimer__separator {
  color: rgba(80, 70, 60, 0.4);
  font-size: 0.75rem;
}

.footer-disclaimer__link {
  background: none;
  border: none;
  padding: 0;
  font-family: "Crimson Text", serif;
  font-size: 0.6875rem;
  color: rgba(175, 96, 37, 0.7);
  cursor: pointer;
  text-decoration: none;
  transition: all 0.2s ease;
}

@media (min-width: 640px) {
  .footer-disclaimer__link {
    font-size: 0.75rem;
  }
}

.footer-disclaimer__link:hover {
  color: #c97a3a;
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
