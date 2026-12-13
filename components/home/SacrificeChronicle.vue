<script setup lang="ts">
/**
 * Chronique de l'Autel : les derniers sacrifices des exilés, en direct.
 * S'appuie sur le flux temps réel des activity_logs (même source que le panneau d'activité).
 */
import poeUniques from "~/data/poe_uniques.json";
import { seasonCards } from "~/utils/staticCardCatalog";

import type { ActivityLog } from "~/types/database";

const props = withDefaults(
  defineProps<{
    limit?: number;
    compact?: boolean;
    /** Liste déjà filtrée (panneau d'activité) ; sinon, le flux en direct */
    logs?: readonly (ActivityLog & { card_name?: string | null; result_card_name?: string | null })[] | null;
    /** Ouvre les replays dans un nouvel onglet */
    external?: boolean;
    emptyText?: string;
  }>(),
  { limit: 6, compact: false, logs: null, external: false, emptyText: "" }
);

const { t, te } = useI18n();
const season = useRuntimeConfig().public.cardSets;
// Season 2 keeps the chronicle without its replays: nobody watched them in season 1. The button to
// replay a Vaal (or open its Temple session) is switched off, not removed; the clean removal of the
// replay code is task-038 (.suivre/tasks).
const replayLinks = false;
const { logs: liveLogs } = useActivityLogs();
const source = computed(() => props.logs ?? liveLogs.value);

const cardNames = new Map(
  (season ? seasonCards : poeUniques).map((card) => [card.id, card.name])
);
const nameOf = (id: string) => cardNames.get(id) || id;

// Rafraîchit les « il y a … » sans recharger le flux
const now = ref(Date.now());
let clock: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  clock = setInterval(() => (now.value = Date.now()), 30000);
});
onBeforeUnmount(() => clock && clearInterval(clock));

function ago(timestamp: string | null) {
  if (!timestamp) return "";
  const minutes = Math.max(0, Math.round((now.value - new Date(timestamp).getTime()) / 60000));
  if (minutes < 1) return t("home.chronicle.ago.now");
  if (minutes < 60) return t("home.chronicle.ago.minutes", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("home.chronicle.ago.hours", { n: hours });
  return t("home.chronicle.ago.days", { n: Math.round(hours / 24) });
}

const entries = computed(() =>
  source.value.slice(0, props.limit).map((log) => {
    const outcome = log.outcome || "nothing";
    return {
      id: log.id,
      who: log.username,
      avatar: log.user_avatar,
      initial: (log.username || "?").charAt(0).toUpperCase(),
      card: ("card_name" in log && typeof log.card_name === "string" ? log.card_name : nameOf(log.card_id)),
      tier: (log.card_tier || "T3").toLowerCase(),
      result: "result_card_name" in log && typeof log.result_card_name === "string" ? log.result_card_name : log.result_card_id ? nameOf(log.result_card_id) : null,
      outcome,
      verb: te(`home.chronicle.verbs.${outcome}`)
        ? t(`home.chronicle.verbs.${outcome}`)
        : t("home.chronicle.verbs.nothing"),
      label: te(`home.chronicle.outcomes.${outcome}`) ? t(`home.chronicle.outcomes.${outcome}`) : outcome,
      ago: ago(log.created_at),
      replay: log.replay_id,
      // A corruption of the Temple leads to its session, not to a replay of the Altar.
      link: "temple_id" in log && typeof log.temple_id === "string" ? `/temple/${log.temple_id}` : null,
    };
  })
);
</script>

<template>
  <ol v-if="entries.length" class="chronicle" :class="{ 'chronicle--compact': compact }">
    <li
      v-for="(entry, index) in entries"
      :key="entry.id"
      class="chronicle__entry"
      :class="[`chronicle__entry--${entry.outcome}`, { 'chronicle__entry--latest': index === 0 }]"
    >
      <!-- le fil de la chronique, ponctué du sceau de chaque verdict -->
      <span class="chronicle__thread" aria-hidden="true"></span>
      <OutcomeSigil :outcome="entry.outcome" :size="compact ? 28 : 32" class="chronicle__sigil" />

      <div class="chronicle__body">
        <p class="chronicle__line">
          <strong class="chronicle__who">{{ entry.who }}</strong>
          <span class="chronicle__verb">{{ entry.verb }}</span>
          <span class="chronicle__card" :class="`chronicle__card--${entry.tier}`">{{ entry.card }}</span>
          <template v-if="entry.result">
            <span class="chronicle__arrow" aria-hidden="true">→</span>
            <span class="chronicle__card">{{ entry.result }}</span>
          </template>
        </p>
        <p class="chronicle__meta">
          <span class="chronicle__outcome">{{ entry.label }}</span>
          <span class="chronicle__dot" aria-hidden="true">◆</span>
          <span>{{ entry.ago }}</span>
          <span class="chronicle__tier" :class="`chronicle__tier--${entry.tier}`">{{ entry.tier.toUpperCase() }}</span>
        </p>
      </div>

      <!-- The replay of a Vaal, switched off for season 2 (task-038): set replayLinks back to true to restore it -->
      <NuxtLink
        v-if="replayLinks && entry.replay"
        :to="entry.link ?? `/${season ? 'altar' : 'replay'}/${entry.replay}`"
        :target="external ? '_blank' : undefined"
        class="chronicle__replay"
        :title="t('home.chronicle.replay')"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
        <span class="sr-only">{{ t("home.chronicle.replay") }}</span>
      </NuxtLink>
    </li>
  </ol>

  <div v-else class="chronicle__empty">
    <OutcomeSigil outcome="nothing" :size="44" />
    <p>{{ emptyText || t("home.chronicle.empty") }}</p>
    <NuxtLink v-if="!emptyText" to="/altar" class="chronicle__empty-link">{{ t("home.chronicle.emptyLink") }}</NuxtLink>
  </div>
</template>

<style scoped>
.chronicle {
  position: relative;
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

.chronicle__entry {
  --accent: 140, 136, 130;
  position: relative;
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.9rem;
  padding: 0.75rem 0.4rem 0.75rem 0;
  animation: chronicle-in 0.5s ease both;
}

.chronicle--compact .chronicle__entry {
  grid-template-columns: 28px minmax(0, 1fr) auto;
  gap: 0.75rem;
  padding: 0.6rem 0.25rem 0.6rem 0;
}

.chronicle__entry--destroyed { --accent: 214, 74, 54; }
.chronicle__entry--foil { --accent: 233, 198, 106; }
.chronicle__entry--synthesised { --accent: 79, 216, 208; }
.chronicle__entry--corrupted { --accent: 226, 52, 36; }
.chronicle__entry--transform { --accent: 168, 132, 222; }
.chronicle__entry--duplicate { --accent: 111, 159, 196; }
.chronicle__entry--lose_foil { --accent: 160, 128, 96; }

/* fil gravé qui relie les sceaux */
.chronicle__thread {
  position: absolute;
  left: 15.5px;
  top: 0;
  bottom: 0;
  width: 1px;
  background: linear-gradient(180deg, rgba(175, 110, 55, 0.5), rgba(175, 110, 55, 0.18));
  box-shadow: 1px 0 0 rgba(0, 0, 0, 0.8);
}

.chronicle--compact .chronicle__thread {
  left: 13.5px;
}

.chronicle__entry:first-child .chronicle__thread {
  top: 50%;
}

.chronicle__entry:last-child .chronicle__thread {
  bottom: 50%;
}

.chronicle__entry:only-child .chronicle__thread {
  display: none;
}

.chronicle__sigil {
  position: relative;
  z-index: 1;
}

/* le dernier verdict tombé brille encore */
.chronicle__entry--latest .chronicle__sigil {
  box-shadow:
    0 0 0 1px #050404,
    0 0 0 3px rgba(var(--accent), 0.25),
    0 0 18px rgba(var(--accent), 0.45);
}

.chronicle__entry + .chronicle__entry::before {
  content: "";
  position: absolute;
  left: 46px;
  right: 0;
  top: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(90, 74, 56, 0.35), rgba(90, 74, 56, 0.08));
}

.chronicle__body {
  min-width: 0;
}

.chronicle__line {
  margin: 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 1.0625rem;
  line-height: 1.35;
  color: var(--text-dim);
}

.chronicle--compact .chronicle__line {
  font-size: 1rem;
}

.chronicle__who {
  font-family: "Cinzel", serif;
  font-size: 0.875em;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--text-strong);
}

.chronicle__verb {
  margin: 0 0.25rem;
  font-style: italic;
}

.chronicle__card {
  font-weight: 600;
  color: #d2d2d6;
}

.chronicle__card--t0 { color: #e8c874; }
.chronicle__card--t1 { color: #c4aee6; }
.chronicle__card--t2 { color: #a3c6e2; }

.chronicle__arrow {
  margin: 0 0.3rem;
  color: var(--bronze-light);
}

.chronicle__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  margin: 0.2rem 0 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.875rem;
  font-style: italic;
  color: var(--text-mute);
}

.chronicle__outcome {
  font-family: "Cinzel", serif;
  font-size: 0.625rem;
  font-style: normal;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgb(var(--accent));
}

.chronicle__dot {
  font-size: 0.4rem;
  font-style: normal;
  color: rgba(175, 110, 55, 0.6);
}

.chronicle__tier {
  --tier: 154, 154, 160;
  margin-left: auto;
  padding: 0 0.4rem;
  border: 1px solid rgba(var(--tier), 0.35);
  border-radius: 2px;
  font-family: "Cinzel", serif;
  font-size: 0.5625rem;
  font-style: normal;
  font-weight: 700;
  letter-spacing: 0.1em;
  line-height: 1.5;
  color: rgb(var(--tier));
}

.chronicle__tier--t0 { --tier: 216, 169, 58; }
.chronicle__tier--t1 { --tier: 160, 127, 208; }
.chronicle__tier--t2 { --tier: 111, 159, 196; }

.chronicle__replay {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--mat-groove-border);
  border-radius: 50%;
  background: var(--mat-groove);
  box-shadow: var(--mat-groove-shadow);
  color: var(--bronze-light);
  transition: color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.chronicle__replay svg {
  width: 13px;
  height: 13px;
  margin-left: 2px;
}

.chronicle__replay:hover,
.chronicle__replay:focus-visible {
  color: var(--bronze-glow);
  border-color: rgba(201, 122, 58, 0.7);
  box-shadow: var(--mat-groove-shadow), 0 0 12px rgba(255, 122, 40, 0.3);
  outline: none;
}

.chronicle__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  padding: 1.75rem 0.5rem;
  text-align: center;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-style: italic;
  color: var(--text-mute);
}

.chronicle__empty p {
  margin: 0;
}

.chronicle__empty-link {
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-style: normal;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--bronze-light);
  text-decoration: none;
}

@keyframes chronicle-in {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .chronicle__entry {
    animation: none;
  }
}
</style>
