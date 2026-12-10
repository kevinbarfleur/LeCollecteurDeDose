<script setup lang="ts">
import poeUniques from "~/data/poe_uniques.json";
import { seasonCards } from "~/utils/staticCardCatalog";
import type { LadderPlayer, SortColumn } from "~/composables/useLadder";

definePageMeta({
  middleware: ["auth"],
});

const { t } = useI18n();
const { cardSets, setsLiveAltar } = useRuntimeConfig().public;
const seasonPending = cardSets && !setsLiveAltar;
useHead({ title: t("meta.ladder.title") });

const { user: authUser } = useUserSession();

const { players, globalStats, isLoading, error, fetchLadder, setSort, setFilters, sortBy } = useLadder();

onMounted(() => {
  fetchLadder();
});

const isCurrentUser = (player: LadderPlayer) => {
  if (cardSets) return authUser.value?.id === player.userId;
  if (!authUser.value?.displayName) return false;
  return player.displayName?.toLowerCase() === authUser.value.displayName.toLowerCase();
};

// Reliques par rang dans le Registre (pour les cadrans et les barres)
const seasonStats = cardSets ? useFetch('/api/sets/stats') : null;
const tierTotals = computed<Record<string, number>>(() => {
  if (seasonStats?.data.value) return seasonStats.data.value;
  const totals: Record<string, number> = { T0: 0, T1: 0, T2: 0, T3: 0 };
  for (const card of (cardSets ? seasonCards : poeUniques)) totals[card.tier] = (totals[card.tier] || 0) + 1;
  return totals;
});
const registryTotal = computed(() => globalStats.value?.totalUniqueCards || Object.values(tierTotals.value).reduce((a, b) => a + b, 0));

// Tri : un onglet par manière de briller
const sortTabs = computed(() => [
  { value: "completion", label: t("ladder.sort.completion") },
  { value: "t0Count", label: t("ladder.sort.t0"), color: "t0" },
  { value: "foilCount", label: t("ladder.sort.foils"), color: "foil" },
  { value: "totalCards", label: t("ladder.sort.total") },
]);
const activeSort = computed({
  get: () => sortBy.value as string,
  set: (value: string) => setSort(value as SortColumn, "desc"),
});

const search = ref("");
watch(search, (value) => setFilters({ search: value }));

// Le podium ne bouge pas quand on cherche quelqu'un : il suit seulement le tri
const podium = computed(() => (search.value ? [] : players.value.slice(0, 3)));
const orderedPodium = computed(() => {
  const top = podium.value;
  if (top.length < 3) return top.map((player, i) => ({ player, place: (i + 1) as 1 | 2 | 3 }));
  return [
    { player: top[1], place: 2 as const },
    { player: top[0], place: 1 as const },
    { player: top[2], place: 3 as const },
  ];
});
const listPlayers = computed(() => (search.value ? players.value : players.value.slice(3)));

// Ta place dans le Panthéon
const me = computed(() => players.value.find((player) => isCurrentUser(player)) || null);

const statsCells = computed(() => [
  { label: t("ladder.stats.players"), value: globalStats.value?.totalPlayers ?? players.value.length },
  { label: t(cardSets ? "ladder.stats.held" : "ladder.stats.distributed"), value: globalStats.value?.totalCardsDistributed ?? 0 },
  { label: t("ladder.stats.catalogue"), value: registryTotal.value },
]);

const formatNumber = (n: number) => new Intl.NumberFormat("fr-FR").format(n);

const tierShares = (player: LadderPlayer) => {
  const total = registryTotal.value || 1;
  return [
    { key: "t0", value: player.t0Count },
    { key: "t1", value: player.t1Count },
    { key: "t2", value: player.t2Count },
    { key: "t3", value: player.t3Count },
  ].map((s) => ({ ...s, width: `${(s.value / total) * 100}%` }));
};

const failedAvatars = ref(new Set<string>());
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide ladder">
      <RunicHeader :title="t('ladder.title')" :subtitle="t('ladder.subtitle')" />

      <!-- Les chiffres du Panthéon, et ta place si tu y es -->
      <div v-if="!seasonPending" class="ladder-summary" :class="{ 'ladder-summary--with-me': me }">
        <dl class="vault-ledger ladder-summary__ledger">
          <div v-for="cell in statsCells" :key="cell.label" class="vault-ledger__cell">
            <dt>{{ cell.label }}</dt>
            <dd>{{ formatNumber(cell.value) }}</dd>
          </div>
        </dl>

        <div v-if="me" class="ladder-me">
          <span class="ladder-me__label">{{ t("ladder.myPlace") }}</span>
          <span class="ladder-me__rank">{{ me.rank }}<sup>{{ t(me.rank === 1 ? "ladder.ordinal.first" : "ladder.ordinal.other") }}</sup></span>
          <span class="ladder-me__detail">
            {{ t("ladder.outOf", { count: formatNumber(globalStats?.totalPlayers ?? players.length) }) }}
            · {{ me.completionPercent }} %
          </span>
        </div>
      </div>

      <!-- Chargement : des stèles encore dans la brume -->
      <div v-if="isLoading" class="ladder-podium ladder-podium--loading" aria-busy="true">
        <div v-for="n in 3" :key="n" class="ladder-ghost" :class="`ladder-ghost--${n}`"></div>
        <p class="ladder-state__text">{{ t("ladder.loading") }}</p>
      </div>

      <!-- Erreur -->
      <RunicBox v-else-if="error" padding="lg" class="ladder-state">
        <OutcomeSigil outcome="destroyed" :size="52" />
        <h2 class="ladder-state__title">{{ t("ladder.errorTitle") }}</h2>
        <p class="ladder-state__text">{{ t("ladder.errorText") }}</p>
        <RunicButton variant="secondary" size="sm" @click="fetchLadder">{{ t("ladder.retry") }}</RunicButton>
      </RunicBox>

      <!-- En attente : personne n'a encore gravé son nom -->
      <RunicBox v-else-if="players.length === 0 && !search" padding="lg" class="ladder-state ladder-state--waiting">
        <div class="ladder-waiting__steles" aria-hidden="true">
          <span v-for="n in 3" :key="n" class="ladder-waiting__stele" :class="`ladder-waiting__stele--${n}`">
            <span>{{ ["II", "I", "III"][n - 1] }}</span>
          </span>
        </div>
        <h2 class="ladder-state__title">{{ t(seasonPending ? "ladder.seasonTitle" : "ladder.waitingTitle") }}</h2>
        <p class="ladder-state__text">{{ t(seasonPending ? "ladder.seasonText" : "ladder.waitingText") }}</p>
        <div class="ladder-state__actions">
          <RunicButton href="https://www.twitch.tv/les_doseurs" variant="twitch" icon="twitch" size="sm">
            {{ t("ladder.waitingCta") }}
          </RunicButton>
          <RunicButton to="/collection" variant="secondary" size="sm">{{ t("home.cta.collection") }}</RunicButton>
        </div>
      </RunicBox>

      <template v-else>
        <!-- Podium : trois stèles, la plus haute au centre -->
        <section v-if="orderedPodium.length" class="ladder-podium" :aria-label="t('ladder.podium')">
          <LadderStele
            v-for="entry in orderedPodium"
            :key="entry.player.userId"
            :player="entry.player"
            :place="entry.place"
            :tier-totals="tierTotals"
            :current="isCurrentUser(entry.player)"
          />
        </section>

        <!-- Registre des noms -->
        <section class="ladder-roll" :aria-label="t('ladder.roll')">
          <div class="ladder-roll__head">
            <RunicTabs v-model="activeSort" :tabs="sortTabs" :label="t('ladder.sort.label')" />
            <!-- How the order is made, for whoever wonders why an equal is before them (utils/ladderOrder.ts) -->
            <details class="ladder-rules">
              <summary class="ladder-rules__toggle">
                <span class="ladder-rules__mark" aria-hidden="true">?</span>{{ t("ladder.rules.toggle") }}
              </summary>
              <div class="ladder-rules__panel">
                <p>{{ t("ladder.rules.measure") }}</p>
                <p>{{ t("ladder.rules.ties") }}</p>
                <p>{{ t("ladder.rules.equal") }}</p>
              </div>
            </details>
            <div class="ladder-roll__search">
              <RunicInput v-model="search" :placeholder="t('ladder.search.placeholder')" icon="search" size="sm" clearable />
            </div>
          </div>

          <RunicBox padding="md" attached class="ladder-roll__box">
            <div class="ladder-roll__columns" aria-hidden="true">
              <span>{{ t("ladder.columns.rank") }}</span>
              <span>{{ t("ladder.columns.player") }}</span>
              <span>{{ t("ladder.columns.relics") }}</span>
              <span class="ladder-roll__col-num">{{ t("ladder.columns.completion") }}</span>
              <span class="ladder-roll__col-num">{{ t("ladder.columns.foils") }}</span>
            </div>

            <ol v-if="listPlayers.length" class="ladder-roll__list">
              <li
                v-for="player in listPlayers"
                :key="player.userId"
                class="ladder-row"
                :class="{ 'ladder-row--me': isCurrentUser(player) }"
              >
                <span class="ladder-row__rank"><span>{{ player.rank }}</span></span>
                <span class="ladder-row__player">
                  <span class="ladder-row__avatar">
                    <img
                      v-if="player.avatarUrl && !failedAvatars.has(player.userId)"
                      :src="player.avatarUrl"
                      alt=""
                      @error="failedAvatars.add(player.userId)"
                    />
                    <span v-else aria-hidden="true">{{ player.displayName?.charAt(0)?.toUpperCase() || "?" }}</span>
                  </span>
                  <span class="ladder-row__name">{{ player.displayName }}</span>
                  <span v-if="isCurrentUser(player)" class="ladder-row__you">{{ t("ladder.you") }}</span>
                </span>
                <span class="ladder-row__relics">
                  <span class="ladder-row__bar" :title="t('ladder.row.tierCounts', { t0: player.t0Count, t1: player.t1Count, t2: player.t2Count, t3: player.t3Count })">
                    <span
                      v-for="share in tierShares(player)"
                      :key="share.key"
                      class="ladder-row__share"
                      :class="`ladder-row__share--${share.key}`"
                      :style="{ width: share.width }"
                    ></span>
                  </span>
                  <span class="ladder-row__count">{{ player.uniqueCards }} <small>/ {{ registryTotal }}</small></span>
                </span>
                <span class="ladder-row__num">{{ player.completionPercent }} %</span>
                <span class="ladder-row__num ladder-row__num--foil">✦ {{ player.foilCount }}</span>
              </li>
            </ol>

            <p v-else class="ladder-roll__empty">{{ t("ladder.emptyFiltered") }}</p>
          </RunicBox>
        </section>
      </template>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.ladder {
  display: grid;
  gap: 2rem;
}

/* ---------- Bandeau ---------- */
.ladder-summary {
  display: grid;
  gap: 1rem;
  max-width: 820px;
  width: 100%;
  margin: 0 auto;
}

@media (min-width: 768px) {
  .ladder-summary--with-me {
    grid-template-columns: minmax(0, 1fr) auto;
  }
}

.ladder-summary__ledger {
  margin: 0;
}

.ladder-summary__ledger :deep(dd),
.ladder-summary__ledger dd {
  font-size: 1.625rem;
}

.ladder-me {
  display: grid;
  grid-template-columns: auto auto;
  grid-template-areas:
    "label label"
    "rank detail";
  align-items: baseline;
  column-gap: 0.75rem;
  padding: 0.75rem 1.25rem;
  border: 1px solid rgba(201, 122, 58, 0.45);
  border-radius: var(--mat-radius);
  background:
    radial-gradient(ellipse at 0% 50%, rgba(255, 122, 40, 0.12), transparent 70%),
    var(--mat-groove);
  box-shadow: var(--mat-groove-shadow);
}

.ladder-me__label {
  grid-area: label;
  font-family: "Cinzel", serif;
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--bronze-light);
}

.ladder-me__rank {
  grid-area: rank;
  font-family: "Cinzel", serif;
  font-size: 2rem;
  font-weight: 700;
  line-height: 1.1;
  color: var(--text-strong);
  text-shadow: 0 0 16px rgba(255, 122, 40, 0.35);
}

.ladder-me__rank sup {
  font-size: 0.45em;
  color: var(--bronze-light);
}

.ladder-me__detail {
  grid-area: detail;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1rem;
  font-style: italic;
  color: var(--text-dim);
}

/* ---------- Podium ---------- */
.ladder-podium {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: center;
  gap: 1.75rem;
  padding-top: 1rem;
}

@media (max-width: 767px) {
  .ladder-podium {
    flex-direction: column;
    align-items: center;
  }

  .ladder-podium > :nth-child(2) {
    order: -1;
  }
}

/* Chargement : des silhouettes de stèles qui respirent */
.ladder-podium--loading {
  position: relative;
  min-height: 360px;
}

.ladder-ghost {
  width: 236px;
  height: 330px;
  border-radius: 50% 50% 4px 4px / 22% 22% 4px 4px;
  background: linear-gradient(180deg, rgba(40, 35, 30, 0.5), rgba(20, 18, 16, 0.3));
  box-shadow: inset 0 0 0 1px rgba(175, 110, 55, 0.18);
  animation: ghost-breathe 1.8s ease-in-out infinite;
}

.ladder-ghost--2 {
  height: 370px;
  animation-delay: 0.2s;
}

.ladder-ghost--3 {
  height: 310px;
  animation-delay: 0.4s;
}

.ladder-podium--loading .ladder-state__text {
  position: absolute;
  bottom: -2.25rem;
  left: 0;
  right: 0;
}

@keyframes ghost-breathe {
  50% {
    opacity: 0.45;
  }
}

/* ---------- États (erreur, attente) ---------- */
.ladder-state {
  max-width: 720px;
  margin: 0 auto;
}

.ladder-state :deep(.runic-box__content) {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  text-align: center;
}

.ladder-state__title {
  margin: 0.25rem 0 0;
  font-family: "Cinzel", serif;
  font-size: 1.375rem;
  font-weight: 700;
  color: var(--text-strong);
}

.ladder-state__text {
  max-width: 34rem;
  margin: 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.125rem;
  font-style: italic;
  line-height: 1.5;
  text-align: center;
  color: var(--text-dim);
}

.ladder-state__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.75rem;
  margin-top: 0.5rem;
}

/* Trois stèles vides, à peine gravées, qui attendent des noms */
.ladder-waiting__steles {
  display: flex;
  align-items: flex-end;
  gap: 0.9rem;
  margin: 0.5rem 0 0.75rem;
}

.ladder-waiting__stele {
  display: grid;
  place-items: start center;
  width: 64px;
  height: 92px;
  padding-top: 16px;
  border-radius: 50% 50% 3px 3px / 26% 26% 3px 3px;
  background: linear-gradient(180deg, rgba(36, 32, 28, 0.9), rgba(16, 14, 12, 0.9));
  box-shadow:
    inset 0 0 0 1px rgba(0, 0, 0, 0.9),
    inset 0 0 0 4px rgba(20, 18, 16, 0.9),
    inset 0 0 0 5px rgba(175, 110, 55, 0.3),
    0 10px 18px rgba(0, 0, 0, 0.6);
  font-family: "Cinzel", serif;
  font-size: 0.8125rem;
  font-weight: 700;
  color: rgba(175, 110, 55, 0.55);
}

.ladder-waiting__stele--2 {
  height: 112px;
  color: rgba(226, 178, 92, 0.7);
}

/* ---------- Registre des noms ---------- */
.ladder-roll__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

/* How the order is made: a question mark beside the tabs, its answer unfolding under it */
.ladder-rules { position: relative; margin: 0 auto 6px 0.25rem; }
.ladder-rules__toggle {
  display: inline-flex; align-items: center; gap: 0.45rem; cursor: pointer; list-style: none;
  font: 700 0.7rem/1 "Cinzel", serif; letter-spacing: 0.1em; text-transform: uppercase; color: var(--text-mute);
  transition: color 0.2s ease;
}
.ladder-rules__toggle::-webkit-details-marker { display: none; }
.ladder-rules__toggle:hover, .ladder-rules[open] .ladder-rules__toggle, .ladder-rules__toggle:focus-visible { color: var(--bronze-glow); outline: none; }
.ladder-rules__mark {
  display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%;
  border: 1px solid rgba(184, 124, 70, 0.55); color: var(--bronze-light); font-size: 0.72rem;
}
.ladder-rules__panel {
  position: absolute; z-index: 20; top: calc(100% + 8px); left: 0; width: min(420px, 86vw);
  display: grid; gap: 0.5rem; padding: 0.85rem 1rem;
  background: #120f0d; border: 1px solid rgba(184, 124, 70, 0.35); border-radius: 4px;
  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.6);
  font: 1rem/1.45 "Crimson Text", Georgia, serif; color: var(--text-body);
}
.ladder-rules__panel p { margin: 0; }

.ladder-roll__search {
  width: min(280px, 100%);
  margin-bottom: 6px;
}

.ladder-roll__columns,
.ladder-row {
  display: grid;
  grid-template-columns: 48px minmax(0, 1.3fr) minmax(0, 1.6fr) 90px 70px;
  align-items: center;
  gap: 1rem;
}

.ladder-roll__columns {
  padding: 0.25rem 0.75rem 0.6rem;
  border-bottom: 1px solid rgba(175, 110, 55, 0.3);
  font-family: "Cinzel", serif;
  font-size: 0.5625rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-mute);
}

.ladder-roll__col-num {
  text-align: right;
}

.ladder-roll__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.ladder-row {
  position: relative;
  padding: 0.6rem 0.75rem;
  border-radius: var(--mat-radius-sm);
  transition: background 0.2s ease;
}

.ladder-row + .ladder-row {
  box-shadow: inset 0 1px 0 rgba(90, 74, 56, 0.2);
}

.ladder-row:hover {
  background: rgba(255, 236, 212, 0.025);
}

.ladder-row--me {
  background:
    linear-gradient(90deg, rgba(255, 122, 40, 0.1), transparent 70%);
  box-shadow: inset 2px 0 0 var(--bronze-glow);
}

.ladder-row__rank {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  font-family: "Cinzel", serif;
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--text-strong);
  background: var(--mat-groove);
  border: 1px solid var(--mat-groove-border);
  transform: rotate(45deg) scale(0.82);
  box-shadow: var(--mat-groove-shadow);
}

/* le chiffre reste droit dans son losange */
.ladder-row__rank > span {
  transform: rotate(-45deg) scale(1.2);
}

.ladder-row__player {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
}

.ladder-row__avatar {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  overflow: hidden;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, #2a2018, #0e0c0a);
  box-shadow: 0 0 0 1px rgba(175, 96, 37, 0.55), 0 0 0 3px rgba(0, 0, 0, 0.6);
  font-family: "Cinzel", serif;
  font-size: 0.8125rem;
  font-weight: 700;
  color: var(--text-strong);
}

.ladder-row__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ladder-row__name {
  overflow: hidden;
  font-family: "Cinzel", serif;
  font-size: 0.9375rem;
  font-weight: 700;
  color: var(--text-strong);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ladder-row__you {
  flex-shrink: 0;
  padding: 0 0.4rem;
  border: 1px solid rgba(201, 122, 58, 0.6);
  border-radius: 2px;
  font-family: "Cinzel", serif;
  font-size: 0.5625rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--bronze-glow);
}

.ladder-row__relics {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

/* barre des reliques possédées, découpée par rang */
.ladder-row__bar {
  display: flex;
  flex: 1;
  height: 8px;
  overflow: hidden;
  border-radius: 2px;
  background: #050505;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.9), 0 1px 0 rgba(255, 236, 212, 0.05);
}

.ladder-row__share {
  --tier: 168, 168, 174;
  height: 100%;
  background: linear-gradient(180deg, rgb(var(--tier)), rgba(var(--tier), 0.6));
  box-shadow: inset -1px 0 0 rgba(0, 0, 0, 0.6);
}

.ladder-row__share--t0 { --tier: 216, 169, 58; }
.ladder-row__share--t1 { --tier: 160, 127, 208; }
.ladder-row__share--t2 { --tier: 111, 159, 196; }

.ladder-row__count {
  flex-shrink: 0;
  min-width: 70px;
  font-family: "Cinzel", serif;
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--text-strong);
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.ladder-row__count small {
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.8125rem;
  font-weight: 400;
  color: var(--text-mute);
}

.ladder-row__num {
  font-family: "Cinzel", serif;
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--text-body);
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.ladder-row__num--foil {
  color: #e9c66a;
}

.ladder-roll__empty {
  margin: 0;
  padding: 2rem 1rem;
  text-align: center;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-style: italic;
  color: var(--text-mute);
}

@media (max-width: 767px) {
  .ladder-roll__columns {
    display: none;
  }

  .ladder-row {
    grid-template-columns: 40px minmax(0, 1fr) auto;
    grid-template-areas:
      "rank player foil"
      "rank relics relics";
    row-gap: 0.4rem;
  }

  .ladder-row__rank { grid-area: rank; }
  .ladder-row__player { grid-area: player; }
  .ladder-row__relics { grid-area: relics; }
  .ladder-row__num { display: none; }
  .ladder-row__num--foil { display: block; grid-area: foil; }
}

@media (prefers-reduced-motion: reduce) {
  .ladder-ghost {
    animation: none;
  }
}
</style>
