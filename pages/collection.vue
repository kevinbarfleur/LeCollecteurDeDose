<script setup lang="ts">
import type { Card, CardTier, CardVariation } from "~/types/card";
import { getCardVariation } from "~/types/card";
import {
  useCardGrouping,
  type CardGroupWithVariations,
} from "~/composables/useCardGrouping";
import { useCardSorting, type SortOption } from "~/composables/useCardSorting";
import { mergeUserDataToCards } from "~/utils/dataTransform";
import { allCards } from "~/data/mockCards";

const { t } = useI18n();
const route = useRoute();

useHead({ title: t("meta.collection.title") });

const { loggedIn, user: authUser } = useUserSession();
const { isSupabaseData, isInitializing } = useDataSource();
const { fetchUserCollection, fetchUserCards } = useApi();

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
    if (modal === "history" && loggedIn.value) {
      isHistoryModalOpen.value = true;
    }
  },
  { immediate: true }
);

const user = computed(() => ({
  name: authUser.value?.displayName || "Test User",
  avatar:
    authUser.value?.avatar ||
    "https://static-cdn.jtvnw.net/jtv_user_pictures/default-profile_image-300x300.png",
}));

// Repli sur l'initiale si l'avatar ne charge pas
const profileAvatarFailed = ref(false);
const profileInitial = computed(() => (user.value.name || "?").trim().charAt(0).toUpperCase());

// Fetch real data when using API
const apiCollection = ref<Card[]>([]);
const isLoadingCollection = ref(false);

// Watch for data source changes and fetch accordingly
watch([isSupabaseData, isInitializing, () => authUser.value?.displayName, loggedIn], async ([isSupabase, initializing, displayName, isLoggedIn]) => {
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

const stats = computed(() => {
  const cards = collection.value;
  return {
    total: cards.length,
    unique: groupedCards.value.length,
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
const selectedTier = usePersistedFilter<CardTier | "all">(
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

  collection.value.forEach((card) => {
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
  { value: "foil", label: `✦ ${t("collection.filters.variations.foil")}` },
  { value: "standard", label: t("collection.filters.variations.standard") },
]);

const filteredGroupedCards = computed(() => {
  let groups = groupedCards.value;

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
    groups = groups.filter((g) => g.tier === selectedTier.value);
  }

  // Filter by variation - keep groups that have at least one card of the selected variation
  if (selectedVariation.value !== "all") {
    groups = groups.filter((g) => {
      // Check if any card in the group matches the selected variation
      return g.cards.some((card) => getCardVariation(card) === selectedVariation.value);
    });
  }

  // Apply sorting
  return sortGroupedCards(groups, selectedSort.value as SortOption);
});

const filteredIndividualCards = computed(() => {
  let cards = collection.value;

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
    cards = cards.filter((card) => card.tier === selectedTier.value);
  }

  // Filter by variation
  if (selectedVariation.value !== "all") {
    cards = cards.filter((card) => getCardVariation(card) === selectedVariation.value);
  }

  // Apply sorting
  return sortCards(cards, selectedSort.value as SortOption);
});
</script>

<template>
  <NuxtLayout>
    <div class="page-container">
      <div
        v-if="!loggedIn"
        class="min-h-[60vh] flex items-center justify-center"
      >
        <RunicBox padding="lg" max-width="400px" centered>
          <div class="w-40 h-40 mx-auto mb-6">
            <img
              src="/images/logo.png"
              alt="Logo"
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
            href="/auth/twitch"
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

      <div v-if="loggedIn">
        <div v-if="!isInitializing && !isLoadingCollection" class="mb-8">
          <RunicHeader
            :title="t('collection.title')"
            :subtitle="t('collection.subtitle')"
            attached
          />
          <RunicBox padding="md" attached>
            <div
              class="grid gap-6 md:grid-cols-[auto_1fr_auto] md:items-center"
            >
              <div class="collection-profile">
                <div class="collection-profile__avatar-wrapper">
                  <div class="collection-profile__avatar-ring"></div>
                  <img
                    v-if="!profileAvatarFailed"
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
                <div class="flex flex-col gap-1">
                  <h1
                    class="font-display text-2xl font-semibold text-white/90 tracking-wide m-0"
                  >
                    {{ user.name }}
                  </h1>
                  <div
                    class="flex items-center gap-2 font-body text-sm text-poe-text-muted italic"
                  >
                    <span class="text-[0.5rem] text-accent opacity-70">◆</span>
                    <span>{{ t("collection.profile.role") }}</span>
                    <span class="text-[0.5rem] text-accent opacity-70">◆</span>
                  </div>
                </div>
              </div>

              <div class="collection-main-stats">
                <RunicNumber
                  :value="stats.total"
                  :label="t('collection.stats.cards')"
                  color="default"
                  size="lg"
                />
              </div>

              <div class="collection-tiers">
                <RunicNumber
                  v-for="tier in ['T0', 'T1', 'T2', 'T3'] as const"
                  :key="tier"
                  :value="stats[tier.toLowerCase() as keyof typeof stats]"
                  :label="tier"
                  :color="tier.toLowerCase() as 't0' | 't1' | 't2' | 't3'"
                  size="sm"
                />
              </div>
            </div>
          </RunicBox>
        </div>

        <!-- Filters : une ligne de recherche, une ligne de tri par rareté -->
        <RunicBox padding="md" class="mb-8 filters-sticky">
          <div class="filters-bar">
            <div class="filters-bar__row">
              <div class="filters-bar__search">
                <RunicInput
                  v-model="searchQuery"
                  :placeholder="t('catalogue.search.placeholder')"
                  icon="search"
                  size="md"
                />
              </div>

              <div class="filters-bar__field">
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

              <div class="filters-bar__field filters-bar__field--narrow">
                <RunicSelect
                  v-model="selectedVariation"
                  :options="variationOptions"
                  :placeholder="t('collection.filters.variation')"
                  size="md"
                />
              </div>

              <div class="filters-bar__field filters-bar__field--wide">
                <RunicSelect
                  v-model="selectedSort"
                  :options="sortOptions"
                  :placeholder="t('collection.filters.sort')"
                  size="md"
                />
              </div>
            </div>

            <div class="filters-bar__row filters-bar__row--secondary">
              <RunicRadio
                v-model="selectedTier"
                :options="tierOptions"
                size="md"
              />

              <div class="filters-bar__extras">
                <label class="filters-bar__toggle">
                  <RunicRadio
                    v-model="showDuplicates"
                    :toggle="true"
                    toggle-color="default"
                    size="sm"
                  />
                  <span>{{ t("collection.filters.showDuplicates") }}</span>
                </label>

                <RunicButton
                  variant="ghost"
                  size="sm"
                  :title="t('collection.history.title')"
                  @click="isHistoryModalOpen = true"
                >
                  {{ t('collection.history.button') }}
                </RunicButton>

                <span class="filters-bar__count">
                  {{ t('collection.filters.resultCount', { count: showDuplicates ? filteredIndividualCards.length : filteredGroupedCards.length }) }}
                </span>
              </div>
            </div>

            <FilterChips
              v-if="activeChips.length"
              class="filters-bar__chips"
              :chips="activeChips"
              @remove="removeChip"
              @clear="clearFilters"
            />
          </div>
        </RunicBox>

        <CardGrid
          v-if="!showDuplicates"
          :grouped-cards="filteredGroupedCards"
          :empty-message="t('collection.empty')"
          :is-loading="isInitializing || isLoadingCollection"
          :loading-message="t('collection.loading')"
        />

        <CardGrid
          v-else
          :cards="filteredIndividualCards"
          :empty-message="t('collection.empty')"
          :is-loading="isInitializing || isLoadingCollection"
          :loading-message="t('collection.loading')"
        />

        <!-- Booster History Modal -->
        <BoosterHistoryModal
          v-model="isHistoryModalOpen"
          :boosters="boosterHistory"
          :is-loading="isLoadingCollection"
        />
      </div>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.collection-profile {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.collection-profile__avatar-wrapper {
  position: relative;
  width: 72px;
  height: 72px;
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

.collection-profile__avatar--initial {
  display: grid;
  place-items: center;
  font-family: "Cinzel", serif;
  font-size: 1.75rem;
  font-weight: 700;
  color: #e8dcc6;
  background: radial-gradient(circle at 50% 35%, #2a2018, #0e0c0a);
}

.collection-profile__avatar {
  position: relative;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  object-fit: cover;
  z-index: 1;
}

.collection-main-stats {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.5rem;
  padding: 1rem 0;
  position: relative;
  z-index: 1;
}

@media (min-width: 768px) {
  .collection-main-stats {
    padding: 0 2rem;
    gap: 2rem;
    border-left: 1px solid rgba(50, 48, 45, 0.25);
    border-right: 1px solid rgba(50, 48, 45, 0.25);
  }
}

.collection-tiers {
  display: flex;
  gap: 0.5rem;
  justify-content: center;
  position: relative;
  z-index: 1;
}

@media (min-width: 768px) {
  .collection-tiers {
    justify-content: flex-end;
  }
}

</style>
