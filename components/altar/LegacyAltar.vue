<script setup lang="ts">
import type { ActivityLog } from '~/types/database';
import AltarGlitch from "~/components/altar/AltarGlitch.vue";
import AltarRunes from "~/components/altar/AltarRunes.vue";
import AltarClosed from "~/components/altar/AltarClosed.vue";
import type { Card, CardTier, CardVariation } from "~/types/card";
import type { AltarTestCard } from "~/types/altarTest";
import { TIER_CONFIG, isCardFoil, isCardSynthesised, isCardCorrupted, isCardFinal } from "~/types/card";
import type { VaalOutcome, FoilVaalOutcome, AnyVaalOutcome, VaalOutcomeRequest, VaalOutcomeResponse } from "~/types/vaalOutcome";
import {
  rollVaalOutcome,
  rollFoilVaalOutcome,
  getShareModalContent,
  getForcedOutcomeOptions,
  FOIL_VAAL_OUTCOMES,
  VAAL_OUTCOMES,
} from "~/types/vaalOutcome";
import { useVaalProcessingAnimation } from "~/composables/useVaalProcessingAnimation";
import gsap from "gsap";
import { useResizeObserver } from "@vueuse/core";
import html2canvas from "html2canvas";
import { useReplayRecorder } from "~/composables/useReplayRecorder";
import { useAltarEffects } from "~/composables/useAltarEffects";
import { useAltarAura } from "~/composables/useAltarAura";
import { useVaalOutcomes, type OutcomeResult } from "~/composables/useVaalOutcomes";
import {
  useCardGrouping,
  type CardGroupWithVariations,
  type VariationGroup,
} from "~/composables/useCardGrouping";
import { useDisintegrationEffect } from "~/composables/useDisintegrationEffect";
import { useVaalOrbsPhysics, type OrbPosition } from "~/composables/useVaalOrbsPhysics";
import { useCollectionSync } from "~/composables/useCollectionSyncStore";
import { useSyncQueue } from "~/composables/useSyncQueueStore";
import { useAltarDebug } from "~/composables/useAltarDebug";
import { transformUserCollectionToCards } from "~/utils/dataTransform";
import { logCollectionState, logCollectionStateComparison } from "~/utils/collectionLogger";
import { showReloadModal } from "~/composables/useReloadModal";
import { playVaalAsh } from "~/utils/vaalAsh";
import { playVaalScreenGlitch } from "~/utils/vaalScreenGlitch";
import { playSealSacrifice } from "~/utils/altar3d/sacrifice";
import { clearSealBrand, playSealBrand } from "~/utils/altar3d/brand";
import { onSeal, sealIsReady } from "~/utils/altar3d/signals";
import { logAltarAction, createAltarState } from "~/services/diagnosticLogger.service";
import { getUserBuffs, consumeUserBuff } from "~/services/supabase-collection.service";
import type { VaalOutcomeType } from "~/types/diagnostic";

const props = defineProps<{
  referenceCards?: Card[];
  showcaseDemo?: boolean;
  vaalStudy?: boolean;
  carvedSocket?: boolean;
  /** Dev study of the corrupted finish (pages/autel-corrompue.vue): while set, a Vaal on a card that
   *  is not foil corrupts it, as its third Vaal of too many would. */
  forceCorruption?: boolean;
  /** Dev lab only: the seal is rendered in 3D from the same SVG. */
  adminTestCards?: AltarTestCard[];
  seasonPractice?: boolean;
  seasonCards?: Card[];
  seasonCatalogue?: Card[];
  seasonDemo?: boolean;
  seasonLoading?: boolean;
  seasonFailed?: boolean;
  seasonCanForce?: boolean;
  seasonLive?: boolean;
  seasonBalance?: number;
  seasonCanPlayLive?: boolean;
  seasonReplay?: { outcome: AnyVaalOutcome; newCard?: import('~/types/vaalOutcome').VaalOutcomeNewCard };
  // The Temple reuses this Altar: its own titles, its own corruption, no orbs for the players.
  headerTitle?: string;
  headerSubtitle?: string;
  offeringHint?: string;
  /** Replaces the corruption of the live Altar (the Temple sacrifice). */
  seasonCorrupt?: (card: Card, forced?: AnyVaalOutcome) => Promise<{ outcome: AnyVaalOutcome; vaalOrbs: number; newCard?: import('~/types/vaalOutcome').VaalOutcomeNewCard }>;
  /** Hides the Vaal Orbs: players of the Temple only place a card. (A boolean prop that is left
   *  out reads as false, so the default must be "shown".) */
  seasonHideOrbs?: boolean;
  /** The orbs stay in the box (the doors of the Temple are still open). */
  seasonOrbsLocked?: boolean;
  /** The card on the Altar can no longer change (the doors are closed). */
  seasonLocked?: boolean;
  /** The card to put back on the Altar when the page opens. */
  seasonInitial?: { uid: number; foil: boolean; synthesised?: boolean };
  /** The outcome may be forced even on the live Altar (the Temple in development). */
  seasonForceLive?: boolean;
  /** Vaal Priest: the saved card, held for the Vaal; while set, it is the only card offered. */
  seasonOnly?: { uid: number; foil: boolean } | null;
}>();
const emit = defineEmits<{
  restart: []; retry: []; 'toggle-live': []; offering: [card: Card | null];
  // After a failed real corruption: read the reserve again from the server, keeping the verdict shown.
  resync: [];
  // A real corruption of the season Altar, with what the server says about the gauge and passives.
  corrupted: [result: SeasonCorruption];
}>();
type SeasonCorruption = {
  outcome: AnyVaalOutcome; vaalOrbs: number; newCard?: import('~/types/vaalOutcome').VaalOutcomeNewCard;
  noBalls?: import('~/types/noBalls').NoBallsDrop | null; shielded?: string | null; warded?: boolean; reprieveId?: string | null;
  /** The Vaal ended a series of « rien »: the card is corrupted (db/neon/036). */
  corrupted?: boolean;
  /** The series of « rien » of this card after the Vaal, null when it did not count. */
  streak?: number | null;
};
// The No Balls drop of the last real corruption, shown under its verdict.
const lastNoBallsDrop = shallowRef<import('~/types/noBalls').NoBallsDrop | null>(null);
const reference = import.meta.dev && Boolean(props.referenceCards?.length);
const adminTest = props.adminTestCards !== undefined;
const showcaseDemo = adminTest && props.showcaseDemo === true;
const season = adminTest || Boolean(props.seasonPractice);
const practice = reference || season;
const vaalStudy = season || (reference && props.vaalStudy);
const carvedSocket = vaalStudy && props.carvedSocket;
// The Vaal seal of the season is the 3D one, everywhere (the Altar, the Temple, the replays, the
// home page, the admin's test). Loaded on its own, so that Three.js stays out of the other pages.
const seal3d = vaalStudy;
const AltarVaalSeal3D = defineAsyncComponent(() => import("~/components/altar/AltarVaalSeal3D.vue"));
const showVerdicts = !reference || vaalStudy;
const isLiveAltar = computed(() => !adminTest && Boolean(props.seasonLive));
const canToggleLive = computed(() => !adminTest && Boolean(props.seasonCanPlayLive));
const canForceOutcome = computed(() => adminTest || reference || (season && (!isLiveAltar.value || props.seasonForceLive) && props.seasonCanForce));
const testCardById = new Map((props.adminTestCards ?? []).map(card => [card.id, card]));
const testEditions = new Map((props.adminTestCards ?? []).map(card => [
  card.setId, card.setId === "poe1" ? "Path of Exile 1" : card.setId === "poe2" ? "Path of Exile 2" : card.setLabel,
]));
const testEdition = ref("");
const { t } = useI18n();
const testEditionOptions = [{ value: "all", label: t("altar.test.allEditions") },
  ...Array.from(testEditions, ([value, label]) => ({ value, label })),
];
const { setsTwitchLogin } = useRuntimeConfig().public;

// ==========================================
// ALTAR OPEN/CLOSED STATE (Real-time from Supabase)
// ==========================================
const { altarOpen, isLoading: isLoadingSettings, activityLogsEnabled } = practice
  ? { altarOpen: ref(true), isLoading: ref(false), activityLogsEnabled: ref(false) }
  : useAppSettings();

if (!showcaseDemo) useHead({ title: adminTest ? t("altar.test.pageTitle") : t("meta.altar.title") });

const { loggedIn: sessionLoggedIn, user: sessionUser } = useUserSession();
const loggedIn = computed(() => practice || sessionLoggedIn.value);
const authUser = computed(() => practice ? null : sessionUser.value);
const { isSupabaseData, isInitializing } = useDataSource();
const { fetchUserCollection } = useApi();
const { syncCollectionToApi, updateCardCounts, isSyncing: isCollectionSyncing } = useCollectionSync();

const user = computed(() => ({
  name: authUser.value?.displayName || "Guest",
  avatar:
    authUser.value?.avatar ||
    "https://static-cdn.jtvnw.net/jtv_user_pictures/default-profile_image-300x300.png",
}));

// ==========================================
// USER DATA - Vaal Orbs & Collection (Local Session Copy)
// ==========================================

// Vaal Orbs - loaded from API (starts at 0, updated after API load)
const vaalOrbs = ref(isLiveAltar.value ? props.seasonBalance ?? 0 : practice ? 8 : 0);
watch(() => props.seasonBalance, value => {
  if (isLiveAltar.value) vaalOrbs.value = value ?? 0;
});

// Le compteur de la barre de navigation suit la réserve de l'Autel, et la saison quand on joue pour de vrai
const playerOrbs = usePlayerOrbs();
watch(vaalOrbs, (value) => {
  if (!practice || isLiveAltar.value) playerOrbs.value = value;
});

// The season's latest Vaals (the legacy live feed does not exist in season mode), read again after
// each real corruption so that the player sees their own at once.
const seasonChronicle = season && !adminTest ? useFetch<ActivityLog[]>('/api/sets/chronicle', { server: false }) : null;
const chronicleLogs = computed(() => seasonChronicle ? seasonChronicle.data.value ?? [] : null);

// Local session copy of the collection - persists during the session
const localCollection = ref<Card[]>(props.adminTestCards?.flatMap(card => [
  { ...card, foil: false, synthesised: false, variation: undefined },
  { ...card, uid: card.uid + 0.5, foil: true, synthesised: false, variation: undefined },
  { ...card, uid: card.uid + 0.75, foil: false, synthesised: true, variation: undefined },
]) ?? (props.seasonCards ?? props.referenceCards ?? []).map(card => ({ ...card })));
const loadingLegacyCollection = ref(false);
const isLoadingCollection = computed(() => season ? Boolean(props.seasonLoading) : loadingLegacyCollection.value);
const isReloadingCollection = ref(false);

// Diagnostic logging: store state before action
const diagnosticStateBefore = ref<ReturnType<typeof createAltarState> | null>(null);
const diagnosticCardInfo = ref<{ id?: string; tier?: string; foil?: boolean } | null>(null);

// Atlas Influence buff - single-use foil boost for altar
const atlasInfluenceBuff = ref<{ foilBoost: number } | null>(null);

// Load collection from API or test data
const loadCollection = async () => {
  if (practice) return;
  if (!loggedIn.value || !authUser.value?.displayName) {
    // Not logged in, can't load collection
    localCollection.value = [];
    vaalOrbs.value = 0;
    return;
  }

  loadingLegacyCollection.value = true;
  try {
    // Parallelize collection and buffs loading for better performance
    const username = authUser.value.displayName;
    const [userCollectionData, buffs] = await Promise.all([
      fetchUserCollection(username),
      getUserBuffs(username).catch(err => {
        console.warn('[Altar] Failed to load buffs:', err);
        return null;
      })
    ]);

    if (userCollectionData) {
      // Transform API data to Card[]
      const userLower = username.toLowerCase()
      const collectionWrapper = { [userLower]: userCollectionData }
      // Log collection state BEFORE loading (if we have a previous state)
      const collectionBeforeLoad = localCollection.value.length > 0
        ? JSON.parse(JSON.stringify(localCollection.value)) as Card[]
        : [];
      const vaalOrbsBeforeLoad = vaalOrbs.value;

      localCollection.value = transformUserCollectionToCards(
        collectionWrapper,
        username
      );

      // Extract vaalOrbs - use the value from API, not the local optimistic value
      const apiVaalOrbs = typeof userCollectionData.vaalOrbs === 'number' ? userCollectionData.vaalOrbs : 0;
      vaalOrbs.value = apiVaalOrbs;

      // Log collection state AFTER loading
      if (collectionBeforeLoad.length > 0) {
        logCollectionStateComparison(
          'LoadCollection: Comparison',
          collectionBeforeLoad,
          vaalOrbsBeforeLoad,
          localCollection.value,
          vaalOrbs.value,
          { source: 'API' }
        );
      } else {
        logCollectionState('LoadCollection: After (initial load)', localCollection.value, vaalOrbs.value, {
          source: 'API',
        });
      }

      if (localCollection.value.length === 0) {
        // Collection is empty - this is logged by collectionLogger
      }

      // Process Atlas Influence buff (loaded in parallel above)
      if (buffs?.atlas_influence?.type === 'single_use') {
        atlasInfluenceBuff.value = { foilBoost: buffs.atlas_influence.data?.foil_boost || 0.10 };
        console.log('[Altar] Atlas Influence buff loaded:', atlasInfluenceBuff.value);
      } else {
        atlasInfluenceBuff.value = null;
      }
    } else {
      localCollection.value = [];
      vaalOrbs.value = 0;
      atlasInfluenceBuff.value = null;
    }
  } catch (error) {
    // Error loading collection - logged by error handling
    localCollection.value = [];
    vaalOrbs.value = 0;
    atlasInfluenceBuff.value = null;
  } finally {
    loadingLegacyCollection.value = false;
  }
};

// Watch for data source changes and reload collection
// Use a debounced approach to avoid multiple rapid calls
let loadCollectionTimeout: ReturnType<typeof setTimeout> | null = null
watch([isSupabaseData, isInitializing, () => authUser.value?.displayName, loggedIn], async ([isSupabase, initializing, displayName, isLoggedIn]) => {
  if (practice) return;
  // Don't reload while initializing
  if (initializing) {
    return;
  }
  
  // Clear any pending load
  if (loadCollectionTimeout) {
    clearTimeout(loadCollectionTimeout)
  }
  
  // Debounce collection loading to avoid multiple rapid calls
  loadCollectionTimeout = setTimeout(async () => {
    // Reload collection when data source changes or user changes
    if (isLoggedIn && displayName) {
      await loadCollection();
    }
  }, 100) // 100ms debounce
}, { immediate: false });

// Initialize collection on mount
onMounted(async () => {
  if (practice) return;
  // Wait for initialization to complete
  if (isInitializing.value) {
    await new Promise<void>((resolve) => {
      const unwatch = watch(isInitializing, (init) => {
        if (!init) {
          unwatch();
          loadCollection();
          resolve();
        }
      });
    });
  } else {
    await loadCollection();
  }
  
  // Listen for vaalOrbs updates from admin page (test mode only)
  if (!isSupabaseData.value && import.meta.client) {
    window.addEventListener('altar:updateVaalOrbs', ((e: CustomEvent<{ value: number }>) => {
      vaalOrbs.value = e.detail.value;
    }) as EventListener);
  }
});

onBeforeUnmount(() => {
  detachOrbDragListeners();
  if (loadCollectionTimeout) clearTimeout(loadCollectionTimeout);
  if (isRecording.value) {
    cancelRecording();
  }
  const appWrapper = showcaseDemo ? null : document.getElementById("app-wrapper");
  if (appWrapper) {
    appWrapper.classList.remove("earthquake-global");
  }
  if (!showcaseDemo) {
    // Clean up scroll lock classes
    document.documentElement.classList.remove("no-scroll-during-drag");
    document.body.classList.remove("no-scroll-during-drag");
  }
  
  // Remove event listener
  if (import.meta.client) {
    window.removeEventListener('altar:updateVaalOrbs', (() => {}) as EventListener);
  }
});

// User's collection - points to local session copy
const collection = computed(() => props.seasonOnly
  ? localCollection.value.filter(card => Math.floor(card.uid) === props.seasonOnly!.uid && Boolean(card.foil) === props.seasonOnly!.foil && !card.synthesised)
  : localCollection.value);

// ==========================================
// CARD GROUPING WITH VARIATIONS
// ==========================================

const { groupedCards } = useCardGrouping(collection, {
  sortByNameWithinTier: true,
});

// Card options grouped by tier (includes all variations: standard, foil, synthesised)
const cardOptionsByTier = computed(() => {
  const tiers: Record<CardTier, { value: string; label: string; description?: string; count: number; hasFoil: boolean; hasSynthesised: boolean; standardCount: number; foilCount: number; synthesisedCount: number }[]> = {
    T0: [],
    T1: [],
    T2: [],
    T3: [],
  };

  groupedCards.value.forEach((group) => {
    const testCard = testCardById.get(group.cardId);
    if (adminTest && testEdition.value && testCard?.setId !== testEdition.value) return;

    // Get all variations
    const standardVariation = group.variations.find(v => v.variation === 'standard');
    const foilVariation = group.variations.find(v => v.variation === 'foil');
    const synthesisedVariation = group.variations.find(v => v.variation === 'synthesised');

    const standardCount = standardVariation?.count || 0;
    const foilCount = foilVariation?.count || 0;
    const synthesisedCount = synthesisedVariation?.count || 0;
    const totalCount = standardCount + foilCount; // Don't count synthesised (can't be vaaled)

    // Allow inspecting synthesised copies by themselves in the administrator's test.
    if (totalCount > 0 || (adminTest && synthesisedCount > 0)) {
      tiers[group.tier].push({
        value: group.cardId,
        label: group.name,
        description: testCard && testEditions.get(testCard.setId),
        count: totalCount,
        hasFoil: foilCount > 0,
        hasSynthesised: synthesisedCount > 0,
        standardCount,
        foilCount,
        synthesisedCount,
      });
    }
  });

  // Sort each tier by count (duplicates first), then by name
  for (const tier of Object.keys(tiers) as CardTier[]) {
    tiers[tier].sort((a, b) => {
      // First sort by count descending (most duplicates first)
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      // Then alphabetically by name
      return a.label.localeCompare(b.label);
    });
  }

  return tiers;
});

// ==========================================
// ALTAR STATE
// ==========================================

const selectedCardId = ref<string>("");
const selectedVariation = ref<CardVariation>("standard");
// A finish asked for before the card lands (the Temple puts a placed foil back on the Altar).
let preferredVariation: CardVariation | undefined;

// Tier tabs UI state
const selectedTier = ref<CardTier | "all">(
  adminTest ? "all" : season ? groupedCards.value[0]?.tier ?? "T0" : "T0"
);
const selectedCardInTier = ref<string>('');

// Tier tab options for RunicRadio (with counts in label)
const tierTabOptions = computed(() => {
  const tiers: CardTier[] = ['T0', 'T1', 'T2', 'T3'];
  const options = tiers.map(tier => {
    const count = cardOptionsByTier.value[tier].length;
    return {
      value: tier,
      label: count > 0 && !adminTest ? `${tier} (${count})` : tier,
      color: tier.toLowerCase(), // t0, t1, t2, t3 for RunicRadio styling
    };
  });
  return adminTest ? [{ value: "all", label: t("altar.test.allTiers") }, ...options] : options;
});

// Card options for the currently selected tier
const currentTierCardOptions = computed(() => {
  if (selectedTier.value === "all") {
    return Object.values(cardOptionsByTier.value).flat().sort((a, b) => a.label.localeCompare(b.label));
  }
  return cardOptionsByTier.value[selectedTier.value];
});

// Does the current tier have any cards?
const currentTierHasCards = computed(() => {
  return currentTierCardOptions.value.length > 0;
});

// Handle tier tab selection
const selectTier = (tier: CardTier) => {
  if (isBlockingInteractions.value) return;
  if (selectedTier.value !== tier) {
    selectedCardInTier.value = '';
    selectedCardId.value = '';
  }
  selectedTier.value = tier;
};

// Sync selectedCardInTier → selectedCardId
watch(selectedCardInTier, (cardId) => {
  if (cardId) {
    selectedCardId.value = cardId;
  }
});

// Watch for collection changes and clear invalid selections
watch(
  currentTierCardOptions,
  (newOptions) => {
    // Don't clear selection during animation (e.g., foil transformation makes card disappear from standard options)
    if (isAnimating.value || isCardOnAltar.value) {
      return;
    }
    if (selectedCardInTier.value) {
      const stillAvailable = newOptions.some(
        opt => opt.value === selectedCardInTier.value
      );
      if (!stillAvailable) {
        selectedCardInTier.value = '';
        selectedCardId.value = '';
      }
    }
  },
  { deep: true }
);

const isCardFlipped = ref(false);
const isCardOnAltar = ref(false);
const isAltarActive = ref(false); // Visual state - fades out smoothly
const isAnimating = ref(false);
const isResolvingCorruption = ref(false);
// reason: why a Vaal is unconfirmed, in the words the player needs (the server's refusal, or a lost answer).
const verdict = shallowRef<{ outcome: AnyVaalOutcome | "corrupted" | "unconfirmed"; cardName: string; resultName?: string; reason?: string }>();
// Corrupted cards of the study, by uid, with how far the finish has taken them (0 to 1).
const corruptions = ref<Record<number, number>>({});
const finishOf = (card: Card | null) => (card && corruptions.value[card.uid] !== undefined ? "corrupted" as const : undefined);
const isTransformingCard = ref(false); // Flag to prevent fly-in animation during transform
const isSynthesisedGlitchActive = ref(false); // Global glitch effect during synthesised outcome
const isCardSwitching = ref(false); // Flag to prevent variation animation during card switch

// Get the selected card group
const selectedCardGroup = computed(() =>
  groupedCards.value.find((g) => g.cardId === selectedCardId.value)
);

// Get variation options for the selected card (all variations: standard, foil, synthesised)
const variationOptions = computed(() => {
  if (!selectedCardGroup.value) return [];
  return selectedCardGroup.value.variations
    .map((v) => ({
      value: v.variation,
      label:
        v.variation === "foil"
          ? t("altar.variations.foil")
          : v.variation === "synthesised"
            ? t("altar.variations.synthesised")
            : v.variation === "corrupted"
              ? t("altar.variations.corrupted")
              : t("altar.variations.standard"),
      count: v.count,
    }));
});

// Is variant select enabled? (card has multiple variations and not blocking)
const isVariantSelectEnabled = computed(() => {
  return selectedCardGroup.value?.hasMultipleVariations && !isBlockingInteractions.value;
});

// Is remove button enabled?
const isRemoveButtonEnabled = computed(() => {
  return isCardOnAltar.value && !isAnimating.value && !isBlockingInteractions.value;
});

// Get the actual card to display
const displayCard = computed<Card | null>(() => {
  if (!selectedCardGroup.value) return null;
  const variationGroup = selectedCardGroup.value.variations.find(
    (v) => v.variation === selectedVariation.value
  );
  if (variationGroup && variationGroup.cards.length > 0) {
    return variationGroup.cards[0];
  }
  // Fallback to first card
  return selectedCardGroup.value.cards[0] || null;
});
const outgoingCard = shallowRef<Card>();
const cardOnStage = computed(() => outgoingCard.value ?? displayCard.value);

// ==========================================
// ALTAR THEME BASED ON CARD
// ==========================================

// Check if current card is foil
const isCurrentCardFoil = computed(() => {
  if (!displayCard.value) return false;
  return isCardFoil(displayCard.value);
});

// Check if current card is synthesised (final state - cannot be vaaled)
const isCurrentCardSynthesised = computed(() => {
  if (!displayCard.value) return false;
  return displayCard.value.synthesised === true;
});

// A corrupted card is final too: it stays on the Altar to be looked at, never under an orb again
const isCurrentCardCorrupted = computed(() => Boolean(displayCard.value && isCardCorrupted(displayCard.value)));

// The hint of a series of « rien » (db/neon/036): one crack after the first, two after the second,
// never a number. Only a normal card can be left as it is.
const cracks = computed(() => {
  const card = displayCard.value;
  if (!card || isCardFoil(card) || isCardFinal(card)) return 0;
  return Math.min(2, Math.max(0, card.vaalStreak ?? 0));
});
/** The series of this card after a Vaal: every normal copy of it carries it. */
function setStreak(uid: number, streak: number) {
  for (const entry of localCollection.value) {
    if (Math.floor(entry.uid) === Math.floor(uid) && !isCardFoil(entry) && !isCardFinal(entry)) entry.vaalStreak = streak;
  }
}

// Foil preload state - set before actual foil to "warm up" CSS
const isFoilPreloaded = ref(false);
const isFoilReady = ref(false);

// Watch for foil state changes to implement preload strategy
watch(
  isCurrentCardFoil,
  async (isFoil, wasFoil) => {
    if (isFoil && !wasFoil) {
      // Card just became foil - preload first
      isFoilPreloaded.value = true;
      isFoilReady.value = false;
      // Wait for CSS to compute and render at opacity 0
      await nextTick();
      await new Promise((resolve) => setTimeout(resolve, 50));
      // Now reveal
      isFoilReady.value = true;
    } else if (!isFoil) {
      // Reset states
      isFoilPreloaded.value = false;
      isFoilReady.value = false;
    }
  },
  { immediate: true }
);

// Get tier config for current card
const currentTierConfig = computed(() => {
  if (!displayCard.value) return null;
  return TIER_CONFIG[displayCard.value.tier as CardTier];
});

// Altar classes based on card
const altarClasses = computed(() => ({
  "altar-platform--t0": displayCard.value?.tier === "T0",
  "altar-platform--t1": displayCard.value?.tier === "T1",
  "altar-platform--t2": displayCard.value?.tier === "T2",
  "altar-platform--t3": displayCard.value?.tier === "T3",
  "altar-platform--foil-preload": isFoilPreloaded.value && !isFoilReady.value,
  "altar-platform--foil": isFoilReady.value && !isCurrentCardSynthesised.value,
  "altar-platform--synthesised": isCurrentCardSynthesised.value,
  "altar-platform--active": isAltarActive.value,
  "altar-platform--vaal": isOrbOverCard.value,
}));

// Watch for card selection changes
// A corrupted card leaves the Altar: the scar of its brand fades with it.
watch(() => displayCard.value?.uid, () => clearSealBrand());

watch(selectedCardId, async (newId, oldId) => {
  // The transformation animates the existing element and sets its new variant itself.
  if (isTransformingCard.value) {
    isTransformingCard.value = false;
    clearSnapshots();
    return;
  }
  if (isBlockingInteractions.value) {
    // Prevent card changes during critical operations
    return;
  }

  if (newId) {
    // Mark that we're switching cards to prevent variation animation
    isCardSwitching.value = true;

    const previous = groupedCards.value.find(g => g.cardId === oldId);
    const oldCard = previous?.variations.find(v => v.variation === selectedVariation.value)?.cards[0];
    const group = groupedCards.value.find((g) => g.cardId === newId);
    if (group && group.variations.length > 0) {
      const preferred = preferredVariation;
      preferredVariation = undefined;
      selectedVariation.value = preferred && group.variations.some(v => v.variation === preferred) ? preferred
        : adminTest && group.variations.some(v => v.variation === "standard")
        ? "standard" : group.variations[0].variation;
    }

    // Clear snapshots and dimensions when changing cards
    cardSnapshot.value = null;
    imageSnapshot.value = null;
    capturedImageDimensions.value = null;
    capturedCardDimensions.value = null;

    // If there was a previous card, eject it first
    if (
      oldId &&
      isCardOnAltar.value &&
      altarCardRef.value &&
      !isAnimating.value
    ) {
      isAnimating.value = true;
      await ejectCard(oldCard ?? previous?.cards[0]);
    }

    // Animate new card onto altar
    placeCardOnAltar();
    emit("offering", displayCard.value);

    // Clear the card switching flag after animation starts
    isCardSwitching.value = false;
  } else {
    isAltarActive.value = false;
    isCardOnAltar.value = false;
    isCardFlipped.value = false;
  }
});

// Watch for variation changes (same card, different variation: standard <-> foil)
watch(selectedVariation, async (newVariation, oldVariation) => {
  // Skip if no card selected or if blocking
  if (!selectedCardId.value || isBlockingInteractions.value || isAnimating.value) {
    return;
  }

  // Skip if we're in the middle of switching cards (card ID watcher handles animation)
  if (isCardSwitching.value) {
    return;
  }

  // Skip if card is not on altar yet (initial selection)
  if (!isCardOnAltar.value || !altarCardRef.value) {
    return;
  }

  // Skip if this is a programmatic change from outcomes (foil transform, synthesised, etc.)
  // These are handled by their own animations
  if (isTransformingCard.value) {
    return;
  }

  // Only animate if it's a user-initiated variation switch
  // (the card ID didn't change, just the variation)
  if (newVariation !== oldVariation) {
    // Clear snapshots
    cardSnapshot.value = null;
    imageSnapshot.value = null;
    capturedImageDimensions.value = null;
    capturedCardDimensions.value = null;

    // Animate out, then back in with new variation
    isAnimating.value = true;
    const oldCard = selectedCardGroup.value?.variations.find(v => v.variation === oldVariation)?.cards[0];
    await ejectCard(oldCard);
    placeCardOnAltar();
    emit("offering", displayCard.value);
  }
});

// ==========================================
// ALTAR ANIMATIONS
// ==========================================

const altarCardRef = ref<HTMLElement | null>(null);
const cardFrontRef = ref<HTMLElement | null>(null);
const cardBackLogoUrl = "/images/vaal-risitas.png";
const isCardAnimatingIn = ref(false);
const isCardAnimatingOut = ref(false);

// Processing animation composable (for server-side outcome wait)
const {
  isProcessing: isVaalProcessing,
  startProcessing: startVaalProcessing,
  endProcessing: endVaalProcessing,
  cancelProcessing: cancelVaalProcessing,
} = useVaalProcessingAnimation({ cardRef: altarCardRef });

// Get random entry direction (from outside viewport)
const getRandomEntryPoint = () => {
  const side = Math.floor(Math.random() * 4);
  const spin = (Math.random() - 0.5) * 540; // 1.5 spins max
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // Large offset to ensure card is fully outside viewport + margins
  const horizontalOffset = vw + 100;
  const verticalOffset = vh + 100;

  switch (side) {
    case 0: // From top
      return {
        x: (Math.random() - 0.5) * 300,
        y: -verticalOffset,
        rotation: spin,
      };
    case 1: // From right
      return {
        x: horizontalOffset,
        y: (Math.random() - 0.5) * 200,
        rotation: spin,
      };
    case 2: // From bottom
      return {
        x: (Math.random() - 0.5) * 300,
        y: verticalOffset,
        rotation: spin,
      };
    case 3: // From left
    default:
      return {
        x: -horizontalOffset,
        y: (Math.random() - 0.5) * 200,
        rotation: spin,
      };
  }
};

// Get random exit direction (towards outside viewport, random angle)
const getRandomExitPoint = () => {
  const angle = Math.random() * Math.PI * 2; // Random angle
  // Large distance to ensure card exits fully off screen
  const distance = Math.max(window.innerWidth, window.innerHeight) + 200;
  const spin = (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540); // 1-2.5 full spins

  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    rotation: spin,
  };
};

// Card flies in from outside the screen
const placeCardOnAltar = async () => {
  isAnimating.value = true;
  isCardFlipped.value = false;
  isCardAnimatingIn.value = true;

  await nextTick();
  isCardOnAltar.value = true;
  isAltarActive.value = true;
  await nextTick();

  if (altarCardRef.value) {
    gsap.killTweensOf(altarCardRef.value);

    const entry = getRandomEntryPoint();

    // Set initial position (offscreen with rotation)
    gsap.set(altarCardRef.value, {
      x: entry.x,
      y: entry.y,
      rotation: entry.rotation,
      scale: 1,
      opacity: 1,
    });

    // Fly in and land on altar with strong deceleration at the end
    gsap.to(altarCardRef.value, {
      x: 0,
      y: 0,
      rotation: 0,
      duration: 0.85,
      ease: "expo.out", // Strong slowdown at the end for realistic landing
      onComplete: () => {
        isCardAnimatingIn.value = false;
        isAnimating.value = false;
        // Capture snapshot after card has landed and rendered
        captureCardSnapshot();
      },
    });
  } else {
    isCardAnimatingIn.value = false;
    isAnimating.value = false;
  }
};

// ==========================================
// VAAL ORB OUTCOMES
// ==========================================
// State for destruction animation
const isCardBeingDestroyed = ref(false);

// Admin/Debug settings (shared via composable)
const { forcedOutcome } = useAltarDebug();
const seasonRequested = ref<AnyVaalOutcome | "random">("random");
const requestedOutcome = computed({
  get: () => season ? seasonRequested.value : forcedOutcome.value,
  set: value => { if (season) seasonRequested.value = value; else forcedOutcome.value = value; },
});

// Replay Recording
const {
  isRecording,
  isRecordingArmed,
  isSaving,
  saveError,
  generatedUrl,
  replayId,
  setUser,
  armRecording,
  startRecording,
  recordPosition,
  recordEvent,
  stopRecording,
  cancelRecording,
  resetForNewRecording,
  clearError,
  copyUrlToClipboard,
  logActivityOnly,
} = useReplayRecorder();

const showShareModal = ref(false);
const urlCopied = ref(false);
const showPreferencesModal = ref(false);
const showVaalInfoModal = ref(false);
const lastRecordedOutcome = ref<AnyVaalOutcome | null>(null);

// Close share modal and reset recording state to allow new recordings
const closeShareModal = () => {
  showShareModal.value = false;
  // Reset recording state so user can immediately start a new recording
  resetForNewRecording();
};

// Record preferences - saved in localStorage
const recordOnNothing = ref(false);
const recordOnFoil = ref(true);
const recordOnDestroyed = ref(true);
const recordOnTransform = ref(false);
const recordOnDuplicate = ref(true);
const recordOnSynthesised = ref(true);
const recordOnLoseFoil = ref(false);

// Load preferences from localStorage on mount
onMounted(() => {
  if (adminTest) return;
  const savedNothing = localStorage.getItem("record_nothing");
  const savedFoil = localStorage.getItem("record_foil");
  const savedDestroyed = localStorage.getItem("record_destroyed");
  const savedTransform = localStorage.getItem("record_transform");
  const savedDuplicate = localStorage.getItem("record_duplicate");

  if (savedNothing !== null) recordOnNothing.value = savedNothing === "true";
  if (savedFoil !== null) recordOnFoil.value = savedFoil === "true";
  if (savedDestroyed !== null)
    recordOnDestroyed.value = savedDestroyed === "true";
  if (savedTransform !== null)
    recordOnTransform.value = savedTransform === "true";
  if (savedDuplicate !== null)
    recordOnDuplicate.value = savedDuplicate === "true";

  const savedSynthesised = localStorage.getItem("record_synthesised");
  const savedLoseFoil = localStorage.getItem("record_lose_foil");
  if (savedSynthesised !== null)
    recordOnSynthesised.value = savedSynthesised === "true";
  if (savedLoseFoil !== null)
    recordOnLoseFoil.value = savedLoseFoil === "true";
});

// Watch and save preferences to localStorage
watch(recordOnNothing, (val) =>
  localStorage.setItem("record_nothing", String(val))
);
watch(recordOnFoil, (val) => localStorage.setItem("record_foil", String(val)));
watch(recordOnDestroyed, (val) =>
  localStorage.setItem("record_destroyed", String(val))
);
watch(recordOnTransform, (val) =>
  localStorage.setItem("record_transform", String(val))
);
watch(recordOnDuplicate, (val) =>
  localStorage.setItem("record_duplicate", String(val))
);
watch(recordOnSynthesised, (val) =>
  localStorage.setItem("record_synthesised", String(val))
);
watch(recordOnLoseFoil, (val) =>
  localStorage.setItem("record_lose_foil", String(val))
);

// Check if recording should happen for a given outcome
const shouldRecordOutcome = (outcome: AnyVaalOutcome): boolean => {
  switch (outcome) {
    case "nothing":
      return recordOnNothing.value;
    case "foil":
      return recordOnFoil.value;
    case "destroyed":
      return recordOnDestroyed.value;
    case "transform":
      return recordOnTransform.value;
    case "duplicate":
      return recordOnDuplicate.value;
    case "synthesised":
      return recordOnSynthesised.value;
    case "lose_foil":
      return recordOnLoseFoil.value;
    default:
      return false;
  }
};

// Set user info for recorder when user changes
watch(
  user,
  (newUser) => {
    setUser(newUser.name, newUser.avatar);
  },
  { immediate: true }
);

const startAutoRecording = () => {
  if (practice) return;
  // Check if any recording is enabled
  const anyRecordingEnabled =
    recordOnNothing.value ||
    recordOnFoil.value ||
    recordOnDestroyed.value ||
    recordOnTransform.value ||
    recordOnDuplicate.value ||
    recordOnSynthesised.value ||
    recordOnLoseFoil.value;

  if (!anyRecordingEnabled) return;

  const card = displayCard.value;
  if (!card || !isCardOnAltar.value) return;

  armRecording({
    cardId: card.id,
    variation: selectedVariation.value,
    uid: card.uid,
    tier: card.tier,
    foil: isCardFoil(card),
    synthesised: isCardSynthesised(card),
  });

  startRecording();
};

const handleCopyUrl = async () => {
  const success = await copyUrlToClipboard();
  if (success) {
    urlCopied.value = true;
    setTimeout(() => {
      urlCopied.value = false;
    }, 2000);
  }
};

// Share modal content based on outcome (centralized configuration)
const shareModalContent = computed(() =>
  getShareModalContent(lastRecordedOutcome.value, t)
);

// Use centralized outcome options
const forcedOutcomeOptions = computed(() => {
  const options = getForcedOutcomeOptions(t);
  if (!season) return options;
  const valid = isCurrentCardFoil.value ? FOIL_VAAL_OUTCOMES : VAAL_OUTCOMES;
  return options.filter(option => option.value === "random" || Object.hasOwn(valid, option.value));
});

function chooseTestOutcome(value: string | string[]) {
  const option = forcedOutcomeOptions.value.find(option => option.value === value);
  if (option) requestedOutcome.value = option.value;
}

watch(isCurrentCardFoil, () => { seasonRequested.value = "random"; });

// Simulate Vaal outcome (client-side, used in mock/debug mode)
const simulateVaalOutcomeLocal = (): AnyVaalOutcome | "corrupted" => {
  const card = displayCard.value;
  const cardIsFoil = card ? isCardFoil(card) : false;

  // The study of the corrupted finish: every Vaal on a card that is not foil corrupts it
  if (import.meta.dev && reference && props.forceCorruption && !cardIsFoil) return "corrupted";

  // If a forced outcome is set, use it (if applicable to card type)
  if (import.meta.dev && !season && (reference || !isSupabaseData.value) && forcedOutcome.value !== "random") {
    const forced = forcedOutcome.value;
    // Check if forced outcome is valid for card type
    const foilOutcomes: FoilVaalOutcome[] = ['synthesised', 'lose_foil', 'destroyed'];
    const normalOutcomes: VaalOutcome[] = ['nothing', 'foil', 'destroyed', 'transform', 'duplicate'];

    if (cardIsFoil && foilOutcomes.includes(forced as FoilVaalOutcome)) {
      return forced as FoilVaalOutcome;
    } else if (!cardIsFoil && normalOutcomes.includes(forced as VaalOutcome)) {
      return forced as VaalOutcome;
    }
    // If forced outcome doesn't match card type, fall through to random
    console.log(`[Altar] Forced outcome '${forced}' not valid for ${cardIsFoil ? 'foil' : 'normal'} card, using random`);
  }

  // Use appropriate roll function based on card type
  if (cardIsFoil) {
    console.log('[Altar] Card is FOIL - using foil vaal outcomes');
    return rollFoilVaalOutcome();
  }

  // Use centralized probability-based roll with Atlas Influence buff if active
  const foilBoost = atlasInfluenceBuff.value?.foilBoost || 0;
  if (foilBoost > 0) {
    console.log(`[Altar] Atlas Influence active: +${Math.round(foilBoost * 100)}% foil boost`);
  }
  return rollVaalOutcome(foilBoost);
};

// Call the Edge Function for server-side outcome calculation (production mode)
const callVaalOutcomeEdgeFunction = async (): Promise<VaalOutcomeResponse> => {
  const card = displayCard.value;
  if (!card) {
    return { success: false, error: 'No card selected', errorCode: 'CARD_NOT_FOUND' };
  }

  if (!authUser.value?.displayName) {
    return { success: false, error: 'User not logged in', errorCode: 'INVALID_USER' };
  }

  try {
    const config = useRuntimeConfig();
    const supabaseUrl = config.public.supabase.url;
    const supabaseKey = config.public.supabase.key;

    const request: VaalOutcomeRequest = {
      username: authUser.value.displayName,
      cardUid: Math.floor(card.uid),
      cardTier: card.tier as 'T0' | 'T1' | 'T2' | 'T3',
      isFoil: isCardFoil(card),
    };

    console.log('[Altar] Calling vaal-outcome Edge Function:', request);

    const response = await $fetch<VaalOutcomeResponse>(`${supabaseUrl}/functions/v1/vaal-outcome`, {
      method: 'POST',
      body: request,
      headers: {
        'Content-Type': 'application/json',
        'apikey': supabaseKey,
      },
    });

    console.log('[Altar] Edge Function response:', response);
    return response;
  } catch (error) {
    console.error('[Altar] Edge Function error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Network error',
      errorCode: 'INTERNAL_ERROR',
    };
  }
};

// Determine if we should use server-side or client-side outcome calculation
const shouldUseServerOutcome = computed(() => {
  return !practice && isSupabaseData.value;
});

// Use shared disintegration effect composable
const {
  cardSnapshot,
  imageSnapshot,
  capturedImageDimensions,
  capturedCardDimensions,
  canvasHasContent,
  createDisintegrationEffect,
  findCardImageElement: findCardImageElementBase,
  captureCardSnapshot: captureCardSnapshotBase,
  clearSnapshots,
} = useDisintegrationEffect();

// Wrapper to use the composable with our ref
const findCardImageElement = () => findCardImageElementBase(cardFrontRef);
const captureCardSnapshot = () => {
  // Both the ash effect and the synthesis reveal use the live card in the workshop.
  if (!vaalStudy) return captureCardSnapshotBase(cardFrontRef);
};

// Sync callback for API updates
type CardUpdate = { normalDelta: number; foilDelta: number; currentNormal?: number; currentFoil?: number; cardData?: Partial<Card> };

// Sync queue for managing concurrent syncs
const { enqueue: enqueueSync, queueStatus: syncQueueStatus, isProcessing: isSyncProcessing, syncError } = useSyncQueue()

// Expose sync queue status for tests (update it reactively)
if (import.meta.client) {
  watch([syncQueueStatus, () => isSyncProcessing], () => {
    if (typeof window !== 'undefined') {
      const status = (syncQueueStatus as any).value || { size: 0, isProcessing: false, currentOperation: null }
      // isSyncProcessing is already a computed, access it correctly
      const processingValue = typeof isSyncProcessing === 'boolean' 
        ? isSyncProcessing 
        : (isSyncProcessing as any).value ?? false
      ;(window as any).__syncQueueStatus = {
        size: status.size,
        isProcessing: processingValue,
        currentOperation: status.currentOperation,
      }
    }
  }, { immediate: true, deep: true })
}

const handleSyncRequired = async (
  updates: Map<number, { normalDelta: number; foilDelta: number; cardData?: Partial<Card> }>,
  vaalOrbsDelta: number,
  outcomeType?: string
) => {
  if (!loggedIn.value || !authUser.value?.displayName) {
    console.log('[Altar] handleSyncRequired: User not logged in, skipping sync');
    return;
  }

  console.log(`[Altar] handleSyncRequired: Starting sync for outcome "${outcomeType || 'unknown'}"`);
  console.log(`[Altar] handleSyncRequired: vaalOrbsDelta=${vaalOrbsDelta}, updatesCount=${updates.size}`);

  // Capture Atlas Influence buff state BEFORE sync (to consume it after)
  // Clear local buff immediately to prevent double usage on rapid clicks
  const wasAtlasInfluenceActive = atlasInfluenceBuff.value !== null;
  if (wasAtlasInfluenceActive) {
    console.log('[Altar] Atlas Influence buff was active, will consume after sync');
    atlasInfluenceBuff.value = null; // Clear immediately to prevent double usage
  }

  // Save state for rollback (BEFORE optimistic update)
  const vaalOrbsBefore = vaalOrbs.value;
  const localCollectionBefore = JSON.parse(JSON.stringify(localCollection.value)) as Card[];
  
  // Capture state BEFORE sync for diagnostic logging
  const stateBeforeSync = createAltarState(localCollectionBefore, vaalOrbsBefore);
  
  // Log collection state BEFORE sync
  logCollectionState(`Sync: Before (${outcomeType || 'unknown'})`, localCollectionBefore, vaalOrbsBefore, {
    vaalOrbsDelta,
    updatesCount: updates.size,
  });
  
  // Log detailed update information
  console.log('[Altar] handleSyncRequired: Updates details:');
  for (const [uid, changes] of updates.entries()) {
    console.log(`[Altar]   - UID ${uid}: normalDelta=${changes.normalDelta}, foilDelta=${changes.foilDelta}, cardName=${changes.cardData?.name || 'N/A'}`);
  }
  
  // Update vaalOrbs locally first (optimistic update)
  const newVaalOrbsValue = Math.max(0, vaalOrbs.value + vaalOrbsDelta);
  console.log(`[Altar] handleSyncRequired: Optimistic update - vaalOrbs: ${vaalOrbs.value} -> ${newVaalOrbsValue}`);
  vaalOrbs.value = newVaalOrbsValue;
  
  // Calculate current counts for each card to compute absolute values
  // Note: localCollection has already been modified by useVaalOutcomes, so we need to
  // calculate the counts AFTER the modification (which are the new absolute values)
  const updatesWithCurrentCounts = new Map<number, CardUpdate>();
  
  for (const [uid, changes] of updates.entries()) {
    const baseUid = Math.floor(uid);
    // Find current counts for this card AFTER local modification
    // The localCollection has already been modified by useVaalOutcomes
    // So currentNormal/currentFoil are the NEW counts (after applying the delta)
    const matchingCards = localCollection.value.filter(c => Math.floor(c.uid) === baseUid);
    const currentNormal = matchingCards.filter(c => !c.foil).length;
    const currentFoil = matchingCards.filter(c => c.foil).length;
    
    // The currentNormal/currentFoil are already the NEW values (after delta applied)
    // So we use them directly as the absolute values to send to the server
    // The deltas are still needed for createCardUpdate to understand the change direction
    
    const cardInfo = {
      normalDelta: changes.normalDelta,
      foilDelta: changes.foilDelta,
      currentNormalAfterModification: currentNormal,
      currentFoilAfterModification: currentFoil,
      cardName: changes.cardData?.name || changes.cardData?.id || `UID ${baseUid}`,
      cardId: changes.cardData?.id,
      matchingCardsCount: matchingCards.length,
      allMatchingCards: matchingCards.map(c => ({ uid: c.uid, foil: c.foil, name: c.name }))
    };
    
    // Use currentNormal/currentFoil as the absolute values (they're already the new values)
    updatesWithCurrentCounts.set(baseUid, {
      normalDelta: changes.normalDelta,
      foilDelta: changes.foilDelta,
      currentNormal, // Already the new value after modification
      currentFoil, // Already the new value after modification
      cardData: changes.cardData,
    });
  }
  
  // Rollback function to restore previous state
  const rollback = () => {
    vaalOrbs.value = vaalOrbsBefore
    localCollection.value = localCollectionBefore
  }
  
  // Enqueue sync operation with rollback support
  try {
    const operationId = `${outcomeType || 'unknown'}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    console.log(`[Altar] handleSyncRequired: Enqueuing sync operation ${operationId}`);
    
    await enqueueSync({
      id: operationId,
      username: authUser.value.displayName,
      cardUpdates: updatesWithCurrentCounts,
      vaalOrbsDelta,  // Pass delta, not absolute value - allows concurrent operations
      outcomeType,
      consumeAtlasInfluence: wasAtlasInfluenceActive,  // Consume buff atomically in the same transaction
      rollbackData: {
        vaalOrbsBefore,
        localCollectionBefore,
      },
      onSuccess: async () => {
        const syncEndTime = Date.now();
        console.log(`[Altar] handleSyncRequired: Sync operation ${operationId} succeeded (atomic, no reload needed)`);

        // Log collection state AFTER sync
        // Note: No reload - we trust the optimistic update since the atomic operation succeeded
        logCollectionState(`Sync: After (${outcomeType || 'unknown'})`, localCollection.value, vaalOrbs.value, {
          syncCompleted: true,
          atomicSync: true,
        });

        // Atlas Influence buff was already consumed atomically in the server transaction
        // No separate call needed

        // Log diagnostic if we have state before
        if (diagnosticStateBefore.value && outcomeType && diagnosticCardInfo.value) {
          const stateAfterSync = createAltarState(localCollection.value, vaalOrbs.value);
          await logAltarAction(
            'vaal_outcome',
            diagnosticStateBefore.value,
            stateAfterSync,
            {
              card_id: diagnosticCardInfo.value.id,
              card_tier: diagnosticCardInfo.value.tier,
              card_foil: diagnosticCardInfo.value.foil,
              outcome_type: outcomeType as VaalOutcomeType,
              api_response_time_ms: 0,  // No separate API call timing since it's atomic
            }
          );

          // Clear diagnostic state after logging
          diagnosticStateBefore.value = null;
          diagnosticCardInfo.value = null;
        }

        console.log(`[Altar] handleSyncRequired: Sync completed successfully`);
      },
      onError: (error) => {
        console.error(`[Altar] handleSyncRequired: Sync operation ${operationId} failed:`, error);
        // Rollback optimistic updates
        rollback();
        console.log(`[Altar] handleSyncRequired: Rolled back optimistic updates`);
        
        // Check if this is a critical error that requires reload
        const isCriticalError = error.code === 'CRITICAL' || 
          error.message?.includes('corrupted') || 
          error.message?.includes('corrompu') ||
          error.message?.includes('corruption')
        
        if (isCriticalError) {
          console.error('[Altar] handleSyncRequired: Critical error detected, showing reload modal');
          showReloadModal({
            title: t('altar.reload.title'),
            message: t('altar.reload.message'),
            reloadText: t('altar.reload.action'),
          })
        }
      },
    });
  } catch (error: any) {
    // Rollback optimistic updates
    rollback();
    
    // Check if this is a critical error that requires reload
    const errorMessage = error?.message || String(error)
    const isCriticalError = error?.code === 'CRITICAL' || 
      errorMessage.includes('corrupted') || 
      errorMessage.includes('corrompu') ||
      errorMessage.includes('corruption')
    
    if (isCriticalError) {
      showReloadModal({
        title: t('altar.reload.title'),
        message: t('altar.reload.message'),
        reloadText: t('altar.reload.action'),
      })
    }
  }
};

// Vaal Outcomes composable for modular animations
const { executeNothing, executeFoil, executeTransform, executeDuplicate, executeSynthesised, executeLoseFoil } =
  useVaalOutcomes({
    cardRef: altarCardRef,
    cardFrontRef,
    displayCard,
    localCollection,
    isAnimating,
    onCardUpdate: (updatedCard) => {
      // Called when card is updated (e.g., foil transformation, synthesised)
      // Update selectedVariation to match the new state so displayCard stays valid
      if (updatedCard.synthesised) {
        selectedVariation.value = "synthesised";
      } else if (updatedCard.foil) {
        selectedVariation.value = "foil";
      } else {
        selectedVariation.value = "standard";
      }
      // Re-capture snapshot with new appearance
      nextTick(() => captureCardSnapshot());
    },
    onCardTransformed: (oldCard, newCard) => {
      // Set flag to prevent fly-in animation - card morphs in place
      isTransformingCard.value = true;
      // Update the display card to show the new card
      // Keep foil variation if the new card is foil (transformation preserves foil status)
      if (newCard.foil) {
        selectedVariation.value = "foil";
      } else {
        selectedVariation.value = "standard";
      }
      selectedCardId.value = newCard.id;

      // Update tier tabs to reflect the new card's tier
      // Only set if not foil (foil cards can't be vaaled again)
      if (!newCard.foil) {
        if (selectedTier.value !== "all") selectedTier.value = newCard.tier as CardTier;
        if (adminTest && testEdition.value && testEdition.value !== testCardById.get(newCard.id)?.setId) {
          testEdition.value = "";
        }
        selectedCardInTier.value = newCard.id;
      } else {
        resetAllTierSelects();
      }

      // Re-capture snapshot for new card appearance
      nextTick(() => captureCardSnapshot());
    },
    onCardSynthesised: (card) => {
      // Card became synthesised - update variation and clear from vaalable options
      selectedVariation.value = "synthesised";
      // Synthesised cards can't be vaaled, so reset selection in the game.
      if (!adminTest) resetAllTierSelects();
      nextTick(() => captureCardSnapshot());
    },
    onCardLostFoil: (card) => {
      // Card lost foil - now it's a standard card
      selectedVariation.value = "standard";
      nextTick(() => captureCardSnapshot());
    },
    onCardDuplicated: (originalCard, newCard) => {
      // Card is already added to collection by the composable
      // Re-capture snapshot
      nextTick(() => captureCardSnapshot());
    },
    onSyncRequired: handleSyncRequired,
  });

// Initialize test runner (for console testing)
onMounted(() => {
  // Calculate card counts helper
  const calculateCardCounts = (): Map<number, { normal: number; foil: number }> => {
    const counts = new Map<number, { normal: number; foil: number }>()
    for (const card of localCollection.value) {
      const baseUid = Math.floor(card.uid)
      if (!counts.has(baseUid)) {
        counts.set(baseUid, { normal: 0, foil: 0 })
      }
      const count = counts.get(baseUid)!
      if (card.foil) {
        count.foil++
      } else {
        count.normal++
      }
    }
    return counts
  }

})

const cleanupAfterDestruction = async (destroyedCardUid: number, skipSync: boolean = false) => {
  console.log(`[Altar] cleanupAfterDestruction: Starting cleanup for card UID ${destroyedCardUid}`);
  const cardIndex = localCollection.value.findIndex(
    (c) => c.uid === destroyedCardUid
  );

  if (cardIndex !== -1) {
    const destroyedCard = localCollection.value[cardIndex];
    console.log(`[Altar] cleanupAfterDestruction: Found card at index ${cardIndex}: ${destroyedCard.name} (UID: ${destroyedCard.uid}, foil: ${destroyedCard.foil})`);

    // Save state for rollback (BEFORE removal)
    const vaalOrbsBefore = vaalOrbs.value;
    const localCollectionBefore = JSON.parse(JSON.stringify(localCollection.value)) as Card[];
    console.log(`[Altar] cleanupAfterDestruction: Before - ${localCollectionBefore.length} cards, ${vaalOrbsBefore} vaalOrbs`);
    
    // Log collection state BEFORE destruction
    logCollectionState('DESTROYED: Before modification', localCollectionBefore, vaalOrbsBefore, {
      cardToDestroy: {
        uid: destroyedCard.uid,
        name: destroyedCard.name,
        foil: destroyedCard.foil,
      }
    });
    
    // Remove card from collection (optimistic update)
    localCollection.value.splice(cardIndex, 1);
    console.log(`[Altar] cleanupAfterDestruction: Removed card from collection, now ${localCollection.value.length} cards`);
    
    // In server mode the confirmed balance has already been applied.
    if (!adminTest && !isLiveAltar.value && (practice || !skipSync)) {
      vaalOrbs.value = Math.max(0, vaalOrbs.value - 1);
    }
    
    // Log collection state AFTER destruction
    logCollectionState('DESTROYED: After modification', localCollection.value, vaalOrbs.value, {
      destroyedCard: {
        uid: destroyedCard.uid,
        name: destroyedCard.name,
        foil: destroyedCard.foil,
      }
    });
    
    // Sync with API: remove card (normal: -1 or foil: -1)
    // Skip sync if server already applied the changes (Edge Function mode)
    if (loggedIn.value && authUser.value?.displayName && !skipSync) {
      const baseUid = Math.floor(destroyedCard.uid);
      const updates = new Map<number, { normalDelta: number; foilDelta: number; cardData?: Partial<Card> }>();
      
      // Calculate current counts after removal (card already removed from localCollection)
      const matchingCards = localCollection.value.filter(c => Math.floor(c.uid) === baseUid);
      const currentNormal = matchingCards.filter(c => !c.foil).length;
      const currentFoil = matchingCards.filter(c => c.foil).length;
      console.log(`[Altar] cleanupAfterDestruction: After removal - UID ${baseUid}: ${currentNormal} normal, ${currentFoil} foil`);
      
      const updatesWithCurrentCounts = new Map<number, CardUpdate>();
      if (isCardFoil(destroyedCard)) {
        updatesWithCurrentCounts.set(baseUid, { 
          normalDelta: 0, 
          foilDelta: -1, 
          currentNormal,
          currentFoil,
          cardData: destroyedCard 
        });
        console.log(`[Altar] cleanupAfterDestruction: Removing foil card (UID: ${baseUid})`);
      } else {
        updatesWithCurrentCounts.set(baseUid, { 
          normalDelta: -1, 
          foilDelta: 0,
          currentNormal,
          currentFoil,
          cardData: destroyedCard 
        });
        console.log(`[Altar] cleanupAfterDestruction: Removing normal card (UID: ${baseUid})`);
      }
      
      // Rollback function to restore previous state
      const rollback = () => {
        console.log('[Altar] cleanupAfterDestruction: Rolling back optimistic updates');
        vaalOrbs.value = vaalOrbsBefore
        localCollection.value = localCollectionBefore
      }
      
      // Enqueue sync operation with rollback support
      try {
        const operationId = `destroyed-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
        console.log(`[Altar] cleanupAfterDestruction: Enqueuing sync operation ${operationId}`);
        
        await enqueueSync({
          id: operationId,
          username: authUser.value.displayName,
          cardUpdates: updatesWithCurrentCounts,
          vaalOrbsDelta: -1,  // Vaal Orb consumed on destruction
          outcomeType: 'destroyed',
          consumeAtlasInfluence: false,  // No buff consumption on destruction
          rollbackData: {
            vaalOrbsBefore,
            localCollectionBefore,
          },
          onSuccess: async () => {
            console.log(`[Altar] cleanupAfterDestruction: Sync operation ${operationId} succeeded (atomic, no reload needed)`);

            // No reload needed - we trust the optimistic update since the atomic operation succeeded

            // Log diagnostic if we have state before
            if (diagnosticStateBefore.value && diagnosticCardInfo.value) {
              const stateAfterSync = createAltarState(localCollection.value, vaalOrbs.value);
              await logAltarAction(
                'vaal_outcome',
                diagnosticStateBefore.value,
                stateAfterSync,
                {
                  card_id: diagnosticCardInfo.value.id,
                  card_tier: diagnosticCardInfo.value.tier,
                  card_foil: diagnosticCardInfo.value.foil,
                  outcome_type: 'destroyed' as VaalOutcomeType,
                  api_response_time_ms: 0,  // No separate API call timing since it's atomic
                }
              );

              // Clear diagnostic state after logging
              diagnosticStateBefore.value = null;
              diagnosticCardInfo.value = null;
            }

            console.log(`[Altar] cleanupAfterDestruction: Sync completed successfully`);
          },
          onError: (error) => {
            rollback();
            
            // Check if this is a critical error that requires reload
            const isCriticalError = error.code === 'CRITICAL' || 
              error.message?.includes('corrupted') || 
              error.message?.includes('corrompu') ||
              error.message?.includes('corruption')
            
            if (isCriticalError) {
              showReloadModal({
                title: t('altar.reload.title'),
                message: t('altar.reload.message'),
                reloadText: t('altar.reload.action'),
              })
            }
          },
        });
      } catch (error: any) {
        console.error(`[Altar] cleanupAfterDestruction: Exception during sync:`, error);
        rollback();
      }
    }
  } else {
    console.warn(`[Altar] cleanupAfterDestruction: Card with UID ${destroyedCardUid} not found in collection`);
  }

  clearSnapshots();
  isCardBeingDestroyed.value = false;
  isCardOnAltar.value = false;
  isAltarActive.value = false;
  isCardFlipped.value = false;
  selectedCardId.value = "";
  resetAllTierSelects();
  isAnimating.value = false;

  if (altarCardRef.value) {
    gsap.set(altarCardRef.value, {
      x: 0,
      y: 0,
      scale: 1,
      opacity: 1,
      rotation: 0,
      rotateY: 0,
      filter: "none",
    });
  }
  return cardIndex !== -1;
};

const destroyCard = async (skipSync: boolean = false) => {
  if (!altarCardRef.value || !displayCard.value) {
    console.error('[Altar] destroyCard: altarCardRef or displayCard is null');
    return false;
  }

  const destroyedCard = displayCard.value;
  console.log(`[Altar] destroyCard: Starting destruction for card ${destroyedCard.name} (UID: ${destroyedCard.uid})`);

  isAnimating.value = true;
  isCardBeingDestroyed.value = true;

  const destroyedCardUid = destroyedCard.uid;

  if (vaalStudy && altarCardRef.value.parentElement) {
    const cardElement = altarCardRef.value;
    const cardSlot = altarCardRef.value.parentElement as HTMLElement;
    isAltarActive.value = false;
    // In the 3D lab, the seal burns the card itself; the 2D ash remains the fallback.
    if ((seal3d && await playSealSacrifice(cardElement)) || await playVaalAsh(cardElement, cardSlot)) {
      return cleanupAfterDestruction(destroyedCardUid, skipSync);
    }
    if (!cardElement.isConnected) return false;
  }

  const shakeTl = gsap.timeline();
  for (let i = 0; i < 6; i++) {
    shakeTl.to(altarCardRef.value, {
      x: (i % 2 === 0 ? -1 : 1) * (4 + i),
      duration: 0.04,
      ease: "none",
    });
  }
  shakeTl.to(altarCardRef.value, { x: 0, duration: 0.03 });

  gsap.to(altarCardRef.value, {
    filter: "brightness(1.5) sepia(0.4) saturate(1.2)",
    duration: 0.25,
  });

  await new Promise((resolve) => setTimeout(resolve, 300));

  // Start fading out the altar as disintegration begins
  isAltarActive.value = false;

  const cardSlot = altarCardRef.value.parentElement;
  if (!cardSlot) {
    return cleanupAfterDestruction(destroyedCardUid, skipSync);
  }

  let fragments: HTMLElement | undefined;

  const fadeToAsh = async () => {
    if (!altarCardRef.value) return;
    await gsap.to(altarCardRef.value, {
      opacity: 0,
      scale: .84,
      filter: "brightness(.65) saturate(.35) blur(6px)",
      duration: .55,
      ease: "power2.in",
    });
  };

  try {
    let cardWidth: number;
    let cardHeight: number;
    
    if (capturedCardDimensions.value) {
      cardWidth = capturedCardDimensions.value.width;
      cardHeight = capturedCardDimensions.value.height;
    } else if (altarCardRef.value) {
      const cardRect = altarCardRef.value.getBoundingClientRect();
      cardWidth = cardRect.width;
      cardHeight = cardRect.height;
    } else {
      cardWidth = 0;
      cardHeight = 0;
    }
    
    let cardCanvas = cardSnapshot.value;
    if (!cardCanvas && cardFrontRef.value && cardWidth > 0 && cardHeight > 0) {
      try {
        cardCanvas = await html2canvas(cardFrontRef.value, {
          backgroundColor: null,
          scale: 2,
          logging: false,
          useCORS: true,
          allowTaint: false,
          imageTimeout: 1800,
          onclone: (clonedDoc, element) => {
            try {
              const clonedElement = element || clonedDoc.body;
              const images = clonedElement.querySelectorAll('img');
              images.forEach((img) => {
                const htmlImg = img as HTMLImageElement;
                htmlImg.crossOrigin = 'anonymous';
                if (htmlImg.naturalWidth === 0 || htmlImg.naturalHeight === 0) {
                  htmlImg.style.display = 'none';
                  htmlImg.src = '';
                }
              });
            } catch (e) {

            }
          },
          ignoreElements: (element) => {
            if (element instanceof HTMLImageElement) {
              if (element.naturalWidth === 0 || element.naturalHeight === 0) {
                return true;
              }
            }
            return false;
          },
        });
      } catch (e) {

      }
    }
    
    if (cardCanvas && canvasHasContent(cardCanvas) && cardWidth > 0 && cardHeight > 0) {
      const cardContainer = document.createElement("div");
      cardContainer.className = "disintegration-container";
      fragments = cardContainer;
      
      const cardRect = altarCardRef.value.getBoundingClientRect();
      const slotRect = cardSlot.getBoundingClientRect();
      const relativeTop = cardRect.top - slotRect.top;
      const relativeLeft = cardRect.left - slotRect.left;
      
      cardContainer.style.cssText = `
        position: absolute;
        top: ${relativeTop}px;
        left: ${relativeLeft}px;
        width: ${cardWidth}px;
        height: ${cardHeight}px;
        opacity: 0;
        pointer-events: none;
        z-index: 100;
        overflow: visible;
      `;

      cardSlot.appendChild(cardContainer);
      const duration = 1.2;
      const stagger = .7;
      await createDisintegrationEffect(cardCanvas, cardContainer, {
        frameCount: 64,
        direction: "out",
        duration,
        delayMultiplier: stagger,
        targetWidth: cardWidth,
        targetHeight: cardHeight,
      });
      gsap.set(altarCardRef.value, { opacity: 0 });
      cardContainer.style.opacity = "1";
      await new Promise((resolve) => setTimeout(resolve, (duration + stagger) * 1000));
    } else {
      await fadeToAsh();
    }
  } catch (error) {
    fragments?.remove();
    await fadeToAsh();
  } finally {
    fragments?.remove();
  }

  return cleanupAfterDestruction(destroyedCardUid, skipSync);
};

// Flip card to back (first part of Vaal ritual)
// The card is corrupted (the study of the corrupted finish): the 3D seal plays the brand and says
// when the card takes its finish, which then spreads over it. Without the 3D seal, it spreads at once.
async function executeCorrupted() {
  const card = displayCard.value;
  if (!card) return;
  isAnimating.value = true;
  const uid = card.uid;
  const mark = () => {
    corruptions.value = { ...corruptions.value, [uid]: 0 };
    const state = { brand: 0 };
    gsap.to(state, {
      brand: 1, duration: 1.5, ease: "power2.out",
      onUpdate: () => { corruptions.value = { ...corruptions.value, [uid]: state.brand }; },
    });
  };
  try {
    if (!await playSealBrand(mark)) mark();
  } finally {
    isAnimating.value = false;
  }
  // The copy is corrupted for good (db/neon/036): it stays on the Altar to be looked at, under its new
  // finish, and is never offered to an orb again (like a synthesised card).
  if (!reference) {
    const entry = localCollection.value.find((c) => c.uid === uid);
    if (entry) {
      entry.corrupted = true;
      entry.vaalStreak = 0;
    }
    setStreak(uid, 0);
    selectedVariation.value = "corrupted";
    if (!adminTest) resetAllTierSelects();
    nextTick(() => captureCardSnapshot());
  }
  verdict.value = { outcome: "corrupted", cardName: card.name };
  resetAura();
}

// Handle Vaal outcome - instant result
// serverNewCard is provided when using server-side outcome calculation (for transforms)
const handleVaalOutcome = async (
  outcome: AnyVaalOutcome | "corrupted",
  serverNewCard?: import('~/types/vaalOutcome').VaalOutcomeNewCard
) => {
  if (outcome === "corrupted") {
    await executeCorrupted();
    return;
  }
  // Determine if we should skip sync (server already applied changes)
  const skipSync = practice || shouldUseServerOutcome.value;
  // IMPORTANT: Capture card data BEFORE animation starts
  // After animation, displayCard may have changed (foil, transform, etc.)
  const cardBeforeAnimation = displayCard.value;
  if (!cardBeforeAnimation) {

    return;
  }

  // Capture state BEFORE action for diagnostic logging
  if (loggedIn.value && authUser.value?.displayName) {
    diagnosticStateBefore.value = createAltarState(localCollection.value, vaalOrbs.value);
    diagnosticCardInfo.value = {
      id: cardBeforeAnimation.id,
      tier: cardBeforeAnimation.tier?.toLowerCase(),
      foil: cardBeforeAnimation.foil || false,
    };
  }

  const capturedCardData = {
    cardId: cardBeforeAnimation.id,
    tier: cardBeforeAnimation.tier,
  };

  const shouldRecord = isRecording.value && shouldRecordOutcome(outcome);
  let resultCardId: string | undefined;
  let resultCardName: string | undefined;
  let result: OutcomeResult;

  // Execute the outcome animation first (for outcomes that produce a result)
  // Outcome options for server-side mode
  const outcomeOptions = {
    skipSync,
    serverNewCard,
    transformPool: props.adminTestCards ?? props.seasonCatalogue,
    animateSynthesised: vaalStudy ? playVaalScreenGlitch : undefined,
  };

  switch (outcome) {
    case "nothing":
      console.log('[Altar] handleVaalOutcome: Executing nothing outcome');
      result = await executeNothing(outcomeOptions);
      // Sync: consume vaalOrb only (skip if server already did it)
      if (result.success && !skipSync && loggedIn.value && authUser.value?.displayName) {
        console.log('[Altar] handleVaalOutcome: Calling handleSyncRequired for nothing outcome');
        const updates = new Map<number, { normalDelta: number; foilDelta: number; cardData?: Partial<Card> }>();
        await handleSyncRequired(updates, -1, 'nothing'); // Consume 1 vaalOrb
        console.log('[Altar] handleVaalOutcome: Nothing outcome sync completed');
      } else if (skipSync) {
        console.log('[Altar] handleVaalOutcome: Skipping sync for nothing (server already applied)');
      }
      break;

    case "foil":
      console.log('[Altar] handleVaalOutcome: Executing foil outcome');
      result = await executeFoil(outcomeOptions);
      console.log('[Altar] handleVaalOutcome: Foil outcome completed');
      // Sync handled by executeFoil via onSyncRequired callback (or skipped if server mode)
      break;

    case "destroyed":
      console.log('[Altar] handleVaalOutcome: Executing destroyed outcome');
      result = { success: await destroyCard(skipSync) };
      console.log('[Altar] handleVaalOutcome: Destroyed outcome completed');
      // Sync handled by cleanupAfterDestruction (or skipped if server mode)
      break;

    case "transform":
      console.log('[Altar] handleVaalOutcome: Executing transform outcome');
      // Transform returns the new card - capture it for the replay
      // Pass serverNewCard if provided by the Edge Function
      result = await executeTransform(outcomeOptions);
      const replacement = result.newCard ?? serverNewCard;
      if (replacement) {
        resultCardId = replacement.id;
        resultCardName = replacement.name;
        console.log(`[Altar] handleVaalOutcome: Transform completed, new card: ${replacement.name}`);
      } else {
        console.error('[Altar] handleVaalOutcome: Transform failed - no new card returned');
      }
      // Sync handled by executeTransform via onSyncRequired callback (or skipped if server mode)
      break;

    case "duplicate":
      console.log('[Altar] handleVaalOutcome: Executing duplicate outcome');
      result = await executeDuplicate(outcomeOptions);
      console.log('[Altar] handleVaalOutcome: Duplicate outcome completed');
      // Sync handled by executeDuplicate via onSyncRequired callback (or skipped if server mode)
      break;

    case "synthesised":
      console.log('[Altar] handleVaalOutcome: Executing synthesised outcome');
      // Activate global glitch effect during the entire animation
      isSynthesisedGlitchActive.value = true;
      try {
        result = await executeSynthesised(outcomeOptions);
      } finally {
        isSynthesisedGlitchActive.value = false;
      }
      console.log('[Altar] handleVaalOutcome: Synthesised outcome completed');
      // Sync handled by executeSynthesised via onSyncRequired callback (or skipped if server mode)
      break;

    case "lose_foil":
      console.log('[Altar] handleVaalOutcome: Executing lose_foil outcome');
      result = await executeLoseFoil(outcomeOptions);
      console.log('[Altar] handleVaalOutcome: Lose foil outcome completed');
      // Sync handled by executeLoseFoil via onSyncRequired callback (or skipped if server mode)
      break;
  }

  const confirmed = skipSync ? result.success || !practice : result.success && !syncError.value;
  verdict.value = { outcome: confirmed ? outcome : "unconfirmed", cardName: cardBeforeAnimation.name, resultName: resultCardName };
  if (!confirmed) {
    if (isRecording.value) cancelRecording();
    resetAura();
    return;
  }
  if (!adminTest && practice && !isLiveAltar.value && outcome !== "destroyed") vaalOrbs.value = Math.max(0, vaalOrbs.value - 1);

  // Handle recording AFTER the outcome so we have the result info
  if (shouldRecord) {
    // Full recording - will save replay AND activity log (with replay link)
    stopRecording(outcome, resultCardId);
    lastRecordedOutcome.value = outcome;
    urlCopied.value = false;

    // Wait a moment after the animation completes so user can see the result
    // before showing the share modal
    setTimeout(() => {
      showShareModal.value = true;
    }, 1200);
  } else {
    // No replay recorded - but still log the activity for the real-time feed
    // Use captured card data from BEFORE the animation
    if (!practice) logActivityOnly(capturedCardData, outcome, resultCardId);

    // Cancel any in-progress recording if outcome wasn't selected for recording
    if (isRecording.value) {
      cancelRecording();
    }
  }

  // Force reset aura to dormant state after any Vaal outcome
  resetAura();
};

// Card is thrown/ejected towards a random direction with spin
const ejectCard = async (card?: Card) => {
  if (!altarCardRef.value) return;

  outgoingCard.value = card;
  isCardAnimatingOut.value = true;
  isAltarActive.value = false;

  const exit = getRandomExitPoint();

  await new Promise<void>((resolve) => {
    gsap.to(altarCardRef.value, {
      x: exit.x,
      y: exit.y,
      rotation: exit.rotation,
      duration: 0.5,
      ease: "power2.in",
      onComplete: () => {
        isCardAnimatingOut.value = false;
        resolve();
      },
    });
  });

  isCardOnAltar.value = false;
  isCardFlipped.value = false;
  outgoingCard.value = undefined;
};

// Reset card selection
const resetAllTierSelects = () => {
  selectedCardInTier.value = '';
};

// Remove card from altar
const removeCardFromAltar = async () => {
  if (!altarCardRef.value || isBlockingInteractions.value || !isCardOnAltar.value) return;

  isAnimating.value = true;
  await ejectCard();

  selectedCardId.value = "";
  resetAllTierSelects();
  isAnimating.value = false;
  emit("offering", null);
};

// ==========================================
// VAAL ORB DRAG & DROP
// ==========================================

const isDraggingOrb = ref(false);
const isReturningOrb = ref(false);
const draggedOrbIndex = ref<number | null>(null);
const altarAreaRef = ref<HTMLElement | null>(null);
const altarPlatformRef = ref<HTMLElement | null>(null);
const floatingOrbRef = ref<HTMLElement | null>(null);
const draggedFallbackOrb = ref<number>();

// Physics container ref for Vaal Orbs
const orbsPhysicsContainerRef = ref<HTMLElement | null>(null);

// Initialize Vaal Orbs physics
const {
  positions: orbPositions,
  initPhysics,
  updateContainerSize: updatePhysicsContainerSize,
  startDrag: physicsStartDrag,
  dropOrbAt: physicsDropOrbAt,
  respawnFromTop: physicsRespawnFromTop,
  removeOrb: physicsRemoveOrb,
  syncOrbCount: reconcilePhysicsOrbs,
  isPointInContainer: isPointInPhysicsContainer,
  getContainerBounds: getPhysicsContainerBounds,
  pushOrbsFrom: physicsPushOrbsFrom,
} = useVaalOrbsPhysics({
  containerRef: orbsPhysicsContainerRef,
  orbCount: vaalOrbs,
  orbSize: 44,
  maxVisibleOrbs: 20,
});

// Track if physics is ready
const isPhysicsReady = computed(() => orbPositions.value.length > 0);

// With the 3D Altar, the orbs only drop into their box once the stone is built: building it
// takes the page a moment, and orbs frozen in mid-fall would then all tumble at once.
const sealSettled = ref(!seal3d || sealIsReady());
if (seal3d && import.meta.client) {
  const stop = onSeal(signal => { if (signal.kind === "ready") { sealSettled.value = true; stop(); } });
  // Whatever happens to the stone, the orbs never wait more than a few seconds.
  setTimeout(() => { sealSettled.value = true; stop(); }, 8000);
  onBeforeUnmount(stop);
}

watch([orbsPhysicsContainerRef, () => vaalOrbs.value > 0, sealSettled], ([container, hasOrbs, settled]) => {
  if (container && hasOrbs && settled) void initPhysics();
}, { flush: "post" });

useResizeObserver(orbsPhysicsContainerRef, () => {
  updatePhysicsContainerSize();
  if (vaalOrbs.value > 0 && !isPhysicsReady.value && sealSettled.value) void initPhysics();
});

// Store origin position for return animation
let originX = 0;
let originY = 0;
let currentX = 0;
let currentY = 0;
// Store click offset from orb center to prevent jump on drag start
let clickOffsetX = 0;
let clickOffsetY = 0;

// ==========================================
// HEARTBEAT EFFECT - Using shared composable
// ==========================================
const isAnimatingRef = computed(
  () => isAnimating.value || !isCardOnAltar.value
);

// Global state to block interactions during critical operations
const isBlockingInteractions = computed(() => {
  // Access isSyncProcessing correctly - it's a computed that returns a boolean
  const syncProcessing = typeof isSyncProcessing === 'boolean' 
    ? isSyncProcessing 
    : (isSyncProcessing as any).value ?? false
  
  // Access isCollectionSyncing correctly
  const collectionSyncing = typeof isCollectionSyncing === 'boolean'
    ? isCollectionSyncing
    : (isCollectionSyncing as any).value ?? false
  
  return (
    isLoadingCollection.value ||
    Boolean(props.seasonFailed) ||
    isReloadingCollection.value ||
    syncProcessing ||
    collectionSyncing ||
    isAnimating.value ||
    isResolvingCorruption.value ||
    isCardBeingDestroyed.value ||
    isCardAnimatingIn.value ||
    isCardAnimatingOut.value ||
    isDraggingOrb.value ||
    isReturningOrb.value
  );
});

const {
  isOrbOverCard,
  createHeartbeatStyles,
  updateHeartbeat,
  resetEffects: resetHeartbeatEffects,
  // Earthquake effect styles
  earthquakeHeaderStyles,
  earthquakeVaalStyles,
  earthquakeBodyStyles,
  getEarthquakeClasses,
} = useAltarEffects({
  cardRef: altarCardRef,
  isActive: isDraggingOrb,
  isDestroying: isCardBeingDestroyed,
  autoWatch: false, // We call updateHeartbeat manually in onDragOrb
});

// Create heartbeat styles with additional animation check
const heartbeatStyles = createHeartbeatStyles(isAnimatingRef);

// Computed classes for earthquake effect on different UI sections
const headerEarthquakeClasses = computed(() => getEarthquakeClasses("header"));
const vaalSectionEarthquakeClasses = computed(() =>
  getEarthquakeClasses("vaalSection")
);
const bodyEarthquakeClasses = computed(() => getEarthquakeClasses("body"));

// Global earthquake on #app-wrapper (not html, to avoid breaking position:fixed)
watch(isOrbOverCard, (isOver) => {
  if (showcaseDemo) return;
  if (typeof document !== "undefined") {
    const appWrapper = document.getElementById("app-wrapper");
    if (appWrapper) {
      if (isOver) {
        appWrapper.classList.add("earthquake-global");
      } else {
        appWrapper.classList.remove("earthquake-global");
      }
    }
  }
});

// Prevent scrollbar flicker during orb drag (earthquake effect can cause overflow)
watch(isDraggingOrb, (isDragging) => {
  if (showcaseDemo) return;
  if (typeof document !== "undefined") {
    if (isDragging) {
      document.documentElement.classList.add("no-scroll-during-drag");
      document.body.classList.add("no-scroll-during-drag");
    } else {
      document.documentElement.classList.remove("no-scroll-during-drag");
      document.body.classList.remove("no-scroll-during-drag");
    }
  }
});

const sealCorrupting = computed(() => isAltarActive.value && isDraggingOrb.value && isOrbOverCard.value);

const legacyAura = vaalStudy ? null : useAltarAura({
  containerRef: altarPlatformRef,
  isActive: isAltarActive,
  isVaalMode: isOrbOverCard,
  tier: computed(() => displayCard.value?.tier),
  isFoil: computed(() => isFoilReady.value),
  isSynthesised: computed(() => isCurrentCardSynthesised.value),
});
const resetAura = () => legacyAura?.resetAura();


// Handle mouse movement over orbs container for brush/sweep effect
const handleOrbsContainerMouseMove = (event: MouseEvent) => {
  // Don't push orbs if we're dragging one
  if (isDraggingOrb.value) return;

  // Get position relative to container
  const container = orbsPhysicsContainerRef.value;
  if (!container) return;

  const rect = container.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;

  // Push orbs away from cursor (subtle effect)
  physicsPushOrbsFrom(x, y, 28, 0.0018);
};

const canUseOrb = computed(() => vaalOrbs.value > 0 && isCardOnAltar.value && !props.seasonOrbsLocked &&
  !isBlockingInteractions.value && !isCurrentCardSynthesised.value && !isCurrentCardCorrupted.value);

const startDragOrb = (event: MouseEvent | TouchEvent, index: number | null, fallbackIndex?: number) => {
  if (!canUseOrb.value) return;

  event.preventDefault();

  // Close share modal if present (to allow new recording)
  if (showShareModal.value) {
    closeShareModal();
  }

  // Auto-start recording if enabled
  startAutoRecording();

  const clientX = "touches" in event ? event.touches[0].clientX : event.clientX;
  const clientY = "touches" in event ? event.touches[0].clientY : event.clientY;

  // Get the origin position from physics-positioned orb element
  const orbElement = event.currentTarget as HTMLElement | null;
  if (orbElement) {
    const rect = orbElement.getBoundingClientRect();
    originX = rect.left + rect.width / 2;
    originY = rect.top + rect.height / 2;

    // Calculate click offset from orb center to prevent jump
    clickOffsetX = clientX - originX;
    clickOffsetY = clientY - originY;
  }

  // Detach orb from physics simulation during drag
  if (index !== null) physicsStartDrag(index);
  draggedFallbackOrb.value = fallbackIndex;
  isDraggingOrb.value = true;
  draggedOrbIndex.value = index;

  currentX = clientX;
  currentY = clientY;

  // Record initial position and orb_pickup event relative to card center
  if (isRecording.value && altarCardRef.value) {
    const cardRect = altarCardRef.value.getBoundingClientRect();
    const cardCenter = {
      x: cardRect.left + cardRect.width / 2,
      y: cardRect.top + cardRect.height / 2,
    };
    recordEvent("orb_pickup", {
      x: clientX - cardCenter.x,
      y: clientY - cardCenter.y,
    });
    recordPosition(clientX, clientY, cardCenter);
  }

  // Wait for floating orb to be rendered, then set initial position
  // Position the floating orb so that the click point stays at the same visual position
  nextTick(() => {
    if (floatingOrbRef.value) {
      // Position orb center at (clientX - clickOffsetX, clientY - clickOffsetY)
      // This keeps the orb visually in the same place as the original
      const orbCenterX = clientX - clickOffsetX;
      const orbCenterY = clientY - clickOffsetY;

      gsap.set(floatingOrbRef.value, {
        left: orbCenterX,
        top: orbCenterY,
        xPercent: -50,
        yPercent: -50,
      });
    }
  });

  if (showcaseDemo) return;
  document.addEventListener("mousemove", onDragOrb);
  document.addEventListener("mouseup", endDragOrb);
  document.addEventListener("touchmove", onDragOrb, { passive: false });
  document.addEventListener("touchend", endDragOrb);
};

const onDragOrb = (event: MouseEvent | TouchEvent) => {
  if (!isDraggingOrb.value || !floatingOrbRef.value) return;

  if ("touches" in event) {
    event.preventDefault();
  }

  const clientX = "touches" in event ? event.touches[0].clientX : event.clientX;
  const clientY = "touches" in event ? event.touches[0].clientY : event.clientY;

  currentX = clientX;
  currentY = clientY;

  // Calculate orb center position by applying click offset
  const orbCenterX = clientX - clickOffsetX;
  const orbCenterY = clientY - clickOffsetY;

  // Instant position update using GSAP set (no animation)
  // Apply click offset to keep orb visually attached to click point
  gsap.set(floatingOrbRef.value, {
    left: orbCenterX,
    top: orbCenterY,
  });

  // Check if orb is over the card (use orb center, not mouse position)
  if (altarCardRef.value) {
    const cardRect = altarCardRef.value.getBoundingClientRect();
    const isOver =
      orbCenterX >= cardRect.left &&
      orbCenterX <= cardRect.right &&
      orbCenterY >= cardRect.top &&
      orbCenterY <= cardRect.bottom;

    // Record card hover/leave events for replay
    if (isRecording.value && isOver !== isOrbOverCard.value) {
      const cardCenter = {
        x: cardRect.left + cardRect.width / 2,
        y: cardRect.top + cardRect.height / 2,
      };
      recordEvent(isOver ? "card_hover" : "card_leave", {
        x: orbCenterX - cardCenter.x,
        y: orbCenterY - cardCenter.y,
      });
    }

    isOrbOverCard.value = isOver;
  }

  // Update heartbeat intensity based on proximity (use orb center)
  updateHeartbeat(orbCenterX, orbCenterY);

  // Record position for replay relative to card center
  if (isRecording.value && altarCardRef.value) {
    const cardRect = altarCardRef.value.getBoundingClientRect();
    const cardCenter = {
      x: cardRect.left + cardRect.width / 2,
      y: cardRect.top + cardRect.height / 2,
    };
    recordPosition(orbCenterX, orbCenterY, cardCenter);
  }
};

async function applyOrbToCard(card: Card, orbIndex: number | null) {
  const cardTier = card.tier;
  verdict.value = undefined;
  lastNoBallsDrop.value = null;
  isResolvingCorruption.value = true;

  try {
    // Consume animation - orb shrinks and disappears with dramatic effect
    if (floatingOrbRef.value) {
      await new Promise<void>((resolve) => {
        gsap.to(floatingOrbRef.value, {
          scale: 0,
          opacity: 0,
          duration: 0.3,
          ease: "power3.in",
          onComplete: resolve,
        });
      });
    }

    // Remove the dragged orb from physics world
    if (orbIndex !== null) {
      physicsRemoveOrb(orbIndex, false);
    }

    isDraggingOrb.value = false;
    draggedOrbIndex.value = null;
    resetHeartbeatEffects();

    // ========================================================================
    // NEW FLOW: Server-side vs Client-side outcome calculation
    // ========================================================================
    const requested = seasonRequested.value;
    const foil = isCardFoil(card);
    const variants = foil ? FOIL_VAAL_OUTCOMES : VAAL_OUTCOMES;
    const override = canForceOutcome.value && Object.hasOwn(variants, requested) ? requested as AnyVaalOutcome : undefined;

    if (adminTest) {
      await handleVaalOutcome(override ?? simulateVaalOutcomeLocal());
    } else if (props.seasonReplay) {
      await handleVaalOutcome(props.seasonReplay.outcome, props.seasonReplay.newCard);
    } else if (props.seasonCorrupt) {
      const result = await props.seasonCorrupt(card, override);
      vaalOrbs.value = result.vaalOrbs;
      await handleVaalOutcome(result.outcome, result.newCard);
    } else if (isLiveAltar.value) {
      const result = await $fetch<SeasonCorruption>('/api/sets/corrupt', {
        method: 'POST',
        body: { uid: Math.floor(card.uid), foil: isCardFoil(card), requestId: crypto.randomUUID() },
        retry: 1,
        retryStatusCodes: [502, 503, 504],
        // A request that hangs must not leave the Altar on "Vaal en cours" for ever.
        timeout: 20_000,
      });
      vaalOrbs.value = result.vaalOrbs;
      lastNoBallsDrop.value = result.noBalls ?? null;
      emit('corrupted', result);
      await handleVaalOutcome(result.corrupted ? "corrupted" : result.outcome, result.newCard);
      // The hint of the series follows the Vaal; a corrupted card left the normal copies with it
      if (!result.corrupted) setStreak(card.uid, result.streak ?? 0);
      void seasonChronicle?.refresh();
    } else if (shouldUseServerOutcome.value) {
      // PRODUCTION MODE: Use Edge Function for server-side outcome
      console.log('[Altar] Using server-side outcome calculation');

      // Start processing animation while waiting for server
      await startVaalProcessing(cardTier);

      // Call the Edge Function
      const result = await callVaalOutcomeEdgeFunction();

      if (result.success && result.outcome) {
        // Update local state with server-validated values
        if (typeof result.vaalOrbs === 'number') {
          vaalOrbs.value = result.vaalOrbs;
        }
        if (result.atlasInfluenceConsumed) {
          atlasInfluenceBuff.value = null;
        }

        // End processing animation
        await endVaalProcessing(cardTier);

        // Play the outcome animation with server-provided data
        await handleVaalOutcome(result.outcome, result.newCard);
      } else {
        // Handle error - respawn orb and cancel processing
        console.error('[Altar] Edge Function failed:', result.error);
        await cancelVaalProcessing();

        // Cancel recording if active
        if (isRecording.value) {
          cancelRecording();
        }

        verdict.value = { outcome: "unconfirmed", cardName: card.name };
        console.error(`[Altar] Vaal outcome failed: ${result.error}`);
      }
    } else {
      // MOCK/DEBUG MODE: Use client-side outcome calculation
      console.log('[Altar] Using client-side outcome calculation (mock/debug mode)');
      const outcome = season && override
        ? (await $fetch<{ outcome: AnyVaalOutcome }>("/api/sets/altar-outcome", {
            method: "POST", body: { outcome: override, foil },
          })).outcome
        : simulateVaalOutcomeLocal();
      await handleVaalOutcome(outcome);
    }
  } catch (error) {
    // A refusal of the server (4xx) carries its reason, written for the player. Anything else (5xx,
    // timeout, network) may have happened after the Vaal was recorded: the season Altar then reads
    // the orbs and the Coffre again from the server rather than guess.
    const failure = error as { statusCode?: number; data?: { statusMessage?: string } };
    const refused = typeof failure.statusCode === 'number' && failure.statusCode >= 400 && failure.statusCode < 500;
    if (refused) console.warn("[Altar] Corruption refused:", failure.statusCode, failure.data?.statusMessage);
    else console.error("[Altar] Corruption could not finish:", error);
    if (isRecording.value) cancelRecording();
    if (isVaalProcessing.value) await cancelVaalProcessing();
    verdict.value = {
      outcome: "unconfirmed",
      cardName: card.name,
      reason: refused && failure.data?.statusMessage ? failure.data.statusMessage : isLiveAltar.value ? t("altar.errors.lost") : undefined,
    };
    if (isLiveAltar.value) emit("resync");
    isAnimating.value = false;
    isCardBeingDestroyed.value = false;
    isDraggingOrb.value = false;
    draggedOrbIndex.value = null;
    resetHeartbeatEffects();
    resetAura();
  } finally {
    reconcilePhysicsOrbs(vaalOrbs.value);
    isResolvingCorruption.value = false;
  }
}

function detachOrbDragListeners() {
  document.removeEventListener("mousemove", onDragOrb);
  document.removeEventListener("mouseup", endDragOrb);
  document.removeEventListener("touchmove", onDragOrb);
  document.removeEventListener("touchend", endDragOrb);
}

async function applyAdminTestOrb() {
  const card = displayCard.value;
  if (!adminTest || !canUseOrb.value || !card) return;
  const platformBounds = altarPlatformRef.value?.getBoundingClientRect();
  if (platformBounds && (platformBounds.top < 100 || platformBounds.bottom > window.innerHeight - 40)) {
    altarAreaRef.value?.scrollIntoView({ block: "center", behavior: "instant" });
  }
  await applyOrbToCard(card, orbPositions.value.length ? 0 : null);
}

async function endDragOrb() {
  if (!isDraggingOrb.value) return;
  const currentDragIndex = draggedOrbIndex.value;
  draggedFallbackOrb.value = undefined;
  detachOrbDragListeners();

  const card = displayCard.value;
  if (isOrbOverCard.value && vaalOrbs.value > 0 && card && !isCardFinal(card)) {
    await applyOrbToCard(card, currentDragIndex);
    return;
  }

  // Cancel recording if orb not dropped on card
  if (isRecording.value) {
    cancelRecording();
  }

  // Check if orb was dropped inside the physics container
  const containerBounds = getPhysicsContainerBounds();
  const orbCenterX = currentX - clickOffsetX;
  const orbCenterY = currentY - clickOffsetY;

  // Calculate position relative to physics container
  let dropInContainer = false;
  let relativeX = 0;
  let relativeY = 0;

  if (containerBounds) {
    relativeX = orbCenterX - containerBounds.left - 22; // Center to top-left (half orb size)
    relativeY = orbCenterY - containerBounds.top - 22;

    // Check if drop position is within container bounds
    dropInContainer =
      relativeX >= -22 &&
      relativeX <= containerBounds.width &&
      relativeY >= -22 &&
      relativeY <= containerBounds.height;
  }

  // Animate floating orb fade out
  isReturningOrb.value = true;
  resetHeartbeatEffects();

  if (floatingOrbRef.value) {
    await new Promise<void>((resolve) => {
      gsap.to(floatingOrbRef.value, {
        opacity: 0,
        scale: 0.6,
        duration: 0.2,
        ease: "power2.in",
        onComplete: resolve,
      });
    });
  }

  // Re-add orb to physics at appropriate position
  if (currentDragIndex !== null) {
    if (dropInContainer) {
      // Drop at the release position within the box
      physicsDropOrbAt(currentDragIndex, relativeX, relativeY);
    } else {
      // Respawn from top of the box
      physicsRespawnFromTop(currentDragIndex);
    }
  }

  isDraggingOrb.value = false;
  draggedOrbIndex.value = null;
  resetHeartbeatEffects();
  isReturningOrb.value = false;
}

// Local showcase driver. Selections, the drag, and resolution use the original altar methods.
const mouseAt = (type: 'mousedown' | 'mousemove', x: number, y: number) =>
  new MouseEvent(type, { clientX: x, clientY: y, cancelable: true });

function showcaseState() {
  if (!showcaseDemo) return null;
  return {
    busy: isBlockingInteractions.value,
    dragging: isDraggingOrb.value,
    hovering: sealCorrupting.value,
    cardId: displayCard.value?.id ?? null,
    foil: isCurrentCardFoil.value,
    synthesised: isCurrentCardSynthesised.value,
    verdict: verdict.value?.outcome ?? null,
    bounds: altarCardRef.value?.getBoundingClientRect() ?? null,
  };
}

function showcaseSelect(cardId: string) {
  if (!showcaseDemo || isBlockingInteractions.value || !testCardById.has(cardId)) return false;
  selectedCardId.value = cardId;
  return true;
}

function showcasePick(x: number, y: number) {
  if (!showcaseDemo || !canUseOrb.value) return false;
  originX = x;
  originY = y;
  clickOffsetX = 0;
  clickOffsetY = 0;
  startDragOrb(mouseAt('mousedown', x, y), null);
  return isDraggingOrb.value;
}

function showcaseMove(x: number, y: number) {
  if (showcaseDemo) onDragOrb(mouseAt('mousemove', x, y));
}

async function showcaseRelease(outcome: AnyVaalOutcome) {
  if (!showcaseDemo || !isDraggingOrb.value || !sealCorrupting.value) return false;
  chooseTestOutcome(outcome);
  if (requestedOutcome.value !== outcome) return false;
  await endDragOrb();
  return verdict.value?.outcome === outcome;
}

// The Temple: put a placed card back on the Altar, and play the verdict on it.
function templeSelect(uid: number, foil: boolean, synthesised = false) {
  const card = localCollection.value.find(entry => Math.floor(entry.uid) === uid && Boolean(entry.foil) === foil && Boolean(entry.synthesised) === synthesised);
  if (!card || isAnimating.value) return false;
  preferredVariation = synthesised ? "synthesised" : foil ? "foil" : "standard";
  selectedTier.value = card.tier as CardTier;
  selectedCardInTier.value = card.id;
  selectedCardId.value = card.id;
  return true;
}
async function templePlay(outcome: AnyVaalOutcome, newCard?: import('~/types/vaalOutcome').VaalOutcomeNewCard) {
  if (!isCardOnAltar.value) return false;
  await handleVaalOutcome(outcome, newCard);
  return true;
}
// Vaal Priest: a card bought back from its reprieve returns to the Altar, and the new Vaal (already
// decided by the server) plays on it like any corruption.
async function priestReturn(uid: number, foil: boolean, outcome?: AnyVaalOutcome, newCard?: import('~/types/vaalOutcome').VaalOutcomeNewCard, orbs?: number) {
  if (isAnimating.value || isBlockingInteractions.value) return false;
  const card = props.seasonCatalogue?.find(entry => Math.floor(entry.uid) === uid);
  if (!card) return false;
  localCollection.value.push({ ...card, uid: uid + 0.999, foil, synthesised: false, variation: undefined });
  if (typeof orbs === "number") vaalOrbs.value = orbs;
  await nextTick();
  if (!templeSelect(uid, foil)) return false;
  // The card flies back onto the Altar; the Vaal speaks once it has landed.
  const start = performance.now();
  await new Promise<void>(resolve => {
    const wait = () => (isCardOnAltar.value && !isAnimating.value) || performance.now() - start > 4000 ? resolve() : setTimeout(wait, 80);
    setTimeout(wait, 500);
  });
  await new Promise(resolve => setTimeout(resolve, 450));
  // Saved without a new Vaal yet: the card waits on the Altar for the player's orb.
  if (!outcome) return true;
  return templePlay(outcome, newCard);
}
// The card held for the Vaal comes onto the Altar by itself.
watch(() => props.seasonOnly, held => {
  if (held) setTimeout(() => { if (!isCardOnAltar.value) templeSelect(held.uid, held.foil); }, 400);
}, { immediate: true });

onMounted(() => {
  if (props.seasonInitial) setTimeout(() => templeSelect(props.seasonInitial!.uid, props.seasonInitial!.foil, Boolean(props.seasonInitial!.synthesised)), 400);
});

defineExpose({ showcaseState, showcaseSelect, showcasePick, showcaseMove, showcaseRelease, templeSelect, templePlay, priestReturn });

</script>

<template>
  <NuxtLayout :name="adminTest ? false : undefined">
    <div :class="adminTest ? 'altar-admin-host' : 'page-container page-container--wide'">
      <!-- Auth required -->
      <div
        v-if="!loggedIn"
        class="min-h-[60vh] flex items-center justify-center"
      >
        <RunicBox padding="lg" max-width="400px" centered>
          <div class="w-40 h-40 mx-auto mb-6">
            <img
              src="/images/logo.png"
              :alt="t('altar.images.logo')"
              class="w-full h-full object-contain"
            />
          </div>
          <h1 class="font-display text-2xl text-poe-text mb-3">
            {{ t("altar.auth.title") }}
          </h1>
          <p class="font-body text-poe-text-dim mb-8 leading-relaxed">
            {{ t("altar.auth.description") }}
          </p>
          <RunicButton
            href="/auth/twitch"
            :external="false"
            variant="twitch"
            icon="twitch"
            rune-left="✦"
            rune-right="✦"
          >
            {{ t("altar.auth.button") }}
          </RunicButton>
        </RunicBox>
      </div>

      <AltarClosed v-if="loggedIn && !altarOpen && !isLoadingSettings" />

      <!-- Main altar content -->
      <div
        v-if="loggedIn && altarOpen"
        class="altar-page"
        :data-vaal-screen="adminTest ? '' : undefined"
        :class="bodyEarthquakeClasses"
        :style="earthquakeBodyStyles"
      >
        <!-- Header + Card selector -->
        <div
          v-if="!adminTest"
          class="altar-selector-section"
          :class="headerEarthquakeClasses"
          :style="earthquakeHeaderStyles"
        >
          <RunicHeader
            :title="headerTitle ?? t('altar.title')"
            :subtitle="headerSubtitle ?? t('altar.subtitle')"
          />
        </div>

        <!-- Offrande | Autel | Orbes et chronique : tout à portée, sans défiler -->
        <p v-if="reference" class="altar-reference">
          {{ t("altar.test.reference") }}
        </p>
        <template v-else-if="adminTest">
          <p v-if="!showcaseDemo" class="altar-test__banner">
            {{ t("altar.test.banner") }}
          </p>
        </template>
        <slot v-else-if="$slots.banner" name="banner" />
        <div v-else-if="season" class="altar-reference">
          <strong>{{ t(seasonReplay ? "altar.live.replay" : isLiveAltar ? "altar.live.mode" : "altar.practice.mode") }}</strong>
          · {{ t(seasonReplay ? "altar.live.replayNotice" : isLiveAltar ? "altar.live.notice" : canToggleLive ? "altar.live.practiceNotice" : "altar.practice.notice") }}
          <RunicButton v-if="canToggleLive" variant="secondary" size="sm"
            :disabled="isResolvingCorruption || isDraggingOrb || seasonLoading"
            @click="emit('toggle-live')">
            {{ t(isLiveAltar ? "altar.live.try" : "altar.live.enter") }}
          </RunicButton>
          <RunicButton v-if="seasonReplay && verdict" variant="secondary" size="sm"
            :disabled="isResolvingCorruption" @click="emit('restart')">
            {{ t("altar.live.replayAgain") }}
          </RunicButton>
        </div>
        <div class="altar-workbench">
        <aside
          class="altar-offering"
          :class="headerEarthquakeClasses"
          :style="earthquakeHeaderStyles"
        >
          <RunicBox padding="md">
            <p class="vault-kicker altar-offering__kicker">{{ t("altar.offering.title") }}</p>
            <p v-if="seasonLoading" role="status">{{ t("collection.loading") }}</p>
            <div v-else-if="seasonFailed" role="alert">
              <p>{{ t("collection.vault.seasonLoadError") }}</p>
              <RunicButton size="sm" variant="secondary" @click="emit('retry')">
                {{ t("collection.vault.retry") }}
              </RunicButton>
            </div>
            <p v-else-if="season && seasonDemo" class="altar-reference">{{ t("altar.practice.demo") }}</p>
            <div v-if="!seasonLoading && !seasonFailed" class="selector-container" :class="{ 'selector-container--test': adminTest }">
              <RunicSelect v-if="adminTest" class="altar-test__editions" :model-value="testEdition || 'all'"
                :options="testEditionOptions" :label="t('altar.test.edition')" :placeholder="t('altar.test.allEditions')" size="sm"
                :disabled="isBlockingInteractions" @update:model-value="value => testEdition = value === 'all' ? '' : String(value)" />
              <!-- Tier Tabs using RunicRadio -->
              <div class="tier-selector">
                <RunicRadio
                  v-model="selectedTier"
                  :options="tierTabOptions"
                  :aria-label="t('altar.selector.tiers')"
                  size="sm"
                  :disabled="isBlockingInteractions || seasonLocked"
                />
              </div>

              <!-- Controls Row -->
              <div class="selector-controls">
                <!-- Card Selection Dropdown -->
                <div class="selector-field selector-field--card">
                  <RunicSelect
                    v-model="selectedCardInTier"
                    :aria-label="t('altar.selector.chooseCard')"
                    :options="currentTierCardOptions"
                    :label="adminTest ? t('altar.test.card') : undefined"
                    :placeholder="t('altar.selector.selectCard')"
                    size="sm"
                    :searchable="true"
                    :disabled="isBlockingInteractions || seasonLocked || !currentTierHasCards"
                  />
                </div>

                <!-- Variant Selection (always visible, disabled when not applicable) -->
                <div class="selector-field selector-field--variant">
                  <RunicSelect
                    v-model="selectedVariation"
                    :aria-label="t('altar.selector.variant')"
                    :options="variationOptions"
                    :label="adminTest ? t('altar.test.variant') : undefined"
                    :placeholder="t('altar.variations.standard')"
                    size="sm"
                    :disabled="!isVariantSelectEnabled || seasonLocked"
                  />
                </div>

                <!-- Remove Button (always visible, disabled when not applicable) -->
                <div class="selector-field selector-field--action">
                  <RunicButton
                    size="sm"
                    rune-left="✕"
                    rune-right="✕"
                    :disabled="!isRemoveButtonEnabled || seasonLocked"
                    @click="removeCardFromAltar"
                  >
                    {{ t("altar.selector.remove") }}
                  </RunicButton>
                </div>
              </div>
            </div>
            <RunicButton v-if="season && setsTwitchLogin && !sessionLoggedIn && !seasonLoading"
              href="/auth/twitch/start" :external="false" variant="twitch" icon="twitch" size="sm">
              {{ t("altar.practice.signIn") }}
            </RunicButton>
            <p class="altar-offering__hint">{{ offeringHint ?? t("altar.offering.hint") }}</p>
          </RunicBox>
        </aside>

        <!-- Altar area -->
        <div ref="altarAreaRef" class="altar-area" :class="{ 'altar-area--verdict': showVerdicts }">
          <!-- The altar platform -->
          <div
            ref="altarPlatformRef"
            class="altar-platform"
            :class="vaalStudy ? 'altar-platform--vaal-study' : altarClasses"
          >
            <AltarVaalSeal3D
              v-if="vaalStudy"
              :foil="isAltarActive && isFoilReady && !isCurrentCardSynthesised"
              :synthesised="isAltarActive && isCardOnAltar && isCurrentCardSynthesised"
              :synthesising="isSynthesisedGlitchActive"
              :tier="displayCard?.tier"
              :corrupting="sealCorrupting"
              :carved-socket="carvedSocket"
            />
            <AltarRunes v-else />

            <!-- Card slot -->
            <div
              class="altar-card-slot"
              :class="{
                'altar-card-slot--active': isCardOnAltar,
                'altar-card-slot--highlight': isOrbOverCard,
                'altar-card-slot--carved': carvedSocket,
              }"
            >
              <!-- Empty state -->
              <div v-if="!displayCard" class="altar-empty">
                <div v-if="!carvedSocket" class="altar-empty__icon">◈</div>
                <p class="altar-empty__text">{{ carvedSocket ? t("altar.verdict.emptySocket") : t("altar.empty") }}</p>
              </div>

              <!-- Card display with 3D flip -->
              <div
                v-if="cardOnStage && isCardOnAltar"
                ref="altarCardRef"
                class="altar-card"
                :class="{
                  'altar-card--flipped': isCardFlipped,
                  'altar-card--animating':
                    isCardAnimatingIn || isCardAnimatingOut,
                  'altar-card--heartbeat':
                    !isCardAnimatingIn &&
                    !isCardAnimatingOut &&
                    !isCardBeingDestroyed &&
                    !isAnimating,
                  'altar-card--panicking':
                    isDraggingOrb && !isCardAnimatingIn && !isCardAnimatingOut,
                  'altar-card--destroying': isCardBeingDestroyed,
                }"
                :style="heartbeatStyles"
              >
                <!-- Front face - GameCard with full interactivity -->
                <div
                  ref="cardFrontRef"
                  class="altar-card__face altar-card__face--front"
                >
                  <div class="altar-card__game-card-wrapper">
                    <GameCard :card="cardOnStage" :owned="true" :finish="finishOf(cardOnStage)"
                      :finish-brand="finishOf(cardOnStage) ? corruptions[cardOnStage.uid] : undefined" />
                    <AltarCracks v-if="cracks && cardOnStage === displayCard" :count="cracks" />
                  </div>
                </div>

                <!-- Back face - Card back design -->
                <div class="altar-card__face altar-card__face--back">
                  <div class="card-back">
                    <div class="card-back__bg"></div>
                    <div class="card-back__frame">
                      <div class="card-back__border"></div>
                      <span class="card-back__rune card-back__rune--tl">✧</span>
                      <span class="card-back__rune card-back__rune--tr">✧</span>
                      <span class="card-back__rune card-back__rune--bl">✧</span>
                      <span class="card-back__rune card-back__rune--br">✧</span>
                    </div>
                    <div class="card-back__logo-wrapper">
                      <img
                        :src="cardBackLogoUrl"
                        :alt="t('app.name')"
                        class="card-back__logo"
                      />
                    </div>
                    <div class="card-back__decoration">
                      <div class="card-back__line card-back__line--top"></div>
                      <div
                        class="card-back__line card-back__line--bottom"
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div v-if="showVerdicts && !showcaseDemo" class="altar-verdict" role="status" aria-atomic="true">
            <div v-if="verdict" class="altar-verdict__seal" :data-outcome="verdict.outcome">
              <OutcomeSigil :outcome="verdict.outcome" :size="32" />
              <div>
                <strong>{{ t(`altar.verdict.${verdict.outcome}`) }}</strong>
                <p>
                  {{ verdict.cardName }}<template v-if="verdict.resultName"> → {{ verdict.resultName }}</template>
                  <template v-else-if="verdict.outcome === 'duplicate'"> · {{ t("altar.verdict.copy") }}</template>
                </p>
                <p v-if="verdict.reason" class="altar-verdict__reason">{{ verdict.reason }}</p>
              </div>
            </div>
            <div v-else-if="isResolvingCorruption" class="altar-verdict__seal">
              <OutcomeSigil outcome="nothing" :size="32" />
              <strong>{{ t("altar.verdict.pending") }}</strong>
            </div>
          </div>
          <slot name="altar-note" :card="displayCard" :live="isLiveAltar" :verdict="Boolean(verdict) && !isResolvingCorruption"
            :drop="lastNoBallsDrop" :orbs="vaalOrbs" />
        </div>

        <!-- Vaal Orbs inventory -->
        <div
          class="vaal-orbs-section"
          :class="vaalSectionEarthquakeClasses"
          :style="earthquakeVaalStyles"
        >
          <RunicBox v-if="adminTest" padding="md" class="altar-test__controls">
            <RunicSelect :model-value="requestedOutcome" :options="forcedOutcomeOptions" :label="t('altar.test.outcome')" size="sm"
              :disabled="!canUseOrb" @update:model-value="chooseTestOutcome" />
            <div class="altar-test__actions">
              <RunicButton size="sm" :disabled="!canUseOrb" @click="applyAdminTestOrb">{{ t("altar.test.applyOrb") }}</RunicButton>
              <RunicButton size="sm" variant="secondary" :disabled="isBlockingInteractions" @click="emit('restart')">
                {{ t("altar.test.reset") }}
              </RunicButton>
            </div>
          </RunicBox>

          <slot name="side" />

          <template v-if="!seasonHideOrbs">
          <!-- Header with actions -->
          <div class="vaal-header-wrapper">
            <div class="vaal-header">
              <div class="vaal-header__accent vaal-header__accent--left"></div>
              <div class="vaal-header__accent vaal-header__accent--right"></div>

              <div class="vaal-header__content">
                <div class="vaal-header__left">
                  <h3 class="vaal-header__title">
                    <span class="vaal-header__rune">◆</span>
                    {{ t("altar.vaalOrbs.title") }}
                    <span class="vaal-header__rune">◆</span>
                  </h3>
                  <p class="vaal-header__subtitle">
                    <template v-if="isCurrentCardSynthesised">
                      <span class="vaal-header__subtitle--synthesised">{{
                        t("altar.vaalOrbs.synthesisedMessage")
                      }}</span>
                    </template>
                    <template v-else-if="isCurrentCardCorrupted">
                      <span class="vaal-header__subtitle--corrupted">{{
                        t("altar.vaalOrbs.corruptedMessage")
                      }}</span>
                    </template>
                    <template v-else-if="isCurrentCardFoil">
                      <span class="vaal-header__subtitle--foil">{{
                        t("altar.vaalOrbs.foilMessage")
                      }}</span>
                    </template>
                    <template v-else>
                      {{ t("altar.vaalOrbs.subtitle") }}
                    </template>
                  </p>
                  <button
                    type="button"
                    class="vaal-info-link"
                    @click="showVaalInfoModal = true"
                  >
                    {{ t("altar.vaalOrbs.infoLink") }}
                  </button>
                </div>

                <div class="vaal-header__actions">
                  <span
                    v-if="isRecording"
                    class="vaal-header__recording"
                    :title="t('altar.vaalOrbs.recording')"
                  >
                    <span class="vaal-header__recording-dot"></span>
                    <span class="vaal-header__recording-text">{{
                      t("altar.vaalOrbs.rec")
                    }}</span>
                  </span>
                  <RunicNumber
                    :value="vaalOrbs"
                    color="vaal"
                    size="sm"
                    icon-src="/images/vaal-risitas.png"
                  />
                  <RunicButton
                    v-if="!adminTest && (!practice || canForceOutcome)"
                    variant="ghost"
                    size="sm"
                    icon="settings"
                    class="vaal-header__settings"
                    :title="t('altar.preferences.title')"
                    @click="showPreferencesModal = true"
                  >
                    <span class="sr-only">{{
                      t("altar.preferences.title")
                    }}</span>
                  </RunicButton>
                </div>
              </div>

              <div class="vaal-header__edge"></div>
            </div>
          </div>

          <RunicBox padding="md" class="vaal-orbs-box" attached>
            <!-- Sync Status Banner -->
            <SyncStatusBanner
              v-if="!season"
              :is-syncing="isSyncProcessing || isCollectionSyncing"
              :is-loading="isLoadingCollection || isReloadingCollection"
              :has-error="!!syncError"
              :error-message="syncError?.message"
            />

            <!-- Physics-enabled orbs container -->
            <div
              ref="orbsPhysicsContainerRef"
              class="vaal-orbs-physics-container"
              @mousemove="handleOrbsContainerMouseMove"
            >
              <!-- Physics-controlled orbs (when physics is ready) -->
              <template v-if="isPhysicsReady">
                <div
                  v-for="(orb, index) in orbPositions"
                  :key="orb.id"

                  class="vaal-orb vaal-orb--physics"
                  :class="{
                    'vaal-orb--disabled':
                      !isCardOnAltar ||
                      isBlockingInteractions ||
                      isReturningOrb ||
                      isCurrentCardSynthesised,
                    'vaal-orb--dragging': orb.isBeingDragged,
                  }"
                  :style="{
                    transform: `translate(${orb.x}px, ${orb.y}px) rotate(${orb.angle}rad)`
                  }"
                  @mousedown="(e) => startDragOrb(e, index)"
                  @touchstart="(e) => startDragOrb(e, index)"
                >
                  <img
                    :src="cardBackLogoUrl"
                    :alt="t('altar.images.vaalOrb')"
                    class="vaal-orb__image"
                  />
                </div>
              </template>

              <!-- Fallback: static orbs while physics initializes -->
              <template v-else-if="vaalOrbs > 0 && sealSettled">
                <div class="vaal-orbs-fallback">
                  <div
                    v-for="index in vaalOrbs"
                    :key="index"
                    class="vaal-orb vaal-orb--static"
                    :class="{
                      'vaal-orb--disabled': !adminTest || !canUseOrb,
                      'vaal-orb--dragging': draggedFallbackOrb === index,
                    }"
                    @mousedown="adminTest && startDragOrb($event, null, index)"
                    @touchstart="adminTest && startDragOrb($event, null, index)"
                  >
                    <img
                      :src="cardBackLogoUrl"
                      :alt="t('altar.images.vaalOrb')"
                      class="vaal-orb__image"
                    />
                  </div>
                </div>
              </template>

              <!-- Empty state -->
              <div v-if="vaalOrbs === 0" class="vaal-orbs-empty">
                <span class="vaal-orbs-empty__icon">◇</span>
                <RunicButton v-if="season" variant="ghost" size="sm" @click="isLiveAltar ? emit('retry') : emit('restart')">
                  {{ t(isLiveAltar ? "altar.live.refresh" : "altar.practice.restart") }}
                </RunicButton>
                <p v-if="isLiveAltar">{{ t("altar.live.claim") }}</p>
                <span v-else class="vaal-orbs-empty__text">{{ t("altar.vaalOrbs.empty") }}</span>
              </div>
            </div>
          </RunicBox>

          </template>

          <!-- Les derniers sacrifices des autres exilés -->
          <RunicBox v-if="!adminTest && !$slots.side && (activityLogsEnabled || season)" padding="md" class="altar-chronicle">
            <div class="altar-chronicle__head">
              <p class="vault-kicker">{{ t("altar.chronicle.title") }}</p>
              <span v-if="activityLogsEnabled" class="altar-chronicle__live">{{ t("home.chronicle.live") }}</span>
            </div>
            <ClientOnly>
              <HomeSacrificeChronicle :limit="4" compact :logs="chronicleLogs" :empty-text="season ? t('home.chronicle.seasonEmpty') : undefined" />
            </ClientOnly>
          </RunicBox>
        </div>
        </div>

        <slot name="after" />

        <!-- Dragged orb (follows cursor) - position controlled by GSAP -->
        <Teleport to="body">
          <div
            v-if="isDraggingOrb"
            ref="floatingOrbRef"
            :data-comptoir-orbe="showcaseDemo || undefined"
            :aria-hidden="showcaseDemo || undefined"
            class="vaal-orb vaal-orb--floating"
            :class="{
              'vaal-orb--over-card': isOrbOverCard,
              'vaal-orb--returning': isReturningOrb,
            }"
          >
            <img
              :src="cardBackLogoUrl"
              :alt="t('altar.images.vaalOrb')"
              class="vaal-orb__image"
            />
          </div>
        </Teleport>

        <!-- Vaal Darkness Overlay (on hover) -->
        <Teleport v-if="!showcaseDemo" to="body">
          <div
            class="vaal-darkness-overlay"
            :class="{ 'vaal-darkness-overlay--active': isOrbOverCard }"
          />
        </Teleport>

        <!-- Synthesised Glitch Overlay (on outcome only) -->
        <Teleport to="body">
          <AltarGlitch v-if="isSynthesisedGlitchActive && !vaalStudy" :tier="displayCard?.tier" />
        </Teleport>

        <!-- Preferences Modal -->
        <Teleport to="body">
          <Transition name="modal">
            <div
              v-if="showPreferencesModal"
              class="prefs-modal-overlay"
              @click.self="showPreferencesModal = false"
            >
              <div class="prefs-modal">
                <div class="prefs-modal__header">
                  <h3 class="prefs-modal__title">
                    <span class="prefs-modal__icon">⚙</span>
                    {{ t("altar.preferences.title") }}
                  </h3>
                  <button
                    type="button"
                    class="prefs-modal__close"
                    :aria-label="t('common.close')"
                    @click="showPreferencesModal = false"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>

                <div class="prefs-modal__content">
                  <div v-if="canForceOutcome" class="prefs-section">
                    <label class="altar-reference__control">
                      {{ t("altar.preferences.forceOutcome") }}
                      <select v-model="requestedOutcome">
                        <option v-for="outcome in forcedOutcomeOptions" :key="outcome.value" :value="outcome.value">
                          {{ outcome.label }}
                        </option>
                      </select>
                    </label>
                    <p class="prefs-section__hint">{{ t("altar.preferences.forceOutcomeHint") }}</p>
                  </div>
                  <!-- Recording Preferences Section -->
                  <div v-else class="prefs-section">
                    <h4 class="prefs-section__title">
                      {{ t("altar.preferences.autoRecording") }}
                    </h4>
                    <p class="prefs-section__hint">
                      {{ t("altar.preferences.autoRecordingHint") }}
                    </p>

                    <div class="prefs-toggles">
                      <div class="prefs-toggle">
                        <span class="prefs-toggle__label">{{
                          t("vaalOutcomes.nothing.label")
                        }}</span>
                        <RunicRadio
                          v-model="recordOnNothing"
                          :toggle="true"
                          size="sm"
                        />
                      </div>

                      <div class="prefs-toggle">
                        <span
                          class="prefs-toggle__label prefs-toggle__label--foil"
                          >{{ t("vaalOutcomes.foil.label") }}</span
                        >
                        <RunicRadio
                          v-model="recordOnFoil"
                          :toggle="true"
                          size="sm"
                        />
                      </div>

                      <div class="prefs-toggle">
                        <span
                          class="prefs-toggle__label prefs-toggle__label--destroyed"
                          >{{ t("vaalOutcomes.destroyed.label") }}</span
                        >
                        <RunicRadio
                          v-model="recordOnDestroyed"
                          :toggle="true"
                          size="sm"
                        />
                      </div>

                      <div class="prefs-toggle">
                        <span
                          class="prefs-toggle__label prefs-toggle__label--transform"
                          >{{ t("vaalOutcomes.transform.label") }}</span
                        >
                        <RunicRadio
                          v-model="recordOnTransform"
                          :toggle="true"
                          size="sm"
                        />
                      </div>

                      <div class="prefs-toggle">
                        <span
                          class="prefs-toggle__label prefs-toggle__label--duplicate"
                          >{{ t("vaalOutcomes.duplicate.label") }}</span
                        >
                        <RunicRadio
                          v-model="recordOnDuplicate"
                          :toggle="true"
                          size="sm"
                        />
                      </div>

                      <div class="prefs-toggle">
                        <span
                          class="prefs-toggle__label prefs-toggle__label--synthesised"
                          >{{ t("vaalOutcomes.synthesised.label") }}</span
                        >
                        <RunicRadio
                          v-model="recordOnSynthesised"
                          :toggle="true"
                          size="sm"
                        />
                      </div>

                      <div class="prefs-toggle">
                        <span
                          class="prefs-toggle__label prefs-toggle__label--lose-foil"
                          >{{ t("vaalOutcomes.lose_foil.label") }}</span
                        >
                        <RunicRadio
                          v-model="recordOnLoseFoil"
                          :toggle="true"
                          size="sm"
                        />
                      </div>

                      <p class="prefs-experimental-notice">
                        {{ t("altar.preferences.experimental") }}
                      </p>
                    </div>
                  </div>

                </div>
              </div>
            </div>
          </Transition>
        </Teleport>

        <!-- Share Replay Panel - Slides in from left -->
        <Teleport to="body">
          <Transition name="share-slide">
            <div
              v-if="showShareModal"
              class="share-panel-container"
              :class="`share-panel--${shareModalContent.theme}`"
            >
              <div class="share-panel">
                <div class="share-panel__header">
                  <div class="share-panel__title-row">
                    <span class="share-panel__icon">{{
                      shareModalContent.icon
                    }}</span>
                    <h3 class="share-panel__title">
                      {{ shareModalContent.title }}
                    </h3>
                  </div>
                  <button
                    type="button"
                    class="share-panel__close"
                    :aria-label="t('common.close')"
                    @click="closeShareModal"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>

                <p class="share-panel__text">{{ shareModalContent.text }}</p>

                <!-- Error state -->
                <div v-if="saveError" class="share-panel__error">
                  <span class="share-panel__error-icon">⚠</span>
                  <span class="share-panel__error-text">{{ saveError }}</span>
                </div>

                <!-- URL state -->
                <div v-else class="share-panel__url">
                  <template v-if="generatedUrl">
                    <input
                      type="text"
                      :value="generatedUrl"
                      readonly
                      class="share-panel__input"
                      @click="($event.target as HTMLInputElement).select()"
                    />
                    <RunicButton
                      variant="primary"
                      size="sm"
                      @click="handleCopyUrl"
                    >
                      {{
                        urlCopied
                          ? t("altar.share.copied")
                          : t("altar.share.copy")
                      }}
                    </RunicButton>
                  </template>
                  <template v-else>
                    <div class="share-panel__input share-panel__input--loading">
                      <span>{{ t("altar.share.generating") }}</span>
                      <span class="share-panel__spinner"></span>
                    </div>
                  </template>
                </div>

                <div
                  v-if="generatedUrl && !saveError"
                  class="share-panel__actions"
                >
                  <a
                    :href="generatedUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="share-btn"
                    :class="shareModalContent.buttonClass"
                  >
                    <span class="share-btn__text">{{
                      shareModalContent.linkText
                    }}</span>
                    <svg
                      class="share-btn__icon"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                      />
                    </svg>
                  </a>
                </div>
              </div>
            </div>
          </Transition>
        </Teleport>
      </div>
    </div>

    <!-- Vaal Info Troll Modal -->
    <RunicModal
      v-model="showVaalInfoModal"
      :title="t('altar.vaalOrbs.infoModal.title')"
      icon="◆"
      max-width="sm"
    >
      <div class="vaal-info-modal">
        <div class="vaal-info-modal__icon">
          <img
            src="/images/vaal-risitas.png"
            :alt="t('altar.images.risitas')"
            class="vaal-info-modal__risitas"
          />
        </div>
        <p class="vaal-info-modal__text">
          {{ t("altar.vaalOrbs.infoModal.message") }}
        </p>
        <p class="vaal-info-modal__subtext">
          {{ t("altar.vaalOrbs.infoModal.submessage") }}
        </p>
      </div>
    </RunicModal>
  </NuxtLayout>

  <!-- Reload Modal for Critical Errors -->
  <ReloadModal />
</template>

<style scoped>
/* ==========================================
   ALTAR PAGE LAYOUT
   ========================================== */
/* Force overflow visible on parent containers for card animations */
:global(html),
:global(body) {
  overflow-x: clip !important;
}

:global(.main-content),
:global(.main-content__inner) {
  overflow: visible !important;
}

.altar-page {
  display: flex;
  flex-direction: column;
  gap: 2rem;
  padding-bottom: 4rem;
}

/* ==========================================
   CARD SELECTOR SECTION - Tier Tabs + Controls
   ========================================== */
.altar-selector-section {
  margin-bottom: 0.5rem;
}

.selector-container {
  width: 100%;
}

/* Tier Selector using RunicRadio */
.tier-selector {
  margin-bottom: 0.75rem;
}

.tier-selector :deep(.runic-radio) {
  width: 100%;
}

.tier-selector :deep(.runic-radio__groove) {
  width: 100%;
}

.tier-selector :deep(.runic-radio__option) {
  flex: 1;
}

/* Controls Row */
.selector-controls {
  display: flex;
  align-items: flex-end;
  gap: 0.5rem;
  width: 100%;
}

.selector-field--card {
  flex: 1 1 0%;
  min-width: 0;
}

.selector-field--variant {
  flex: 0 0 220px;
}

.selector-field--action {
  flex: 0 0 auto;
}

/* Mobile */
@media (max-width: 640px) {
  .tier-tabs {
    gap: 0.125rem;
  }

  .tier-tab {
    padding: 0.375rem 0.25rem;
    font-size: 0.75rem;
    min-height: 34px;
  }

  .tier-tab__badge {
    min-width: 16px;
    height: 16px;
    font-size: 0.5625rem;
  }

  .selector-controls {
    flex-wrap: wrap;
  }

  .selector-field--card {
    flex: 1 1 100%;
    order: 1;
    margin-bottom: 0.375rem;
  }

  .selector-field--variant {
    flex: 1 1 calc(50% - 0.25rem);
    order: 2;
  }

  .selector-field--action {
    flex: 0 0 auto;
    order: 3;
  }
}

@media (max-width: 400px) {
  .selector-field--variant,
  .selector-field--action {
    flex: 1 1 100%;
  }
}

/* ==========================================
   ALTAR AREA
   ========================================== */
/* ==========================================
   ALTAR STYLES
   Most altar styling is in assets/css/altar.css (globally loaded)
   Below are only page-specific overrides
   ========================================== */

/* ==========================================
   ALTAR EMPTY STATE (page-specific)
   ========================================== */
.altar-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  color: rgba(100, 90, 80, 0.5);
}

.altar-empty__icon {
  font-size: 2.5rem;
  opacity: 0.4;
  animation: pulseIcon 2s ease-in-out infinite;
}

@keyframes pulseIcon {
  0%,
  100% {
    transform: scale(1);
    opacity: 0.4;
  }
  50% {
    transform: scale(1.05);
    opacity: 0.6;
  }
}

.altar-empty__text {
  font-family: "Crimson Text", serif;
  font-size: 0.875rem;
  font-style: italic;
  text-align: center;
}

/* ==========================================
   ALTAR CARD - 3D flip card
   ========================================== */
.altar-card {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  will-change: transform;

  /* Allow disintegration particles to escape */
  overflow: visible;

  /* CSS variables for heartbeat effect */
  --heartbeat-speed: 2s;
  --heartbeat-scale: 1.005;
  --heartbeat-glow-intensity: 0.15;
}

/* ==========================================
   HEARTBEAT ANIMATION - Card "breathes" on altar
   ========================================== */
.altar-card--heartbeat {
  animation: cardHeartbeat var(--heartbeat-speed) ease-in-out infinite;
}

/* When panicking (orb being dragged), add glow effect */
.altar-card--panicking {
  animation: cardHeartbeatPanic var(--heartbeat-speed) ease-in-out infinite;
}

.altar-platform--vaal-study {
  background: transparent;
  box-shadow: none;
}

.altar-platform--vaal-study .altar-card-slot--highlight {
  border-color: #ac4e33;
  box-shadow: inset 0 4px 15px #0009, 0 0 12px #d74e352f;
}

.altar-platform--vaal-study .altar-card-slot--carved {
  border-color: transparent;
  background: transparent;
  box-shadow: none;
}

.altar-card-slot--carved .altar-empty__text {
  margin-top: 65px;
  color: #ad9277;
  font-size: .92rem;
}

.altar-card--panicking::before {
  content: "";
  position: absolute;
  inset: -8px;
  border-radius: 12px;
  background: radial-gradient(
    ellipse at center,
    rgba(180, 50, 50, calc(var(--heartbeat-glow-intensity) * 0.5)) 0%,
    rgba(160, 40, 40, calc(var(--heartbeat-glow-intensity) * 0.25)) 40%,
    transparent 70%
  );
  pointer-events: none;
  z-index: -1;
  animation: heartbeatGlow var(--heartbeat-speed) ease-in-out infinite;
}

.altar-platform--vaal-study .altar-card--panicking::before {
  content: none;
}

.altar-area--verdict {
  flex-direction: column;
}

.altar-area--verdict .altar-platform {
  flex: none;
}

.altar-verdict {
  z-index: 2;
  width: min(100%, 295px);
}

.altar-verdict__seal {
  --verdict-ink: #ad8054;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  column-gap: .55rem;
  row-gap: .3rem;
  margin-top: 2.5rem;
  text-align: center;
}

.altar-verdict__seal::before,
.altar-verdict__seal::after {
  content: "";
  grid-row: 1;
  height: 3px;
  border-block: 1px solid var(--verdict-ink);
  border-image: linear-gradient(90deg, transparent, var(--verdict-ink)) 1;
  opacity: .59;
}

.altar-verdict__seal::before {
  grid-column: 1;
}

.altar-verdict__seal::after {
  grid-column: 3;
  transform: scaleX(-1);
}

.altar-verdict__seal > .outcome-sigil {
  grid-area: 1 / 2;
}

.altar-verdict__seal > div,
.altar-verdict__seal > strong {
  grid-column: 1 / -1;
}

.altar-verdict__seal[data-outcome="destroyed"] {
  --verdict-ink: #c07161;
}

.altar-verdict__seal[data-outcome="synthesised"] {
  --verdict-ink: #8dc5b5;
}

.altar-verdict__seal strong {
  display: block;
  color: var(--text-strong, #f3e2c9);
  font-family: Cinzel, serif;
  font-size: .89rem;
  line-height: 1.3;
  letter-spacing: .045em;
  text-shadow: 0 2px 5px #000;
}

.altar-verdict__seal p {
  color: var(--text-muted, #c1ad99);
  font-family: "Crimson Text", serif;
  font-style: italic;
  font-size: .96rem;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

/* Why the Vaal is unconfirmed: plain words, warmer than the card's name. */
.altar-verdict__seal .altar-verdict__reason {
  margin-top: .3rem;
  color: #e7b98b;
  font-style: normal;
}

@keyframes cardHeartbeat {
  0%,
  100% {
    transform: scale(1);
  }
  15% {
    transform: scale(var(--heartbeat-scale));
  }
  30% {
    transform: scale(1);
  }
  45% {
    transform: scale(calc(var(--heartbeat-scale) * 0.997));
  }
  60% {
    transform: scale(1);
  }
}

@keyframes cardHeartbeatPanic {
  0%,
  100% {
    transform: scale(1);
    filter: brightness(1);
  }
  15% {
    transform: scale(var(--heartbeat-scale));
    filter: brightness(calc(1 + var(--heartbeat-glow-intensity) * 0.15));
  }
  30% {
    transform: scale(1);
    filter: brightness(1);
  }
  45% {
    transform: scale(calc(var(--heartbeat-scale) * 0.997));
    filter: brightness(calc(1 + var(--heartbeat-glow-intensity) * 0.1));
  }
  60% {
    transform: scale(1);
    filter: brightness(1);
  }
}

@keyframes heartbeatGlow {
  0%,
  100% {
    opacity: 0.6;
    transform: scale(1);
  }
  15% {
    opacity: 1;
    transform: scale(1.05);
  }
  30% {
    opacity: 0.7;
    transform: scale(1);
  }
  45% {
    opacity: 0.9;
    transform: scale(1.02);
  }
  60% {
    opacity: 0.6;
    transform: scale(1);
  }
}

/* ==========================================
   DESTRUCTION ANIMATION
   ========================================== */
.altar-card--destroying {
  /* Disable heartbeat during destruction */
  animation: none !important;
}

.altar-card--destroying::before {
  /* Red corruption glow during destruction */
  content: "";
  position: absolute;
  inset: -20px;
  border-radius: 16px;
  background: radial-gradient(
    ellipse at center,
    rgba(200, 50, 50, 0.6) 0%,
    rgba(180, 30, 30, 0.3) 40%,
    transparent 70%
  );
  animation: destructionGlow 0.15s ease-in-out infinite;
  pointer-events: none;
  z-index: -1;
}

.altar-platform--vaal-study .altar-card--destroying::before {
  content: none;
}

@keyframes destructionGlow {
  0%,
  100% {
    opacity: 0.8;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.15);
  }
}

/* ==========================================
   DISINTEGRATION EFFECT (Thanos snap)
   ========================================== */
.disintegration-container {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 100;
  overflow: visible;
}

.disintegration-container canvas {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

/* During entry/exit animations, card needs high z-index to fly over everything */
.altar-card--animating {
  z-index: 9999;
  pointer-events: none;
}

.altar-card__face {
  position: absolute;
  inset: 0;
  backface-visibility: hidden;
  border-radius: 8px;
  /* No overflow hidden - let GameCard effects work */
}

.altar-card__face--front {
  transform: rotateY(0deg);
  transform-style: preserve-3d;
}

.altar-card__face--back {
  transform: rotateY(180deg);
  overflow: hidden;
}

/* Wrapper for GameCard to ensure proper sizing */
.altar-card__game-card-wrapper {
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
}

/* Ensure GameCard fills the space and has pointer events */
.altar-card__game-card-wrapper :deep(.game-card-container) {
  width: 100%;
  height: 100%;
}

.altar-card__game-card-wrapper :deep(.card-tilt-container) {
  width: 100%;
  height: 100%;
}

.altar-card__game-card-wrapper :deep(.game-card) {
  width: 100%;
  height: 100%;
}

/* ==========================================
   CARD BACK DESIGN
   ========================================== */
.card-back {
  width: 100%;
  height: 100%;
  position: relative;
  border-radius: 8px;
  overflow: hidden;
}

.card-back__bg {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    160deg,
    #0a0908 0%,
    #060505 30%,
    #030303 60%,
    #080706 100%
  );
  border-radius: inherit;
}

.card-back__bg::before {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at 50% 50%,
    rgba(20, 15, 12, 0.3) 0%,
    transparent 70%
  );
  border-radius: inherit;
}

.card-back__bg::after {
  content: "";
  position: absolute;
  inset: 0;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.7' numOctaves='5' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E");
  opacity: 0.04;
  mix-blend-mode: overlay;
  border-radius: inherit;
}

.card-back__frame {
  position: absolute;
  inset: 0;
  z-index: 1;
}

.card-back__border {
  position: absolute;
  inset: 8px;
  border: 1px solid rgba(60, 50, 45, 0.25);
  border-radius: 6px;
  pointer-events: none;
}

.card-back__border::before {
  content: "";
  position: absolute;
  inset: 4px;
  border: 1px solid rgba(50, 40, 35, 0.2);
  border-radius: 4px;
}

.card-back__rune {
  position: absolute;
  font-size: 12px;
  color: rgba(80, 65, 55, 0.4);
  z-index: 2;
}

.card-back__rune--tl {
  top: 14px;
  left: 14px;
}
.card-back__rune--tr {
  top: 14px;
  right: 14px;
}
.card-back__rune--bl {
  bottom: 14px;
  left: 14px;
}
.card-back__rune--br {
  bottom: 14px;
  right: 14px;
}

.card-back__logo-wrapper {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20%;
}

.card-back__logo {
  width: 100%;
  height: 100%;
  object-fit: contain;
  opacity: 0.9;
}

.card-back__decoration {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.card-back__line {
  position: absolute;
  left: 20%;
  right: 20%;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(50, 40, 35, 0.3) 20%,
    rgba(60, 50, 45, 0.4) 50%,
    rgba(50, 40, 35, 0.3) 80%,
    transparent 100%
  );
}

.card-back__line--top {
  top: 45px;
}
.card-back__line--bottom {
  bottom: 45px;
}

/* ==========================================
   VAAL ORBS SECTION
   ========================================== */
.vaal-orbs-section {
  max-width: 600px;
  margin: 0 auto;
  width: 100%;
}

@media (min-width: 1280px) {
  .altar-offering .selector-controls {
    flex-direction: column;
    align-items: stretch;
  }

  .altar-offering .selector-field--variant,
  .altar-offering .selector-field--action,
  .altar-offering .selector-field--action :deep(.runic-button) {
    flex: 0 0 auto;
    width: 100%;
  }

  .altar-offering .tier-selector :deep(.runic-radio) {
    --r-px: 0.3rem;
  }

  .altar-offering .tier-selector :deep(.runic-radio__option) {
    min-width: 0;
    letter-spacing: 0.03em;
  }

  .altar-offering .tier-selector :deep(.runic-radio__gem) {
    display: none;
  }
}

.altar-reference {
  margin: 0 0 1rem;
  color: var(--text-dim);
  text-align: center;
  font-style: italic;
}

.altar-reference__control {
  display: grid;
  gap: 0.5rem;
}

.altar-reference__control select {
  padding: 0.5rem;
  color: var(--text-strong);
  background: #121012;
  border: 1px solid #6f523b;
  border-radius: 4px;
}

.altar-admin-host {
  container: admin-altar / inline-size;
  min-width: 0;
}

.altar-admin-host .altar-page {
  gap: 1rem;
  padding-bottom: 1.5rem;
}

.altar-test__banner {
  margin: 0;
  color: var(--text-dim);
}

.altar-admin-host .altar-workbench {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas: "offering" "altar" "orbs";
  align-items: start;
  gap: 1rem;
}

.altar-admin-host .altar-offering {
  grid-area: offering;
  position: static;
}

.altar-admin-host .altar-area {
  grid-area: altar;
  position: relative;
  top: auto;
  align-self: start;
  min-height: 0;
  padding: .85rem 0;
}

.altar-admin-host .vaal-orbs-section {
  grid-area: orbs;
  max-width: none;
  margin: 0;
}

.altar-admin-host .selector-controls {
  flex-direction: column;
  align-items: stretch;
}

.altar-admin-host .selector-controls > * {
  flex: 0 0 auto;
  width: 100%;
  margin-bottom: 0;
}

@container admin-altar (min-width: 38rem) {
  .altar-admin-host .altar-workbench {
    grid-template-columns: minmax(0, 1.1fr) minmax(0, .9fr);
    grid-template-areas: "offering offering" "altar orbs";
  }
}

@container admin-altar (min-width: 55rem) {
  .altar-admin-host .altar-workbench {
    grid-template-columns: minmax(0, .9fr) minmax(0, 1.15fr) minmax(0, .95fr);
    grid-template-areas: "offering altar orbs";
  }
}
.altar-test__editions { margin-bottom: .65rem; }
.altar-test__controls { margin-bottom: 1rem; }
.altar-reference__control select:disabled { opacity: .58; }
.altar-test__actions { display: flex; flex-wrap: wrap; gap: .45rem; margin-top: .75rem; }
.selector-container--test .tier-selector :deep(.runic-radio__option) { padding-inline: .5rem; }
.selector-container--test .tier-selector :deep(.runic-radio__gem) { display: none; }

.altar-offering__kicker {
  margin-bottom: 0.9rem;
}

.altar-offering__hint {
  display: none;
  margin: 1rem 0 0;
  padding-top: 0.9rem;
  border-top: 1px solid rgba(90, 74, 56, 0.28);
  font-family: "Crimson Text", "Crimson Pro", serif;
  font-size: 0.9375rem;
  font-style: italic;
  line-height: 1.45;
  color: var(--text-mute);
}

@media (min-width: 1280px) {
  .altar-offering__hint {
    display: block;
  }
}

.altar-chronicle {
  margin-top: 1.5rem;
}

.altar-chronicle__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.25rem;
}

.altar-chronicle__live {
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

.altar-chronicle__live::before {
  content: "";
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #e2483a;
  box-shadow: 0 0 8px rgba(226, 72, 58, 0.8);
}

.vaal-orbs-box {
  position: relative;
}

/* ==========================================
   VAAL HEADER - Custom header with actions
   ========================================== */
.vaal-header-wrapper {
  position: relative;
  padding: 0 12px;
  margin-bottom: -1px;
}

@media (min-width: 640px) {
  .vaal-header-wrapper {
    padding: 0 16px;
  }
}

@media (min-width: 768px) {
  .vaal-header-wrapper {
    padding: 0 20px;
  }
}

.vaal-header {
  position: relative;
  padding: 1rem 1.25rem;
  background: linear-gradient(
    180deg,
    rgba(16, 16, 18, 0.98) 0%,
    rgba(12, 12, 14, 0.95) 60%,
    rgba(10, 10, 12, 0.98) 100%
  );
  border-radius: 6px 6px 0 0;
  box-shadow: inset 0 3px 10px rgba(0, 0, 0, 0.6),
    inset 0 1px 3px rgba(0, 0, 0, 0.7), inset 0 -1px 2px rgba(50, 45, 40, 0.05),
    0 2px 8px rgba(0, 0, 0, 0.4);
  border: 1px solid rgba(40, 38, 35, 0.6);
  border-bottom: none;
}

.vaal-header__accent {
  position: absolute;
  top: 10px;
  width: 25px;
  height: 1px;
  pointer-events: none;
}

.vaal-header__accent--left {
  left: 10px;
  background: linear-gradient(
    to right,
    rgba(175, 96, 37, 0.5),
    rgba(80, 70, 55, 0.2),
    transparent
  );
}

.vaal-header__accent--right {
  right: 10px;
  background: linear-gradient(
    to left,
    rgba(175, 96, 37, 0.5),
    rgba(80, 70, 55, 0.2),
    transparent
  );
}

.vaal-header__content {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.vaal-header__left {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.vaal-header__title {
  font-family: "Cinzel", serif;
  font-size: 1rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #d4c4a8;
  margin: 0;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.8), 0 0 15px rgba(175, 96, 37, 0.15);
}

@media (min-width: 640px) {
  .vaal-header__title {
    font-size: 1.125rem;
  }
}

.vaal-header__rune {
  display: inline-block;
  font-size: 0.4rem;
  color: rgba(175, 96, 37, 0.6);
  margin: 0 0.5rem;
  vertical-align: middle;
  text-shadow: 0 0 8px rgba(175, 96, 37, 0.4);
}

.vaal-header__subtitle {
  font-family: "Crimson Text", serif;
  font-size: 1rem;
  font-style: italic;
  color: rgba(140, 130, 120, 0.7);
  margin: 0;
}

.vaal-header__subtitle--foil {
  color: rgba(255, 215, 100, 0.8);
  font-style: normal;
}

.vaal-header__subtitle--corrupted {
  color: #ff8a70;
  font-style: normal;
  text-shadow: 0 0 6px rgba(255, 60, 30, .55), 0 0 14px rgba(160, 10, 0, .4);
}

.vaal-header__subtitle--synthesised {
  color: rgba(64, 232, 224, 0.9);
  font-style: normal;
  text-shadow:
    0 0 6px rgba(64, 232, 224, 0.5),
    0 0 12px rgba(0, 255, 255, 0.3),
    2px 0 0 rgba(255, 0, 128, 0.3),
    -2px 0 0 rgba(0, 255, 255, 0.3);
  animation: synthTextGlitch 0.12s steps(4) infinite;
}

@keyframes synthTextGlitch {
  0% {
    color: rgba(64, 232, 224, 0.9);
    text-shadow:
      0 0 6px rgba(64, 232, 224, 0.5),
      0 0 12px rgba(0, 255, 255, 0.3),
      2px 0 0 rgba(255, 0, 128, 0.3),
      -2px 0 0 rgba(0, 255, 255, 0.3);
  }
  25% {
    color: rgba(0, 255, 255, 0.85);
    text-shadow:
      0 0 8px rgba(0, 255, 255, 0.6),
      0 0 16px rgba(64, 232, 224, 0.35),
      -2px 0 0 rgba(255, 0, 128, 0.35),
      2px 0 0 rgba(0, 255, 255, 0.35);
  }
  50% {
    color: rgba(64, 232, 224, 0.8);
    text-shadow:
      0 0 5px rgba(64, 232, 224, 0.45),
      0 0 10px rgba(0, 255, 255, 0.25),
      1px 0 0 rgba(255, 0, 128, 0.25),
      -1px 0 0 rgba(0, 255, 255, 0.25);
  }
  75% {
    color: rgba(128, 255, 255, 0.88);
    text-shadow:
      0 0 7px rgba(128, 255, 255, 0.55),
      0 0 14px rgba(64, 232, 224, 0.3),
      -2px 0 0 rgba(255, 0, 128, 0.3),
      2px 0 0 rgba(0, 255, 255, 0.3);
  }
  100% {
    color: rgba(64, 232, 224, 0.9);
    text-shadow:
      0 0 6px rgba(64, 232, 224, 0.5),
      0 0 12px rgba(0, 255, 255, 0.3),
      2px 0 0 rgba(255, 0, 128, 0.3),
      -2px 0 0 rgba(0, 255, 255, 0.3);
  }
}

/* Vaal Info Link - Troll link */
.vaal-info-link {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin-top: 0.375rem;
  padding: 0;
  background: none;
  border: none;
  font-family: "Crimson Text", serif;
  font-size: 0.8125rem;
  font-style: italic;
  color: rgba(175, 96, 37, 0.7);
  cursor: pointer;
  transition: all 0.2s ease;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.vaal-info-link:hover {
  color: #c97a3a;
  text-shadow: 0 0 8px rgba(175, 96, 37, 0.4);
}

.vaal-info-link::before {
  content: "?";
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  font-size: 0.625rem;
  font-style: normal;
  font-weight: 600;
  color: rgba(175, 96, 37, 0.8);
  border: 1px solid rgba(175, 96, 37, 0.4);
  border-radius: 50%;
  transition: all 0.2s ease;
}

.vaal-info-link:hover::before {
  background: rgba(175, 96, 37, 0.15);
  border-color: rgba(175, 96, 37, 0.6);
}

/* Vaal Info Modal Content */
.vaal-info-modal {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 1.25rem;
}

.vaal-info-modal__icon {
  position: relative;
}

.vaal-info-modal__risitas {
  width: 80px;
  height: 80px;
  object-fit: contain;
  filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.5));
  animation: risitas-shake 0.5s ease-in-out;
}

@keyframes risitas-shake {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(-5deg); }
  75% { transform: rotate(5deg); }
}

.vaal-info-modal__text {
  font-family: "Crimson Text", serif;
  font-size: 1.125rem;
  font-style: italic;
  color: rgba(200, 190, 180, 0.9);
  line-height: 1.6;
  margin: 0;
}

.vaal-info-modal__subtext {
  font-family: "Crimson Text", serif;
  font-size: 0.875rem;
  color: rgba(140, 130, 120, 0.7);
  margin: 0;
}

.vaal-header__actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.vaal-header__recording {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.vaal-header__recording-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #e53935;
  box-shadow: 0 0 6px rgba(229, 57, 53, 0.8);
  animation: recording-pulse 1s ease-in-out infinite;
}

.vaal-header__recording-text {
  font-family: "Cinzel", serif;
  font-size: 0.625rem;
  font-weight: 600;
  color: #e53935;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.vaal-header__settings {
  padding: 0.375rem !important;
}

.vaal-header__settings :deep(.runic-button__text) {
  display: none;
}

.vaal-header__edge {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(
    to right,
    transparent,
    rgba(60, 55, 48, 0.4) 15%,
    rgba(80, 70, 55, 0.5) 50%,
    rgba(60, 55, 48, 0.4) 85%,
    transparent
  );
}

@keyframes recording-pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.4;
    transform: scale(0.8);
  }
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* ==========================================
   VAAL ORBS PHYSICS CONTAINER
   ========================================== */
.vaal-orbs-physics-container {
  position: relative;
  width: 100%;
  height: 140px;
  min-height: 140px;
  overflow: hidden;

  /* Subtle container styling */
  background: linear-gradient(
    180deg,
    rgba(0, 0, 0, 0.15) 0%,
    rgba(0, 0, 0, 0.25) 100%
  );
  border-radius: 6px;
  border: 1px solid rgba(60, 50, 40, 0.3);

  /* Inner shadow for depth */
  box-shadow:
    inset 0 2px 8px rgba(0, 0, 0, 0.3),
    inset 0 -1px 0 rgba(80, 70, 60, 0.1);
}

/* Empty state centered in physics container */
.vaal-orbs-physics-container .vaal-orbs-empty {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}

.vaal-orbs-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem;
  color: rgba(100, 90, 80, 0.5);
}

.vaal-orbs-empty__icon {
  font-size: 1.5rem;
  opacity: 0.5;
}

.vaal-orbs-empty__text {
  font-family: "Crimson Text", serif;
  font-size: 1.0625rem;
  font-style: italic;
}

/* Removed vaal-orbs-loading styles - replaced by SyncStatusBanner */

/* ==========================================
   VAAL ORB ITEM
   ========================================== */
.vaal-orb {
  position: relative;
  width: 44px;
  height: 44px;
  padding: 0;
  background: transparent;
  border: none;
  cursor: grab;
  opacity: 1;
  transition: filter 0.4s ease, opacity 0.4s ease;
}

/* Physics-positioned orbs */
.vaal-orb--physics {
  position: absolute;
  top: 0;
  left: 0;
  will-change: transform;
  /* No CSS transition on transform - Matter.js handles the movement */
  transition: filter 0.3s ease, opacity 0.3s ease;
}

/* Fallback container while physics initializes */
.vaal-orbs-fallback {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: flex-end;
  gap: 0.5rem;
  padding: 0.5rem;
  width: 100%;
  height: 100%;
}

/* Static orbs (fallback) */
.vaal-orb--static {
  flex-shrink: 0;
}

.vaal-orb:active {
  cursor: grabbing;
}

.vaal-orb--disabled {
  opacity: 0.35;
  cursor: not-allowed;
  filter: grayscale(0.6) brightness(0.7);
}

.vaal-orb--dragging {
  opacity: 0.3;
}

.vaal-orb:not(.vaal-orb--disabled):hover {
  transform: scale(1.2);
  filter: drop-shadow(0 0 12px rgba(180, 50, 50, 0.7))
    drop-shadow(0 4px 8px rgba(0, 0, 0, 0.6));
}

.vaal-orb__image {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.5));
  transition: filter 0.4s ease, transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

/* ==========================================
   FLOATING/DRAGGED ORB - Position controlled by GSAP
   ========================================== */
.vaal-orb--floating {
  position: fixed;
  width: 64px;
  height: 64px;
  z-index: 10000;
  pointer-events: none;
  will-change: transform, left, top;
  filter: drop-shadow(0 0 15px rgba(180, 50, 50, 0.6))
    drop-shadow(0 8px 16px rgba(0, 0, 0, 0.6));
}

.vaal-orb--floating .vaal-orb__image {
  transform: scale(1.1);
  transition: transform 0.2s ease;
}

.vaal-orb--returning {
  filter: drop-shadow(0 0 8px rgba(160, 50, 50, 0.4))
    drop-shadow(0 4px 8px rgba(0, 0, 0, 0.5));
}

.vaal-orb--returning .vaal-orb__image {
  transform: scale(0.9);
}

.vaal-orb--over-card {
  filter: drop-shadow(0 0 25px rgba(200, 50, 50, 0.8))
    drop-shadow(0 0 50px rgba(180, 40, 40, 0.5))
    drop-shadow(0 12px 24px rgba(0, 0, 0, 0.7));
}

.vaal-orb--over-card .vaal-orb__image {
  transform: scale(1.3);
  animation: pulseOrb 0.4s ease-in-out infinite;
}

@keyframes pulseOrb {
  0%,
  100% {
    transform: scale(1.3);
  }
  50% {
    transform: scale(1.4);
  }
}

/* ==========================================
   PREFERENCES MODAL
   ========================================== */
.prefs-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
  padding: 1rem;
}

.prefs-modal {
  background: linear-gradient(
    180deg,
    rgba(18, 18, 22, 0.98) 0%,
    rgba(12, 12, 15, 0.99) 50%,
    rgba(14, 14, 18, 0.98) 100%
  );
  border: 1px solid rgba(60, 55, 50, 0.4);
  border-radius: 8px;
  width: 100%;
  max-width: 420px;
  box-shadow: 0 25px 60px rgba(0, 0, 0, 0.8), 0 10px 30px rgba(0, 0, 0, 0.6),
    inset 0 1px 0 rgba(80, 75, 70, 0.15), inset 0 -1px 0 rgba(0, 0, 0, 0.3);
}

.prefs-modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid rgba(60, 55, 50, 0.3);
}

.prefs-modal__title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-family: "Cinzel", serif;
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: #c9a227;
  text-shadow: 0 0 20px rgba(201, 162, 39, 0.3);
  margin: 0;
}

.prefs-modal__icon {
  font-size: 1.25rem;
}

.prefs-modal__close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  background: transparent;
  border: 1px solid rgba(60, 55, 50, 0.3);
  border-radius: 4px;
  color: rgba(140, 130, 120, 0.6);
  cursor: pointer;
  transition: all 0.2s ease;
}

.prefs-modal__close:hover {
  background: rgba(175, 96, 37, 0.1);
  border-color: rgba(175, 96, 37, 0.3);
  color: rgba(175, 96, 37, 0.8);
}

.prefs-modal__close svg {
  width: 18px;
  height: 18px;
}

.prefs-modal__content {
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* Preferences Sections */
.prefs-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.prefs-section__title {
  font-family: "Cinzel", serif;
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: rgba(180, 170, 160, 0.9);
  margin: 0;
}

.prefs-section__hint {
  font-family: "Crimson Text", serif;
  font-size: 1.0625rem;
  color: rgba(140, 130, 120, 0.7);
  margin: 0 0 0.5rem;
}

.prefs-divider {
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(60, 55, 50, 0.4),
    transparent
  );
  margin: 0.5rem 0;
}

/* Preferences Toggles */
.prefs-toggles {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.prefs-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.625rem 0.875rem;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(60, 55, 50, 0.25);
  border-radius: 4px;
}

.prefs-toggle__label {
  font-family: "Crimson Text", serif;
  font-size: 1.0625rem;
  color: rgba(200, 190, 180, 0.85);
}

.prefs-toggle__label--foil {
  color: #ffd700;
}

.prefs-toggle__label--destroyed {
  color: #e05050;
}

.prefs-toggle__label--transform {
  color: #50b0e0;
}

.prefs-toggle__label--duplicate {
  color: #50e0a0;
}

.prefs-toggle__label--synthesised {
  color: #00d4ff;
  text-shadow: 0 0 8px rgba(0, 212, 255, 0.5);
}

.prefs-toggle__label--lose-foil {
  color: #9090a0;
}

/* Experimental Notice */
.prefs-experimental-notice {
  font-family: "Crimson Text", serif;
  font-size: 1.0625rem;
  font-style: italic;
  color: rgba(200, 170, 90, 0.9);
  background: rgba(200, 160, 80, 0.12);
  border: 1px solid rgba(200, 160, 80, 0.25);
  border-radius: 8px;
  padding: 0.875rem 1rem;
  margin: 1rem 0 0 0;
  line-height: 1.5;
  text-align: center;
}

.prefs-experimental-notice strong {
  color: rgba(230, 200, 100, 1);
  font-weight: 700;
}

/* Preferences Fields (Admin section) */
.prefs-field {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.prefs-field__label {
  font-family: "Cinzel", serif;
  font-size: 0.875rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: rgba(200, 190, 180, 0.8);
}

.prefs-field__hint {
  font-family: "Crimson Text", serif;
  font-size: 1rem;
  font-style: italic;
  color: rgba(140, 130, 120, 0.6);
  margin: 0;
}

.prefs-field__number {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.5rem;
}

.prefs-field__btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  font-size: 1.25rem;
  font-weight: 600;
  color: rgba(200, 190, 180, 0.8);
  background: linear-gradient(
    180deg,
    rgba(30, 28, 25, 0.9) 0%,
    rgba(22, 20, 18, 0.95) 100%
  );
  border: 1px solid rgba(80, 70, 60, 0.4);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.prefs-field__btn:hover:not(:disabled) {
  background: linear-gradient(
    180deg,
    rgba(40, 38, 35, 0.9) 0%,
    rgba(30, 28, 25, 0.95) 100%
  );
  border-color: rgba(175, 96, 37, 0.5);
  color: var(--color-accent);
}

.prefs-field__btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.prefs-field__value {
  min-width: 48px;
  padding: 0.5rem 0.75rem;
  font-family: "Cinzel", serif;
  font-size: 1.125rem;
  font-weight: 600;
  text-align: center;
  color: var(--color-accent);
  background: linear-gradient(
    180deg,
    rgba(8, 8, 10, 0.98) 0%,
    rgba(14, 14, 16, 0.95) 100%
  );
  border: 1px solid rgba(60, 55, 50, 0.5);
  border-radius: 4px;
  box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.5);
}

/* Modal transition */
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.25s ease;
}

.modal-enter-active .prefs-modal,
.modal-leave-active .prefs-modal {
  transition: transform 0.25s ease, opacity 0.25s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .prefs-modal,
.modal-leave-to .prefs-modal {
  transform: scale(0.95) translateY(-10px);
  opacity: 0;
}

.record-status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1rem;
  padding: 0.5rem 0.75rem;
  border-radius: 4px;
  background: rgba(30, 28, 26, 0.8);
}

.record-status__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  animation: pulse-dot 1.5s ease-in-out infinite;
}

.record-status--armed {
  color: var(--color-warning);
}

.record-status--armed .record-status__dot {
  background: var(--color-warning);
}

.record-status--recording {
  color: var(--color-error);
}

.record-status--recording .record-status__dot {
  background: var(--color-error);
}

@keyframes pulse-dot {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.5;
    transform: scale(0.8);
  }
}

/* ==========================================
   SHARE PANEL - Bottom-left notification style
   ========================================== */
.share-panel-container {
  position: fixed;
  bottom: 1.5rem;
  left: 1.5rem;
  z-index: 10000;
  pointer-events: none;
}

.share-panel {
  pointer-events: auto;
  max-width: 320px;
  min-width: 280px;
  position: relative;

  /* Dark runic background */
  background: linear-gradient(
    180deg,
    rgba(18, 18, 22, 0.98) 0%,
    rgba(12, 12, 15, 0.99) 50%,
    rgba(14, 14, 18, 0.98) 100%
  );

  /* Sharp runic border */
  border: 1px solid rgba(60, 55, 50, 0.5);
  border-radius: 4px;

  /* Strong shadow for floating effect */
  box-shadow: 0 8px 40px rgba(0, 0, 0, 0.7), 0 4px 20px rgba(0, 0, 0, 0.5),
    inset 0 1px 0 rgba(80, 75, 70, 0.2), inset 0 -1px 0 rgba(0, 0, 0, 0.4);
}

/* Runic corner decorations */
.share-panel::before,
.share-panel::after {
  content: "✧";
  position: absolute;
  font-size: 0.6rem;
  color: rgba(120, 110, 100, 0.4);
  pointer-events: none;
}

.share-panel::before {
  top: 6px;
  left: 8px;
}

.share-panel::after {
  top: 6px;
  right: 8px;
}

.share-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.625rem 0.875rem;
  border-bottom: 1px solid rgba(60, 55, 50, 0.25);
}

.share-panel__title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.share-panel__icon {
  font-size: 0.875rem;
}

.share-panel__title {
  font-family: "Cinzel", serif;
  font-size: 0.875rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--color-text);
  margin: 0;
}

.share-panel__close {
  background: transparent;
  border: none;
  color: rgba(150, 140, 130, 0.5);
  width: 24px;
  height: 24px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: color 0.2s;
  padding: 0;
}

.share-panel__close svg {
  width: 14px;
  height: 14px;
}

.share-panel__close:hover {
  color: var(--color-text);
}

.share-panel__text {
  color: rgba(180, 170, 160, 0.85);
  font-size: 0.8125rem;
  line-height: 1.4;
  margin: 0;
  padding: 0.5rem 0.875rem 0;
}

.share-panel__url {
  display: flex;
  gap: 0.375rem;
  align-items: stretch;
  padding: 0.5rem 0.875rem;
}

.share-panel__input {
  flex: 1;
  min-width: 0;
  background: rgba(10, 10, 12, 0.6);
  border: 1px solid rgba(50, 48, 45, 0.5);
  border-radius: 2px;
  padding: 0.375rem 0.5rem;
  color: var(--color-text);
  font-family: monospace;
  font-size: 0.75rem;
  overflow: hidden;
  text-overflow: ellipsis;
}

.share-panel__input:focus {
  outline: none;
  border-color: var(--color-primary);
}

.share-panel__input--loading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  color: rgba(150, 145, 140, 0.5);
  font-style: italic;
  font-family: inherit;
}

.share-panel__spinner {
  width: 12px;
  height: 12px;
  border: 2px solid rgba(150, 145, 140, 0.2);
  border-top-color: var(--color-primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.share-panel__actions {
  padding: 0.5rem 0.875rem 0.75rem;
  display: flex;
  justify-content: center;
}

/* ==========================================
   THEMED SHARE BUTTONS
   ========================================== */
.share-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  font-family: "Cinzel", serif;
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  text-decoration: none;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.3s ease;
  position: relative;
  overflow: hidden;
}

.share-btn::before {
  content: "";
  position: absolute;
  inset: 2px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 1px;
  pointer-events: none;
}

.share-btn__text {
  position: relative;
  z-index: 1;
}

.share-btn__icon {
  width: 14px;
  height: 14px;
  position: relative;
  z-index: 1;
  transition: transform 0.3s ease;
}

.share-btn:hover .share-btn__icon {
  transform: translate(2px, -2px);
}

/* Default - Gold */
.share-btn--default {
  color: #c9a227;
  background: linear-gradient(
    180deg,
    rgba(30, 25, 20, 0.95) 0%,
    rgba(15, 12, 10, 0.98) 100%
  );
  border: 1px solid rgba(100, 80, 60, 0.4);
  box-shadow: inset 0 1px 0 rgba(100, 80, 60, 0.2), 0 2px 8px rgba(0, 0, 0, 0.4);
}

.share-btn--default:hover {
  color: #e0c060;
  border-color: rgba(150, 120, 80, 0.5);
  box-shadow: inset 0 1px 0 rgba(150, 120, 80, 0.3),
    0 4px 15px rgba(0, 0, 0, 0.5), 0 0 20px rgba(201, 162, 39, 0.15);
}

/* Nothing - Muted/Grey */
.share-btn--nothing {
  color: rgba(140, 135, 130, 0.8);
  background: linear-gradient(
    180deg,
    rgba(25, 24, 23, 0.95) 0%,
    rgba(15, 14, 13, 0.98) 100%
  );
  border: 1px solid rgba(70, 65, 60, 0.35);
  box-shadow: inset 0 1px 0 rgba(70, 65, 60, 0.15), 0 2px 8px rgba(0, 0, 0, 0.3);
}

.share-btn--nothing:hover {
  color: rgba(170, 165, 160, 0.9);
  border-color: rgba(90, 85, 80, 0.45);
}

/* Destroyed - Red/Blood */
.share-btn--destroyed {
  color: #c83232;
  background: linear-gradient(
    180deg,
    rgba(35, 15, 15, 0.95) 0%,
    rgba(20, 8, 8, 0.98) 100%
  );
  border: 1px solid rgba(180, 50, 50, 0.35);
  box-shadow: inset 0 1px 0 rgba(180, 50, 50, 0.15),
    0 2px 8px rgba(0, 0, 0, 0.4);
}

.share-btn--destroyed:hover {
  color: #e55050;
  border-color: rgba(200, 60, 60, 0.5);
  box-shadow: inset 0 1px 0 rgba(200, 60, 60, 0.25),
    0 4px 15px rgba(0, 0, 0, 0.5), 0 0 20px rgba(200, 50, 50, 0.2);
}

/* Foil - Prismatic/Holographic */
.share-btn--foil {
  color: #e0d0f0;
  background: linear-gradient(
    180deg,
    rgba(30, 25, 35, 0.95) 0%,
    rgba(15, 12, 18, 0.98) 100%
  );
  border: 1px solid rgba(160, 140, 200, 0.4);
  box-shadow: inset 0 1px 0 rgba(200, 180, 255, 0.15),
    0 2px 8px rgba(0, 0, 0, 0.4);
  position: relative;
}

.share-btn--foil::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(
    135deg,
    rgba(192, 160, 255, 0.15) 0%,
    rgba(255, 160, 192, 0.15) 25%,
    rgba(160, 255, 192, 0.15) 50%,
    rgba(160, 192, 255, 0.15) 75%,
    rgba(192, 160, 255, 0.15) 100%
  );
  background-size: 400% 400%;
  animation: foilShimmer 4s linear infinite;
  pointer-events: none;
  border-radius: 2px;
}

.share-btn--foil:hover {
  color: #fff;
  border-color: rgba(192, 160, 255, 0.6);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 4px 15px rgba(0, 0, 0, 0.5), 0 0 25px rgba(192, 160, 255, 0.25),
    0 0 40px rgba(255, 160, 192, 0.15);
}

@keyframes foilShimmer {
  0% {
    background-position: 0% 0%;
  }
  100% {
    background-position: 400% 400%;
  }
}

/* Transform - Blue/Cyan mystical */
.share-btn--transform {
  color: #50b0e0;
  background: linear-gradient(
    180deg,
    rgba(15, 25, 35, 0.95) 0%,
    rgba(8, 15, 22, 0.98) 100%
  );
  border: 1px solid rgba(80, 160, 200, 0.35);
  box-shadow: inset 0 1px 0 rgba(80, 176, 224, 0.15),
    0 2px 8px rgba(0, 0, 0, 0.4);
}

.share-btn--transform:hover {
  color: #80d0ff;
  border-color: rgba(100, 180, 220, 0.5);
  box-shadow: inset 0 1px 0 rgba(100, 180, 220, 0.25),
    0 4px 15px rgba(0, 0, 0, 0.5), 0 0 20px rgba(80, 176, 224, 0.2);
}

/* Duplicate - Green/Teal miracle */
.share-btn--duplicate {
  color: #50e0a0;
  background: linear-gradient(
    180deg,
    rgba(15, 30, 25, 0.95) 0%,
    rgba(8, 18, 14, 0.98) 100%
  );
  border: 1px solid rgba(80, 200, 150, 0.35);
  box-shadow: inset 0 1px 0 rgba(80, 224, 160, 0.15),
    0 2px 8px rgba(0, 0, 0, 0.4);
}

.share-btn--duplicate:hover {
  color: #80ffc0;
  border-color: rgba(100, 220, 170, 0.5);
  box-shadow: inset 0 1px 0 rgba(100, 220, 170, 0.25),
    0 4px 15px rgba(0, 0, 0, 0.5), 0 0 20px rgba(80, 224, 160, 0.2);
}

/* Error state */
.share-panel__error {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: rgba(180, 50, 50, 0.15);
  border: 1px solid rgba(180, 50, 50, 0.3);
  border-radius: 2px;
  margin: 0.75rem 1rem;
}

.share-panel__error-icon {
  color: #c83232;
  font-size: 1rem;
}

.share-panel__error-text {
  color: rgba(220, 150, 150, 0.9);
  font-size: 1rem;
}

/* Share Panel Slide Animation - slides in from left */
.share-slide-enter-active,
.share-slide-leave-active {
  transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.25s ease;
}

.share-slide-enter-from,
.share-slide-leave-to {
  transform: translateX(-120%);
  opacity: 0;
}

.share-slide-enter-to,
.share-slide-leave-from {
  transform: translateX(0);
  opacity: 1;
}

/* Share Panel Themes */
.share-panel--destroyed .share-panel {
  border-color: rgba(180, 50, 50, 0.35);
}

.share-panel--destroyed .share-panel__title {
  color: #c83232;
}

.share-panel--destroyed .share-panel__text {
  color: rgba(200, 120, 120, 0.8);
}

.share-panel--destroyed .share-panel__link {
  color: #c83232;
}

.share-panel--destroyed .share-panel::before,
.share-panel--destroyed .share-panel::after {
  color: rgba(200, 50, 50, 0.4);
}

.share-panel--foil .share-panel {
  border-color: rgba(160, 140, 200, 0.35);
}

.share-panel--foil .share-panel__title {
  background: linear-gradient(90deg, #c0a0ff, #ffa0c0, #a0ffc0, #a0c0ff);
  background-size: 300% 100%;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: foilTextShimmer 3s linear infinite;
}

.share-panel--foil .share-panel__text {
  color: rgba(190, 170, 210, 0.85);
}

.share-panel--foil .share-panel__link {
  color: #c0a0ff;
}

.share-panel--foil .share-panel::before,
.share-panel--foil .share-panel::after {
  color: rgba(192, 160, 255, 0.5);
}

@keyframes foilTextShimmer {
  0% {
    background-position: 0% 50%;
  }
  100% {
    background-position: 300% 50%;
  }
}

.share-panel--nothing .share-panel__title {
  color: rgba(140, 135, 130, 0.75);
}

.share-panel--nothing .share-panel__text {
  color: rgba(140, 135, 130, 0.6);
  font-style: italic;
}

.share-panel--nothing .share-panel__link {
  color: rgba(140, 135, 130, 0.5);
}

/* Transform Theme */
.share-panel--transform .share-panel {
  border-color: rgba(80, 160, 200, 0.35);
}

.share-panel--transform .share-panel__title {
  color: #50b0e0;
}

.share-panel--transform .share-panel__text {
  color: rgba(100, 170, 200, 0.8);
}

.share-panel--transform .share-panel__link {
  color: #50b0e0;
}

.share-panel--transform .share-panel::before,
.share-panel--transform .share-panel::after {
  color: rgba(80, 176, 224, 0.5);
}

/* Duplicate Theme */
.share-panel--duplicate .share-panel {
  border-color: rgba(80, 200, 150, 0.35);
}

.share-panel--duplicate .share-panel__title {
  color: #50e0a0;
}

.share-panel--duplicate .share-panel__text {
  color: rgba(100, 200, 160, 0.85);
}

.share-panel--duplicate .share-panel__link {
  color: #50e0a0;
}

.share-panel--duplicate .share-panel::before,
.share-panel--duplicate .share-panel::after {
  color: rgba(80, 224, 160, 0.5);
}

/* ==========================================
   RESPONSIVE
   ========================================== */
@media (max-width: 640px) {
  .altar-platform {
    width: 280px;
    height: 350px;
  }

  .altar-card-slot {
    width: 150px;
    height: 210px;
  }

  .vaal-orb {
    width: 40px;
    height: 40px;
  }

  .vaal-orb--floating {
    width: 56px;
    height: 56px;
  }
}

</style>
