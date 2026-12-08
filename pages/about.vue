<script setup lang="ts">
import poeUniques from "~/data/poe_uniques.json";
import { seasonCards } from "~/utils/staticCardCatalog";

const { t } = useI18n();
const { cardSets } = useRuntimeConfig().public;

useHead({
  title: t("meta.about.title"),
});

// Les quatre rangs du Registre, tels que les décrit le livret de règles
const seasonStats = cardSets ? useFetch('/api/sets/stats') : null;
const tiers = computed(() => {
  const counts: Record<string, number> = {};
  for (const card of (cardSets ? seasonCards : poeUniques)) counts[card.tier] = (counts[card.tier] || 0) + 1;
  return ["T0", "T1", "T2", "T3"].map((tier) => ({
    tier,
    key: tier.toLowerCase(),
    name: t(`about.codex.tiers.${tier.toLowerCase()}`),
    count: seasonStats?.data.value?.[tier as "T0" | "T1" | "T2" | "T3"] ?? counts[tier] ?? 0,
  }));
});

const articles = ["boosters", "duplicates", "completion", "foils", "march"].map((key, i) => ({
  key,
  numeral: ["I", "II", "III", "IV", "V"][i],
}));

const RULES_PDF = "/documents/TCG Collector Rules.pdf";
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide about-codex">
      <!-- Le Codex s'ouvre : le Collecteur dans sa niche -->
      <section class="codex-hero">
        <div class="codex-hero__niche" aria-hidden="true">
          <RunicWear seed="codex-niche" :frame="false" :intensity="0.6" />
          <span class="codex-hero__glow"></span>
          <img src="/images/logo.png" alt="" class="codex-hero__bear" />
        </div>

        <div class="codex-hero__text">
          <p class="codex-kicker">{{ t("about.codex.kicker") }}</p>
          <h1 class="codex-hero__title">
            {{ t("about.title") }}
            <em>{{ t("about.tagline") }}</em>
          </h1>
          <RunicOrnament variant="fleuron" seed="codex-hero" class="codex-hero__fleuron" />
          <p class="codex-hero__lead">{{ t("about.codex.lead") }}</p>
          <p class="codex-hero__glory">{{ t("about.codex.glory") }}</p>
          <div class="codex-hero__cta">
            <RunicButton :href="RULES_PDF" variant="primary" icon="document">
              {{ t(cardSets ? "about.rules.originalBooklet" : "about.rules.button") }}
            </RunicButton>
            <RunicButton href="https://www.twitch.tv/les_doseurs" variant="twitch" icon="twitch">
              {{ t("about.socials.twitch") }}
            </RunicButton>
          </div>
        </div>
      </section>

      <!-- Les quatre rangs -->
      <section aria-labelledby="codex-tiers">
        <RunicBox padding="lg" seed="codex-ranks" class="codex-rank-table">
          <header class="codex-rank-table__head">
            <h2 id="codex-tiers" class="codex-rank-table__title">{{ t("about.codex.tiersTitle") }}</h2>
            <RunicOrnament variant="fleuron" class="codex-rank-table__fleuron" />
          </header>
          <ul class="codex-tiers" role="list">
            <li v-for="row in tiers" :key="row.tier" class="codex-tier" :class="`codex-tier--${row.key}`">
              <span class="codex-tier__seal" aria-hidden="true"><span class="codex-tier__gem"></span></span>
              <span class="codex-tier__identity">
                <span class="codex-tier__rank">{{ row.tier }}</span>
                <span class="codex-tier__name">{{ row.name }}</span>
              </span>
              <i18n-t keypath="about.codex.relicCount" scope="global" tag="span" class="codex-tier__count">
                <template #count><strong>{{ row.count }}</strong></template>
              </i18n-t>
            </li>
          </ul>
        </RunicBox>
      </section>

      <!-- Le rituel, article par article -->
      <section class="codex-section" :aria-labelledby="'codex-ritual'">
        <h2 id="codex-ritual" class="codex-heading">{{ t("about.codex.ritualTitle") }}</h2>
        <div class="codex-articles">
          <RunicBox
            v-for="article in articles"
            :key="article.key"
            padding="lg"
            class="codex-article"
            :class="`codex-article--${article.key}`"
          >
            <span class="codex-article__numeral" aria-hidden="true">{{ article.numeral }}</span>
            <h3 class="codex-article__title">{{ t(`about.codex.articles.${article.key}.title`) }}</h3>
            <p class="codex-article__text">{{ t(`about.codex.articles.${article.key}.${cardSets && article.key !== 'duplicates' ? 'seasonText' : 'text'}`) }}</p>

            <!-- un booster : cinq reliques, dont une des rangs supérieurs garantie -->
            <div v-if="article.key === 'boosters'" class="codex-booster" aria-hidden="true">
              <span v-for="n in 5" :key="n" class="codex-booster__card" :class="{ 'codex-booster__card--guaranteed': n === 3 }">
                <span>{{ n === 3 ? "T2+" : "?" }}</span><!-- wording-ignore: tier code -->
              </span>
            </div>
          </RunicBox>
        </div>
      </section>

      <!-- La parole de l'empereur -->
      <figure class="codex-quote">
        <LabyrinthKeystone class="codex-quote__emblem" />
        <blockquote class="codex-quote__text">« {{ t("about.codex.quote") }} »</blockquote>
        <figcaption class="codex-quote__author">{{ t("about.codex.quoteAuthor") }}</figcaption>
        <p class="codex-quote__farewell">{{ t("about.codex.farewell") }}</p>
      </figure>

      <!-- Rejoins la cave -->
      <section class="codex-section" :aria-labelledby="'codex-cave'">
        <h2 id="codex-cave" class="codex-heading">{{ t("about.socials.title") }}</h2>
        <p class="codex-section__lead">{{ t("about.socials.subtitle") }}</p>
        <div class="codex-cave">
          <a href="https://www.twitch.tv/les_doseurs" target="_blank" rel="noopener noreferrer" class="codex-cave__link codex-cave__link--twitch">
            <span class="codex-cave__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.3 3 3 6.4v13.3h4.6V22h2.6l2.4-2.3h3.7L21 15V3H4.3Zm15 11.2-2.9 2.9h-4.6l-2.4 2.3v-2.3H5.6V4.7h13.7v9.5ZM16.3 8v4.8h-1.7V8h1.7Zm-4.6 0v4.8H10V8h1.7Z" /></svg>
            </span>
            <span class="codex-cave__body">
              <span class="codex-cave__name">{{ t("about.socials.twitch") }}</span>
              <span class="codex-cave__desc">{{ t("about.codex.cave.twitch") }}</span>
            </span>
            <span class="codex-cave__arrow" aria-hidden="true">↗</span>
          </a>
          <a href="https://www.youtube.com/@LesDoseurs" target="_blank" rel="noopener noreferrer" class="codex-cave__link codex-cave__link--youtube">
            <span class="codex-cave__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8ZM10 15V9l5.2 3L10 15Z" /></svg>
            </span>
            <span class="codex-cave__body">
              <span class="codex-cave__name">{{ t("about.socials.youtube") }}</span>
              <span class="codex-cave__desc">{{ t("about.codex.cave.youtube") }}</span>
            </span>
            <span class="codex-cave__arrow" aria-hidden="true">↗</span>
          </a>
          <a href="https://www.youtube.com/@LesDoseursPOE" target="_blank" rel="noopener noreferrer" class="codex-cave__link codex-cave__link--youtube">
            <span class="codex-cave__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8ZM10 15V9l5.2 3L10 15Z" /></svg>
            </span>
            <span class="codex-cave__body">
              <span class="codex-cave__name">{{ t("about.socials.youtubePoe") }}</span>
              <span class="codex-cave__desc">{{ t("about.codex.cave.youtubePoe") }}</span>
            </span>
            <span class="codex-cave__arrow" aria-hidden="true">↗</span>
          </a>
        </div>
      </section>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.about-codex {
  display: grid;
  gap: 3.5rem;
  max-width: 1240px;
}

/* ---------- Héros ---------- */
.codex-hero {
  display: grid;
  align-items: center;
  justify-items: center;
  gap: 2.5rem;
  padding-top: 0.5rem;
}

@media (min-width: 900px) {
  .codex-hero {
    grid-template-columns: auto minmax(0, 1fr);
    justify-items: start;
    gap: 3.5rem;
  }
}

/* la niche : un arc taillé dans la pierre où veille le Collecteur */
.codex-hero__niche {
  position: relative;
  isolation: isolate;
  display: grid;
  place-items: center;
  width: min(260px, 100%);
  height: 330px;
  overflow: hidden;
  border-radius: 130px 130px 6px 6px / 110px 110px 6px 6px;
  background:
    radial-gradient(ellipse 70% 55% at 50% 45%, rgba(175, 96, 37, 0.2), transparent 70%),
    linear-gradient(180deg, #17140f, #0a0908);
  box-shadow:
    inset 0 0 0 1px #000,
    inset 0 0 0 7px #0f0d0b,
    inset 0 0 0 8px rgba(175, 110, 55, 0.55),
    inset 0 18px 40px rgba(0, 0, 0, 0.8),
    0 20px 40px rgba(0, 0, 0, 0.7);
}

.codex-hero__glow {
  position: absolute;
  bottom: 12%;
  width: 70%;
  height: 22%;
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(255, 110, 30, 0.35), transparent 70%);
  filter: blur(10px);
}

.codex-hero__bear {
  position: relative;
  width: 72%;
  filter: drop-shadow(0 14px 24px rgba(0, 0, 0, 0.8));
  transition: transform 0.5s ease;
}

.codex-hero__niche:hover .codex-hero__bear {
  transform: translateY(-4px) rotate(-3deg);
}

.codex-hero__text {
  max-width: 40rem;
  text-align: center;
}

@media (min-width: 900px) {
  .codex-hero__text {
    text-align: left;
  }
}

.codex-kicker {
  margin: 0 0 0.75rem;
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--bronze-light);
}

.codex-hero__title {
  margin: 0;
  font-family: "Cinzel", serif;
  font-size: clamp(2.25rem, 4vw, 3.25rem);
  font-weight: 700;
  line-height: 1.05;
  color: #ece3d3;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
}

.codex-hero__title em {
  display: block;
  margin-top: 0.2rem;
  font-family: "Crimson Text", serif;
  font-size: 0.6em;
  font-weight: 400;
  color: #c97a3a;
}

.codex-hero__fleuron {
  --orn-width: 220px;
  margin: 1rem 0 1.1rem;
  opacity: var(--orn-opacity);
}

@media (max-width: 899px) {
  .codex-hero__fleuron {
    margin-left: auto;
    margin-right: auto;
  }
}

.codex-hero__lead {
  margin: 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.25rem;
  line-height: 1.6;
  color: var(--text-body);
}

.codex-hero__glory {
  margin: 0.75rem 0 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.1875rem;
  font-style: italic;
  color: #c9a227;
}

.codex-hero__cta {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 1rem;
  margin-top: 1.75rem;
}

@media (min-width: 900px) {
  .codex-hero__cta {
    justify-content: flex-start;
  }
}

/* ---------- Sections ---------- */
.codex-section {
  display: grid;
  gap: 1.25rem;
}

.codex-heading {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin: 0;
  font-family: "Cinzel", serif;
  font-size: 1.375rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #e2d4ba;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.8);
}

.codex-heading::before,
.codex-heading::after {
  content: "";
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(175, 110, 55, 0.55));
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.9);
}

.codex-heading::after {
  background: linear-gradient(270deg, transparent, rgba(175, 110, 55, 0.55));
}

.codex-section__lead {
  margin: -0.5rem 0 0;
  text-align: center;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.125rem;
  font-style: italic;
  color: var(--text-dim);
}

/* ---------- Rangs ---------- */
.codex-rank-table {
  background:
    radial-gradient(ellipse 68% 45% at 50% 0%, rgba(156, 101, 58, 0.14), transparent),
    var(--mat-panel-face);
}

.codex-rank-table__head {
  display: grid;
  justify-items: center;
  gap: 0.55rem;
  margin-bottom: 0.75rem;
}

.codex-rank-table__title {
  margin: 0;
  font: 700 clamp(1.16rem, 2.4vw, 1.5rem) / 1.3 "Cinzel", serif;
  letter-spacing: 0.1em;
  text-align: center;
  color: #e2d4ba;
}

.codex-rank-table__fleuron {
  --orn-width: 152px;
  opacity: 0.8;
}

.codex-tiers {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0;
  padding: 0;
  list-style: none;
}

.codex-tier {
  --tier: 178, 174, 178;
  position: relative;
  display: grid;
  grid-template-rows: auto 1fr auto;
  justify-items: center;
  align-content: start;
  gap: 0.55rem;
  padding: 0.9rem clamp(0.5rem, 2vw, 1.65rem);
  min-width: 0;
  text-align: center;
}

.codex-tier--t0 { --tier: 222, 176, 72; }
.codex-tier--t1 { --tier: 182, 151, 230; }
.codex-tier--t2 { --tier: 128, 177, 213; }

.codex-tier::before {
  content: "";
  position: absolute;
  background: linear-gradient(90deg, transparent, rgba(164, 110, 61, 0.45) 20% 80%, transparent);
  height: 1px;
  inset: 0 0 auto;
}

.codex-tier:nth-child(-n+2)::before {
  display: none;
}

.codex-tier__seal {
  position: relative;
  display: grid;
  place-items: center;
  width: 3.5rem;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(var(--tier), 0.13), #080706 68%);
  box-shadow: inset 0 0 0 1px rgba(var(--tier), 0.3), inset 0 0 0 3px #090807, 0 2px 4px #050403;
}

.codex-tier__seal::before {
  content: "";
  position: absolute;
  inset: 3px;
  border-radius: inherit;
  background: repeating-conic-gradient(from -1deg, rgba(var(--tier), 0.5) 0 2deg, transparent 2deg 30deg);
  mask-image: radial-gradient(circle, transparent 56%, #000 58% 68%, transparent 70%);
}

.codex-tier__gem {
  width: 1.4rem;
  aspect-ratio: 1;
  clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
  background:
    linear-gradient(45deg, transparent 50%, rgba(4, 3, 3, 0.32) 50%),
    linear-gradient(-45deg, rgba(var(--tier), 0.25) 50%, transparent 50%),
    linear-gradient(125deg, rgb(var(--tier)), rgba(var(--tier), 0.4));
}

.codex-tier__identity {
  display: grid;
  gap: 0.2rem;
}

.codex-tier__rank {
  font: 700 0.72rem / 1 "Cinzel", serif;
  letter-spacing: 0.18em;
  color: rgb(var(--tier));
}

.codex-tier__name {
  font: 700 clamp(0.875rem, 1.65vw, 1.06rem) / 1.26 "Cinzel", serif;
  color: var(--text-strong);
  text-wrap: balance;
}

.codex-tier__count {
  font: italic 1rem / 1.1 "Crimson Text", serif;
  color: var(--text-dim);
}

.codex-tier__count strong {
  display: inline;
  margin-inline-end: 0.15rem;
  font: 600 1.32em / 1 "Crimson Text", serif;
  font-variant-numeric: tabular-nums;
  color: rgb(var(--tier));
}

@media (min-width: 860px) {
  .codex-tiers {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .codex-tier:nth-child(n+2)::before {
    display: block;
    width: 1px;
    height: auto;
    inset: 9% auto 9% 0;
    background: linear-gradient(180deg, transparent, rgba(164, 110, 61, 0.45) 23% 77%, transparent);
  }
}

@media (max-width: 400px) {
  .codex-tiers {
    grid-template-columns: minmax(0, 1fr);
  }

  .codex-tier:nth-child(n+2)::before {
    display: block;
  }

  .codex-tier {
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: auto auto;
    align-items: center;
    justify-items: start;
    gap: 0.2rem 0.7rem;
    text-align: start;
  }

  .codex-tier__seal {
    grid-row: span 2;
    width: 2.7rem;
  }

  .codex-tier__gem {
    width: 1rem;
  }
}

/* ---------- Articles ---------- */
.codex-articles {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
}

@media (min-width: 900px) {
  .codex-articles {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .codex-article--boosters { grid-column: span 4; }
  .codex-article--duplicates { grid-column: span 2; }
  .codex-article--completion { grid-column: span 2; }
  .codex-article--foils { grid-column: span 2; }
  .codex-article--march { grid-column: span 2; }
}

.codex-article :deep(.runic-box__content) {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  height: 100%;
}

.codex-article__numeral {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background:
    radial-gradient(circle at 50% 35%, rgba(175, 96, 37, 0.2), transparent 65%),
    var(--mat-groove);
  box-shadow:
    inset 0 0 0 1px #000,
    inset 0 0 0 2px rgba(175, 110, 55, 0.7),
    inset 0 4px 10px rgba(0, 0, 0, 0.8);
  font-family: "Cinzel", serif;
  font-size: 0.9375rem;
  font-weight: 700;
  color: var(--bronze-glow);
  text-shadow: 0 0 12px rgba(255, 122, 40, 0.45), 0 1px 0 #000;
}

.codex-article__title {
  margin: 0.2rem 0 0;
  font-family: "Cinzel", serif;
  font-size: 1.125rem;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--text-strong);
}

.codex-article__text {
  margin: 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--text-dim);
}

/* un booster déplié : cinq dos de cartes, l'une des rangs supérieurs */
.codex-booster {
  display: flex;
  justify-content: center;
  gap: 0.6rem;
  margin-top: auto;
  padding-top: 1rem;
}

.codex-booster__card {
  display: grid;
  place-items: center;
  width: min(54px, 16%);
  aspect-ratio: 54 / 76;
  border-radius: 4px;
  background:
    radial-gradient(circle at 50% 40%, rgba(175, 96, 37, 0.15), transparent 70%),
    linear-gradient(180deg, #1a1714, #0c0b0a);
  box-shadow:
    inset 0 0 0 1px #000,
    inset 0 0 0 4px #13110e,
    inset 0 0 0 5px rgba(160, 160, 166, 0.3),
    0 8px 14px rgba(0, 0, 0, 0.6);
  font-family: "Cinzel", serif;
  font-size: 0.875rem;
  font-weight: 700;
  color: rgba(200, 190, 175, 0.4);
}

.codex-booster__card:nth-child(1) { transform: rotate(-8deg) translateY(6px); }
.codex-booster__card:nth-child(2) { transform: rotate(-4deg) translateY(2px); }
.codex-booster__card:nth-child(4) { transform: rotate(4deg) translateY(2px); }
.codex-booster__card:nth-child(5) { transform: rotate(8deg) translateY(6px); }

.codex-booster__card--guaranteed {
  transform: translateY(-6px);
  box-shadow:
    inset 0 0 0 1px #000,
    inset 0 0 0 4px #13110e,
    inset 0 0 0 5px rgba(226, 178, 92, 0.75),
    0 0 22px rgba(226, 178, 92, 0.35),
    0 8px 14px rgba(0, 0, 0, 0.6);
  font-size: 0.75rem;
  color: #e8c874;
}

/* ---------- Citation ---------- */
.codex-quote {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: 0 auto;
  max-width: 46rem;
  text-align: center;
}

.codex-quote__emblem {
  width: 150px;
  height: auto;
  margin-bottom: 1.25rem;
  filter: drop-shadow(0 10px 20px rgba(0, 0, 0, 0.7));
}

.codex-quote__text {
  margin: 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: clamp(1.375rem, 2.4vw, 1.75rem);
  font-style: italic;
  line-height: 1.45;
  color: var(--text-strong);
  text-wrap: balance;
}

.codex-quote__author {
  margin-top: 0.75rem;
  font-family: "Cinzel", serif;
  font-size: 0.8125rem;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--bronze-light);
}

.codex-quote__farewell {
  margin: 1.5rem 0 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--text-dim);
  white-space: pre-line;
}

/* ---------- La cave ---------- */
.codex-cave {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
  gap: 1rem;
}

.codex-cave__link {
  --brand: 145, 70, 255;
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.25rem;
  border: 1px solid var(--mat-panel-border);
  border-radius: var(--mat-radius);
  background: var(--mat-panel-face);
  box-shadow: inset 0 1px 0 var(--mat-panel-edge), 0 10px 22px -14px rgba(0, 0, 0, 0.9);
  text-decoration: none;
  transition: border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}

.codex-cave__link--youtube {
  --brand: 230, 50, 40;
}

.codex-cave__link:hover,
.codex-cave__link:focus-visible {
  border-color: rgba(var(--brand), 0.6);
  transform: translateY(-2px);
  box-shadow: inset 0 1px 0 var(--mat-panel-edge), 0 0 22px rgba(var(--brand), 0.18), 0 14px 26px -14px rgba(0, 0, 0, 0.9);
  outline: none;
}

.codex-cave__icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, rgba(var(--brand), 0.25), #0b0a09 72%);
  box-shadow: 0 0 0 1px #050404, 0 0 0 2px rgba(var(--brand), 0.45);
  color: rgb(var(--brand));
}

.codex-cave__icon svg {
  width: 22px;
  height: 22px;
}

.codex-cave__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.codex-cave__name {
  font-family: "Cinzel", serif;
  font-size: 0.9375rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--text-strong);
}

.codex-cave__desc {
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.9375rem;
  font-style: italic;
  color: var(--text-dim);
}

.codex-cave__arrow {
  color: var(--bronze-light);
}
</style>
