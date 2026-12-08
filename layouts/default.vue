<script setup lang="ts">
import { useDataSource } from "~/composables/useDataSourceStore";
import AppNav from "~/components/nav/AppNav.vue";
import AppTabbar from "~/components/nav/AppTabbar.vue";
const { t } = useI18n();
const { cardSets } = useRuntimeConfig().public;
const route = useRoute();
const { loggedIn } = useUserSession();
const { isSupabaseData } = useDataSource();
const seasonPresentation = cardSets ? useFetch('/api/sets/settings') : null;
const activityLogsEnabled = cardSets
  ? computed(() => seasonPresentation?.data.value?.activityVisible !== false)
  : useAppSettings().activityLogsEnabled;
const shouldShowOfflineMessage = cardSets ? ref(false) : useApiStatus().shouldShowOfflineMessage;

const playerOrbs = usePlayerOrbs();
watch(loggedIn, (value) => {
  if (!value) playerOrbs.value = null;
});

const showLegalModal = ref(false);

// Show game offline message when API is offline or maintenance mode is enabled, but NOT on admin, guide, or home pages
const showGameOfflineMessage = computed(() => {
  if (route.path === '/admin' || route.path.startsWith('/guide') || route.path === '/') return false;
  return isSupabaseData.value && shouldShowOfflineMessage.value;
});
</script>

<template>
  <div id="app-wrapper" class="min-h-screen flex flex-col forged-metal">
    <CardEffectsFilters />
    <!-- Atmosphère de la page (assets/css/atmosphere.css) -->
    <div class="app-atmosphere" aria-hidden="true">
      <span class="app-atmosphere__walls"></span>
    </div>

    <!-- Le faîte : la barre sur la corniche, et sous le pouce sur téléphone -->
    <AppNav />
    <AppTabbar />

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
              <span class="app-footer__brand-name">{{ t("app.brand") }} <em>{{ t("app.tagline") }}</em></span>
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
            <NuxtLink to="/guide" class="app-footer__link">{{ t("nav.guide") }}</NuxtLink>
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

@media (max-width: 1023px) {
  .forged-metal {
    --app-header-height: 58px;
    --app-cornice-height: 27px;
  }

  .main-content {
    padding-top: 32px;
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
