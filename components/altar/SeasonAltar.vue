<script setup lang="ts">
import gsap from "gsap";
import html2canvas from "html2canvas";
import { useAltarAura } from "~/composables/useAltarAura";
import { useAltarEffects } from "~/composables/useAltarEffects";
import { useDisintegrationEffect } from "~/composables/useDisintegrationEffect";
import { useVaalOutcomes } from "~/composables/useVaalOutcomes";
import AltarGlitch from "~/components/altar/AltarGlitch.vue";
import AltarDais from "~/components/altar/AltarDais.vue";
import { cardByUid, seasonCards } from "~/utils/staticCardCatalog";
import type { Card } from "~/types/card";
import { FOIL_VAAL_OUTCOMES, VAAL_OUTCOMES, rollFoilVaalOutcome, rollVaalOutcome, type AnyVaalOutcome } from "~/types/vaalOutcome";

type Stock = { card: Card; normal: number; foil: number };
type Attempt = { id: number; input: Card; outcome: AnyVaalOutcome; result: Card | null };

const { t } = useI18n();
const { setsTwitchLogin } = useRuntimeConfig().public;
const { user } = useUserSession();
const fetchSeason = useRequestFetch();
const motion = usePreferredReducedMotion();
const playerId = computed(() => setsTwitchLogin ? user.value?.id : undefined);

const samples = [1214720421, 632870568, 1843623271].flatMap(uid => {
  const card = cardByUid.get(uid);
  return card ? [{ card, normal: 1, foil: 1 }] : [];
});
const inventory = shallowRef<Stock[]>([]);
const catalogue = shallowRef<Card[]>(seasonCards);
const loading = ref(Boolean(playerId.value));
const failed = ref(false);
const retry = ref(0);
const isDemo = computed(() => inventory.value.length === 0);
const stock = computed(() => isDemo.value ? samples : inventory.value);
const cardOptions = computed(() => stock.value.map(({ card }) => ({
  value: String(card.uid), label: card.name, description: card.tier,
})));

const selectedUid = ref(String(samples[0]?.card.uid ?? ""));
const variant = ref<"normal" | "foil">("normal");
const activeStock = computed(() => stock.value.find(row => String(row.card.uid) === selectedUid.value));
const variantOptions = computed(() => {
  const row = activeStock.value;
  if (!row) return [];
  return [
    { value: "normal", label: t("altar.practice.normal", { count: row.normal }), count: row.normal },
    { value: "foil", label: t("altar.practice.foil", { count: row.foil }), count: row.foil, color: "vaal" },
  ].filter(option => option.count > 0);
});
const trialFoil = shallowRef<Card | null>(null);
const offering = computed(() => {
  if (trialFoil.value && !loading.value && !failed.value) return trialFoil.value;
  const row = activeStock.value;
  if (!row || !row[variant.value] || loading.value || failed.value) return null;
  return { ...row.card, foil: variant.value === "foil" };
});

const requested = ref("random");
const outcomeOptions = computed(() => {
  const list = offering.value?.foil ? FOIL_VAAL_OUTCOMES : VAAL_OUTCOMES;
  return [
    { value: "random", label: t("altar.practice.random") },
    ...Object.values(list).map(option => ({ value: option.id, label: t(option.label) })),
  ];
});

const last = shallowRef<Attempt | null>(null);
const history = shallowRef<Attempt[]>([]);
const charging = ref(false);
let attemptNumber = 0;

const cardSlot = ref<HTMLElement | null>(null);
const cardFace = ref<HTMLElement | null>(null);
const arena = ref<HTMLElement | null>(null);
const effectRoot = ref<HTMLElement | null>(null);
const animatedCard = shallowRef<Card | null>(null);
const localCollection = ref<Card[]>([]);
const effectAnimating = ref(false);
const phase = ref<"charge" | "reveal" | null>(null);
const animatingOutcome = ref<AnyVaalOutcome | null>(null);
let run = 0;
let foilTimeline: gsap.core.Timeline | null = null;

const effects = useVaalOutcomes({
  cardRef: cardFace,
  displayCard: animatedCard,
  localCollection,
  isAnimating: effectAnimating,
  effectRoot,
  onCardUpdate: card => { animatedCard.value = card; },
  onCardTransformed: (_, card) => { animatedCard.value = { ...cardByUid.get(card.uid), ...card }; },
});
const { createDisintegrationEffect } = useDisintegrationEffect();

type OrbDrag = { id: number; startX: number; startY: number; x: number; y: number; moved: boolean };
const drag = shallowRef<OrbDrag | null>(null);
const dragging = computed(() => Boolean(drag.value?.moved));
const { updateHeartbeat, heartbeatStyles, heartbeatIntensity, isOrbOverCard, resetEffects } = useAltarEffects({
  cardRef: cardSlot,
  isActive: dragging,
});
const auraActive = computed(() => dragging.value && motion.value !== "reduce");
useAltarAura({
  containerRef: arena,
  isActive: auraActive,
  isVaalMode: isOrbOverCard,
  tier: computed(() => offering.value?.tier),
  isFoil: computed(() => Boolean(offering.value?.foil)),
  isSynthesised: computed(() => false),
});

const displayedCard = computed(() => charging.value ? animatedCard.value : last.value ? last.value.result : offering.value);
const arrival = computed(() => offering.value ? `${offering.value.uid}-${Boolean(offering.value.foil)}` : undefined);
const cardKey = computed(() => charging.value ? 'ritual' : last.value ? `result-${last.value.id}` : arrival.value);
const canApply = computed(() => Boolean(offering.value) && !charging.value);
const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

function clearAttempt() {
  run++;
  foilTimeline?.kill();
  foilTimeline = null;
  drag.value = null;
  resetEffects();
  phase.value = null;
  animatingOutcome.value = null;
  charging.value = false;
  animatedCard.value = null;
  last.value = null;
}

function reuseFoil() {
  if (last.value?.outcome !== "foil" || !last.value.result) return;
  trialFoil.value = last.value.result;
  requested.value = "random";
  clearAttempt();
}

function resetOffrande() {
  trialFoil.value = null;
  requested.value = "random";
  clearAttempt();
}

async function destroyOffrande(element: HTMLElement, current: number) {
  const bounds = element.getBoundingClientRect();
  let snapshot: HTMLCanvasElement | null = null;
  try {
    snapshot = await html2canvas(element, { backgroundColor: null, scale: 1, logging: false, imageTimeout: 1800 });
  } catch {
    // Older browsers may fail to rasterise the frame or its foil filter.
  }
  if (current !== run || !element.parentElement) return;
  const ashes = document.createElement("div");
  ashes.className = "altar-destruction";
  ashes.style.cssText = `position:absolute;inset:0;pointer-events:none;z-index:5;`;
  element.parentElement.appendChild(ashes);
  try {
    await gsap.to(element, { x: 3, filter: "brightness(1.6)", yoyo: true, repeat: 5, duration: 0.04 });
    if (current !== run) return;
    if (!snapshot?.width || !snapshot.height) {
      await gsap.to(element, { opacity: 0, scale: 0.8, filter: "blur(7px)", duration: 0.55 });
      return;
    }
    gsap.set(element, { opacity: 0 });
    await createDisintegrationEffect(snapshot, ashes, {
      frameCount: 48, direction: "out", duration: 0.95, delayMultiplier: 0.55,
      targetWidth: bounds.width, targetHeight: bounds.height,
    });
    await delay(1500);
  } finally {
    ashes.remove();
  }
}


watch(activeStock, row => { variant.value = row?.normal ? "normal" : "foil"; });
watch([selectedUid, variant], resetOffrande);
onBeforeUnmount(clearAttempt);

onMounted(() => {
  watch([playerId, retry], async ([id], _, onCleanup) => {
    let current = true;
    onCleanup(() => { current = false; });
    loading.value = Boolean(id);
    failed.value = false;
    resetOffrande();
    history.value = [];
    inventory.value = [];
    catalogue.value = seasonCards;
    selectedUid.value = String(samples[0]?.card.uid ?? "");
    if (!id) return;

    try {
      const { cards } = await fetchSeason("/api/sets/catalog");
      if (!current) return;
      const available: Card[] = [];
      const owned: Stock[] = [];
      for (const row of cards) {
        const descriptor = cardByUid.get(row.uid);
        if (!descriptor) throw new Error("Unknown card in season");
        const card = { ...descriptor, tier: row.tier };
        available.push(card);
        if (row.foil || row.normal) owned.push({ card, normal: row.normal, foil: row.foil });
      }
      owned.sort((a, b) => a.card.tier.localeCompare(b.card.tier) || a.card.name.localeCompare(b.card.name, "fr"));
      catalogue.value = available;
      inventory.value = owned;
      selectedUid.value = String((owned[0] ?? samples[0])?.card.uid ?? "");
    } catch {
      if (current) failed.value = true;
    } finally {
      if (current) loading.value = false;
    }
  }, { immediate: true });
});


function gildOffrande(element: HTMLElement, card: Card, current: number) {
  return new Promise<void>(resolve => {
    foilTimeline = gsap.timeline({ onComplete: resolve, onInterrupt: resolve });
    foilTimeline.set(element, { transformPerspective: 750, transformOrigin: "50% 53%" });
    foilTimeline.to(element, {
      y: -12, scale: 1.035, rotateY: -22, rotateX: 7, filter: "brightness(1.22) saturate(1.12)",
      duration: 0.52, ease: "power2.inOut",
    });
    foilTimeline.to(element, {
      y: -18, rotateY: 19, rotateX: -4, scale: 1.075, filter: "brightness(1.56) saturate(1.22)",
      boxShadow: "0 0 43px rgba(241, 181, 92, .52)", duration: 0.59, ease: "sine.inOut",
    });
    foilTimeline.call(() => {
      if (current === run) animatedCard.value = card;
    }, [], 0.76);
    foilTimeline.to(element, {
      y: 0, scale: 1, rotateY: 0, rotateX: 0, filter: "brightness(1)", boxShadow: "none",
      duration: 0.68, ease: "power3.out",
    });
  });
}

async function applyOrb() {
  const input = offering.value;
  if (!input || charging.value) return;
  clearAttempt();
  const current = run;
  const bounds = cardSlot.value?.getBoundingClientRect();
  if (bounds && window.innerWidth < 760 && (bounds.top < 90 || bounds.bottom > window.innerHeight - 72)) {
    cardSlot.value?.scrollIntoView({ block: "center", behavior: motion.value === "reduce" ? "instant" : "smooth" });
  }

  const outcomes = input.foil ? FOIL_VAAL_OUTCOMES : VAAL_OUTCOMES;
  let outcome: AnyVaalOutcome = Object.hasOwn(outcomes, requested.value)
    ? requested.value as AnyVaalOutcome
    : input.foil ? rollFoilVaalOutcome() : rollVaalOutcome();
  let result: Card | null = input;

  if (outcome === "transform") {
    const pool = catalogue.value.filter(card => card.tier === input.tier && card.uid !== input.uid);
    const replacement = pool[Math.floor(Math.random() * pool.length)];
    if (replacement) result = { ...replacement, foil: false };
    else outcome = "nothing";
  } else if (outcome === "foil") {
    result = { ...input, foil: true };
  } else if (outcome === "synthesised") {
    result = { ...input, foil: false, synthesised: true };
  } else if (outcome === "lose_foil") {
    result = { ...input, foil: false };
  } else if (outcome === "destroyed") {
    result = null;
  }

  if (motion.value !== "reduce") {
    animatedCard.value = input;
    localCollection.value = [{ ...input }];
    animatingOutcome.value = outcome;
    charging.value = true;
    phase.value = "charge";
    await delay(665);
    if (current !== run) return;
    phase.value = "reveal";
    const opts = { skipSync: true };
    try {
      if (outcome === "destroyed" && cardFace.value) await destroyOffrande(cardFace.value, current);
      else if (outcome === "transform" && result) {
        await effects.executeTransform({ ...opts, serverNewCard: {
          uid: result.uid, id: result.id, name: result.name, tier: result.tier, game_data: result.gameData,
        } });
      } else if (outcome === "foil" && result && cardFace.value) await gildOffrande(cardFace.value, result, current);
      else if (outcome === "synthesised") await effects.executeSynthesised(opts);
      else if (outcome === "lose_foil") await effects.executeLoseFoil(opts);
      else if (outcome === "duplicate") await effects.executeDuplicate(opts);
      else if (outcome === "nothing") await effects.executeNothing(opts);
    } catch (error) {
      console.warn("Altar visual effect interrupted", error);
    }
    if (current !== run) return;
    foilTimeline = null;
  }

  const attempt = { id: ++attemptNumber, input, outcome, result };
  last.value = attempt;
  history.value = [attempt, ...history.value].slice(0, 6);
  phase.value = null;
  animatingOutcome.value = null;
  charging.value = false;
}

let skipOrbClick = false;

function pickUpOrb(event: PointerEvent) {
  if (!canApply.value || drag.value || !event.isPrimary || event.button !== 0) return;
  const target = event.currentTarget as HTMLElement;
  target.setPointerCapture(event.pointerId);
  skipOrbClick = false;
  drag.value = {
    id: event.pointerId, startX: event.clientX, startY: event.clientY,
    x: event.clientX, y: event.clientY, moved: false,
  };
}

function moveOrb(event: PointerEvent) {
  const current = drag.value;
  if (!current || current.id !== event.pointerId) return;
  const moved = current.moved || Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > 6;
  drag.value = { ...current, x: event.clientX, y: event.clientY, moved };
  if (moved) updateHeartbeat(event.clientX, event.clientY);
}

function releaseOrb(event: PointerEvent) {
  const current = drag.value;
  if (!current || current.id !== event.pointerId) return;
  if (event.type === "pointerup" && current.moved) {
    updateHeartbeat(event.clientX, event.clientY);
    const accepted = isOrbOverCard.value;
    skipOrbClick = true;
    if (accepted) void applyOrb();
  }
  drag.value = null;
  resetEffects();
}

function clickOrb(event: MouseEvent) {
  if (!skipOrbClick || event.detail === 0) void applyOrb();
  skipOrbClick = false;
}
</script>

<template>
  <div class="page-container page-container--wide altar-practice">
    <RunicHeader :title="t('altar.title')" :subtitle="t('altar.practice.subtitle')" />
    <p class="altar-practice__status">
      <strong>{{ t("altar.practice.mode") }}</strong>
      <span>{{ t("altar.practice.notice") }}</span>
    </p>

    <div class="altar-practice__grid">
      <aside class="altar-practice__offer">
        <RunicBox padding="md">
          <h2 class="altar-practice__heading">{{ t("altar.offering.title") }}</h2>
          <p v-if="loading" role="status">{{ t("collection.loading") }}</p>
          <div v-else-if="failed" role="alert">
            <p>{{ t("collection.vault.seasonLoadError") }}</p>
            <RunicButton variant="secondary" size="sm" @click="retry++">{{ t("collection.vault.retry") }}</RunicButton>
          </div>
          <template v-else>
            <p class="altar-practice__note">{{ isDemo ? t("altar.practice.demo") : t("altar.practice.owned", { count: inventory.length }) }}</p>
            <fieldset :disabled="charging" class="altar-practice__fields">
              <RunicSelect v-model="selectedUid" :options="cardOptions" :label="t('altar.practice.card')" searchable />
              <div v-if="trialFoil">
                <p class="altar-practice__note">{{ t("altar.practice.trialFoil") }}</p>
                <RunicButton variant="ghost" size="sm" @click="resetOffrande">
                  {{ t("altar.practice.resetOffering") }}
                </RunicButton>
              </div>
              <div v-else-if="variantOptions.length">
                <p class="vault-kicker">{{ t("altar.selector.variant") }}</p>
                <RunicRadio v-model="variant" :options="variantOptions" :disabled="charging" size="sm" />
              </div>
            </fieldset>
            <RunicButton v-if="!playerId && setsTwitchLogin" href="/auth/twitch/start" :external="false"
              variant="twitch" icon="twitch" size="sm" class="altar-practice__link">
              {{ t("altar.practice.signIn") }}
            </RunicButton>
            <RunicButton v-else-if="playerId" to="/collection" variant="ghost" size="sm" class="altar-practice__link">
              {{ t("home.path.open.link") }}
            </RunicButton>
          </template>
        </RunicBox>
      </aside>

      <section class="altar-practice__stage"
        :class="{ 'is-charging': phase === 'charge', 'is-armed': isOrbOverCard, 'is-dragging': dragging, 'is-animating': charging }"
        :data-outcome="last?.outcome" :data-ritual="animatingOutcome ?? undefined"
        :style="{ '--rite-proximity': dragging ? heartbeatIntensity : 0 }"
        :aria-label="t('altar.practice.stage')">
        <RunicWear seed="season-altar-stage" :frame="false" :intensity="0.65" />
        <RunicOrnament position="tl" seed="altar-stage-tl" class="altar-practice__corner altar-practice__corner--left" />
        <RunicOrnament position="tr" seed="altar-stage-tr" class="altar-practice__corner altar-practice__corner--right" />
        <h2 class="vault-kicker altar-practice__stage-title">{{ t("altar.practice.stage") }}</h2>
        <div ref="arena" class="altar-practice__arena">
          <div class="altar-practice__platform">
            <AltarDais :phase="phase" :outcome="animatingOutcome" :arrival="!last && !charging ? arrival : undefined" />
            <div ref="cardSlot" class="altar-practice__card"
              :class="{ 'altar-card--panicking': dragging && motion !== 'reduce' }"
              :style="dragging ? heartbeatStyles : undefined">
              <div v-if="displayedCard" :key="cardKey" class="altar-practice__entrant"
                :class="{ 'is-arriving': !charging && !last, 'is-resolved': Boolean(last) }">
                <div ref="cardFace" class="altar-practice__face"
                  :class="{ 'earthquake-active': isOrbOverCard && motion !== 'reduce' }">
                  <GameCard :card="displayedCard" owned />
                  <span v-if="phase === 'reveal'" class="altar-practice__refraction" aria-hidden="true" />
                </div>
              </div>
              <div v-else class="altar-practice__vacancy">
                <OutcomeSigil :outcome="last?.outcome ?? 'nothing'" :size="54" />
                <span>{{ last ? t("vaalOutcomes.destroyed.label") : t("altar.practice.empty") }}</span>
              </div>
            </div>
          </div>
          <button
            class="altar-practice__orb"
            type="button"
            :disabled="!canApply"
            :aria-label="t('altar.practice.orb')"
            @pointerdown="pickUpOrb"
            @pointermove="moveOrb"
            @pointerup="releaseOrb"
            @pointercancel="releaseOrb"
            @lostpointercapture="releaseOrb"
            @click="clickOrb"
          >
            <img src="/images/vaal-risitas.png" alt="" draggable="false" />
          </button>
        </div>
        <div class="altar-practice__verdict" role="status" aria-live="polite">
          <template v-if="last">
            <OutcomeSigil :outcome="last.outcome" :size="34" />
            <div>
              <strong>{{ t(`vaalOutcomes.${last.outcome}.label`) }}</strong>
              <p>{{ (last.result ?? last.input).name }}<template v-if="last.outcome === 'duplicate'"> ×2</template></p>
            </div>
          </template>
          <p v-else>{{ charging ? t("altar.practice.charging") : isOrbOverCard ? t("altar.practice.release") : t("altar.practice.inspect") }}</p>
        </div>
      </section>

      <aside class="altar-practice__rite">
        <RunicBox padding="md">
          <h2 class="altar-practice__heading">{{ t("altar.practice.rite") }}</h2>
          <p v-if="offering?.foil" class="altar-practice__foil-hint">
            {{ t("altar.practice.synthesisChance", { chance: FOIL_VAAL_OUTCOMES.synthesised.probability }) }}
          </p>
          <fieldset :disabled="!canApply" class="altar-practice__fields">
            <RunicSelect v-model="requested" :options="outcomeOptions" :label="t('altar.practice.outcome')" />
            <RunicButton variant="danger" :disabled="!canApply" @click="applyOrb">
              {{ charging ? t("altar.practice.charging") : t("altar.practice.apply") }}
            </RunicButton>
          </fieldset>
          <p class="altar-practice__note">{{ t("altar.practice.guide") }}</p>
          <RunicButton v-if="last?.outcome === 'foil'" variant="secondary" size="sm" @click="reuseFoil">
            {{ t("altar.practice.reuseFoil") }}
          </RunicButton>
        </RunicBox>
      </aside>

      <section class="altar-practice__history">
        <RunicBox padding="md">
          <h2 class="vault-kicker">{{ t("altar.practice.history") }}</h2>
          <p v-if="!history.length" class="altar-practice__note">{{ t("altar.practice.noHistory") }}</p>
          <ol v-else class="altar-practice__attempts">
            <li v-for="attempt in history" :key="attempt.id">
              <OutcomeSigil :outcome="attempt.outcome" :size="28" />
              <div>
                <strong>{{ attempt.input.name }}</strong>
                <p>{{ t(`vaalOutcomes.${attempt.outcome}.label`) }}<template v-if="attempt.outcome === 'transform' && attempt.result"> · {{ attempt.result.name }}</template></p>
              </div>
            </li>
          </ol>
        </RunicBox>
      </section>
    </div>

    <RunicBox padding="md" class="altar-practice__chronicle">
      <h2 class="vault-kicker">{{ t("home.chronicle.title") }}</h2>
      <HomeSacrificeChronicle compact :empty-text="t('home.chronicle.seasonEmpty')" />
    </RunicBox>

    <Teleport to="body">
      <div ref="effectRoot" class="altar-practice__effects" aria-hidden="true">
        <div class="vaal-darkness-overlay" :class="{ 'vaal-darkness-overlay--active': isOrbOverCard && motion !== 'reduce' }" />
        <AltarGlitch v-if="animatingOutcome === 'synthesised' && phase === 'reveal'" :tier="offering?.tier" />
        <img v-if="drag && dragging" src="/images/vaal-risitas.png" alt="" class="altar-practice__held-orb"
          :class="{ 'is-armed': isOrbOverCard }" :style="{ left: drag.x + 'px', top: drag.y + 'px' }" />
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.altar-practice { max-width: 1430px; }

.altar-practice__status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.5rem 0.9rem;
  margin: 1rem 0 1.5rem;
  text-align: center;
  color: var(--text-dim);
}

.altar-practice__status strong {
  padding: 0.32rem 0.65rem;
  border: 1px solid #704731;
  border-radius: 3px;
  background: #271610;
  color: #e6b587;
  font: 700 0.69rem "Cinzel", serif;
  letter-spacing: 0.1em;
}

.altar-practice__grid {
  display: grid;
  gap: clamp(0.75rem, 2vw, 1.5rem);
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas: "offer" "stage" "rite" "history";
  align-items: start;
}

@media (min-width: 760px) {
  .altar-practice__grid {
    grid-template-columns: minmax(0, 1fr) minmax(255px, 335px);
    grid-template-rows: auto 1fr auto;
    grid-template-areas: "stage offer" "stage rite" "history history";
  }
}

.altar-practice__offer { grid-area: offer; }
.altar-practice__rite { grid-area: rite; }
.altar-practice__history { grid-area: history; }
.altar-practice__chronicle { margin-top: 1.5rem; }

.altar-practice__heading {
  margin: 0 0 0.75rem;
  padding-bottom: 0.65rem;
  border-bottom: 1px solid rgba(167, 109, 69, 0.32);
  color: var(--text-strong);
  font: 700 1rem "Cinzel", serif;
}

.altar-practice__fields { display: grid; gap: 0.8rem; min-width: 0; }
.altar-practice__fields .vault-kicker { margin-bottom: 0.35rem; }
.altar-practice__link { margin-top: 1rem; }

.altar-practice__note {
  margin: 0.7rem 0;
  color: var(--text-dim);
  line-height: 1.4;
}

.altar-practice__arena {
  position: relative;
  isolation: isolate;
  display: grid;
  width: min(100%, 660px);
  justify-items: center;
  align-items: center;
}

.altar-practice__orb {
  display: grid;
  place-items: center;
  width: 74px;
  height: 74px;
  margin: -0.5rem 0 0.75rem;
  z-index: 5;
  border-radius: 50%;
  border: 1px solid #785242;
  background: radial-gradient(ellipse at 50% 35%, #4f2820, #13100e 72%);
  box-shadow: inset 0 0 0 4px #16100e, inset 0 0 0 5px #634134, 0 8px 16px #050403;
  touch-action: none;
  cursor: grab;
  transition: box-shadow 180ms ease;
}

.altar-practice__orb:focus-visible, .altar-practice__orb:hover:not(:disabled) {
  box-shadow: inset 0 0 0 4px #16100e, inset 0 0 0 5px #ab5a43, 0 0 15px #743422;
}

.altar-practice__orb:disabled { opacity: 0.55; cursor: default; }
.is-dragging .altar-practice__orb img { opacity: 0.24; }

@media (min-width: 1180px) {
  .altar-practice__orb {
    position: absolute;
    right: 0;
    bottom: 17%;
    margin: 0;
  }
}

.altar-practice__foil-hint {
  margin: 0 0 0.95rem;
  padding-left: 0.7rem;
  border-left: 1px solid #8d68a1;
  color: #ded0e7;
}

.altar-practice__orb img {
  width: 46px;
  height: 53px;
  pointer-events: none;
  object-fit: contain;
  filter: drop-shadow(0 8px 5px #000) drop-shadow(0 0 13px #a33523);
}
.altar-practice__effects {
  position: fixed;
  inset: 0;
  z-index: 1100;
  pointer-events: none;
}

.altar-practice__held-orb {
  position: absolute;
  width: 54px;
  height: 64px;
  object-fit: contain;
  transform: translate(-50%, -50%);
  filter: drop-shadow(0 0 10px #d5613d);
  z-index: 10001;
}

.altar-practice__held-orb.is-armed {
  filter: drop-shadow(0 0 18px #ff7045);
}

.altar-practice__stage {
  --rite-light: 160, 71, 46;
  position: relative;
  isolation: isolate;
  display: grid;
  grid-area: stage;
  justify-items: center;
  min-width: 0;
  padding: 1.2rem clamp(1rem, 3vw, 2rem);
  border: 1px solid rgba(150, 99, 60, 0.46);
  border-radius: 6px;
  background:
    radial-gradient(ellipse 60% 62% at 50% 54%, rgba(var(--rite-light), 0.21), transparent 85%),
    linear-gradient(180deg, #0c090adf, #16101495 62%, #0b090a),
    url('/textures/stone.webp') center / 440px,
    var(--mat-panel-face);
  box-shadow: inset 0 0 42px #070606, 0 20px 30px -24px #000;
}

.altar-practice__stage[data-outcome="foil"] { --rite-light: 168, 135, 70; }
.altar-practice__stage[data-outcome="synthesised"] { --rite-light: 126, 101, 173; }
.altar-practice__stage[data-outcome="destroyed"] { --rite-light: 190, 54, 35; }
.altar-practice__stage.is-armed {
  --rite-light: 214, 64, 42;
  border-color: #b53e2c;
  box-shadow: inset 0 0 55px #421113, 0 0 27px #521b15a8;
}
.altar-practice__stage.is-armed .altar-practice__face {
  --earthquake-translate-x: 2.5px;
  --earthquake-translate-y: 1.5px;
  --earthquake-speed: 0.11s;
  outline: 1px solid #ed674b;
  border-radius: 8px;
  box-shadow: 0 0 26px #b63124;
}
.altar-practice__stage[data-ritual="duplicate"] .altar-practice__card {
  z-index: 10;
}

.altar-practice__corner {
  position: absolute;
  top: 5px;
  width: 40px;
  height: 40px;
  pointer-events: none;
}
.altar-practice__corner--left { left: 5px; }
.altar-practice__corner--right { right: 5px; }
.altar-practice__stage-title { position: relative; }

.altar-practice__platform {
  position: relative;
  display: grid;
  place-items: center;
  width: min(100%, 440px);
  height: clamp(304px, 52vw, 450px);
  margin: 0.5rem 0 1rem;
}

.altar-practice__arena :deep(.altar-aura--active) { opacity: 0.53; }

.altar-practice__stage[data-ritual="foil"] { --rite-light: 245, 188, 110; }
.altar-practice__stage[data-ritual="transform"] { --rite-light: 160, 138, 231; }
.altar-practice__stage[data-ritual="duplicate"] { --rite-light: 132, 210, 175; }
.altar-practice__stage[data-ritual="synthesised"] { --rite-light: 103, 224, 218; }
.altar-practice__stage[data-ritual="lose_foil"] { --rite-light: 189, 183, 210; }
.altar-practice__stage[data-ritual="destroyed"] { --rite-light: 255, 105, 58; }
.altar-practice__stage[data-ritual="nothing"] { --rite-light: 163, 148, 124; }
.altar-practice__stage.is-charging { --rite-light: 234, 99, 62; }

.altar-practice__stage.is-dragging {
  --rite-light: 244, 86, 52;
  border-color: color-mix(in srgb, #63483a, #db5031 calc(var(--rite-proximity) * 100%));
}

.altar-practice__platform::after {
  content: "";
  position: absolute;
  inset: 4%;
  z-index: 1;
  pointer-events: none;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(217, 57, 33, 0.37), transparent 68%);
  opacity: var(--rite-proximity, 0);
  transform: scale(calc(1.08 - 0.25 * var(--rite-proximity, 0)));
  transition: opacity 140ms ease, transform 140ms ease;
}

.altar-practice__refraction {
  position: absolute;
  inset: 1px;
  border-radius: 8px;
  overflow: hidden;
  pointer-events: none;
  z-index: 7;
}

.altar-practice__refraction::before,
.altar-practice__refraction::after {
  content: "";
  position: absolute;
  inset: 0;
  opacity: 0;
}

[data-ritual="foil"] .altar-practice__refraction::before {
  inset: -40%;
  background: linear-gradient(116deg, transparent 31%, #ec935517 43%, #ffe6a872 47%, #fffbe8ae 49%, #a4e5f380 51%, #b186d759 54%, transparent 63%);
  mix-blend-mode: screen;
  animation: foil-caustic 1.38s 210ms cubic-bezier(.24,.69,.31,1) both;
}

[data-ritual="foil"] .altar-practice__refraction::after {
  border: 1px solid #fff1b7;
  box-shadow: inset 0 0 36px #ffda7952, inset 0 0 8px #fff4c2b0;
  animation: foil-etch 1.14s 750ms ease-out;
}

[data-ritual="transform"] .altar-practice__refraction::before {
  background: conic-gradient(from 31deg, transparent, #a099ff62, transparent 82deg, #e7c5ff61, transparent 203deg, #826ae891, transparent);
  mix-blend-mode: screen;
  animation: ritual-lens 1.02s ease-out;
}

[data-ritual="duplicate"] .altar-practice__refraction::before {
  background: linear-gradient(90deg, transparent 20%, #b8fbe87a 44%, #e3ffeeac 50%, #bbefd566 56%, transparent 80%);
  animation: foil-etch 820ms 330ms ease-out both;
}

[data-ritual="synthesised"] .altar-practice__refraction::before {
  background: repeating-linear-gradient(0deg, #93ffed22 0 1px, transparent 2px 7px, #a3a3ff3c 8px 9px, transparent 10px 13px);
  mask-image: url("/textures/drift-a.webp");
  animation: ritual-desync 1.25s steps(8, end) 2;
}

[data-ritual="lose_foil"] .altar-practice__refraction::before {
  background: linear-gradient(180deg, transparent 15%, #eeeafd7c 48%, transparent 78%);
  animation: ritual-drain 950ms ease-in both;
}

[data-ritual="destroyed"] .altar-practice__refraction::before {
  background: radial-gradient(ellipse, transparent 36%, #ff451673 80%);
  animation: foil-etch 1.3s ease-out both;
}

@keyframes foil-caustic {
  0% { opacity: 0; transform: translate(-47%, 15%); }
  27% { opacity: .88; }
  73% { opacity: .65; }
  100% { opacity: 0; transform: translate(51%, -11%); }
}

@keyframes foil-etch {
  0%, 100% { opacity: 0; }
  35% { opacity: .73; }
}

@keyframes ritual-lens {
  from { opacity: .1; transform: rotate(-28deg) scale(.85); }
  58% { opacity: .73; }
  to { opacity: 0; transform: rotate(68deg) scale(1.24); }
}

@keyframes ritual-desync {
  0%, 100% { opacity: 0; transform: translateY(-8%); }
  40% { opacity: .78; transform: translate(6%, 3%); }
  71% { opacity: .34; transform: translate(-5%, -4%); }
}

@keyframes ritual-drain {
  0% { opacity: .63; transform: translateY(-40%); }
  100% { opacity: 0; transform: translateY(66%); }
}


.altar-practice__card {
  position: relative;
  z-index: 3;
  width: min(67%, 215px);
}
.is-animating .altar-practice__card, .is-dragging .altar-practice__card { pointer-events: none; }
.altar-practice__entrant, .altar-practice__face { position: relative; border-radius: 8px; }
.altar-practice__entrant.is-arriving { animation: altar-arrival 740ms cubic-bezier(.19,.73,.25,1) both; }
.altar-practice__entrant.is-resolved { animation: altar-settle 370ms ease-out; }

@keyframes altar-arrival {
  from { opacity: 0; transform: perspective(650px) translateY(-28px) rotateX(18deg) scale(.93); }
  54% { opacity: 1; transform: perspective(650px) translateY(3px) rotateX(-3deg) scale(1.015); }
  to { opacity: 1; transform: none; }
}

@keyframes altar-settle {
  from { opacity: .65; }
  to { opacity: 1; }
}

.altar-practice__vacancy {
  aspect-ratio: 5 / 7;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 0.65rem;
  border: 1px solid rgba(152, 91, 55, 0.35);
  border-radius: 8px;
  background: #080707bd;
  color: var(--text-dim);
  padding: 0.75rem;
  text-align: center;
}

.altar-practice__verdict {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.65rem;
  min-height: 62px;
  width: min(100%, 420px);
  padding: 0.55rem 0.75rem;
  border-top: 1px solid rgba(159, 104, 62, 0.37);
  color: var(--text-dim);
  text-align: center;
}
.altar-practice__verdict strong, .altar-practice__attempts strong { color: var(--text-strong); }

.altar-practice__attempts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(225px, 100%), 1fr));
  gap: 0.65rem;
  margin: 0.8rem 0 0;
  padding: 0;
  list-style: none;
}
.altar-practice__attempts li {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;
  padding: 0.55rem 0.7rem;
  border: 1px solid rgba(140, 100, 65, 0.3);
  border-radius: 4px;
  background: #09070675;
  color: var(--text-dim);
}

@media (prefers-reduced-motion: reduce) {
  .altar-practice__entrant.is-arriving, .altar-practice__entrant.is-resolved, .altar-practice__refraction::before, .altar-practice__refraction::after { animation: none; }
}
</style>
