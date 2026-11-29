<script setup lang="ts">
const { t } = useI18n();
const route = useRoute();
const { user, loggedIn } = useUserSession();
const { checkIsAdmin, isSupabaseData } = useDataSource();
const { activityLogsEnabled } = useAppSettings();
const { shouldShowOfflineMessage } = useApiStatus();

const navItems = computed(() => [
  { path: "/catalogue", label: t("nav.catalogue"), icon: "cards" },
  { path: "/collection", label: t("nav.collection"), short: t("nav.collectionShort"), icon: "user" },
  { path: "/altar", label: t("nav.altar"), icon: "altar" },
  { path: "/ladder", label: t("nav.ladder"), icon: "trophy" },
  { path: "/about", label: t("nav.about"), icon: "info" },
]);

// Le blason central partage la navigation en deux ailes
const navStart = computed(() => navItems.value.slice(0, 2));
const navEnd = computed(() => navItems.value.slice(2));
const isActive = (path: string) => route.path === path || route.path.startsWith(`${path}/`);

const playerOrbs = usePlayerOrbs();
watch(loggedIn, (value) => {
  if (!value) playerOrbs.value = null;
});

// Le blason se rétracte dans la barre dès qu'on descend dans la page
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

// Watch for user changes and check admin status
watch(
  () => user.value?.id,
  async (twitchUserId) => {
    if (twitchUserId && loggedIn.value) {
      isAdmin.value = await checkIsAdmin(twitchUserId);
    } else {
      isAdmin.value = false;
    }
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
    <!-- Atmosphère : lueur de braise en haut, vignette et grain -->
    <div class="app-atmosphere" aria-hidden="true"></div>

    <header class="app-header" :class="{ 'app-header--scrolled': scrolled }">
      <nav class="app-header__bar" :aria-label="t('nav.label')">
        <div class="app-header__wing app-header__wing--start">
          <NuxtLink to="/" class="app-header__brand">
            <span class="app-header__brand-name">Le Collecteur</span>
            <span class="app-header__brand-tag">{{ t("app.tagline") }}</span>
          </NuxtLink>

          <div class="app-header__nav-groove app-header__nav-groove--start">
            <NuxtLink
              v-for="item in navStart"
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
        </div>

        <!-- Blason : retour au Seuil -->
        <NuxtLink to="/" class="app-crest" :aria-label="t('nav.home')">
          <span class="app-crest__medal">
            <img src="/images/logo.png" alt="" class="app-crest__logo" />
          </span>
        </NuxtLink>

        <div class="app-header__wing app-header__wing--end">
          <div class="app-header__nav-groove app-header__nav-groove--end">
            <NuxtLink
              v-for="item in navEnd"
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
                v-if="loggedIn && playerOrbs !== null"
                to="/altar"
                class="app-orbs"
                :title="t('nav.orbs', { count: playerOrbs })"
              >
                <img src="/images/vaal-risitas.png" alt="" class="app-orbs__icon" />
                <span class="app-orbs__count">{{ playerOrbs }}</span>
                <span class="sr-only">{{ t("nav.orbs", { count: playerOrbs }) }}</span>
              </NuxtLink>
            </ClientOnly>
            <TwitchLoginBtn />
            <!-- Admin link - only visible for admin users -->
            <NuxtLink
              v-if="canSeeAdminLink"
              to="/admin"
              class="admin-link"
              :title="t('admin.title')"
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
        </div>
      </nav>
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

    <footer class="app-footer">
      <div class="flex flex-col items-center gap-3 p-4 sm:p-6">
        <!-- Original footer content -->
        <div class="flex items-center gap-2 group">
          <img
            src="/images/vaal-risitas.png"
            alt="Logo"
            class="w-5 h-5 sm:w-6 sm:h-6 object-contain opacity-50 transition-opacity duration-base group-hover:opacity-80"
          />
          <p class="font-body text-xs sm:text-sm text-poe-text-muted m-0">
            {{ t("app.footer") }}
          </p>
        </div>

        <!-- Disclaimer line -->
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
      <ActivityLogsPanel v-if="activityLogsEnabled" />
      <template #fallback>
        <div v-if="activityLogsEnabled" style="display: none;"></div>
      </template>
    </ClientOnly>

    <!-- Activity Notifications (toast notifications when panel is closed) -->
    <ClientOnly>
      <ActivityNotifications v-if="activityLogsEnabled" />
      <template #fallback>
        <div v-if="activityLogsEnabled" style="display: none;"></div>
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
   Coquille : barre de fer, blason central, atmosphère
   ========================================================================== */

.forged-metal {
  position: relative;
  background: #0a0a0c;
}

.app-atmosphere {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse 60% 42% at 50% -6%, rgba(175, 96, 37, 0.13), transparent 70%),
    radial-gradient(ellipse 130% 95% at 50% 45%, transparent 55%, rgba(0, 0, 0, 0.7) 100%);
}

.app-atmosphere::after {
  content: "";
  position: absolute;
  inset: 0;
  background: url("/textures/grain.webp") 0 0 / 220px;
  mix-blend-mode: overlay;
  opacity: 0.08;
}

.app-header {
  position: sticky;
  top: 0;
  z-index: 50;
  isolation: isolate;
  background: linear-gradient(180deg, #1a1816 0%, #12110f 55%, #0c0b0a 100%);
  border-bottom: 1px solid #000;
  box-shadow:
    inset 0 1px 0 rgba(255, 236, 212, 0.06),
    inset 0 -2px 0 rgba(175, 110, 55, 0.32),
    0 12px 30px rgba(0, 0, 0, 0.7);
}

.app-header::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--mat-panel-texture) 0 0 / 300px;
  mix-blend-mode: overlay;
  opacity: 0.4;
  pointer-events: none;
}

/* filet de braise sous la barre, plus vif au centre (sous le blason) */
.app-header::after {
  content: "";
  position: absolute;
  left: 15%;
  right: 15%;
  bottom: -1px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(232, 167, 100, 0.55), transparent);
  pointer-events: none;
}

.app-header__bar {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 128px minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  max-width: 1480px;
  height: 68px;
  margin: 0 auto;
  padding: 0 24px;
}

.app-header__wing {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-width: 0;
}

/* Marque, discrète : le blason porte l'identité */
.app-header__brand {
  display: flex;
  flex-direction: column;
  line-height: 1.05;
  text-decoration: none;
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

/* Blason : médaillon de fer qui déborde de la barre, se rétracte au défilement */
.app-crest {
  position: relative;
  display: block;
  width: 128px;
  height: 68px;
  text-decoration: none;
}

.app-crest__medal {
  position: absolute;
  top: 8px;
  left: 50%;
  display: grid;
  place-items: center;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  transform: translateX(-50%);
  isolation: isolate;
  overflow: hidden;
  background:
    radial-gradient(circle at 50% 42%, rgba(150, 50, 20, 0.32), transparent 62%),
    radial-gradient(circle at 50% 30%, #211d19, #0b0a09 72%);
  box-shadow:
    inset 0 0 0 2px #000,
    inset 0 0 0 4px rgba(175, 110, 55, 0.85),
    inset 0 0 0 6px #120f0c,
    inset 0 0 0 7px rgba(175, 110, 55, 0.3),
    inset 0 8px 16px rgba(0, 0, 0, 0.75),
    0 10px 22px rgba(0, 0, 0, 0.85),
    0 0 0 1px rgba(0, 0, 0, 0.9);
  transition: width 0.35s ease, height 0.35s ease, top 0.35s ease, box-shadow 0.3s ease;
}

.app-crest__medal::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--mat-panel-texture) 0 0 / 200px;
  mix-blend-mode: overlay;
  opacity: 0.45;
}

.app-crest__logo {
  width: 72%;
  height: 72%;
  object-fit: contain;
  filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.9));
  transition: transform 0.35s ease;
}

.app-crest:hover .app-crest__medal,
.app-crest:focus-visible .app-crest__medal {
  box-shadow:
    inset 0 0 0 2px #000,
    inset 0 0 0 4px rgba(232, 167, 100, 0.95),
    inset 0 0 0 6px #120f0c,
    inset 0 0 0 7px rgba(232, 167, 100, 0.4),
    inset 0 8px 16px rgba(0, 0, 0, 0.75),
    0 10px 22px rgba(0, 0, 0, 0.85),
    0 0 26px rgba(255, 122, 40, 0.35);
}

.app-crest:hover .app-crest__logo {
  transform: scale(1.06) rotate(-4deg);
}

.app-crest:focus-visible {
  outline: none;
}

.app-header--scrolled .app-crest__medal {
  top: 6px;
  width: 56px;
  height: 56px;
}

/* Compte : réserve d'orbes, identité, admin */
.app-header__account {
  display: flex;
  align-items: center;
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
  .app-header__brand {
    display: none;
  }

  .app-header__wing--start {
    justify-content: flex-end;
  }

  .app-header__account :deep(.twitch-auth__name) {
    display: none;
  }
}

/* Contenu */
.main-content {
  position: relative;
  z-index: 1;
  padding-top: 24px;
}

.main-content__inner {
  position: relative;
}

/* Barre d'onglets mobile */
.app-tabbar {
  display: none;
}

@media (max-width: 1023px) {
  .app-header__bar {
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: "crest brand account";
    gap: 12px;
    height: 60px;
    padding: 0 14px;
  }

  .app-header__wing {
    display: contents;
  }

  .app-header__nav-groove {
    display: none;
  }

  .app-header__brand {
    display: flex;
    grid-area: brand;
  }

  .app-header__account {
    grid-area: account;
  }

  .app-crest {
    grid-area: crest;
    width: 46px;
    height: 46px;
  }

  .app-crest__medal,
  .app-header--scrolled .app-crest__medal {
    top: 0;
    width: 46px;
    height: 46px;
  }

  .main-content {
    padding-top: 8px;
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

.app-footer {
  position: relative;
  z-index: 10;
  background: rgba(10, 10, 12, 0.98);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.02),
    0 -4px 16px rgba(0, 0, 0, 0.4);
  border-top: 1px solid rgba(40, 38, 35, 0.35);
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
