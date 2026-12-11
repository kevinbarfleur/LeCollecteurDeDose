<script setup lang="ts">
import HomeComptoirShowcase from "~/components/home/HomeComptoirShowcase.vue";
import poeUniques from "~/data/poe_uniques.json";
import { seasonCards } from "~/utils/staticCardCatalog";

const { t } = useI18n();

// The body says that the home page is shown (its wide hero must not scroll the page sideways). An
// attribute, not `#app-wrapper:has(.comptoir)`: that selector stays with the site's styles once the
// home page has been seen, and the browser then searched the whole page for `.comptoir` at each
// change of any page, a cost measured on the Coffre while it scrolls (December 11, 2026).
useHead({ title: t("meta.home.title"), bodyAttrs: { "data-comptoir": "" } });

const { cardSets, setsLiveAltar } = useRuntimeConfig().public;
const seasonPresentation = cardSets ? useFetch('/api/sets/settings') : null;
const seasonStats = cardSets ? useFetch('/api/sets/stats') : null;
const showChronicle = cardSets
  ? computed(() => seasonPresentation?.data.value?.activityVisible !== false)
  : useAppSettings().activityLogsEnabled;
const seasonChronicle = cardSets && setsLiveAltar ? useFetch("/api/sets/chronicle", { server: false }) : null;
const chatEvents = cardSets && setsLiveAltar ? useFetch("/api/sets/chat-events", { server: false }) : null;
// Both are read in the browser only: shown once the page is hydrated, so that the browser starts
// from the same empty lists as the server (else, a hydration mismatch).
const hydrated = ref(false);
onMounted(() => { hydrated.value = true; });
const chronicleLogs = computed(() => hydrated.value ? seasonChronicle?.data.value ?? [] : []);
const chatEntries = computed(() => hydrated.value ? chatEvents?.data.value ?? [] : []);

// Le Registre en chiffres, pour donner envie d'y entrer
const TIERS = ["T0", "T1", "T2", "T3"] as const;
const registry = computed(() => {
  const list = cardSets ? seasonCards : poeUniques;
  const byTier = TIERS.map((tier) => ({
    key: tier.toLowerCase(),
    tier,
    total: seasonStats?.data.value?.[tier] ?? list.filter((card) => card.tier === tier).length,
    owned: 0,
  }));
  return { total: byTier.reduce((total, rank) => total + rank.total, 0), byTier, rarest: byTier[0].total };
});

const steps = computed(() => [
  {
    numeral: "I",
    title: t("home.path.watch.title"),
    text: t("home.path.watch.text"),
    link: { href: "https://www.twitch.tv/les_doseurs", label: t("home.path.watch.link") },
  },
  {
    numeral: "II",
    title: t("home.path.open.title"),
    text: t(cardSets ? "home.path.open.seasonText" : "home.path.open.text"),
    link: { to: "/collection", label: t("home.path.open.link") },
  },
  {
    numeral: "III",
    title: t(cardSets ? "altar.title" : "home.path.corrupt.title"),
    text: t(cardSets ? "altar.closed.seasonDescription" : "home.path.corrupt.text"),
    link: { to: "/altar", label: t("home.path.corrupt.link") },
  },
]);
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide threshold comptoir">
      <section class="threshold-hero" aria-labelledby="titre-comptoir">
        <div class="threshold-hero__text is-visible">
          <p class="threshold-kicker">{{ cardSets ? t("home.season.kicker") : t("home.kicker") }}</p>
          <h1 id="titre-comptoir" class="hero-title">
            <span class="hero-title__main">{{ cardSets ? t("home.season.title") : t("home.hero.title") }}</span>
            <span class="hero-title__accent">{{ cardSets ? t("home.season.accent") : t("home.hero.accent") }}</span>
          </h1>
          <RunicOrnament variant="fleuron" seed="comptoir-hero" class="comptoir-hero__fleuron" />
          <p class="hero-description">{{ cardSets ? t("home.season.description") : t("home.hero.description") }}</p>
          <div class="threshold-hero__cta">
            <RunicButton to="/collection" variant="primary">{{ t("home.season.cta.collection") }}</RunicButton>
            <RunicButton to="/guide" variant="secondary" rune-left="✧" rune-right="✧">{{ t("home.season.cta.guide") }}</RunicButton>
          </div>
          <a class="path-step__link comptoir-hero__down" href="#comment-jouer">{{ t("home.howToPlay.link") }} <span aria-hidden="true">↓</span></a>
        </div>

        <HomeComptoirShowcase v-if="cardSets" />
        <div v-else class="threshold-hero__stage">
          <div class="threshold-hero__halo" aria-hidden="true"></div>
          <HomeHeroCarousel />
        </div>
      </section>

      <section id="comment-jouer" class="comptoir-section" aria-labelledby="titre-parcours">
        <RunicBox padding="lg" seed="comptoir-parcours">
          <div class="comptoir-section__head">
            <h2 id="titre-parcours">{{ t("home.howToPlay.title") }}</h2>
            <span class="comptoir-section__rule" aria-hidden="true">
              <RunicOrnament variant="fleuron" seed="comptoir-parcours-titre" />
            </span>
          </div>
          <ol v-if="cardSets" class="path-steps comptoir-route">
            <li class="path-step">
              <!-- wording-ignore: a Roman numeral, the step's number -->
              <span class="path-step__numeral" aria-hidden="true">I</span>
              <div class="path-step__body">
                <h3 class="path-step__title">{{ t("home.season.steps.join.title") }}</h3>
                <i18n-t scope="global" keypath="home.season.steps.join.text" tag="p" class="path-step__text">
                  <template #command><code>{{ t("home.season.steps.join.command") }}</code></template>
                </i18n-t>
                <RunicButton size="sm" variant="ghost" href="https://www.twitch.tv/les_doseurs" external icon="twitch">{{ t("home.season.steps.join.link") }}</RunicButton>
              </div>
            </li>
            <li class="path-step">
              <!-- wording-ignore: a Roman numeral, the step's number -->
              <span class="path-step__numeral" aria-hidden="true">II</span>
              <div class="path-step__body">
                <h3 class="path-step__title">{{ t("home.season.steps.vault.title") }}</h3>
                <p class="path-step__text">{{ t("home.season.steps.vault.text") }}</p>
                <RunicButton size="sm" variant="ghost" to="/collection">{{ t("home.season.steps.vault.link") }}</RunicButton>
              </div>
            </li>
            <li class="path-step">
              <!-- wording-ignore: a Roman numeral, the step's number -->
              <span class="path-step__numeral" aria-hidden="true">III</span>
              <div class="path-step__body">
                <h3 class="path-step__title">{{ t("home.season.steps.corrupt.title") }}</h3>
                <p class="path-step__text">{{ t("home.season.steps.corrupt.text") }}</p>
                <RunicButton size="sm" variant="ghost" to="/altar">{{ t("home.season.steps.corrupt.link") }}</RunicButton>
              </div>
            </li>
          </ol>
          <ol v-else class="path-steps comptoir-route">
            <li v-for="step in steps" :key="step.numeral" class="path-step">
              <span class="path-step__numeral" aria-hidden="true">{{ step.numeral }}</span>
              <div class="path-step__body">
                <h3 class="path-step__title">{{ step.title }}</h3>
                <p class="path-step__text">{{ step.text }}</p>
                <RunicButton size="sm" variant="ghost" :href="step.link.href" :to="step.link.to">
                  {{ step.link.label }}
                </RunicButton>
              </div>
            </li>
          </ol>
        </RunicBox>
      </section>

      <section v-if="showChronicle" id="activite" class="comptoir-section" aria-labelledby="titre-activite">
        <RunicBox padding="lg" seed="comptoir-activite">
          <div class="comptoir-section__head">
            <h2 id="titre-activite">{{ t("home.activity.title") }}</h2>
            <span class="comptoir-section__rule" aria-hidden="true">
              <RunicOrnament variant="fleuron" seed="comptoir-activite-titre" />
            </span>
          </div>
          <div class="comptoir-feeds" :class="{ 'comptoir-feeds--single': !cardSets }">
            <section aria-labelledby="chronique-comptoir">
              <h3 id="chronique-comptoir" class="vault-kicker threshold-path__kicker">{{ t("home.chronicle.title") }}</h3>
              <HomeSacrificeChronicle
                v-if="cardSets"
                :logs="chronicleLogs"
                :empty-text="t('home.chronicle.seasonEmpty')"
              />
              <ClientOnly v-else>
                <HomeSacrificeChronicle :limit="6" />
              </ClientOnly>
            </section>
            <section v-if="cardSets" aria-labelledby="chat-comptoir">
              <h3 id="chat-comptoir" class="vault-kicker threshold-path__kicker">{{ t("home.chatEvents.title") }}</h3>
              <p v-if="!chatEntries.length" class="path-step__text">{{ t("home.chatEvents.empty") }}</p>
              <ul v-else class="comptoir-events">
                <li v-for="entry in chatEntries" :key="entry.id">{{ entry.summary }}</li>
              </ul>
            </section>
          </div>
        </RunicBox>
      </section>

      <RunicBox padding="lg" seed="comptoir-registre" class="threshold-registry comptoir-section">
        <RegistrySeal :segments="registry.byTier" :show-owned="false" :caption="t('home.registry.caption')" :size="184" />
        <div class="threshold-registry__text">
          <h2 class="threshold-registry__title">{{ t("home.registry.title", { count: registry.total }) }}</h2>
          <p class="threshold-registry__subtitle">{{ t("home.registry.subtitle", { count: registry.rarest }) }}</p>
          <ul class="threshold-registry__tiers">
            <li v-for="rank in registry.byTier" :key="rank.tier" class="threshold-registry__tier" :class="'threshold-registry__tier--' + rank.key">
              <span class="threshold-registry__gem" aria-hidden="true" />{{ rank.tier }}<strong>{{ rank.total }}</strong>
            </li>
          </ul>
        </div>
        <RunicButton to="/collection" variant="secondary" rune-left="✧" rune-right="✧">{{ t("home.registry.cta") }}</RunicButton>
      </RunicBox>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.threshold {
  display: grid;
  gap: 2rem;
}

/* ---------- Héros ---------- */
.threshold-hero {
  display: grid;
  align-items: center;
  gap: 2rem;
  padding: 1rem 0 0.5rem;
}

@media (min-width: 1024px) {
  .threshold-hero {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    gap: 3rem;
    min-height: min(500px, calc(100vh - 220px));
    padding: 1.5rem 0 1rem;
  }
}

.threshold-hero__text {
  opacity: 0;
  transform: translateY(16px);
  transition: opacity 0.6s ease 0.15s, transform 0.6s ease 0.15s;
}

.threshold-hero__text.is-visible {
  opacity: 1;
  transform: none;
}

.threshold-kicker {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0 0 1.25rem;
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--bronze-light);
}

.threshold-kicker::before {
  content: "";
  width: 28px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(201, 122, 58, 0.8));
}

.threshold-hero__brand {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  margin-bottom: 1rem;
}

.hero-mascot {
  position: relative;
  flex-shrink: 0;
  width: 96px;
  height: 96px;
}

@media (min-width: 1280px) {
  .hero-mascot {
    width: 116px;
    height: 116px;
  }
}

.hero-mascot__image {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 10px 30px rgba(0, 0, 0, 0.5));
  transition: transform 0.4s ease;
}

.hero-mascot:hover .hero-mascot__image {
  transform: scale(1.05) rotate(-3deg);
}

.hero-mascot__glow {
  position: absolute;
  inset: -20%;
  z-index: -1;
  background: radial-gradient(ellipse at center, rgba(175, 96, 37, 0.22) 0%, transparent 70%);
  filter: blur(20px);
  animation: glow-pulse 3s ease-in-out infinite;
}

@keyframes glow-pulse {
  0%,
  100% {
    opacity: 0.5;
    transform: scale(1);
  }
  50% {
    opacity: 0.8;
    transform: scale(1.1);
  }
}

.hero-title {
  margin: 0;
  line-height: 1;
}

.hero-title__main {
  display: block;
  font-family: "Cinzel", serif;
  font-size: clamp(2.25rem, 4.2vw, 3.5rem);
  font-weight: 700;
  color: #ece3d3;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5), 0 0 40px rgba(175, 96, 37, 0.12);
}

.hero-title__accent {
  display: block;
  margin-top: 0.15rem;
  font-family: "Crimson Text", serif;
  font-size: clamp(1.5rem, 2.4vw, 2rem);
  font-style: italic;
  color: #c97a3a;
  text-shadow: 0 2px 10px rgba(175, 96, 37, 0.3);
}

.hero-description {
  max-width: 34rem;
  margin: 0;
  font-family: "Crimson Text", serif;
  font-size: 1.25rem;
  line-height: 1.6;
  color: var(--text-dim);
}

.hero-description__highlight {
  margin: 0.75rem 0 0;
  font-family: "Crimson Text", serif;
  font-size: 1.25rem;
  font-style: italic;
  color: #c9a227;
}

.threshold-hero__cta {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 2rem;
}

.threshold-hero__stage {
  position: relative;
  min-width: 0;
  container-type: inline-size;
  overflow: clip;
  /* Laisser de la marge au débattement des cartes pendant le retournement. */
  overflow-clip-margin: 56px;
}

/* un halo de braise sous les cartes, comme un autel allumé */
.threshold-hero__halo {
  position: absolute;
  left: 10%;
  right: 10%;
  bottom: 4%;
  height: 40%;
  background: radial-gradient(ellipse at 50% 100%, rgba(255, 110, 30, 0.18), transparent 70%);
  filter: blur(12px);
  pointer-events: none;
}

/* ---------- Bande : chemin + chronique ---------- */
.threshold-band {
  display: grid;
  gap: 1.5rem;
  align-items: stretch;
}

@media (min-width: 1024px) {
  .threshold-band {
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  }

  .threshold-band--solo {
    grid-template-columns: 1fr;
  }
}

.threshold-path__kicker {
  margin-bottom: 1.25rem;
}

.path-steps {
  display: grid;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.path-step {
  position: relative;
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  gap: 1.1rem;
  padding: 0 0 1.5rem;
}

/* fil qui relie les étapes */
.path-step:not(:last-child)::before {
  content: "";
  position: absolute;
  left: 25px;
  top: 52px;
  bottom: 4px;
  width: 1px;
  background: linear-gradient(180deg, rgba(175, 110, 55, 0.55), rgba(175, 110, 55, 0.1));
}

.path-step:last-child {
  padding-bottom: 0;
}

.path-step__numeral {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background:
    radial-gradient(circle at 50% 35%, rgba(175, 96, 37, 0.2), transparent 65%),
    var(--mat-groove);
  box-shadow:
    inset 0 0 0 1px #000,
    inset 0 0 0 2px rgba(175, 110, 55, 0.7),
    inset 0 4px 10px rgba(0, 0, 0, 0.8),
    0 4px 12px rgba(0, 0, 0, 0.6);
  font-family: "Cinzel", serif;
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--bronze-glow);
  text-shadow: 0 0 12px rgba(255, 122, 40, 0.45), 0 1px 0 #000;
}

.path-step__title {
  margin: 0.35rem 0 0.25rem;
  font-family: "Cinzel", serif;
  font-size: 1.0625rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--text-strong);
}

.path-step__text {
  margin: 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.0625rem;
  line-height: 1.5;
  color: var(--text-dim);
}

.path-step__link {
  display: inline-block;
  margin-top: 0.4rem;
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--bronze-light);
  text-decoration: none;
  transition: color 0.2s ease;
}

.path-step__link:hover,
.path-step__link:focus-visible {
  color: var(--bronze-glow);
}

.threshold-chronicle__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.5rem;
}

.threshold-chat-events {
  display: grid;
  gap: 0.6rem;
  color: var(--text-body);
}

.threshold-live {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-family: "Cinzel", serif;
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #e2705a;
}

.threshold-live::before {
  content: "";
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #e2483a;
  box-shadow: 0 0 8px rgba(226, 72, 58, 0.8);
  animation: live-pulse 1.8s ease-in-out infinite;
}

@keyframes live-pulse {
  50% {
    opacity: 0.35;
  }
}

/* ---------- Registre ---------- */
.threshold-registry :deep(.runic-box__content) {
  display: grid;
  align-items: center;
  justify-items: center;
  gap: 1.5rem;
  text-align: center;
}

@media (min-width: 768px) {
  .threshold-registry :deep(.runic-box__content) {
    grid-template-columns: auto minmax(0, 1fr) auto;
    justify-items: start;
    gap: 2.5rem;
    text-align: left;
  }
}

.threshold-registry__title {
  margin: 0;
  font-family: "Cinzel", serif;
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-strong);
  text-wrap: balance;
}

.threshold-registry__subtitle {
  margin: 0.35rem 0 1rem;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.125rem;
  font-style: italic;
  color: var(--text-dim);
}

.threshold-registry__tiers {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.threshold-registry__tier {
  --tier: 154, 154, 160;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 30px;
  padding: 0 0.75rem;
  border: 1px solid rgba(var(--tier), 0.35);
  border-radius: 999px;
  background: rgba(var(--tier), 0.06);
  font-family: "Cinzel", serif;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: rgb(var(--tier));
}

.threshold-registry__tier strong {
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.9375rem;
  color: var(--text-strong);
}

.threshold-registry__tier--t0 { --tier: 216, 169, 58; }
.threshold-registry__tier--t1 { --tier: 160, 127, 208; }
.threshold-registry__tier--t2 { --tier: 111, 159, 196; }

.threshold-registry__gem {
  width: 6px;
  height: 6px;
  transform: rotate(45deg);
  background: rgb(var(--tier));
}

@media (prefers-reduced-motion: reduce) {
  .hero-mascot__glow,
  .threshold-live::before {
    animation: none;
  }
}

:global(body[data-comptoir] #app-wrapper) { overflow-x: clip; }
.comptoir .threshold-hero {
  grid-template-columns: minmax(0, .86fr) minmax(0, 1.14fr);
  gap: clamp(24px, 5vw, 82px);
  align-items: center;
  padding-block: 0 clamp(35px, 5vw, 78px);
}
.comptoir .hero-title__main { font-size: clamp(36px, 5vw, 76px); }
.comptoir .hero-title__accent { font-size: clamp(37px, 5vw, 76px); }
.comptoir .hero-title { margin-bottom: 0; }
.comptoir .hero-description { max-width: 24em; }
.comptoir-hero__fleuron { margin: 18px 0 17px; width: 185px; color: var(--bronze); }
.comptoir-hero__down { display: inline-flex; gap: .6rem; margin-top: 1.35rem; }
.comptoir-section { margin-bottom: clamp(2.2rem, 5vw, 4.7rem); scroll-margin-top: 5rem; }
.comptoir-section__head {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: clamp(.85rem, 2.5vw, 2.5rem);
  margin-bottom: clamp(1.25rem, 2.6vw, 2.1rem);
}
.comptoir-section__head h2 {
  margin: 0;
  color: var(--text-strong);
  font: 700 clamp(1.3rem, 2.3vw, 2.1rem)/1.15 Cinzel, serif;
  letter-spacing: .045em;
}
.comptoir-section__rule {
  display: flex;
  align-items: center;
  gap: .45rem;
  color: var(--bronze);
}
.comptoir-section__rule::before {
  content: "";
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, var(--mat-panel-border), color-mix(in srgb, currentColor 44%, transparent));
}
.comptoir-section__rule svg { flex: 0 1 clamp(48px, 10vw, 152px); min-width: 0; }
.comptoir-route { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 1.15rem; }
.comptoir-route .path-step { padding: .4rem 1rem .5rem 0; border-right: 1px solid var(--mat-panel-border); }
.comptoir-route .path-step:last-child { border-right: none; padding-right: 0; }
.comptoir-route .path-step::before { display: none; }
.comptoir-route .path-step__body { display: grid; justify-items: start; gap: .32rem; }
.comptoir-feeds { display: grid; grid-template-columns: minmax(0,1.1fr) minmax(0,1fr); gap: 1.7rem; }
.comptoir-feeds--single { grid-template-columns: minmax(0, 1fr); }
.comptoir-feeds > section + section { padding-left: 1.7rem; border-left: 1px solid var(--mat-panel-border); }
.comptoir-events { list-style: none; padding: 0; margin: 0; }
.comptoir-events li { padding: .62rem 0; color: var(--text-body); font-family: "Crimson Text", serif; }
.comptoir-events li + li { border-top: 1px solid var(--mat-panel-border); }
.comptoir-example { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .5rem; margin-top: .9rem; color: var(--text-muted); font-size: .79rem; }
@media (max-width: 1000px) {
  .comptoir .threshold-hero { grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: 1.6rem; }
}
@media (max-width: 880px) {
  .comptoir .threshold-hero { grid-template-columns: minmax(0, 1fr); gap: 1.3rem; }
  .comptoir-route, .comptoir-feeds { grid-template-columns: minmax(0,1fr); gap: 1.35rem; }
  .comptoir-route .path-step { border-right: none; }
  .comptoir-feeds > section + section { padding: 1rem 0 0; border-left: 0; border-top: 1px solid var(--mat-panel-border); }
}
</style>
