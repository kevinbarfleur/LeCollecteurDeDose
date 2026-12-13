<script setup lang="ts">
import type { Card, CardVariation } from "~/types/card";
import { defaultRangeExtractor, useWindowVirtualizer } from "@tanstack/vue-virtual";

const { t } = useI18n();

// Type for variation groups within a card group
interface VariationGroup {
  variation: CardVariation;
  cards: Card[];
  count: number;
}

// Type for grouped cards with variation info
interface CardGroup {
  cards: Card[];
  count: number;
  variations?: VariationGroup[];
  hasMultipleVariations?: boolean;
}

const props = defineProps<{
  cards?: Card[];
  groupedCards?: CardGroup[];
  emptyMessage?: string;
  ownedCardIds?: string[];
  isLoading?: boolean;
  loadingMessage?: string;
  virtual?: boolean;
}>();

const displayEmptyMessage = computed(
  () => props.emptyMessage || t("cards.empty")
);

const displayLoadingMessage = computed(
  () => props.loadingMessage || t("common.loading")
);

const ownedCardIds = computed(() => props.ownedCardIds ? new Set(props.ownedCardIds) : undefined);
const isCardOwned = (cardId: string) => ownedCardIds.value?.has(cardId) ?? true;
/** The copies of a stack set aside (the stall of the Marché, the Temple), for its seal. */
const reservedIn = (cards: Card[]) => cards.filter(card => card.reserved).length;

const isGroupedMode = computed(
  () =>
    props.groupedCards !== undefined &&
    props.groupedCards !== null &&
    props.groupedCards.length > 0
);

const hasItems = computed(() => {
  if (isGroupedMode.value) {
    return props.groupedCards && props.groupedCards.length > 0;
  }
  return (
    props.cards !== undefined && props.cards !== null && props.cards.length > 0
  );
});

const safeGroupedCards = computed(() => props.groupedCards || []);
const safeCards = computed(() => props.cards || []);

// Virtual mode: only the rows on screen (and two on each side) exist in the page. A full Coffre is
// several hundred cards, each with its own animated effects (nebula, foil, synthesised), and
// rendering them all made the page crawl on every computer (measured December 10, 2026: 5 frames
// per second at rest). A stack and a lone card take the same room, so the rows have a fixed height.
type Entry = { key: string; card: Card; group?: CardGroup };
const cardKey = (card: Card) => card.instanceId ?? `${card.id}-${card.uid}`;
const entries = computed<Entry[]>(() => isGroupedMode.value
  ? safeGroupedCards.value.map(group => ({ key: group.cards[0].id, card: group.cards[0], group }))
  : safeCards.value.map(card => ({ key: cardKey(card), card })));
const virtualGrid = ref<HTMLElement | null>(null);
const virtualActive = computed(() => props.virtual === true && hasItems.value);
const geometry = shallowRef({ columns: 2, cardHeight: 196, gap: 16, padding: 16, offset: 0 });
const openedCard = ref<string>();
const focusedCard = ref<string>();

const pinnedRows = computed(() => {
  const keys = new Set([openedCard.value, focusedCard.value].filter(Boolean));
  const rows = new Set<number>();
  if (keys.size) {
    entries.value.forEach((entry, index) => {
      if (keys.has(entry.key)) rows.add(Math.floor(index / geometry.value.columns));
    });
  }
  return [...rows];
});

const virtualizer = useWindowVirtualizer(computed(() => {
  const { columns, cardHeight, gap, padding, offset } = geometry.value;
  const pinned = pinnedRows.value;
  return {
    enabled: virtualActive.value,
    count: Math.ceil(entries.value.length / columns),
    estimateSize: () => cardHeight,
    initialRect: { width: 390, height: 720 },
    initialOffset: 0,
    overscan: 2,
    paddingStart: padding,
    paddingEnd: 12,
    gap,
    scrollMargin: offset,
    rangeExtractor: (range: Parameters<typeof defaultRangeExtractor>[0]) =>
      [...new Set([...defaultRangeExtractor(range), ...pinned])].sort((a, b) => a - b),
  };
}));

const visibleEntries = computed(() => {
  const { columns, offset } = geometry.value;
  return virtualizer.value.getVirtualItems().flatMap(row => {
    const start = row.index * columns;
    return entries.value.slice(start, start + columns).map((entry, column) => ({
      entry, column, top: row.start - offset, position: start + column + 1,
    }));
  });
});

watch(virtualGrid, (el, _, onCleanup) => {
  if (!el) return;
  function measure() {
    if (!el) return;
    const css = getComputedStyle(el);
    const bounds = el.getBoundingClientRect();
    const minimum = parseFloat(css.getPropertyValue("--grid-min-column"));
    const gap = parseFloat(css.getPropertyValue("--grid-gap"));
    const limit = parseInt(css.getPropertyValue("--grid-max-columns"), 10);
    const next = {
      columns: Math.max(1, Math.min(limit, Math.floor((bounds.width + gap + 0.1) / (minimum + gap)))),
      cardHeight: parseFloat(css.getPropertyValue("--card-height")),
      padding: parseFloat(css.getPropertyValue("--grid-top-padding")),
      gap,
      offset: bounds.top + window.scrollY,
    };
    const previous = geometry.value;
    if (next.columns !== previous.columns || next.cardHeight !== previous.cardHeight ||
        next.gap !== previous.gap || next.padding !== previous.padding || next.offset !== previous.offset) {
      geometry.value = next;
      if (next.cardHeight !== previous.cardHeight || next.gap !== previous.gap) {
        void nextTick(() => virtualizer.value.measure());
      }
    }
  }
  const observer = new ResizeObserver(measure);
  observer.observe(el);
  const layout = el.closest(".vault__layout");
  if (layout) observer.observe(layout);
  window.addEventListener("resize", measure, { passive: true });
  measure();
  onCleanup(() => {
    observer.disconnect();
    window.removeEventListener("resize", measure);
  });
}, { flush: "post" });

watch(() => [props.cards, props.groupedCards], () => {
  const el = virtualGrid.value;
  if (!el || !virtualActive.value) return;
  const toolbar = el.closest(".vault__main")?.querySelector<HTMLElement>(".vault__head");
  const stickyTop = toolbar && getComputedStyle(toolbar).position === "sticky"
    ? parseFloat(getComputedStyle(toolbar).top) + toolbar.offsetHeight : 0;
  const firstRow = el.getBoundingClientRect().top + window.scrollY - stickyTop;
  if (window.scrollY > firstRow && window.scrollY > 0) {
    window.scrollTo({ top: Math.max(0, firstRow), behavior: "instant" });
  }
});

function updateFocus(target: EventTarget | null) {
  const item = target instanceof Element ? target.closest<HTMLElement>("[data-virtual-card]") : null;
  focusedCard.value = item && virtualGrid.value?.contains(item) ? item.dataset.virtualCard : undefined;
}

function updateInspection(key: string, open: boolean) {
  if (open) openedCard.value = key;
  else if (openedCard.value === key) openedCard.value = undefined;
}

// The cards of a plain grid glide to their new place when the list changes. The library is loaded
// only when such a grid is shown: importing it adds a scroll listener to the whole page that reads the
// scroll position at each event, right after the Coffre's window of cards has changed the page, which
// made the browser lay the page out again in the middle of the scroll (24 ms a second, the main thread
// four times slower, measured December 12, 2026). The Coffre's own grid is virtual and never used it.
const gridRef = ref<HTMLElement | null>(null);
watch(gridRef, (el, _, onCleanup) => {
  if (!el) return;
  let controller: { destroy?: () => void } | undefined;
  let gone = false;
  onCleanup(() => {
    gone = true;
    controller?.destroy?.();
  });
  void import("@formkit/auto-animate").then(({ default: autoAnimate }) => {
    if (!gone) controller = autoAnimate(el, { duration: 400, easing: "cubic-bezier(0.4, 0, 0.2, 1)" });
  });
});
</script>

<template>
  <div class="relative">
    <div
      v-if="virtualActive"
      ref="virtualGrid"
      class="card-window"
      role="list"
      :style="{ height: `${virtualizer.getTotalSize()}px`, '--grid-columns': geometry.columns }"
      @focusin="updateFocus($event.target)"
      @focusout="updateFocus($event.relatedTarget)"
    >
      <div
        v-for="{ entry, column, top, position } in visibleEntries"
        :key="entry.key"
        class="card-grid__item card-window__item"
        role="listitem"
        :aria-posinset="position"
        :aria-setsize="entries.length"
        :data-virtual-card="entry.key"
        :style="{ top: `${top}px`, '--card-column': column }"
      >
        <MissingCardSlot v-if="entry.card.isLimited" :card="entry.card" />
        <GameCard
          v-else-if="!entry.group || entry.group.count === 1"
          :card="entry.card"
          :show-flavour="false"
          :owned="isCardOwned(entry.card.id)"
          @inspection-change="updateInspection(entry.key, $event)"
        />
        <CardStack
          v-else
          :cards="entry.group.cards"
          :count="entry.group.count"
          :variations="entry.group.variations"
          :has-multiple-variations="entry.group.hasMultipleVariations ?? false"
          @inspection-change="updateInspection(entry.key, $event)"
        />
        <CardMarks
          v-if="!entry.card.isLimited"
          :reserved="entry.group ? reservedIn(entry.group.cards) : entry.card.reserved ? 1 : 0"
          :warded="entry.group ? entry.group.cards.some(card => card.warded) : Boolean(entry.card.warded)"
        />
      </div>
    </div>

    <div v-else-if="isGroupedMode && hasItems" ref="gridRef" class="card-grid">
      <div
        v-for="group in safeGroupedCards"
        :key="group.cards[0].id"
        class="card-grid__item"
      >
        <MissingCardSlot v-if="group.cards[0].isLimited" :card="group.cards[0]" />
        <GameCard
          v-else-if="group.count === 1"
          :card="group.cards[0]"
          :show-flavour="false"
          :owned="isCardOwned(group.cards[0].id)"
        />
        <CardStack
          v-else
          :cards="group.cards"
          :count="group.count"
          :variations="group.variations"
          :has-multiple-variations="group.hasMultipleVariations ?? false"
        />
        <CardMarks v-if="!group.cards[0].isLimited" :reserved="reservedIn(group.cards)" :warded="group.cards.some(card => card.warded)" />
      </div>
    </div>

    <div v-else-if="!isGroupedMode && hasItems" ref="gridRef" class="card-grid">
      <div
        v-for="card in safeCards"
        :key="cardKey(card)"
        class="card-grid__item"
      >
        <MissingCardSlot v-if="card.isLimited" :card="card" />
        <GameCard
          v-else
          :card="card"
          :show-flavour="false"
          :owned="isCardOwned(card.id)"
        />
        <CardMarks v-if="!card.isLimited" :reserved="card.reserved ? 1 : 0" :warded="Boolean(card.warded)" />
      </div>
    </div>

    <!-- Loading state -->
    <div
      v-else-if="isLoading"
      class="flex flex-col items-center justify-center py-16 px-8 text-center"
    >
      <div class="w-16 h-16 mb-6 text-poe-border animate-spin">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          class="w-full h-full"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.5"
            d="M12 3v3m0 12v3m9-9h-3M6 12H3m15.364 6.364l-2.121-2.121M6.343 6.343L4.22 4.22m15.556 0l-2.122 2.122M6.343 17.657l-2.121 2.121M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      </div>
      <p class="font-body text-lg text-poe-text-dim">
        {{ displayLoadingMessage }}
      </p>
    </div>

    <!-- Empty state -->
    <div
      v-else
      class="flex flex-col items-center justify-center py-16 px-8 text-center"
    >
      <div class="w-20 h-20 mb-6 text-poe-border">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          class="w-full h-full"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.5"
            d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
          />
        </svg>
      </div>
      <p class="font-body text-lg text-poe-text-dim">
        {{ displayEmptyMessage }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.card-grid,
.card-window {
  --grid-min-column: 140px;
  --grid-max-columns: 2;
  --grid-gap: 16px;
  --grid-top-padding: 16px;
}

.card-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--grid-gap);
  justify-items: center;
  padding: 0.75rem 0;
  padding-top: var(--grid-top-padding);
}

.card-window {
  position: relative;
  overflow-anchor: none;
}

.card-window__item {
  --card-column-stride: calc((100% + var(--grid-gap)) / var(--grid-columns));
  position: absolute;
  inset-inline-start: calc(var(--card-column) * var(--card-column-stride));
}

.card-grid > .card-grid__item {
  position: relative;
}

.card-window__item.card-grid__item {
  width: calc(var(--card-column-stride) - var(--grid-gap));
  animation: none;
}

@media (min-width: 480px) {
  .card-grid,
  .card-window {
    --grid-min-column: 160px;
    --grid-max-columns: 999;
    --grid-gap: 20px;
  }
  .card-grid {
    grid-template-columns: repeat(auto-fill, minmax(var(--grid-min-column), 1fr));
  }
}

@media (min-width: 640px) {
  .card-grid,
  .card-window {
    --grid-min-column: 180px;
    --grid-gap: 24px;
    --grid-top-padding: 24px;
  }
}

@media (min-width: 1024px) {
  .card-grid,
  .card-window {
    --grid-min-column: 200px;
    --grid-gap: 32px;
  }
}

.card-grid__item {
  animation: card-enter 0.5s cubic-bezier(0.4, 0, 0.2, 1) backwards;
  overflow: visible;
  width: 100%;
}

@keyframes card-enter {
  from {
    opacity: 0;
    transform: translateY(20px) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
</style>
