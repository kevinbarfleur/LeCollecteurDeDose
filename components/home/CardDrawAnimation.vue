<script setup lang="ts">
import gsap from "gsap";
import type { Card } from "~/types/card";
import type { playHomeCardDrop } from "~/utils/homeCardDrop";
import { DECK_STACK_STEP, OPENING_DRAW_ROTATION } from "~/utils/homeCardOpening";
import { REGISTRY_DEFAULT_SET } from "~/utils/registryEditions";
import { setCards } from "~/utils/staticCardCatalog";

const props = defineProps<{ study?: typeof playHomeCardDrop }>();
const emit = defineEmits<{ "study-ready": [timeline: gsap.core.Timeline] }>();

const { cardSets } = useRuntimeConfig().public;
const heroCards = setCards.filter((card) =>
  card.setId === (cardSets ? REGISTRY_DEFAULT_SET : "poe1") &&
  !card.isLimited &&
  card.gameData?.img?.startsWith("/catalog/art/")
);
// Montrer des silhouettes bien distinctes dès l’ouverture du paquet.
const featuredItems = [
  "The Searing Touch",
  "The Adorned",
  "The Last Flame",
  "Dream Fragments",
  "Prism Guardian",
  "The Pandemonius",
  "Cloak of Defiance",
  "Mageblood",
  "Headhunter",
];

// Configuration
const CARD_COUNT = 9;
const DRAW_INTERVAL = 2500; // 2.5 seconds between draws
const ANIMATION_DURATION = 0.85; // Animation takes 0.85s, well within the interval

// Card with stored rotation (stable, doesn't change when array shifts)
interface CardWithRotation {
  card: Card;
  rotation: number;
  id: string;
}

// Seeded random for consistent rotations
const seededRandom = (seed: number): number => {
  return Math.sin(seed * 9999.1234) * 0.5 + 0.5;
};

// Get rotation for a card at given index
const getCardRotation = (index: number, baseMultiplier: number = 3): number => {
  return (seededRandom(index + 1) - 0.5) * 2 * baseMultiplier;
};

// Create a realistic card distribution with mixed tiers and some foils
// Each card gets a FIXED rotation assigned at creation (won't change when array shifts)
const createRealisticDeck = (
  count: number,
  rotationMultiplier: number = 2.5
): CardWithRotation[] => {
  const allCards = heroCards;

  const t0Cards = allCards.filter((c) => c.tier === "T0");
  const t1Cards = allCards.filter((c) => c.tier === "T1");
  const t2Cards = allCards.filter((c) => c.tier === "T2");
  const t3Cards = allCards.filter((c) => c.tier === "T3");

  const deck: Card[] = [];

  const addRandomCards = (source: Card[], num: number, foilChance: number) => {
    const shuffled = [...source].sort(() => Math.random() - 0.5);
    for (let i = 0; i < Math.min(num, shuffled.length); i++) {
      const card = { ...shuffled[i] };
      if (Math.random() < foilChance) {
        card.foil = true;
      }
      deck.push(card);
    }
  };

  addRandomCards(t0Cards, 2, 0.4);
  addRandomCards(t1Cards, 3, 0.25);
  addRandomCards(t2Cards, 4, 0.15);
  addRandomCards(t3Cards, count - deck.length, 0.05);

  // Shuffle and assign fixed rotations
  const shuffled = deck.sort(() => Math.random() - 0.5);
  const timestamp = Date.now();

  return shuffled.map((card, index) => ({
    card,
    rotation: getCardRotation(index, rotationMultiplier),
    id: `card-${card.uid}-${index}-${timestamp}`,
  }));
};

// State
const deckCards = ref<CardWithRotation[]>([]);
const drawnCards = ref<CardWithRotation[]>([]);
const flyingCard = ref<CardWithRotation | null>(null);
const isAnimating = ref(false);
const showFlyingCard = ref(false);
const isRenewing = ref(false);
const isIntroducing = ref(false);

// Cards being ejected (for renewal animation)
const ejectingCards = ref<CardWithRotation[]>([]);
const ejectionPosition = shallowRef<Record<string, string>>({});
// Cards arriving from right (for renewal animation)
const arrivingCards = ref<CardWithRotation[]>([]);

// Foil effect animation state
const flyingPointerX = ref(90);
const flyingPointerY = ref(50);

// Ambient foil animation for stacks
const ambientPointer = ref({ x: 50, y: 50 });
let ambientTween: gsap.core.Tween | null = null;

// Refs
const containerRef = ref<HTMLElement | null>(null);
const flyingCardRef = ref<HTMLElement | null>(null);
const leftStackRef = ref<HTMLElement | null>(null);
const ejectionLayerRef = ref<HTMLElement | null>(null);
const rightStackRef = ref<HTMLElement | null>(null);
const surfaceRef = ref<HTMLElement | null>(null);
let introTimeline: gsap.core.Timeline | null = null;
let drawTimeline: gsap.core.Timeline | null = null;
let introObserver: IntersectionObserver | null = null;
let mounted = false;

// Delayed call for next draw (replaces setInterval for more reliable timing)
let nextDrawCall: gsap.core.Tween | null = null;

let renewalTimeline: gsap.core.Timeline | null = null;

// Safety timeout duration (prevents infinite blocking)
const SAFETY_TIMEOUT = 15000; // 15 seconds max for any animation sequence

// Start ambient foil animation
const startAmbientAnimation = () => {
  const animateAmbient = () => {
    ambientTween = gsap.to(ambientPointer.value, {
      duration: 4 + Math.random() * 2,
      x: 30 + Math.random() * 40,
      y: 30 + Math.random() * 40,
      ease: "sine.inOut",
      onComplete: animateAmbient,
    });
  };
  animateAmbient();
};

const getRandomEjectPoint = (stack: DOMRect, viewportHeight: number) => {
  const radius = Math.hypot(stack.width, stack.height) / 2;
  const centerY = stack.top + stack.height / 2;
  const verticalMargin = Math.min(radius, viewportHeight / 2);
  const targetY = gsap.utils.clamp(
    verticalMargin,
    viewportHeight - verticalMargin,
    centerY + (Math.random() - 0.5) * Math.min(stack.height, 220),
  );
  // The card's diagonal and shadow must both clear the left viewport edge.
  return {
    x: -stack.left - stack.width / 2 - radius - 48,
    y: targetY - centerY,
    rotation: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 720),
  };
};

// Get random entry point for arriving cards (from RIGHT side)
const getRandomEntryPoint = () => {
  // Very far distance from the right
  const distance = 4000;

  // Random Y variation
  const yOffset = (Math.random() - 0.5) * 200;
  const spin = (Math.random() - 0.5) * 180;

  return {
    x: distance, // Positive = from right
    y: yOffset,
    rotation: spin,
  };
};

// Schedule next draw using gsap.delayedCall (more reliable than setInterval)
const scheduleNextDraw = (delaySeconds: number = DRAW_INTERVAL / 1000) => {
  if (nextDrawCall) {
    nextDrawCall.kill();
  }
  nextDrawCall = gsap.delayedCall(delaySeconds, drawCard);
};

const createOpeningDeck = () => {
  const featured = featuredItems
    .map((name) => heroCards.find((card) => card.name === name))
    .filter((card) => card !== undefined);
  return cardSets && featured.length === CARD_COUNT
    ? featured.map((card, index) => ({
        card: { ...card, foil: index === 6 },
        rotation: getCardRotation(index, 2.5),
        id: `opening-${card.uid}`,
      }))
    : createRealisticDeck(CARD_COUNT);
};

// Restores the original staggered entry from the right, then runs the regular draw.
const initialArrival = async () => {
  const stage = containerRef.value;
  if (!stage) return;
  const newDeck = createOpeningDeck();
  arrivingCards.value = newDeck;
  await nextTick();
  if (!mounted) return;

  const { startX } = getStackPositions();
  introTimeline = gsap.timeline({
    delay: 0.55,
    onComplete: () => {
      introTimeline = null;
      deckCards.value = newDeck;
      arrivingCards.value = [];
      scheduleNextDraw(0.5);
    },
  });
  const timeline = introTimeline;
  stage.querySelectorAll<HTMLElement>(".arriving-card").forEach((element, index) => {
    const card = newDeck[index];
    if (!card) return;
    gsap.set(element, { ...getRandomEntryPoint(), scale: 1, force3D: true });
    timeline.to(element, {
      x: startX,
      y: 0,
      rotation: card.rotation,
      duration: 0.6,
      ease: "expo.out",
    }, index * 0.1);
  });
};

const previewDrop = async (animate: typeof playHomeCardDrop) => {
  const stage = containerRef.value;
  if (!stage) return;
  const newDeck = createOpeningDeck();

  isIntroducing.value = true;
  arrivingCards.value = newDeck;
  await nextTick();
  const surface = surfaceRef.value;
  if (!mounted || !surface) return;

  introTimeline = animate(
    Array.from(stage.querySelectorAll<HTMLElement>(".arriving-card--physical")),
    Array.from(stage.querySelectorAll<HTMLElement>(".card-draw__shadow")),
    surface,
    getStackPositions().startX,
    stage.clientWidth,
    newDeck.map(({ rotation }) => rotation),
    () => {},
  );
  emit("study-ready", introTimeline.pause(0));
};

onMounted(() => {
  mounted = true;
  if (props.study) {
    void previewDrop(props.study);
    return;
  }
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const deck = createOpeningDeck();
    const revealed = deck.at(-1);
    drawnCards.value = revealed ? [{ ...revealed, rotation: OPENING_DRAW_ROTATION }] : [];
    deckCards.value = deck.slice(0, -1);
    return;
  }
  if (!cardSets) startAmbientAnimation();

  const stage = containerRef.value;
  if (!stage) return;
  introObserver = new IntersectionObserver(([entry]) => {
    if (!entry || entry.intersectionRatio < 0.2) return;
    introObserver?.disconnect();
    void initialArrival();
  }, { threshold: 0.2 });
  introObserver.observe(stage);
});


// Cleanup
onBeforeUnmount(() => {
  mounted = false;
  introObserver?.disconnect();
  introTimeline?.kill();
  drawTimeline?.kill();
  // Stop scheduled draw
  if (nextDrawCall) {
    nextDrawCall.kill();
    nextDrawCall = null;
  }

  // Kill ambient animation
  if (ambientTween) ambientTween.kill();

  renewalTimeline?.kill();

  // Kill flying card animations
  if (flyingCardRef.value) {
    gsap.killTweensOf(flyingCardRef.value);
    const flipCard = flyingCardRef.value.querySelector(".flip-card");
    if (flipCard) gsap.killTweensOf(flipCard);
  }

  // Kill any remaining entrance tweens.
  containerRef.value?.querySelectorAll(".arriving-card").forEach((el) => {
    gsap.killTweensOf(el);
  });
});

// Calculate positions dynamically
const getStackPositions = () => {
  const container = containerRef.value;
  const leftStack = leftStackRef.value;
  const rightStack = rightStackRef.value;

  if (!container || !leftStack || !rightStack) {
    return { startX: 100, endX: -100 };
  }

  const containerRect = container.getBoundingClientRect();
  const leftRect = leftStack.getBoundingClientRect();
  const rightRect = rightStack.getBoundingClientRect();

  const containerCenterX = containerRect.left + containerRect.width / 2;

  const leftCenterX = leftRect.left + leftRect.width / 2 - containerCenterX;
  const rightCenterX = rightRect.left + rightRect.width / 2 - containerCenterX;

  return {
    startX: rightCenterX,
    endX: leftCenterX,
  };
};

// Helper: Wait for a GSAP timeline to complete with safety timeout
const waitForTimeline = (
  timeline: gsap.core.Timeline,
  maxDuration: number = SAFETY_TIMEOUT
): Promise<void> => {
  if (!timeline.duration()) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timeout);
      resolve();
    };
    const timeout = setTimeout(() => {
      timeline.kill();
      finish();
    }, maxDuration);
    timeline.eventCallback("onComplete", finish);
    timeline.eventCallback("onInterrupt", finish);
  });
};

// Helper: Small delay using GSAP's delayedCall (more reliable than setTimeout)
const gsapDelay = (seconds: number): Promise<void> => {
  return new Promise((resolve) => {
    gsap.delayedCall(seconds, resolve);
  });
};

// Sweep the old pile across the viewport, then refill from the right.
const renewDeck = async () => {
  if (isRenewing.value) return;
  isRenewing.value = true;
  nextDrawCall?.kill();
  nextDrawCall = null;

  try {
    const stack = leftStackRef.value?.getBoundingClientRect();
    const viewport = document.documentElement;
    if (stack && stack.width > 0 && stack.height > 0 &&
        stack.right > 0 && stack.left < viewport.clientWidth &&
        stack.bottom > 0 && stack.top < viewport.clientHeight) {
      ejectionPosition.value = {
        left: stack.left + "px",
        top: stack.top + "px",
        width: stack.width + "px",
        height: stack.height + "px",
      };
      ejectingCards.value = drawnCards.value;
    }
    drawnCards.value = [];
    await nextTick();
    if (!mounted) return;

    const layer = ejectionLayerRef.value;
    if (layer && stack) {
      const wrappers = layer.querySelectorAll<HTMLElement>(".ejecting-card");
      const timeline = renewalTimeline = gsap.timeline();

      wrappers.forEach((wrapper, index) => {
        const card = ejectingCards.value[index];
        const flipCard = wrapper.querySelector<HTMLElement>(".flip-card");
        if (!card || !flipCard) return;
        const offset = index * 3;
        const exit = getRandomEjectPoint(stack, viewport.clientHeight);
        gsap.set(wrapper, {
          x: offset,
          y: -offset,
          zIndex: wrappers.length - index,
          force3D: true,
        });
        gsap.set(flipCard, { rotateZ: card.rotation, rotateY: 180, force3D: true });
        timeline.to(wrapper, {
          x: exit.x,
          y: exit.y,
          duration: 0.6,
          ease: "power2.in",
        }, index * 0.1);
        timeline.to(flipCard, {
          rotateZ: exit.rotation,
          rotateY: 180,
          duration: 0.6,
          ease: "power2.in",
        }, index * 0.1);
      });

      await waitForTimeline(timeline, 8000);
      if (!mounted) return;
      ejectingCards.value = [];
    }

    await gsapDelay(0.3);
    if (!mounted) return;

    const newDeck = createRealisticDeck(CARD_COUNT);
    arrivingCards.value = newDeck;
    await nextTick();
    const stage = containerRef.value;
    if (!mounted || !stage) return;

    const { startX } = getStackPositions();
    const timeline = renewalTimeline = gsap.timeline({ delay: 0.05 });
    stage.querySelectorAll<HTMLElement>(".arriving-card").forEach((element, index) => {
      const card = newDeck[index];
      if (!card) return;
      gsap.set(element, { ...getRandomEntryPoint(), scale: 1, force3D: true });
      timeline.to(element, {
        x: startX,
        y: 0,
        rotation: card.rotation,
        duration: 0.6,
        ease: "expo.out",
      }, index * 0.1);
    });

    await waitForTimeline(timeline, 8000);
    if (!mounted) return;
    deckCards.value = newDeck;
    arrivingCards.value = [];
  } catch {
    ejectingCards.value = [];
    arrivingCards.value = [];
  } finally {
    renewalTimeline?.kill();
    renewalTimeline = null;
    isRenewing.value = false;
  }

  await gsapDelay(0.5);
  drawCard();
};

// Draw animation
const drawCard = () => {
  if (!mounted || isAnimating.value || isRenewing.value) return;

  // If deck is empty, trigger renewal animation
  if (deckCards.value.length === 0) {
    renewDeck();
    return;
  }

  isAnimating.value = true;
  const cardData = deckCards.value.pop()!;

  // Create a new rotation for when this card lands in the drawn pile
  const drawnRotation = getCardRotation(
    drawnCards.value.length + (Date.now() % 100),
    3
  );
  const cardWithNewRotation: CardWithRotation = {
    ...cardData,
    rotation: drawnRotation, // New rotation for the drawn pile
  };

  flyingCard.value = cardData;
  showFlyingCard.value = true;

  // Reset foil pointer
  flyingPointerX.value = 90;
  flyingPointerY.value = 40;

  nextTick(() => {
    const wrapper = flyingCardRef.value;
    if (!wrapper) {
      isAnimating.value = false;
      showFlyingCard.value = false;
      // Schedule next draw even on failure
      scheduleNextDraw();
      return;
    }

    const flipCard = wrapper.querySelector(".flip-card") as HTMLElement;
    if (!flipCard) {
      isAnimating.value = false;
      showFlyingCard.value = false;
      // Schedule next draw even on failure
      scheduleNextDraw();
      return;
    }

    const { startX, endX } = getStackPositions();

    // Use the stored rotation from the card (deck rotation)
    const startRotation = cardData.rotation;
    // Use the new rotation for the drawn pile
    const endRotation = drawnRotation;

    // Initial state
    gsap.set(wrapper, {
      x: startX,
      y: 0,
      scale: 1,
      opacity: 1,
      force3D: true,
    });

    gsap.set(flipCard, {
      rotateZ: startRotation,
      rotateY: 0,
      force3D: true,
    });

    // Main animation timeline
    const tl = drawTimeline = gsap.timeline({
      onComplete: () => {
        drawTimeline = null;
        // Add the card with its NEW rotation to drawn pile
        drawnCards.value.unshift(cardWithNewRotation);
        showFlyingCard.value = false;
        flyingCard.value = null;
        isAnimating.value = false;

        // Schedule next draw AFTER animation completes (consistent timing)
        scheduleNextDraw();
      },
    });

    // Position animation
    tl.to(
      wrapper,
      {
        duration: ANIMATION_DURATION,
        x: endX,
        ease: "power2.inOut",
      },
      0
    );

    // 3D flip animation
    tl.to(
      flipCard,
      {
        duration: ANIMATION_DURATION,
        rotateZ: endRotation,
        rotateY: 180,
        ease: "power2.inOut",
      },
      0
    );

    // Animate foil effect - pointer follows the rotation
    tl.to(
      flyingPointerX,
      {
        value: 10,
        duration: ANIMATION_DURATION,
        ease: "power2.inOut",
      },
      0
    );

    tl.to(
      flyingPointerY,
      {
        value: 60,
        duration: ANIMATION_DURATION,
        ease: "sine.inOut",
      },
      0
    );

    // Vertical arc
    tl.to(
      wrapper,
      {
        duration: ANIMATION_DURATION * 0.5,
        y: -35,
        scale: 1.05,
        ease: "power2.out",
      },
      0
    );

    tl.to(
      wrapper,
      {
        duration: ANIMATION_DURATION * 0.5,
        y: 0,
        scale: 1,
        ease: "power2.in",
      },
      ANIMATION_DURATION * 0.5
    );
  });
};

// Stack layer offset (deck - right side)
const getDeckStyle = (index: number, total: number) => {
  const offset = (total - 1 - index) * DECK_STACK_STEP;
  return {
    transform: `translate3d(${-offset}px, ${-offset}px, 0)`,
    zIndex: index + 1,
  };
};

// Drawn card offset (left side)
const getDrawnStyle = (index: number) => {
  const offset = index * 3;
  return {
    transform: `translate3d(${offset}px, ${-offset}px, 0)`,
    zIndex: 50 - index,
  };
};
</script>

<template>
  <div ref="containerRef" class="card-draw" :class="{ 'card-draw--introducing': isIntroducing }" inert aria-hidden="true">
    <div v-if="isIntroducing" ref="surfaceRef" class="card-draw__surface"></div>
    <template v-if="isIntroducing">
      <i v-for="entry in arrivingCards" :key="entry.id" class="card-draw__shadow"></i>
    </template>
    <!-- Drawn stack (LEFT) - uses stored rotations -->
    <div ref="leftStackRef" class="card-draw__stack card-draw__stack--left">
      <!-- Placeholder always visible in background -->
      <div class="stack-placeholder">
        <span>✧</span>
      </div>
      <!-- Cards on top of placeholder -->
      <div
        v-for="(cardData, i) in drawnCards.slice(0, 5)"
        :key="cardData.id"
        class="stack-card-wrapper"
        :style="getDrawnStyle(i)"
      >
        <HomeFlipCard
          :card="cardData.card"
          :flipped="true"
          :rotation="cardData.rotation"
          :pointer-x="ambientPointer.x"
          :pointer-y="ambientPointer.y"
        />
      </div>
    </div>

    <!-- Arriving cards (during renewal) - GSAP controls all transforms -->
    <div
      v-for="cardData in arrivingCards"
      :key="cardData.id"
      :data-arrive-id="cardData.id"
      class="arriving-card"
      :class="{ 'arriving-card--physical': isIntroducing }"
    >
      <HomeFlipCard
        :card="cardData.card"
        :flipped="false"
        :rotation="0"
        :animated="true"
        :physical="isIntroducing"
        :pointer-x="ambientPointer.x"
        :pointer-y="ambientPointer.y"
      />
    </div>

    <!-- Flying card (CENTER) - GSAP controls rotation -->
    <div
      ref="flyingCardRef"
      class="flying-card"
      :class="{ 'flying-card--hidden': !showFlyingCard }"
    >
      <HomeFlipCard
        v-if="flyingCard"
        :card="flyingCard.card"
        :flipped="false"
        :animated="true"
        :pointer-x="flyingPointerX"
        :pointer-y="flyingPointerY"
      />
    </div>

    <!-- Deck stack (RIGHT) - uses stored rotations -->
    <div ref="rightStackRef" class="card-draw__stack card-draw__stack--right">
      <!-- Placeholder always visible in background -->
      <div class="stack-placeholder">
        <span>✧</span>
      </div>
      <!-- Cards on top of placeholder (hidden during renewal to avoid overlap with arriving cards) -->
      <template v-if="!isRenewing">
        <div
          v-for="(cardData, i) in deckCards.slice(-5)"
          :key="cardData.id"
          class="stack-card-wrapper"
          :style="getDeckStyle(i, Math.min(deckCards.length, 5))"
        >
          <HomeFlipCard
            :card="cardData.card"
            :flipped="false"
            :rotation="cardData.rotation"
            :pointer-x="ambientPointer.x"
            :pointer-y="ambientPointer.y"
          />
        </div>
      </template>
    </div>
  </div>

  <Teleport to="body">
    <div v-if="ejectingCards.length" ref="ejectionLayerRef" class="card-draw__ejection" aria-hidden="true" inert>
      <div v-for="cardData in ejectingCards" :key="cardData.id" :data-eject-id="cardData.id"
        class="ejecting-card" :style="ejectionPosition">
        <HomeFlipCard
          :card="cardData.card"
          :flipped="true"
          :rotation="cardData.rotation"
          :animated="true"
          :pointer-x="ambientPointer.x"
          :pointer-y="ambientPointer.y"
        />
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.card-draw {
  --card-w: min(120px, 30cqw);
  --card-h: calc(var(--card-w) * 1.4);
  --stack-gap: clamp(23px, 12cqw, 70px);
  position: relative;
  width: 100%;
  height: 230px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
  z-index: 1;
  perspective: 960px;
  perspective-origin: 50% 40%;
  /* Disable all mouse interactions */
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
}

@media (min-width: 640px) {
  .card-draw {
    --card-w: min(140px, 30cqw);
    height: 280px;
  }
}

@media (min-width: 1024px) {
  .card-draw {
    --card-w: min(150px, 33cqw);
    height: 280px;
  }
}

@media (min-width: 1280px) {
  .card-draw {
    --card-w: min(170px, 33cqw);
    height: 320px;
  }
}

.card-draw__surface {
  position: absolute;
  inset: 29% 0 1%;
  border-radius: 50%;
  opacity: 0;
  background:
    radial-gradient(ellipse at 54% 44%, #95664132, transparent 62%),
    radial-gradient(ellipse, #2e221d 8%, #1d1714 42%, transparent 71%);
}

.card-draw__surface::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: url("/textures/stone.webp") center / 310px;
  opacity: 0.28;
  mix-blend-mode: soft-light;
  mask-image: radial-gradient(ellipse, #000 26%, transparent 70%);
}

.card-draw__shadow {
  position: absolute;
  left: calc(50% - var(--card-w) / 2);
  top: calc(50% - var(--card-h) * 0.28);
  width: var(--card-w);
  height: calc(var(--card-h) * 0.56);
  border-radius: 14%;
  opacity: 0;
  background: #050303;
  filter: blur(6px);
}

/* ==========================================
   STACKS - Larger cards
   ========================================== */
.card-draw__stack {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: var(--card-w);
  height: var(--card-h);
  perspective: 800px;
}

.card-draw__stack--left {
  left: calc(50% - var(--card-w) - var(--stack-gap));
}

.card-draw__stack--right {
  right: calc(50% - var(--card-w) - var(--stack-gap));
}

.card-draw--introducing .stack-placeholder {
  visibility: hidden;
}

/* ==========================================
   STACK CARDS
   ========================================== */
.stack-card-wrapper {
  position: absolute;
  inset: 0;
  will-change: transform;
}

.stack-placeholder {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 2px dashed rgba(60, 55, 50, 0.2);
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(80, 70, 60, 0.15);
  font-size: 2rem;
  z-index: 0; /* Always behind cards */
}

/* ==========================================
   FLYING CARD - Same size as stack cards
   ========================================== */
.flying-card,
.arriving-card {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--card-w);
  height: var(--card-h);
  margin-top: calc(var(--card-h) / -2);
  margin-left: calc(var(--card-w) / -2);
  z-index: 100;
  will-change: transform, opacity;
  pointer-events: none;
}

.flying-card--hidden {
  opacity: 0;
  visibility: hidden;
}

.card-draw__ejection {
  position: fixed;
  inset: 0;
  z-index: 11000;
  overflow: hidden;
  perspective: 960px;
  pointer-events: none;
}

.ejecting-card {
  position: absolute;
  will-change: transform;
}

.arriving-card {
  z-index: 80;
}

.arriving-card--physical {
  opacity: 0;
  transform-style: preserve-3d;
}

.arriving-card--paper :deep(.flip-card__face) {
  box-shadow: none;
}

.arriving-card--paper :deep(.flip-card__edge) {
  inset: 0.5px;
  background: #51473e;
  box-shadow: none;
}
</style>
