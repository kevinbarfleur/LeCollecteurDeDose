<script setup lang="ts">
import type { Card, CardTier, CardVariation } from "~/types/card";
import { getCardVariation } from "~/types/card";
import {
  rarityOf,
  useCardGrouping,
  type Rarity,
  type CardGroupWithVariations,
} from "~/composables/useCardGrouping";
import { useCardSorting, type SortOption } from "~/composables/useCardSorting";
import { mergeUserDataToCards, sanitizeCardForCatalogue } from "~/utils/dataTransform";
import { allCards } from "~/data/mockCards";
import { claimedCards } from "~/utils/eventCards";
import { resolveSeasonCard, setCards } from "~/utils/staticCardCatalog";
import type { SeasonInfo } from "~/types/ladder";
import type { SeasonArchive } from "~/server/api/sets/archive.get";
import BoosterOpening from "~/components/collection/BoosterOpening.vue";
import NoBallsSeal from "~/components/noBalls/NoBallsSeal.vue";
import MarketNiche from "~/components/trades/MarketNiche.vue";
import SeasonChapters from "~/components/ladder/SeasonChapters.vue";

const { t } = useI18n();
const route = useRoute();
const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig().public;

useHead({ title: t("meta.collection.title") });

const { loggedIn, user: authUser } = useUserSession();
const { isSupabaseData, isInitializing } = useDataSource();
const { fetchUserCollection, fetchUserCards } = useApi();
const playerOrbs = usePlayerOrbs();

// Booster history modal state
const isHistoryModalOpen = ref(false);
const boosterHistory = ref<Array<{
  booster: boolean;
  timestamp: string;
  content: Card[];
}>>([]);

// Transform raw booster data to include full card details
const transformBoosterHistory = (
  rawHistory: Array<{ booster: boolean; timestamp: string; content: any[] }>
): Array<{ booster: boolean; timestamp: string; content: Card[] }> => {
  return rawHistory.map(entry => ({
    ...entry,
    content: entry.content.map(cardData => {
      const baseCard = allCards.find(c => c.uid === cardData.uid);
      return {
        ...baseCard,
        ...cardData,
        uid: cardData.uid || baseCard?.uid,
        foil: cardData.foil === true,
      } as Card;
    }),
  }));
};

// Watch for URL query to auto-open history modal
watch(
  () => route.query.modal,
  (modal) => {
    if (!cardSets && modal === "history" && loggedIn.value) {
      isHistoryModalOpen.value = true;
    }
  },
  { immediate: true }
);

// ---- The boosters a player opened (season 2): the bot's link (/o/<code>) leads to the opening's own
// page (pages/ouverture/[code].vue); a player who had to sign in first comes back here (where the
// sign-in returns) and is sent on to it, as are the older links (?ouverture=<code>). The Coffre lists
// the latest openings and replays them here.
type OpeningSummary = { code: string; openedAt: string; packs: number; foils: number; best: CardTier };
type OpeningDetail = { code: string; openedAt: string; packs: { uid: number; foil: boolean; tier: CardTier; descriptor: Card | null }[][] };
const router = useRouter();
const openingShown = ref<OpeningDetail | null>(null);
const openingFailure = ref("");
const openings = ref<OpeningSummary[]>([]);
const openingBusy = ref("");
async function loadOpenings() {
  if (!cardSets || !setsTwitchLogin || !loggedIn.value) return;
  try {
    openings.value = (await $fetch<{ openings: OpeningSummary[] }>("/api/sets/openings")).openings;
  } catch {
    openings.value = [];
  }
}
async function showOpening(code: string) {
  if (openingBusy.value) return;
  openingBusy.value = code;
  openingFailure.value = "";
  try {
    openingShown.value = await $fetch<OpeningDetail>(`/api/sets/openings/${encodeURIComponent(code)}`);
  } catch (cause) {
    openingFailure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? t("collection.opening.unavailable");
  } finally {
    openingBusy.value = "";
  }
}
function closeOpening() {
  openingShown.value = null;
  if (route.query.ouverture !== undefined) void router.replace({ query: { ...route.query, ouverture: undefined } });
}
onMounted(() => {
  watch([() => route.query.ouverture, loggedIn], ([code, signedIn]) => {
    if (!cardSets || !setsTwitchLogin) return;
    const pending = sessionStorage.getItem("collecteur:opening");
    if (typeof code === "string" && code && !signedIn) sessionStorage.setItem("collecteur:opening", code);
    if (!signedIn) return;
    sessionStorage.removeItem("collecteur:opening");
    const target = typeof code === "string" && code ? code : pending;
    if (target) { void navigateTo(`/ouverture/${encodeURIComponent(target)}`, { replace: true }); return; }
    void loadOpenings();
  }, { immediate: true });
});
const archiveDate = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const openingDate = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

const user = computed(() => ({
  name: authUser.value?.displayName || t("collection.profile.fallbackName"),
  avatar:
    authUser.value?.avatar ||
    "https://static-cdn.jtvnw.net/jtv_user_pictures/default-profile_image-300x300.png",
}));

// Repli sur l'initiale si l'avatar ne charge pas
const profileAvatarFailed = ref(false);
const profileInitial = computed(() => (user.value.name || "?").trim().charAt(0).toUpperCase());

// Fetch real data when using API
const apiCollection = ref<Card[]>([]);
const isLoadingCollection = ref(cardSets && loggedIn.value);
const collectionError = ref(false);
const catalogueCards = ref<Card[]>([]);
const fetchSeason = useRequestFetch();
const retrySeason = ref(0);
// A gift just chosen over this page (components/event/EventGift.vue): its card comes in
const giftsTaken = useGiftsTaken();

// ---- The seasons (sprint-001): the current one, and the archives of the closed ones, read only. A
// closed season is another source of cards for the same Coffre: same filters, same grid, same sheet.
const seasons = ref<Array<SeasonInfo & { login: string | null }>>([]);
const archive = ref<SeasonArchive | null>(null);
const archivedNumber = computed(() => {
  const asked = Number(route.query.season);
  return seasons.value.find((season) => season.archived && season.number === asked)?.number ?? null;
});
const archived = computed(() => archivedNumber.value !== null);
const shownSeason = computed(() => archivedNumber.value ?? seasons.value.find((season) => !season.archived)?.number);
function chooseSeason(number: number) {
  const closed = seasons.value.find((season) => season.number === number)?.archived;
  void router.replace({ query: { ...route.query, season: closed ? String(number) : undefined } });
}
if (cardSets && setsLiveAltar) {
  onMounted(() => {
    watch(() => authUser.value?.id, async (userId) => {
      if (!userId) return;
      try { seasons.value = (await $fetch<{ seasons: typeof seasons.value }>("/api/sets/seasons")).seasons; } catch { seasons.value = []; }
    }, { immediate: true });
  });
}
const cardByUid = new Map(setCards.map((card) => [card.uid, card]));

if (cardSets) {
  const mounted = ref(false);
  onMounted(() => { mounted.value = true; });
  watch([mounted, () => authUser.value?.id, () => retrySeason.value + giftsTaken.value, archivedNumber], async ([ready, userId, , closed], _, onCleanup) => {
    if (!ready) return;
    let current = true;
    onCleanup(() => { current = false; });
    apiCollection.value = [];
    catalogueCards.value = [];
    archive.value = null;
    collectionError.value = false;
    isLoadingCollection.value = Boolean(userId);
    if (!userId) return;

    try {
      // A closed season: its archive, under the name the player had then (db/neon/037)
      if (closed !== null) {
        const result = await $fetch<SeasonArchive>("/api/sets/archive", { query: { season: closed } });
        if (!current) return;
        const owned: Card[] = [];
        for (const row of result.cards) {
          const card = cardByUid.get(row.uid);
          if (!card) throw new Error("Unknown card in the archive");
          for (let i = 0; i < row.normal; i++) owned.push({ ...card, foil: false, instanceId: `${row.uid}-normal-${i}` });
          for (let i = 0; i < row.foil; i++) owned.push({ ...card, foil: true, instanceId: `${row.uid}-foil-${i}` });
          for (let i = 0; i < row.synthesised; i++) owned.push({ ...card, foil: true, synthesised: true, instanceId: `${row.uid}-synthesised-${i}` });
        }
        const setId = result.season.setId;
        catalogueCards.value = setCards.filter((card) => card.setId === setId || card.setId === "community");
        apiCollection.value = owned;
        archive.value = result;
        return;
      }
      const result = await fetchSeason('/api/sets/catalog');
      if (!current) return;
      const catalogue: Card[] = [];
      const owned: Card[] = claimedCards(result.events);
      for (const row of result.cards) {
        const card = resolveSeasonCard(row);
        if (!card) throw new Error('Unknown card in season');
        catalogue.push(card);
        // Copies set aside come first; a ward covers one copy of its finish, the last one.
        for (let i = 0; i < row.normal; i++) {
          owned.push({ ...card, foil: false, instanceId: `${row.uid}-normal-${i}`,
            reserved: i < (row.reservedNormal ?? 0), warded: Boolean(row.wardedNormal) && i === row.normal - 1 });
        }
        for (let i = 0; i < row.foil; i++) {
          owned.push({ ...card, foil: true, instanceId: `${row.uid}-foil-${i}`,
            reserved: i < (row.reservedFoil ?? 0), warded: Boolean(row.wardedFoil) && i === row.foil - 1 });
        }
        for (let i = 0; i < (row.synthesised ?? 0); i++) {
          owned.push({ ...card, synthesised: true, instanceId: `${row.uid}-synthesised-${i}` });
        }
        // Corrupted at the Altar (db/neon/036): kept apart, for good
        for (let i = 0; i < (row.corrupted ?? 0); i++) {
          owned.push({ ...card, corrupted: true, instanceId: `${row.uid}-corrupted-${i}` });
        }
      }
      catalogueCards.value = catalogue;
      apiCollection.value = owned;
    } catch {
      if (current) collectionError.value = true;
    } finally {
      if (current) isLoadingCollection.value = false;
    }
  });
}

const loadingCards = computed(() => isLoadingCollection.value || (!cardSets && isInitializing.value));

// Watch for data source changes and fetch accordingly
watch([isSupabaseData, isInitializing, () => authUser.value?.displayName, loggedIn], async ([isSupabase, initializing, displayName, isLoggedIn]) => {
  if (cardSets) return;
  // Don't do anything while initializing
  if (initializing) {
    apiCollection.value = [];
    boosterHistory.value = [];
    return;
  }

  // Always fetch data if logged in (works for both API and test mode)
  if (isLoggedIn && displayName) {
    isLoadingCollection.value = true;
    try {
      const [userCollectionData, userCardsData] = await Promise.all([
        fetchUserCollection(displayName),
        fetchUserCards(displayName),
      ]);

      if (typeof userCollectionData?.vaalOrbs === "number") {
        playerOrbs.value = userCollectionData.vaalOrbs;
      }

      if (userCollectionData || userCardsData) {
        apiCollection.value = mergeUserDataToCards(
          userCollectionData || {},
          userCardsData || null,
          displayName
        );

        // Store booster history for the modal
        if (Array.isArray(userCardsData)) {
          boosterHistory.value = transformBoosterHistory(userCardsData);
        } else {
          boosterHistory.value = [];
        }
      } else {
        apiCollection.value = [];
        boosterHistory.value = [];
      }
    } catch (error) {
      apiCollection.value = [];
      boosterHistory.value = [];
    } finally {
      isLoadingCollection.value = false;
    }
  } else {
    apiCollection.value = [];
    boosterHistory.value = [];
  }
}, { immediate: true });

const collection = computed(() => {
  return apiCollection.value;
});

// Use shared card grouping composable
const { groupedCards } = useCardGrouping(collection, {
  sortByNameWithinTier: false,
});

// The event cards are on show, first of all, and count nowhere: not in the seal, nor in the totals
const eventGroups = computed(() => groupedCards.value.filter((g) => g.event));
const countedGroups = computed(() => groupedCards.value.filter((g) => !g.event));

const stats = computed(() => {
  const cards = collection.value.filter((c) => !c.event);
  return {
    total: cards.length,
    unique: countedGroups.value.length,
    t0: cards.filter((c) => c.tier === "T0").length,
    t1: cards.filter((c) => c.tier === "T1").length,
    t2: cards.filter((c) => c.tier === "T2").length,
    t3: cards.filter((c) => c.tier === "T3").length,
  };
});

// Persisted filters (stored in sessionStorage)
const searchQuery = usePersistedFilter("collection_search", "");
const selectedCategories = usePersistedFilter<string[]>(
  "collection_categories",
  []
);
const showDuplicates = usePersistedFilter("collection_duplicates", false);
// The cards of the set not owned yet, shown in their place as empty slots (MissingCardSlot.vue).
const showMissing = usePersistedFilter("collection_missing", false);
const selectedTier = usePersistedFilter<Rarity | "all">(
  "collection_tier",
  "all"
);
const selectedVariation = usePersistedFilter<CardVariation | "all">(
  "collection_variation",
  "all"
);
const selectedSort = usePersistedFilter("collection_sort", "rarity-asc");

// Filtres actifs affichés en puces (la rareté a déjà ses onglets)
const activeChips = computed(() => {
  const chips: { key: string; label: string }[] = [];
  if (searchQuery.value) chips.push({ key: "search", label: `« ${searchQuery.value} »` });
  if (selectedVariation.value !== "all") {
    const opt = variationOptions.value.find((o) => o.value === selectedVariation.value);
    chips.push({ key: "variation", label: opt?.label || String(selectedVariation.value) });
  }
  for (const category of selectedCategories.value) {
    const opt = categoryOptions.value.find((o) => o.value === category);
    chips.push({ key: `category:${category}`, label: opt?.label || category });
  }
  return chips;
});

function removeChip(key: string) {
  if (key === "search") searchQuery.value = "";
  else if (key === "variation") selectedVariation.value = "all";
  else if (key.startsWith("category:")) {
    const category = key.slice("category:".length);
    selectedCategories.value = selectedCategories.value.filter((c) => c !== category);
  }
}

function clearFilters() {
  searchQuery.value = "";
  selectedVariation.value = "all";
  selectedCategories.value = [];
  selectedTier.value = "all";
}

// Use shared sorting composable
const {
  sortCards,
  sortGroupedCards,
  SORT_OPTIONS: sortOptions,
} = useCardSorting();

// Extract unique categories from player's collection only (with count)
const categoryOptions = computed(() => {
  const categoryMap = new Map<string, number>();

  [...collection.value, ...missingCards.value].forEach((card) => {
    const current = categoryMap.get(card.itemClass) || 0;
    categoryMap.set(card.itemClass, current + 1);
  });

  // Sort by count descending, then alphabetically
  return Array.from(categoryMap.entries())
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    })
    .map(([category, count]) => ({
      value: category,
      label: category,
      count,
    }));
});

const tierOptions = computed(() => [
  { value: "all", label: t("collection.tiers.all"), color: "default" },
  { value: "T0", label: t("collection.tiers.t0"), color: "t0" },
  { value: "T1", label: t("collection.tiers.t1"), color: "t1" },
  { value: "T2", label: t("collection.tiers.t2"), color: "t2" },
  { value: "T3", label: t("collection.tiers.t3"), color: "t3" },
]);

const variationOptions = computed(() => [
  { value: "all", label: t("collection.filters.variations.all") },
  { value: "synthesised", label: `◈ ${t("collection.filters.variations.synthesised")}` },
  { value: "corrupted", label: `◈ ${t("collection.filters.variations.corrupted")}` },
  { value: "foil", label: `✦ ${t("collection.filters.variations.foil")}` },
  { value: "standard", label: t("collection.filters.variations.standard") },
]);

// The missing cards: the set's cards the player has no copy of, without their name nor their art
// (only their tier, their kind of item and their flavour text, the hint).
const missingCards = computed<Card[]>(() => {
  if (!showMissing.value) return [];
  const owned = new Set(collection.value.map((card) => card.id));
  return catalogueCards.value
    .filter((card) => !owned.has(card.id))
    .map((card) => sanitizeCardForCatalogue(card, false));
});

const missingGroups = computed<CardGroupWithVariations[]>(() =>
  missingCards.value.map((card) => ({
    cardId: card.id,
    name: card.name,
    tier: card.tier,
    itemClass: card.itemClass,
    cards: [card],
    count: 1,
    variations: [{ variation: "standard", cards: [card], count: 1 }],
    hasMultipleVariations: false,
  }))
);

const filteredGroupedCards = computed(() => {
  // A variation filter is about the player's copies: the missing cards have none.
  let groups = selectedVariation.value === "all"
    ? [...groupedCards.value, ...missingGroups.value]
    : groupedCards.value;

  // Filter by search query
  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase();
    groups = groups.filter(
      (g) =>
        g.name.toLowerCase().includes(query) ||
        g.itemClass.toLowerCase().includes(query)
    );
  }

  // Filter by selected categories
  if (selectedCategories.value.length > 0) {
    groups = groups.filter((g) =>
      selectedCategories.value.includes(g.itemClass)
    );
  }

  // Filter by tier
  if (selectedTier.value !== "all") {
    groups = groups.filter((g) => rarityOf(g) === selectedTier.value);
  }

  // Filter by variation - keep groups that have at least one card of the selected variation
  if (selectedVariation.value !== "all") {
    groups = groups.filter((g) => {
      // Check if any card in the group matches the selected variation
      return g.cards.some((card) => !card.event && getCardVariation(card) === selectedVariation.value);
    });
  }

  // Apply sorting
  return sortGroupedCards(groups, selectedSort.value as SortOption);
});

const filteredIndividualCards = computed(() => {
  let cards = selectedVariation.value === "all"
    ? [...collection.value, ...missingCards.value]
    : collection.value;

  // Filter by search query
  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase();
    cards = cards.filter(
      (card) =>
        card.name.toLowerCase().includes(query) ||
        card.itemClass.toLowerCase().includes(query)
    );
  }

  // Filter by selected categories
  if (selectedCategories.value.length > 0) {
    cards = cards.filter((card) =>
      selectedCategories.value.includes(card.itemClass)
    );
  }

  // Filter by tier
  if (selectedTier.value !== "all") {
    cards = cards.filter((card) => rarityOf(card) === selectedTier.value);
  }

  // Filter by variation
  if (selectedVariation.value !== "all") {
    cards = cards.filter((card) => !card.event && getCardVariation(card) === selectedVariation.value);
  }

  // Apply sorting
  return sortCards(cards, selectedSort.value as SortOption);
});

// ---------------------------------------------------------------------------
// Le Coffre : progression par rareté, onglets, dernières reliques arrachées
// ---------------------------------------------------------------------------
const TIERS = ["T0", "T1", "T2", "T3"] as const;

const { loadCatalogue } = useCatalogueCache();

watch(
  [isInitializing, loggedIn, () => authUser.value?.id],
  async ([initializing, isLoggedIn, userId]) => {
    if (cardSets || import.meta.server || initializing || !isLoggedIn) return;
    try {
      catalogueCards.value = (await loadCatalogue(false, userId as string | undefined)) || [];
    } catch {
      catalogueCards.value = [];
    }
  },
  { immediate: true }
);

const tierProgress = computed(() =>
  TIERS.map((tier) => {
    const owned = countedGroups.value.filter((g) => g.tier === tier).length;
    const total = catalogueCards.value.filter((c) => c.tier === tier).length;
    return {
      tier,
      key: tier.toLowerCase(),
      owned,
      total,
      percent: total ? Math.min(100, Math.round((owned / total) * 100)) : 0,
    };
  })
);

const sealSegments = computed(() =>
  tierProgress.value.map((row) => ({ key: row.key, total: row.total, owned: row.owned }))
);

const completion = computed(() => {
  const total = catalogueCards.value.length;
  const owned = countedGroups.value.length;
  return {
    owned,
    total,
    percent: total ? Math.round((owned / total) * 1000) / 10 : 0,
  };
});

const tierTabs = computed(() => {
  const missingFor = (tier?: string) =>
    missingCards.value.filter((c) => !tier || c.tier === tier).length;
  const countFor = (tier: string) =>
    (showDuplicates.value
      ? collection.value.filter((c) => rarityOf(c) === tier).length
      : countedGroups.value.filter((g) => g.tier === tier).length) + missingFor(tier);
  return [
    {
      value: "all",
      label: t("collection.vault.tabAll"),
      count: (showDuplicates.value ? collection.value.length : groupedCards.value.length) + missingFor(),
    },
    ...(eventGroups.value.length ? [{ value: "event", label: t("cards.eventShort"), color: "event", count: eventGroups.value.length }] : []),
    ...TIERS.map((tier) => ({
      value: tier,
      label: tier,
      color: tier.toLowerCase(),
      count: countFor(tier),
    })),
  ];
});

// The tab of the events goes with its cards (another account, a closed season)
watch([loadingCards, eventGroups], ([loading, events]) => {
  if (!loading && !events.length && selectedTier.value === "event") selectedTier.value = "all";
});

const sortedHistory = computed(() =>
  [...boosterHistory.value].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  )
);

const recentCards = computed(() =>
  sortedHistory.value.flatMap((entry) => entry.content).filter((c) => c && c.name).slice(0, 6)
);

const lastDropAgo = computed(() => {
  const last = sortedHistory.value[0];
  if (!last) return "";
  const minutes = Math.max(1, Math.round((Date.now() - new Date(last.timestamp).getTime()) / 60000));
  if (minutes < 60) return t("collection.vault.ago.minutes", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("collection.vault.ago.hours", { n: hours });
  return t("collection.vault.ago.days", { n: Math.round(hours / 24) });
});

const resultCount = computed(() =>
  showDuplicates.value ? filteredIndividualCards.value.length : filteredGroupedCards.value.length
);

// Fond plein derrière les onglets uniquement quand la barre est collée
const vaultHead = ref<HTMLElement | null>(null);
const vaultHeadStuck = useStuck(vaultHead);

const vaultSheet = ref<HTMLElement | null>(null);
useStickySheet(vaultSheet);
// The Marché is played on a computer: no way to it from a phone (composables/useHandheld.ts).
const handheld = useHandheld();

// Repli sur l'initiale si l'avatar a échoué avant l'hydratation
const profileAvatar = ref<HTMLImageElement | null>(null);
onMounted(() => {
  const img = profileAvatar.value;
  if (img && img.complete && img.naturalWidth === 0) profileAvatarFailed.value = true;
});

</script>

<template>
  <NuxtLayout>
    <div class="page-container" :class="{ 'page-container--wide': loggedIn }">
      <div
        v-if="!loggedIn"
        class="min-h-[60vh] flex items-center justify-center"
      >
        <RunicBox padding="lg" max-width="400px" centered>
          <div class="w-40 h-40 mx-auto mb-6">
            <img
              src="/images/logo.png"
              :alt="t('collection.auth.logoAlt')"
              class="w-full h-full object-contain"
            />
          </div>
          <h1 class="font-display text-2xl text-poe-text mb-3">
            {{ t("collection.auth.title") }}
          </h1>
          <p class="font-body text-poe-text-dim mb-8 leading-relaxed">
            {{ t("collection.auth.description") }}
          </p>
          <RunicButton
            v-if="!cardSets || setsTwitchLogin"
            :href="cardSets ? '/auth/twitch/start' : '/auth/twitch'"
            :external="false"
            variant="twitch"
            icon="twitch"
            rune-left="✦"
            rune-right="✦"
          >
            {{ t("collection.auth.button") }}
          </RunicButton>
        </RunicBox>
      </div>

      <div v-if="loggedIn" class="vault">
        <RunicHeader
          :title="t('collection.vault.title')"
          :subtitle="t('collection.subtitle')"
          class="vault__header"
        />
        <SeasonChapters v-if="seasons.length > 1" :seasons="seasons" :model-value="shownSeason" class="vault__seasons" @update:model-value="chooseSeason" />

        <div class="vault__layout">
          <!-- Fiche de l'exilé : identité, bilan et progression, toujours sous la main -->
          <aside ref="vaultSheet" class="vault__sidebar" :aria-label="t('collection.vault.sheet')">
            <RunicBox padding="md" class="vault-sheet">
              <p class="vault-kicker">{{ t("collection.vault.sheet") }}</p>

              <div class="collection-profile">
                <div class="collection-profile__avatar-wrapper">
                  <div class="collection-profile__avatar-ring"></div>
                  <img
                    v-if="!profileAvatarFailed"
                    ref="profileAvatar"
                    :src="user.avatar"
                    alt=""
                    class="collection-profile__avatar"
                    @error="profileAvatarFailed = true"
                  />
                  <span
                    v-else
                    class="collection-profile__avatar collection-profile__avatar--initial"
                    aria-hidden="true"
                  >{{ profileInitial }}</span>
                </div>
                <div class="collection-profile__identity">
                  <h1 class="collection-profile__name">{{ user.name }}</h1>
                  <NoBallsSeal v-if="cardSets && setsTwitchLogin && !archived" />
                  <p v-else class="collection-profile__role">
                    <span aria-hidden="true">◆</span>
                    {{ t("collection.profile.role") }}
                    <span aria-hidden="true">◆</span>
                  </p>
                </div>
              </div>

              <dl class="vault-ledger">
                <div class="vault-ledger__cell">
                  <dt>{{ t("collection.vault.relics") }}</dt>
                  <dd>{{ stats.total }}</dd>
                </div>
                <div class="vault-ledger__cell">
                  <dt>{{ t("collection.vault.distinct") }}</dt>
                  <dd>{{ stats.unique }}</dd>
                </div>
                <div class="vault-ledger__cell">
                  <dt>{{ t("collection.vault.duplicates") }}</dt>
                  <dd>{{ stats.total - stats.unique }}</dd>
                </div>
              </dl>

              <section v-if="completion.total" class="vault-sheet__section">
                <h2 class="vault-kicker">{{ t("collection.vault.completion") }}</h2>
                <RegistrySeal
                  :segments="sealSegments"
                  :caption="t('catalogue.vault.sealOwned')"
                  :size="190"
                  class="vault-sheet__seal"
                />
              </section>

              <section class="vault-sheet__section">
                <h2 class="vault-kicker">{{ t("collection.vault.byTier") }}</h2>
                <ul class="vault-tiers">
                  <li v-if="eventGroups.length">
                    <div class="vault-tier vault-tier--event">
                      <span class="vault-tier__gem" aria-hidden="true"></span>
                      <span class="vault-tier__label">{{ t("cards.eventShort") }}</span>
                      <span class="vault-tier__count"><strong>{{ eventGroups.length }}</strong></span>
                      <span class="vault-tier__bar" aria-hidden="true"><span style="width: 100%"></span></span>
                    </div>
                  </li>
                  <li v-for="row in tierProgress" :key="row.tier">
                    <div class="vault-tier" :class="`vault-tier--${row.key}`">
                      <span class="vault-tier__gem" aria-hidden="true"></span>
                      <span class="vault-tier__label">{{ row.tier }}</span>
                      <span class="vault-tier__count">
                        <strong>{{ row.owned }}</strong><template v-if="row.total"> / {{ row.total }}</template>
                      </span>
                      <span class="vault-tier__bar" aria-hidden="true">
                        <span :style="{ width: `${row.percent}%` }"></span>
                      </span>
                    </div>
                  </li>
                </ul>
              </section>

              <section v-if="!cardSets" class="vault-sheet__section vault-sheet__section--recent">
                <div class="vault-sheet__row">
                  <h2 class="vault-kicker">{{ t("collection.vault.recent") }}</h2>
                  <span v-if="lastDropAgo" class="vault-sheet__meta">{{ lastDropAgo }}</span>
                </div>
                <ul v-if="recentCards.length" class="vault-recent">
                  <li
                    v-for="(card, index) in recentCards"
                    :key="`${card.uid}-${index}`"
                    class="vault-recent__item"
                    :class="`vault-recent__item--${String(card.tier).toLowerCase()}`"
                  >
                    <span class="vault-recent__gem" aria-hidden="true"></span>
                    <span class="vault-recent__name">{{ card.name }}</span>
                    <span v-if="card.foil" class="vault-recent__foil" :title="t('collection.filters.variations.foil')">✦</span>
                  </li>
                </ul>
                <p v-else class="vault-sheet__empty">{{ t("collection.vault.recentEmpty") }}</p>
              </section>

              <section v-if="cardSets && setsTwitchLogin && !archived" class="vault-sheet__section vault-openings" :aria-label="t('collection.opening.listTitle')">
                <div class="vault-sheet__row">
                  <h2 class="vault-kicker">{{ t("collection.opening.listTitle") }}</h2>
                </div>
                <p v-if="openingFailure" class="vault-openings__failure" role="alert">{{ openingFailure }}</p>
                <ul v-if="openings.length" class="vault-openings__list">
                  <li v-for="opening in openings.slice(0, 6)" :key="opening.code">
                    <button type="button" class="vault-openings__item" :class="`vault-openings__item--${opening.best.toLowerCase()}`"
                      :disabled="Boolean(openingBusy)" @click="showOpening(opening.code)">
                      <span class="vault-openings__gem" aria-hidden="true"></span>
                      <span class="vault-openings__what">{{ t("collection.opening.listLine", { packs: opening.packs }, opening.packs) }}</span>
                      <span class="vault-openings__when">{{ openingDate(opening.openedAt) }}</span>
                      <span v-if="opening.foils" class="vault-openings__foils">{{ t("collection.opening.listFoils", { count: opening.foils }, opening.foils) }}</span>
                    </button>
                  </li>
                </ul>
                <p v-else class="vault-sheet__empty">{{ t("collection.opening.listEmpty") }}</p>
              </section>

              <div v-if="!cardSets" class="vault-sheet__actions">
                <RunicButton variant="secondary" size="sm" @click="isHistoryModalOpen = true">
                  {{ t("collection.history.button") }}
                </RunicButton>
              </div>
              <!-- The way into the Marché: a niche of the retable of « Jouer » -->
              <MarketNiche v-if="cardSets && setsLiveAltar && !handheld && !archived" />
            </RunicBox>
          </aside>

          <!-- Le coffre lui-même : onglets de rareté, outils, reliques -->
          <section class="vault__main" :aria-label="t('collection.vault.title')">
            <!-- A closed season: whose collection it was, and that it is read only -->
            <div v-if="archived && archive" class="vault-archive" role="note">
              <span class="vault-archive__numeral" aria-hidden="true">{{ ["", "I", "II", "III", "IV", "V"][archive.season.number] ?? archive.season.number }}</span>
              <div v-if="archive.login" class="vault-archive__text">
                <b>{{ t("collection.archive.title", { number: archive.season.number, login: archive.login }) }}</b>
                <span>{{ archive.season.endedOn ? t("collection.archive.frozen", { date: archiveDate(archive.season.endedOn) }) : t("collection.archive.frozenUndated") }}</span>
              </div>
              <div v-else class="vault-archive__text">
                <b>{{ t("collection.archive.noneTitle", { number: archive.season.number }) }}</b>
                <span>{{ t("collection.archive.none") }}</span>
              </div>
              <dl v-if="archive.login" class="vault-archive__ledger">
                <div><dt>{{ t("collection.archive.registry") }}</dt><dd>{{ archive.completion }} %</dd></div>
                <div><dt>{{ t("collection.archive.foils") }}</dt><dd>{{ archive.foils }}</dd></div>
                <div><dt>{{ t("collection.archive.rank") }}</dt><dd>{{ archive.rank }}<sup>{{ t(archive.rank === 1 ? "ladder.ordinal.first" : "ladder.ordinal.other") }}</sup></dd></div>
              </dl>
            </div>
            <div ref="vaultHead" class="vault__head" :class="{ 'is-stuck': vaultHeadStuck }">
              <RunicTabs
                v-model="selectedTier"
                :tabs="tierTabs"
                :label="t('collection.vault.tabsLabel')"
              />
              <div class="vault-toolbar">
                <div class="vault-toolbar__row">
                  <div class="vault-toolbar__search">
                    <RunicInput
                      v-model="searchQuery"
                      :placeholder="t('catalogue.search.placeholder')"
                      icon="search"
                      size="md"
                      clearable
                    />
                  </div>
                  <div class="vault-toolbar__field">
                    <RunicSelect
                      v-model="selectedCategories"
                      :options="categoryOptions"
                      :placeholder="t('collection.filters.categories')"
                      size="md"
                      :searchable="true"
                      :multiple="true"
                      :max-visible-items="10"
                    />
                  </div>
                  <div class="vault-toolbar__field vault-toolbar__field--narrow">
                    <RunicSelect
                      v-model="selectedVariation"
                      :options="variationOptions"
                      :placeholder="t('collection.filters.variation')"
                      size="md"
                    />
                  </div>
                  <div class="vault-toolbar__field">
                    <RunicSelect
                      v-model="selectedSort"
                      :options="sortOptions"
                      :placeholder="t('collection.filters.sort')"
                      size="md"
                    />
                  </div>
                </div>

                <div class="vault-toolbar__row vault-toolbar__row--meta">
                  <FilterChips
                    v-if="activeChips.length"
                    :chips="activeChips"
                    @remove="removeChip"
                    @clear="clearFilters"
                  />
                  <span v-else class="vault-toolbar__count">
                    {{ t("collection.filters.resultCount", { count: resultCount }, resultCount) }}
                  </span>

                  <div class="vault-toolbar__toggles">
                    <label class="vault-toolbar__toggle">
                      <RunicRadio
                        v-model="showDuplicates"
                        :toggle="true"
                        toggle-color="default"
                        size="sm"
                      />
                      <span>{{ t("collection.filters.showDuplicates") }}</span>
                    </label>
                    <label class="vault-toolbar__toggle">
                      <RunicRadio
                        v-model="showMissing"
                        :toggle="true"
                        toggle-color="default"
                        size="sm"
                      />
                      <span>{{ t("collection.filters.showMissing") }}</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <RunicBox padding="md" attached class="vault__body">
              <div v-if="collectionError" role="alert" class="p-6 text-center">
                <p class="mb-4">{{ t('collection.vault.seasonLoadError') }}</p>
                <RunicButton variant="secondary" size="sm" @click="retrySeason++">
                  {{ t('collection.vault.retry') }}
                </RunicButton>
              </div>
              <CardGrid
                v-else
                virtual
                :grouped-cards="showDuplicates ? undefined : filteredGroupedCards"
                :cards="showDuplicates ? filteredIndividualCards : undefined"
                :empty-message="t('collection.empty')"
                :is-loading="loadingCards"
                :loading-message="t('collection.loading')"
              />
            </RunicBox>
          </section>
        </div>

        <ClientOnly>
          <BoosterOpening v-if="openingShown" :key="openingShown.code" :packs="openingShown.packs" :opened-at="openingShown.openedAt" :code="openingShown.code" @close="closeOpening" />
        </ClientOnly>

        <!-- Booster History Modal -->
        <BoosterHistoryModal
          v-if="!cardSets"
          v-model="isHistoryModalOpen"
          :boosters="boosterHistory"
          :is-loading="isLoadingCollection"
        />
      </div>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.vault-toolbar__toggles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
  margin-left: auto;
}

.vault-toolbar__toggles .vault-toolbar__toggle {
  margin-left: 0;
}

.collection-profile {
  display: flex;
  align-items: center;
  gap: 1rem;
  min-width: 0;
}

.collection-profile__avatar-wrapper {
  position: relative;
  flex-shrink: 0;
  width: 64px;
  height: 64px;
}

.collection-profile__avatar-ring {
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  background: conic-gradient(
    from 0deg,
    rgba(175, 96, 37, 0.7) 0%,
    rgba(175, 96, 37, 0.15) 25%,
    rgba(175, 96, 37, 0.7) 50%,
    rgba(175, 96, 37, 0.15) 75%,
    rgba(175, 96, 37, 0.7) 100%
  );
  animation: ring-rotate 8s linear infinite;
}

@keyframes ring-rotate {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.collection-profile__avatar-ring::before {
  content: "";
  position: absolute;
  inset: 3px;
  border-radius: 50%;
  background: #0a0a0c;
}

.collection-profile__avatar {
  position: relative;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  object-fit: cover;
  z-index: 1;
}

.collection-profile__avatar--initial {
  display: grid;
  place-items: center;
  font-family: "Cinzel", serif;
  font-size: 1.625rem;
  font-weight: 700;
  color: #e8dcc6;
  background: radial-gradient(circle at 50% 35%, #2a2018, #0e0c0a);
}

.collection-profile__identity {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

.collection-profile__name {
  margin: 0;
  overflow: hidden;
  font-family: "Cinzel", serif;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--text-strong);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.collection-profile__role {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin: 0;
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.9375rem;
  font-style: italic;
  color: var(--text-dim);
}

.collection-profile__role span {
  font-size: 0.5rem;
  font-style: normal;
  color: var(--bronze-light);
  opacity: 0.75;
}

@media (prefers-reduced-motion: reduce) {
  .collection-profile__avatar-ring {
    animation: none;
  }
}

/* A closed season (sprint-001): the chapters, and the archive's banner over the grid */
.vault__seasons { margin: 1.2rem auto 1.6rem; }
.vault-archive { display: grid; grid-template-columns: auto 1fr auto; gap: 1.2rem; align-items: center; margin-bottom: 1rem; padding: 1rem 1.2rem;
  background: linear-gradient(90deg, rgba(60, 38, 22, .45), rgba(14, 11, 9, .3)); border-left: 2px solid #c9925a; }
.vault-archive__numeral { color: #f0cf9a; font: 700 2.4rem/1 "Cinzel", serif; text-shadow: 0 0 16px rgba(240, 150, 70, .4); }
.vault-archive__text b { display: block; color: var(--text-strong); font: 700 .95rem "Cinzel", serif; letter-spacing: .03em; }
.vault-archive__text span { color: var(--text-dim); font: italic 1.02rem "Crimson Text", serif; }
.vault-archive__ledger { display: flex; gap: 1.6rem; margin: 0; }
.vault-archive__ledger div { text-align: center; }
.vault-archive__ledger dt { color: #7d705f; font: 700 .56rem "Cinzel", serif; letter-spacing: .18em; text-transform: uppercase; }
.vault-archive__ledger dd { margin: 0; color: var(--text-strong); font: 700 1.4rem "Cinzel", serif; }
.vault-archive__ledger sup { margin-left: .08em; font: italic 600 .5em "Crimson Text", serif; }
@media (max-width: 720px) {
  .vault-archive { grid-template-columns: auto 1fr; }
  .vault-archive__ledger { grid-column: 1 / -1; justify-content: space-around; }
}
</style>
