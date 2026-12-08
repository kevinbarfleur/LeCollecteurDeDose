<script setup lang="ts">
import { resolveSeasonCard } from "~/utils/staticCardCatalog";
import { REGISTRY_DEFAULT_SET, registryEditions } from "~/utils/registryEditions";
import type { Card, CardVariation } from "~/types/card";
import { TIER_CONFIG, VARIATION_CONFIG, getCardVariation } from "~/types/card";
import { useCardSorting, type SortOption } from "~/composables/useCardSorting";
import { mergeUserDataToCards, sanitizeCardForCatalogue } from "~/utils/dataTransform";

const { t } = useI18n();

useHead({ title: t("meta.catalogue.title") });

const { loggedIn, user: authUser } = useUserSession();
const { isSupabaseData, isInitializing } = useDataSource();
const { fetchUserCollection, fetchUserCards } = useApi();
const { loadCatalogue, getCachedCatalogue, isLoading: isCatalogueLoading } = useCatalogueCache();
const playerOrbs = usePlayerOrbs();

// Fetch real data when using API
const apiAllCards = ref<Card[]>([]);
const apiUserCollection = ref<Card[]>([]);
const isLoadingCatalogue = ref(false);

const config = useRuntimeConfig()
const cardSets = config.public.cardSets
const previewArtwork = cardSets && !config.public.setsTwitchLogin
const route = useRoute()
const router = useRouter()
const setError = ref(false)
const selectedSet = computed(() =>
  registryEditions.find(edition => edition.value === route.query.set && !edition.disabled)?.value ?? REGISTRY_DEFAULT_SET
)

// The editions of the Registry, with their names from the dictionary.
const editionOptions = computed(() => registryEditions.map(({ labelKey, descriptionKey, ...edition }) => ({
  ...edition,
  label: t(labelKey),
  ...(descriptionKey ? { description: t(descriptionKey) } : {}),
})));

function selectSet(set: string | string[]) {
  if (set !== selectedSet.value && registryEditions.some(edition => edition.value === set && !edition.disabled)) {
    void router.push({ query: { ...route.query, set } })
  }
}

if (cardSets) {
  const fetchSeason = useRequestFetch()
  watch([selectedSet, () => authUser.value?.id], async ([set, userId], _, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    isLoadingCatalogue.value = true
    setError.value = false
    apiAllCards.value = []
    apiUserCollection.value = []
    try {
      const result = await fetchSeason('/api/sets/catalog', { query: { set } })
      if (!current) return
      for (const rule of result.cards) {
        const card = resolveSeasonCard(rule)
        if (!card) throw new Error('Unknown card in season')
        const owned = rule.normal + rule.foil + (rule.synthesised ?? 0) > 0
        apiAllCards.value.push(userId ? sanitizeCardForCatalogue(card, owned) : card)
        if (owned) apiUserCollection.value.push({ ...card, foil: rule.foil > 0, synthesised: rule.synthesised > 0 })
      }
    } catch {
      if (current) { setError.value = true; apiAllCards.value = []; apiUserCollection.value = [] }
    } finally {
      if (current) isLoadingCatalogue.value = false
    }
  }, { immediate: true })
} else {
  // Load catalogue data once on mount (cached, only fetches once per page session)
  onMounted(async () => {
    if (isSupabaseData.value && !isInitializing.value) {
      isLoadingCatalogue.value = true;
      try {
        // Load catalogue from cache (or fetch if cache is empty)
        // Pass userId to limit information for non-owned cards
        const userId = loggedIn.value ? authUser.value?.id : undefined;
        const cachedCards = await loadCatalogue(false, userId);
        if (cachedCards) {
          apiAllCards.value = cachedCards;
        } else {
          // No data from API
          apiAllCards.value = [];
        }
      } catch (error) {
        // Try to use cached data on error
        const cached = getCachedCatalogue();
        apiAllCards.value = cached || [];
      } finally {
        isLoadingCatalogue.value = false;
      }
    }
  });

  // Watch for data source changes - reload data when switching between API and test
  watch([isSupabaseData, isInitializing], async ([isSupabase, initializing]) => {
    // Don't do anything while initializing
    if (initializing) {
      return;
    }

    // Always load catalogue data (works for both API and test mode)
    // Pass userId to limit information for non-owned cards
    isLoadingCatalogue.value = true;
    try {
      const userId = loggedIn.value ? authUser.value?.id : undefined;
      const cachedCards = await loadCatalogue(false, userId);
      if (cachedCards) {
        apiAllCards.value = cachedCards;
      } else {
        apiAllCards.value = [];
      }
    } catch (error) {
      const cached = getCachedCatalogue();
      apiAllCards.value = cached || [];
    } finally {
      isLoadingCatalogue.value = false;
    }
  });

  // Watch for login/logout changes - reload catalogue with appropriate data limitation
  watch([loggedIn, () => authUser.value?.id], async ([isLoggedIn, userId]) => {
    if (isSupabaseData.value && !isInitializing.value) {
      isLoadingCatalogue.value = true;
      try {
        // Force refresh to get correct limited/unlimited data based on login status
        const currentUserId = isLoggedIn ? userId : undefined;
        const cachedCards = await loadCatalogue(true, currentUserId);
        if (cachedCards) {
          apiAllCards.value = cachedCards;
        } else {
          apiAllCards.value = [];
        }
      } catch (error) {
        const cached = getCachedCatalogue();
        apiAllCards.value = cached || [];
      } finally {
        isLoadingCatalogue.value = false;
      }
    }
  });

  // Watch for user collection changes (this can change, so we always fetch it)
  watch([loggedIn, () => authUser.value?.displayName, isSupabaseData, isInitializing],
    async ([isLoggedIn, displayName, isApi, initializing]) => {
      // Don't do anything while initializing
      if (initializing) {
        return;
      }

      // Always fetch user collection if logged in (works for both API and test mode)
      if (isLoggedIn && displayName) {
        try {
          const [userCollectionData, userCardsData] = await Promise.all([
            fetchUserCollection(displayName),
            fetchUserCards(displayName),
          ]);

          if (typeof userCollectionData?.vaalOrbs === "number") playerOrbs.value = userCollectionData.vaalOrbs;
          if (userCollectionData || userCardsData) {
            apiUserCollection.value = mergeUserDataToCards(
              userCollectionData || {},
              userCardsData || null,
              displayName
            );
          } else {
            apiUserCollection.value = [];
          }
        } catch (error) {
          apiUserCollection.value = [];
        }
      } else {
        apiUserCollection.value = [];
      }
    },
    { immediate: true }
  );

  // Also watch for catalogue loading state
  watch(isCatalogueLoading, (loading) => {
    if (loading && isSupabaseData.value) {
      isLoadingCatalogue.value = true;
    }
  });

}

const currentAllCards = computed(() => {
  return apiAllCards.value;
});

const currentUserCollection = computed(() => {
  return apiUserCollection.value;
});

const ownedCardsWithBestVariation = computed(() => {
  const map = new Map<
    string,
    { owned: boolean; bestVariation: CardVariation | null; card: Card | null }
  >();

  currentAllCards.value.forEach((card) => {
    map.set(card.id, { owned: false, bestVariation: null, card: null });
  });

  currentUserCollection.value.forEach((card) => {
    const variation: CardVariation = getCardVariation(card);
    const existing = map.get(card.id);

    if (existing) {
      existing.owned = true;

      if (
        !existing.bestVariation ||
        VARIATION_CONFIG[variation].priority <
          VARIATION_CONFIG[existing.bestVariation].priority
      ) {
        existing.bestVariation = variation;
        existing.card = card;
      }
    }
  });

  return map;
});

const ownedCardIds = computed(() =>
  Array.from(ownedCardsWithBestVariation.value.entries())
    .filter(([_, data]) => data.owned)
    .map(([id]) => id)
);

// Persisted filters (stored in sessionStorage)
const searchQuery = usePersistedFilter("catalogue_search", "");
const selectedTier = usePersistedFilter<CardTier | "all">(
  "catalogue_tier",
  "all"
);
const selectedCategories = usePersistedFilter<string[]>(
  "catalogue_categories",
  []
);
const selectedSort = usePersistedFilter("catalogue_sort", "rarity-asc");

// Possédées / manquantes : savoir d'un coup d'œil ce qu'il reste à arracher
const selectedOwnership = usePersistedFilter<"all" | "owned" | "missing">("catalogue_ownership", "all");
const ownershipOptions = computed(() => {
  const owned = ownedCardIds.value.length;
  const total = currentAllCards.value.length;
  return [
    { value: "all", label: t("catalogue.ownership.all"), color: "default" },
    { value: "owned", label: `${t("catalogue.ownership.owned")} · ${owned}`, color: "default" },
    { value: "missing", label: `${t("catalogue.ownership.missing")} · ${Math.max(0, total - owned)}`, color: "default" },
  ];
});

// Filtres actifs affichés en puces
const activeChips = computed(() => {
  const chips: { key: string; label: string }[] = [];
  if (searchQuery.value) chips.push({ key: "search", label: `« ${searchQuery.value} »` });
  for (const category of selectedCategories.value) {
    const opt = categoryOptions.value.find((o) => o.value === category);
    chips.push({ key: `category:${category}`, label: opt?.label || category });
  }
  return chips;
});

function removeChip(key: string) {
  if (key === "search") searchQuery.value = "";
  else if (key.startsWith("category:")) {
    const category = key.slice("category:".length);
    selectedCategories.value = selectedCategories.value.filter((c) => c !== category);
  }
}

function clearFilters() {
  searchQuery.value = "";
  selectedCategories.value = [];
  selectedTier.value = "all";
  selectedOwnership.value = "all";
}

// Use shared sorting composable
const { sortCards, SORT_OPTIONS: sortOptions } = useCardSorting();

// Extract unique categories from all cards with count
const categoryOptions = computed(() => {
  const categoryMap = new Map<string, number>();

  currentAllCards.value.forEach((card) => {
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

const filteredCards = computed(() => {
  let cards = currentAllCards.value.map((card) => {
    const ownedData = ownedCardsWithBestVariation.value.get(card.id);

    if (ownedData?.owned && ownedData.card) {
      return ownedData.card;
    }

    return card;
  });

  // Filter by search query - only return owned cards when searching
  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase();
    cards = cards.filter((card) => {
      // Must be owned to appear in search results
      const isOwned = ownedCardIds.value.includes(card.id);
      if (!isOwned && !previewArtwork) return false;

      // Then match the search query
      return (
        card.name.toLowerCase().includes(query) ||
        card.itemClass.toLowerCase().includes(query)
      );
    });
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

  // Filter by ownership
  if (loggedIn.value && selectedOwnership.value !== "all") {
    const owned = new Set(ownedCardIds.value);
    cards = cards.filter((card) => (selectedOwnership.value === "owned") === owned.has(card.id));
  }

  // Apply sorting
  return sortCards(cards, selectedSort.value as SortOption);
});

const catalogueTotal = computed(() => currentAllCards.value.length);

// ---------------------------------------------------------------------------
// Registre : sceau de progression, onglets de rareté
// ---------------------------------------------------------------------------
const TIERS = ["T0", "T1", "T2", "T3"] as const;

const tierProgress = computed(() => {
  const owned = new Set(ownedCardIds.value);
  return TIERS.map((tier) => {
    const cards = currentAllCards.value.filter((c) => c.tier === tier);
    const ownedCount = cards.filter((c) => owned.has(c.id)).length;
    return {
      tier,
      key: tier.toLowerCase(),
      owned: ownedCount,
      total: cards.length,
    };
  });
});

const sealSegments = computed(() =>
  tierProgress.value.map((row) => ({ key: row.key, total: row.total, owned: row.owned }))
);

const rarityBreakdown = computed(() => tierProgress.value.map((row) => {
  const count = loggedIn.value ? row.owned : row.total;
  const target = loggedIn.value ? row.total : catalogueTotal.value;
  return { ...row, progress: target > 0 ? count / target : 0 };
}));

const tierTabs = computed(() => {
  const countFor = (row: { owned: number; total: number }) =>
    loggedIn.value && selectedOwnership.value === "owned"
      ? row.owned
      : loggedIn.value && selectedOwnership.value === "missing"
        ? row.total - row.owned
        : row.total;
  const all = tierProgress.value.reduce(
    (acc, row) => ({ owned: acc.owned + row.owned, total: acc.total + row.total }),
    { owned: 0, total: 0 }
  );
  return [
    { value: "all", label: t("catalogue.vault.tabAll"), count: countFor(all) },
    ...tierProgress.value.map((row) => ({
      value: row.tier,
      label: row.tier,
      color: row.key,
      count: countFor(row),
    })),
  ];
});


const vaultHead = ref<HTMLElement | null>(null);
const vaultHeadStuck = useStuck(vaultHead);
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide">
      <div class="vault">
        <RunicHeader
          :title="t('catalogue.title')"
          :subtitle="t('catalogue.subtitle')"
          class="vault__header"
        />

        <p v-if="setError" role="alert">{{ t("catalogue.setError") }}</p>
        <div class="vault__layout">
          <!-- Progression du Registre -->
          <aside class="vault__sidebar" :aria-label="t('catalogue.vault.sheet')">
            <RunicBox padding="md" class="vault-sheet">
              <RunicSelect
                v-if="cardSets"
                class="vault-sheet__edition"
                :label="t('catalogue.editions.label')"
                size="sm"
                :options="editionOptions"
                :model-value="selectedSet"
                @update:model-value="selectSet"
              />
              <p v-else class="vault-kicker">
                {{ loggedIn ? t("catalogue.vault.sheet") : t("catalogue.vault.sheetGuest") }}
              </p>

              <RegistrySeal
                :segments="sealSegments"
                :size="200"
                :show-owned="loggedIn"
                :caption="loggedIn ? t('catalogue.vault.sealOwned') : t('catalogue.vault.sealGuest')"
              />

              <section v-if="catalogueTotal" class="vault-sheet__section vault-rarity">
                <h2 class="vault-kicker">
                  {{ loggedIn ? t("catalogue.vault.byTierOwned") : t("collection.vault.byTier") }}
                </h2>
                <ul class="vault-rarity__rows" role="list">
                  <li v-for="row in rarityBreakdown" :key="row.tier" class="vault-rarity__row"
                    :class="`vault-tier--${row.key}`">
                    <span class="vault-rarity__tier">{{ row.tier }}</span>
                    <span class="vault-rarity__count">
                      <template v-if="loggedIn">
                        <strong>{{ row.owned }}</strong><span aria-hidden="true"> / </span><span class="sr-only"> {{ t("catalogue.vault.outOf") }} </span>{{ row.total }}
                      </template>
                      <strong v-else>{{ row.total }}</strong>
                    </span>
                    <span class="vault-rarity__track" aria-hidden="true">
                      <span :style="{ width: `${row.progress * 100}%` }"></span>
                    </span>
                  </li>
                </ul>
              </section>

              <section v-if="!loggedIn && !previewArtwork" class="vault-sheet__section vault-sheet__guest">
                <p>{{ t("catalogue.vault.guest") }}</p>
                <RunicButton
                  :href="cardSets ? '/auth/twitch/start' : '/auth/twitch'"
                  :external="cardSets"
                  variant="twitch"
                  icon="twitch"
                  size="sm"
                >
                  {{ t("catalogue.auth.button") }}
                </RunicButton>
              </section>
            </RunicBox>
          </aside>

          <section class="vault__main" :aria-label="t('catalogue.title')">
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
                      :placeholder="t('catalogue.filters.categories')"
                      size="md"
                      :searchable="true"
                      :multiple="true"
                      :max-visible-items="10"
                    />
                  </div>
                  <div class="vault-toolbar__field">
                    <RunicSelect
                      v-model="selectedSort"
                      :options="sortOptions"
                      :placeholder="t('catalogue.filters.sort')"
                      size="md"
                    />
                  </div>
                </div>

                <div class="vault-toolbar__row vault-toolbar__row--meta">
                  <RunicRadio
                    v-if="loggedIn"
                    v-model="selectedOwnership"
                    :options="ownershipOptions"
                    size="sm"
                  />
                  <FilterChips
                    v-if="activeChips.length"
                    :chips="activeChips"
                    @remove="removeChip"
                    @clear="clearFilters"
                  />
                  <span class="vault-toolbar__count vault-toolbar__count--end">
                    {{ t("collection.filters.resultCount", { count: filteredCards.length }) }}
                  </span>
                </div>
              </div>
            </div>

            <RunicBox padding="md" attached class="vault__body">
              <CardGrid
                :cards="filteredCards"
                virtual
                :owned-card-ids="previewArtwork ? undefined : ownedCardIds"
                :empty-message="t('catalogue.empty')"
                :is-loading="(!cardSets && isInitializing) || isLoadingCatalogue"
                :loading-message="t('catalogue.loading')"
              />
            </RunicBox>
          </section>
        </div>
      </div>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.vault-sheet__edition {
  margin-bottom: 0.9rem;
}

.vault-sheet__edition :deep(.runic-select__label) {
  color: var(--bronze-light);
  font-size: 0.6875rem;
  letter-spacing: 0.14em;
}

.vault-sheet__edition :deep(.runic-select__trigger) {
  background: linear-gradient(180deg, #241c16, #17130f);
  border-color: #594330;
  box-shadow: inset 0 1px 0 #3d2e21;
  color: var(--text-strong);
}

.vault-sheet__edition :deep(.runic-select__trigger:is(:hover, :focus-visible, [aria-expanded="true"])) {
  border-color: var(--bronze-light);
}

.vault-sheet__edition :deep(.runic-select__trigger:focus-visible) {
  outline: 2px solid var(--bronze-glow);
  outline-offset: 2px;
}

.vault-rarity__rows {
  display: grid;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.vault-rarity__row {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: baseline;
  gap: 0.25rem 0.65rem;
  padding: 0.3rem 0.55rem 0.55rem;
  background: linear-gradient(100deg, rgba(var(--tier), 0.1), transparent 68%);
  border: 1px solid rgba(var(--tier), 0.16);
  border-radius: var(--mat-radius-sm);
}

.vault-rarity__tier {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  color: rgb(var(--tier));
  font: 700 0.75rem "Cinzel", serif;
  letter-spacing: 0.07em;
}

.vault-rarity__tier::before {
  content: "";
  width: 0.35rem;
  height: 0.35rem;
  transform: rotate(45deg);
  background: linear-gradient(135deg, #f4e6d2, rgb(var(--tier)) 65%);
  box-shadow: 0 0 6px rgba(var(--tier), 0.45);
}

.vault-rarity__count {
  grid-column: 3;
  font: 500 0.9rem "Crimson Text", serif;
  font-variant-numeric: tabular-nums;
  color: var(--text-dim);
}

.vault-rarity__count strong {
  color: var(--text-strong);
  font-weight: 700;
}

.vault-rarity__track {
  grid-column: 1 / -1;
  height: 4px;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.55);
  border-radius: 1px;
  box-shadow: inset 0 1px 1px rgba(0, 0, 0, 0.75), 0 1px 0 rgba(var(--tier), 0.18);
}

.vault-rarity__track > span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, rgba(var(--tier), 0.56), rgb(var(--tier)));
  box-shadow: inset 0 1px 0 rgba(255, 233, 203, 0.23);
}
</style>
