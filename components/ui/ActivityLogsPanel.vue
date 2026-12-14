<script setup lang="ts">
import { useActivityLogs } from "~/composables/useActivityLogs";
import { VAAL_OUTCOMES, FOIL_VAAL_OUTCOMES, type VaalOutcome, type FoilVaalOutcome } from "~/types/vaalOutcome";
import { setCards as poeUniques } from "~/utils/staticCardCatalog";
import type { Database } from "~/types/database";
import type { ChatEventTone, SeasonChatEvent } from "~/types/chatEvent";
import { seasonCards } from "~/utils/staticCardCatalog";
import ChatEventSigil from "~/components/ui/ChatEventSigil.vue";

const { t, te } = useI18n();
const { loggedIn, user } = useUserSession();
const { cardSets } = useRuntimeConfig().public;
const supabase = cardSets ? null : useSupabaseClient<Database>();

// Tab state (only shown if logged in)
const activeTab = ref<'activity' | 'history'>('activity');

// Trigger history for current user
interface TriggerLog {
  id: string;
  action_type: string;
  action_details: {
    message?: string;
    success?: boolean;
    trigger_type?: string;
  } | null;
  state_before: Record<string, any> | null;
  state_after: Record<string, any> | null;
  created_at: string;
}

const triggerHistory = ref<TriggerLog[]>([]);
const isLoadingHistory = ref(false);

// The season (Neon): the chat's events of the season, as the bot summed them up (server/api/sets/
// chat-events.get.ts), read when the tab opens and every 30 seconds while it stays open. Before this,
// the tab read only the old site's logs and stayed empty for the whole of season 2.
const seasonFeed = cardSets && useRuntimeConfig().public.setsLiveAltar;
const seasonEvents = ref<SeasonChatEvent[]>([]);
const seasonEventsLoaded = ref(false);
let seasonEventsTimer: ReturnType<typeof setInterval> | undefined;
// The events by tone (validated December 13, 2026, design/evenements-du-chat.design)
const eventTone = ref<"all" | ChatEventTone>("all");
const toneOptions = computed(() => (["all", "bonus", "malus", "mixed"] as const).map((value) => ({ value, label: t(`activityLogs.tones.${value}`) })));
const shownEvents = computed(() => seasonEvents.value.filter((event) => eventTone.value === "all" || event.tone === eventTone.value));
// A summary in pieces: the players stand out, the cards take the colour of their tier, « (normal) » goes
const cardTiers = new Map(seasonCards.map((card) => [card.name, card.tier]));
const cardNames = [...cardTiers.keys()].sort((a, b) => b.length - a.length).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const summaryPattern = new RegExp(`(@[\\w]+)|(${cardNames.join("|")})`, "g");
function summaryPieces(summary: string) {
  const text = summary.replace(/ \(normal\)/g, "").replace(/ \(foil\)/g, " ✦");
  const pieces: Array<{ kind: "text" | "player" | "card"; text: string; tier?: string }> = [];
  let last = 0;
  for (const match of text.matchAll(summaryPattern)) {
    if (match.index! > last) pieces.push({ kind: "text", text: text.slice(last, match.index) });
    pieces.push(match[1] ? { kind: "player", text: match[1] } : { kind: "card", text: match[2]!, tier: cardTiers.get(match[2]!) });
    last = match.index! + match[0].length;
  }
  if (last < text.length) pieces.push({ kind: "text", text: text.slice(last) });
  return pieces;
}
async function fetchSeasonEvents() {
  try {
    seasonEvents.value = await $fetch<SeasonChatEvent[]>("/api/sets/chat-events", { query: { limit: 50 } });
  } catch {
    // The tab keeps what it had; the next turn tries again
  } finally {
    seasonEventsLoaded.value = true;
  }
}

// Trigger icons mapping
const triggerIcons: Record<string, string> = {
  blessingRNGesus: '✨',
  cartographersGift: '📦',
  mirrorTier: '🪞',
  einharApproved: '🦎',
  heistTax: '💰',
  sirusVoice: '💀',
  alchMisclick: '🧪',
  tradeScam: '🤝',
  chrisVision: '👁️',
  atlasInfluence: '🗺️',
};

// Fetch trigger history for current user
async function fetchTriggerHistory() {
  if (!supabase || !user.value?.displayName) return;

  isLoadingHistory.value = true;
  try {
    const { data, error } = await supabase
      .from('diagnostic_logs')
      .select('id, action_type, action_details, state_before, state_after, created_at')
      .eq('category', 'trigger')
      .ilike('username', user.value.displayName)
      .order('created_at', { ascending: false })
      .limit(50);

    if (!error && data) {
      triggerHistory.value = data as TriggerLog[];
    }
  } catch (err) {
    console.error('Error fetching trigger history:', err);
  } finally {
    isLoadingHistory.value = false;
  }
}

// Fetch history when switching to history tab
watch(activeTab, (newTab) => {
  if (seasonFeed) return;
  if (newTab === 'history' && triggerHistory.value.length === 0) {
    fetchTriggerHistory();
  }
});

// Get trigger icon
const getTriggerIcon = (actionType: string): string => {
  return triggerIcons[actionType] || '🎲';
};

// Get trigger display name
const getTriggerName = (actionType: string): string => {
  return te(`activityLogs.triggers.${actionType}`) ? t(`activityLogs.triggers.${actionType}`) : actionType;
};

const {
  logs,
  unreadCount,
  isOpen,
  isConnected,
  hasUnread,
  togglePanel,
  closePanel,
} = useActivityLogs();

const panelId = useId();
const toggleButton = ref<HTMLButtonElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);

function dismissPanel() {
  closePanel();
  toggleButton.value?.focus();
}

watch(isOpen, (open) => {
  if (open) closeButton.value?.focus();
}, { flush: 'post' });
// The season's Twitch tab follows the chat while it is shown
watch(() => Boolean(seasonFeed) && isOpen.value && activeTab.value === 'history', (shown) => {
  clearInterval(seasonEventsTimer);
  if (!shown) return;
  void fetchSeasonEvents();
  seasonEventsTimer = setInterval(fetchSeasonEvents, 30_000);
});
onBeforeUnmount(() => clearInterval(seasonEventsTimer));

// Search and filter state
const searchQuery = ref("");
const selectedOutcome = ref("");

// Outcome filter options
const outcomeOptions = computed(() => [
  { value: "", label: t("activityLogs.allOutcomes") },
  {
    value: "destroyed",
    label: `${VAAL_OUTCOMES.destroyed.emoji} ${t(
      VAAL_OUTCOMES.destroyed.label
    )}`,
  },
  {
    value: "foil",
    label: `${VAAL_OUTCOMES.foil.emoji} ${t(VAAL_OUTCOMES.foil.label)}`,
  },
  {
    value: "transform",
    label: `${VAAL_OUTCOMES.transform.emoji} ${t(
      VAAL_OUTCOMES.transform.label
    )}`,
  },
  {
    value: "duplicate",
    label: `${VAAL_OUTCOMES.duplicate.emoji} ${t(
      VAAL_OUTCOMES.duplicate.label
    )}`,
  },
  {
    value: "nothing",
    label: `${VAAL_OUTCOMES.nothing.emoji} ${t(VAAL_OUTCOMES.nothing.label)}`,
  },
  // Foil card outcomes
  {
    value: "synthesised",
    label: `${FOIL_VAAL_OUTCOMES.synthesised.emoji} ${t(
      FOIL_VAAL_OUTCOMES.synthesised.label
    )}`,
  },
  {
    value: "lose_foil",
    label: `${FOIL_VAAL_OUTCOMES.lose_foil.emoji} ${t(
      FOIL_VAAL_OUTCOMES.lose_foil.label
    )}`,
  },
  // A normal card the Altar left as it is too many times in a row (db/neon/036)
  { value: "corrupted", label: `◈ ${t("home.chronicle.outcomes.corrupted")}` },
]);

// Get card name from ID
const getCardName = (cardId: string): string => {
  const card = poeUniques.find((c: any) => c.id === cardId);
  return card?.name || cardId;
};

// Filtered logs based on search and outcome filter
const filteredLogs = computed(() => {
  let result = logs.value;

  // Filter by outcome
  if (selectedOutcome.value) {
    result = result.filter((log) => log.outcome === selectedOutcome.value);
  }

  // Filter by search query (player name or card name)
  if (searchQuery.value.trim()) {
    const query = searchQuery.value.toLowerCase().trim();
    result = result.filter((log) => {
      const playerMatch = log.username.toLowerCase().includes(query);
      const cardMatch = getCardName(log.card_id).toLowerCase().includes(query);
      const resultCardMatch = log.result_card_id
        ? getCardName(log.result_card_id).toLowerCase().includes(query)
        : false;
      return playerMatch || cardMatch || resultCardMatch;
    });
  }

  return result;
});

// Get outcome config (supports both normal and foil outcomes)
const getOutcomeEmoji = (outcome: string): string => {
  // Check normal outcomes first
  if (VAAL_OUTCOMES[outcome as VaalOutcome]?.emoji) {
    return VAAL_OUTCOMES[outcome as VaalOutcome].emoji;
  }
  // Check foil-specific outcomes
  if (FOIL_VAAL_OUTCOMES[outcome as FoilVaalOutcome]?.emoji) {
    return FOIL_VAAL_OUTCOMES[outcome as FoilVaalOutcome].emoji;
  }
  return "❓";
};

const getOutcomeLabel = (outcome: string): string => {
  // Check normal outcomes first
  const normalConfig = VAAL_OUTCOMES[outcome as VaalOutcome];
  if (normalConfig) {
    return t(normalConfig.label);
  }
  // Check foil-specific outcomes
  const foilConfig = FOIL_VAAL_OUTCOMES[outcome as FoilVaalOutcome];
  if (foilConfig) {
    return t(foilConfig.label);
  }
  return outcome;
};

// Format relative time
const formatRelativeTime = (dateString: string | null): string => {
  if (!dateString) return "";

  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);

  if (diffSecs < 60) return t("activityLogs.justNow");
  if (diffMins < 60) return t("activityLogs.minutesAgo", { n: diffMins });
  if (diffHours < 24) return t("activityLogs.hoursAgo", { n: diffHours });
  return date.toLocaleDateString("fr-FR");
};

// Get tier color class
const getTierClass = (tier: string): string => {
  const tierMap: Record<string, string> = {
    T0: "tier-t0",
    T1: "tier-t1",
    T2: "tier-t2",
    T3: "tier-t3",
  };
  return tierMap[tier] || "";
};

// Get outcome color class
const getOutcomeClass = (outcome: string): string => {
  const outcomeMap: Record<string, string> = {
    destroyed: "outcome-destroyed",
    foil: "outcome-foil",
    transform: "outcome-transform",
    duplicate: "outcome-duplicate",
    nothing: "outcome-nothing",
    // Foil card outcomes
    synthesised: "outcome-synthesised",
    lose_foil: "outcome-lose-foil",
    corrupted: "outcome-corrupted",
  };
  return outcomeMap[outcome] || "";
};
</script>

<template>
  <div class="activity-logs-wrapper">
    <!-- Toggle Tab (attached to edge) -->
    <button
      ref="toggleButton"
      class="activity-tab"
      :class="{
        'activity-tab--open': isOpen,
        'activity-tab--has-unread': hasUnread && !isOpen,
      }"
      @click="isOpen ? dismissPanel() : togglePanel()"
      :title="t('activityLogs.toggleLabel')"
      :aria-controls="isOpen ? panelId : undefined"
      :aria-label="t('activityLogs.toggleLabel')"
      :aria-expanded="isOpen"
    >
      <div class="activity-tab__inner">
        <!-- Connection indicator -->
        <span
          class="activity-tab__status"
          :class="{ 'activity-tab__status--connected': isConnected }"
        />

        <!-- Icon -->
        <svg
          class="activity-tab__icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"
          />
        </svg>

        <!-- Badge -->
        <Transition name="badge-pop">
          <span v-if="hasUnread && !isOpen" class="activity-tab__badge">
            {{ unreadCount > 99 ? "99+" : unreadCount }}
          </span>
        </Transition>
      </div>

      <!-- Rune accent -->
      <span class="activity-tab__rune">◆</span>
    </button>

    <!-- Panneau : la chronique complète, dans la matière du site -->
    <Transition name="slide-panel">
      <aside v-if="isOpen" :id="panelId" class="activity-panel" :aria-label="t('activityLogs.title')"
        @keydown.esc="dismissPanel">

        <RunicWear seed="activity-panel" :frame="false" :intensity="0.5" class="activity-panel__wear" />
        <RunicOrnament position="tl" seed="activity-panel-tl" class="activity-panel__corner activity-panel__corner--tl" />
        <RunicOrnament position="bl" seed="activity-panel-bl" class="activity-panel__corner activity-panel__corner--bl" />

        <header class="activity-panel__header">
          <div class="activity-panel__heading">
            <p class="activity-panel__kicker">
              <span class="activity-panel__live" :class="{ 'activity-panel__live--on': isConnected }"></span>
              {{ t(cardSets ? 'activityLogs.season' : isConnected ? 'home.chronicle.live' : 'activityLogs.offline') }}
            </p>
            <h3 class="activity-panel__title">{{ t("activityLogs.title") }}</h3>
          </div>
          <button ref="closeButton" class="activity-panel__close" :aria-label="t('common.close')" @click="dismissPanel">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <RunicOrnament variant="fleuron" seed="activity-panel-fleuron" class="activity-panel__fleuron" />
        </header>

        <div class="activity-panel__tools">
          <RunicRadio
            v-if="loggedIn"
            v-model="activeTab"
            :options="[
              { value: 'activity', label: t('activityLogs.tabActivity') },
              { value: 'history', label: t('activityLogs.tabHistory') }
            ]"
            size="sm"
            class="activity-panel__tabs"
          />
          <template v-if="activeTab === 'activity'">
            <RunicInput
              v-model="searchQuery"
              :placeholder="t('activityLogs.searchPlaceholder')"
              icon="search"
              size="sm"
              clearable
            />
            <RunicSelect
              v-model="selectedOutcome"
              :options="outcomeOptions"
              :placeholder="t('activityLogs.allOutcomes')"
              size="sm"
            />
          </template>
        </div>

        <div class="activity-panel__content runic-scrollbar">
          <!-- Chronique de l'Autel -->
          <HomeSacrificeChronicle
            v-if="activeTab === 'activity'"
            :logs="filteredLogs"
            :limit="200"
            compact
            external
            :empty-text="searchQuery || selectedOutcome ? t('activityLogs.noResults') : t(cardSets ? 'home.chronicle.seasonEmpty' : 'activityLogs.empty')"
          />

          <!-- Historique des événements du stream -->
          <template v-else-if="seasonFeed">
            <div v-if="!seasonEventsLoaded" class="activity-empty">
              <span class="activity-empty__spinner" aria-hidden="true"></span>
              <p>{{ t("activityLogs.loadingHistory") }}</p>
            </div>
            <div v-else-if="seasonEvents.length === 0" class="activity-empty">
              <OutcomeSigil outcome="nothing" :size="40" />
              <p>{{ t("activityLogs.seasonTriggerEmpty") }}</p>
            </div>
            <template v-else>
              <div class="chat-tones" role="radiogroup" :aria-label="t('activityLogs.tones.label')">
                <button v-for="option in toneOptions" :key="option.value" type="button" role="radio" class="chat-tones__chip"
                  :class="[`chat-tones__chip--${option.value}`, { 'is-on': eventTone === option.value }]" :aria-checked="eventTone === option.value"
                  @click="eventTone = option.value">{{ option.label }}</button>
              </div>
              <p v-if="!shownEvents.length" class="chat-events__none">{{ t("activityLogs.noResults") }}</p>
              <ol v-else class="chat-events">
                <li v-for="event in shownEvents" :key="event.id" class="chat-event" :class="`chat-event--${event.tone}`">
                  <ChatEventSigil :effect="event.effect" :tone="event.tone" :size="38" />
                  <div class="chat-event__body">
                    <p class="chat-event__head">
                      <b class="chat-event__title">{{ event.title }}</b>
                      <span v-if="event.group" class="chat-event__group">{{ t("activityLogs.group", { count: event.people }, event.people) }}</span>
                      <span v-else class="chat-event__tone">{{ t(`activityLogs.tones.${event.tone}`) }}</span>
                      <time class="chat-event__time" :datetime="event.applied_at">{{ formatRelativeTime(event.applied_at) }}</time>
                    </p>
                    <p v-for="(part, partIndex) in event.parts" :key="partIndex" class="chat-event__line">
                      <template v-for="(piece, index) in summaryPieces(part)" :key="index">
                        <b v-if="piece.kind === 'player'" class="chat-event__player">{{ piece.text }}</b>
                        <span v-else-if="piece.kind === 'card'" class="chat-event__card" :class="`is-${(piece.tier ?? 'T3').toLowerCase()}`">{{ piece.text }}</span>
                        <template v-else>{{ piece.text }}</template>
                      </template>
                    </p>
                  </div>
                </li>
              </ol>
            </template>
          </template>
          <template v-else>
            <div v-if="isLoadingHistory" class="activity-empty">
              <span class="activity-empty__spinner" aria-hidden="true"></span>
              <p>{{ t("activityLogs.loadingHistory") }}</p>
            </div>
            <div v-else-if="triggerHistory.length === 0" class="activity-empty">
              <OutcomeSigil outcome="nothing" :size="40" />
              <p>{{ t(cardSets ? "activityLogs.seasonTriggerEmpty" : "activityLogs.noTriggerHistory") }}</p>
            </div>
            <ol v-else class="history-list">
              <li v-for="log in triggerHistory" :key="log.id" class="history-entry">
                <span class="history-entry__thread" aria-hidden="true"></span>
                <span class="history-entry__mark" aria-hidden="true">{{ getTriggerIcon(log.action_type) }}</span>
                <div class="history-entry__body">
                  <p class="history-entry__name">{{ getTriggerName(log.action_type) }}</p>
                  <p v-if="log.action_details?.message" class="history-entry__message">{{ log.action_details.message }}</p>
                  <p v-if="log.state_before && log.state_after" class="history-entry__changes">
                    <span v-if="log.state_before.total_cards_count !== log.state_after.total_cards_count">
                      {{ t("activityLogs.cardsChange", { before: log.state_before.total_cards_count, after: log.state_after.total_cards_count }) }}
                    </span>
                    <span v-if="log.state_before.vaal_orbs_count !== log.state_after.vaal_orbs_count">
                      {{ t("activityLogs.vaalsChange", { before: log.state_before.vaal_orbs_count, after: log.state_after.vaal_orbs_count }) }}
                    </span>
                  </p>
                  <p class="history-entry__time">{{ formatRelativeTime(log.created_at) }}</p>
                </div>
              </li>
            </ol>
          </template>
        </div>
      </aside>
    </Transition>

    <!-- Backdrop for mobile -->
    <Transition name="fade">
      <div v-if="isOpen" class="activity-backdrop" @click="dismissPanel" />
    </Transition>
  </div>
</template>

<style scoped>
.activity-logs-wrapper {
  position: fixed;
  top: 0;
  right: 0;
  z-index: 100;
  pointer-events: none;
}

/* ==========================================================================
   Onglet accroché au bord : une petite dalle gravée
   ========================================================================== */
.activity-tab {
  position: fixed;
  top: 50%;
  right: 0;
  z-index: 101;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.45rem;
  padding: 0.8rem 0.55rem 0.7rem 0.65rem;
  border: 1px solid var(--mat-panel-border);
  border-right: 0;
  border-radius: calc(var(--mat-radius) + 2px) 0 0 calc(var(--mat-radius) + 2px);
  background: var(--mat-panel-face);
  box-shadow:
    inset 0 1px 0 var(--mat-panel-edge),
    inset 0 0 0 3px rgba(0, 0, 0, 0.35),
    inset 0 0 0 4px rgba(175, 110, 55, 0.18),
    -8px 0 18px rgba(0, 0, 0, 0.55);
  color: var(--text-mute);
  cursor: pointer;
  pointer-events: auto;
  transform: translateY(-50%);
  transition: color 0.2s ease, padding 0.2s ease, box-shadow 0.2s ease;
}

.activity-tab:hover,
.activity-tab:focus-visible {
  padding-right: 0.8rem;
  color: var(--bronze-glow);
  outline: none;
  box-shadow:
    inset 0 1px 0 var(--mat-panel-edge),
    inset 0 0 0 3px rgba(0, 0, 0, 0.35),
    inset 0 0 0 4px rgba(201, 122, 58, 0.4),
    -8px 0 22px rgba(0, 0, 0, 0.6),
    0 0 18px rgba(255, 122, 40, 0.12);
}

.activity-tab--open {
  opacity: 0;
  pointer-events: none;
}

.activity-tab__inner {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.45rem;
}

.activity-tab__status {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #4a4540;
  box-shadow: 0 0 0 1px #000;
}

.activity-tab__status--connected {
  background: #e2483a;
  box-shadow: 0 0 0 1px #000, 0 0 8px rgba(226, 72, 58, 0.8);
  animation: live-pulse 1.8s ease-in-out infinite;
}

.activity-tab__icon {
  width: 20px;
  height: 20px;
}

.activity-tab__badge {
  position: absolute;
  top: -14px;
  left: -16px;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 10px;
  background: linear-gradient(180deg, #8c1f12, #5a120a);
  box-shadow: 0 0 0 1px #000, 0 0 10px rgba(226, 72, 58, 0.6);
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 700;
  line-height: 20px;
  color: #fde2d4;
}

.activity-tab__rune {
  font-size: 0.4rem;
  color: var(--bronze-light);
  opacity: 0.7;
}

/* ==========================================================================
   Panneau
   ========================================================================== */
.activity-panel {
  position: fixed;
  top: 0;
  right: 0;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  width: 380px;
  max-width: 100vw;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  border-left: 1px solid #000;
  background: var(--mat-panel-face);
  box-shadow:
    inset 1px 0 0 rgba(175, 110, 55, 0.35),
    inset 2px 0 0 rgba(0, 0, 0, 0.6),
    -18px 0 40px rgba(0, 0, 0, 0.75);
  pointer-events: auto;
}

.activity-panel::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--mat-panel-texture) 0 0 / 320px;
  mix-blend-mode: overlay;
  opacity: var(--mat-panel-texture-opacity);
  pointer-events: none;
}

.activity-panel__wear {
  z-index: 0;
}

.activity-panel__corner {
  position: absolute;
  z-index: 1;
  --orn-size: 48px;
  opacity: var(--orn-opacity);
  pointer-events: none;
}

.activity-panel__corner--tl { top: 4px; left: 4px; }
.activity-panel__corner--bl { bottom: 4px; left: 4px; }

.activity-panel__header {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 0.5rem;
  padding: 1.5rem 1.25rem 0.5rem 1.75rem;
}

.activity-panel__kicker {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0 0 0.3rem;
  font-family: "Cinzel", serif;
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--text-mute);
}

.activity-panel__live {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #4a4540;
}

.activity-panel__live--on {
  background: #e2483a;
  box-shadow: 0 0 8px rgba(226, 72, 58, 0.8);
  animation: live-pulse 1.8s ease-in-out infinite;
}

.activity-panel__live--on + * {
  color: #e2705a;
}

.activity-panel__title {
  margin: 0;
  font-family: "Cinzel", serif;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #e2d4ba;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.8), 0 0 20px rgba(175, 96, 37, 0.2);
}

.activity-panel__close {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--mat-groove-border);
  border-radius: 50%;
  background: var(--mat-groove);
  box-shadow: var(--mat-groove-shadow);
  color: var(--text-dim);
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease;
}

.activity-panel__close svg {
  width: 15px;
  height: 15px;
}

.activity-panel__close:hover,
.activity-panel__close:focus-visible {
  color: var(--bronze-glow);
  border-color: rgba(201, 122, 58, 0.7);
  outline: none;
}

.activity-panel__fleuron {
  grid-column: 1 / -1;
  --orn-width: 190px;
  margin: 0.4rem 0 0;
  opacity: var(--orn-opacity);
}

.activity-panel__tools {
  position: relative;
  z-index: 2;
  display: grid;
  gap: 0.6rem;
  padding: 0.5rem 1.25rem 1rem 1.75rem;
  border-bottom: 1px solid rgba(175, 110, 55, 0.25);
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.8);
}

.activity-panel__tabs {
  width: 100%;
}

.activity-panel__tabs :deep(.runic-radio__option) {
  flex: 1 1 0;
}

.activity-panel__content {
  position: relative;
  z-index: 1;
  flex: 1;
  overflow-y: auto;
  padding: 0.5rem 1.25rem 2rem 1.75rem;
}

/* Historique des événements du stream, sur le même fil que la chronique */
.history-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.history-entry {
  position: relative;
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 0.75rem;
  padding: 0.65rem 0;
}

.history-entry__thread {
  position: absolute;
  left: 13.5px;
  top: 0;
  bottom: 0;
  width: 1px;
  background: linear-gradient(180deg, rgba(175, 110, 55, 0.45), rgba(175, 110, 55, 0.15));
}

.history-entry:first-child .history-entry__thread { top: 1.4rem; }
.history-entry:last-child .history-entry__thread { bottom: calc(100% - 1.4rem); }

.history-entry__mark {
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, rgba(175, 96, 37, 0.2), #0b0a09 70%);
  box-shadow: 0 0 0 1px #050404, 0 0 0 2px rgba(175, 110, 55, 0.45);
  font-size: 0.8125rem;
}

.history-entry__body p {
  margin: 0;
}

.history-entry__name {
  font-family: "Cinzel", serif;
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--text-strong);
}

.history-entry__message {
  margin-top: 0.15rem !important;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.9375rem;
  line-height: 1.4;
  color: var(--text-dim);
}

.history-entry__changes {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  margin-top: 0.25rem !important;
  font-family: "Cinzel", serif;
  font-size: 0.625rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--bronze-light);
}

.history-entry__time {
  margin-top: 0.2rem !important;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.8125rem;
  font-style: italic;
  color: var(--text-mute);
}

.activity-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2.5rem 1rem;
  text-align: center;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-style: italic;
  color: var(--text-mute);
}

.activity-empty p {
  margin: 0;
}

.activity-empty__spinner {
  width: 28px;
  height: 28px;
  border: 2px solid rgba(175, 110, 55, 0.2);
  border-top-color: var(--bronze-light);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

/* Fond assombri sur mobile */
.activity-backdrop {
  position: fixed;
  inset: 0;
  z-index: -1;
  background: rgba(0, 0, 0, 0.6);
  pointer-events: auto;
}

@media (min-width: 900px) {
  .activity-backdrop {
    background: rgba(0, 0, 0, 0.25);
  }
}

/* Transitions */
.slide-panel-enter-active,
.slide-panel-leave-active {
  transition: transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.slide-panel-enter-from,
.slide-panel-leave-to {
  transform: translateX(100%);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.badge-pop-enter-active {
  animation: badge-pop-in 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.badge-pop-leave-active {
  animation: badge-pop-in 0.2s ease reverse;
}

@keyframes badge-pop-in {
  from {
    transform: scale(0);
  }
}

@keyframes live-pulse {
  50% {
    opacity: 0.35;
  }
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 640px) {
  .activity-panel {
    width: 100vw;
  }

  .activity-tab {
    top: auto;
    bottom: 96px;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .activity-tab__status--connected,
  .activity-panel__live--on,
  .activity-empty__spinner {
    animation: none;
  }
}

/* The chat's events of the season: each under its sign and the colour of its tone */
.chat-tones { display: flex; flex-wrap: wrap; gap: .4rem; padding: .2rem 0 .8rem; }
.chat-tones__chip { padding: .15rem .7rem; color: #a89e8f; background: rgba(0, 0, 0, .3); border: 1px solid rgba(201, 146, 90, .2); border-radius: 999px; font: .95rem "Crimson Text", serif; cursor: pointer; }
.chat-tones__chip:hover { color: #ece3d3; }
.chat-tones__chip.is-on { color: #ece3d3; border-color: var(--tone, #c9925a); box-shadow: inset 0 0 0 1px var(--tone, #c9925a); }
.chat-tones__chip--bonus { --tone: #d8bf66; } .chat-tones__chip--malus { --tone: #e06a48; } .chat-tones__chip--mixed { --tone: #ad94dc; }
.chat-events__none { margin: 1.5rem 0; color: var(--text-dim, #a89e8f); font: italic 1rem "Crimson Text", serif; text-align: center; }
.chat-events { margin: 0; padding: 0; list-style: none; }
.chat-event { --tone: #c9925a; --tone-bg: rgba(201, 146, 90, .1);
  display: grid; grid-template-columns: auto 1fr; gap: .75rem; padding: .65rem .8rem; border-left: 2px solid var(--tone); background: linear-gradient(90deg, var(--tone-bg), transparent 55%); }
.chat-event + .chat-event { border-top: 1px solid rgba(201, 146, 90, .08); }
.chat-event--bonus { --tone: #d8bf66; --tone-bg: rgba(160, 130, 40, .14); }
.chat-event--malus { --tone: #e06a48; --tone-bg: rgba(150, 40, 20, .16); }
.chat-event--mixed { --tone: #ad94dc; --tone-bg: rgba(100, 70, 160, .16); }
.chat-event__body { min-width: 0; }
.chat-event__head { display: flex; gap: .5rem; align-items: baseline; margin: 0; }
.chat-event__title { color: var(--tone); font: 700 .84rem "Cinzel", serif; letter-spacing: .02em; }
.chat-event__tone { color: #7d705f; font: 700 .55rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.chat-event__group { padding: 0 .45rem; color: var(--tone); border: 1px solid var(--tone); border-radius: 999px; font: 700 .55rem/1.6 "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase; white-space: nowrap; }
.chat-event__time { margin-left: auto; color: #7d705f; font: italic .88rem "Crimson Text", serif; white-space: nowrap; }
.chat-event__line { margin: .15rem 0 0; color: #b9ad99; font: 1rem/1.3 "Crimson Text", serif; overflow-wrap: anywhere; }
.chat-event__player { color: #ece3d3; font-weight: 600; }
.chat-event__card { font-weight: 600; }
.chat-event__card.is-t0 { color: #e0b84a; } .chat-event__card.is-t1 { color: #b9a2d8; } .chat-event__card.is-t2 { color: #8fb3c8; } .chat-event__card.is-t3 { color: #d4d0c8; }
</style>
