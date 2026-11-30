<script setup lang="ts">
import AltarRunes from "~/components/altar/AltarRunes.vue";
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
const offering = computed(() => {
  const row = activeStock.value;
  if (!row || !row[variant.value] || loading.value || failed.value) return null;
  return { ...row.card, foil: variant.value === "foil" };
});

const requested = ref("random");
const outcomeOptions = computed(() => {
  const list = variant.value === "foil" ? FOIL_VAAL_OUTCOMES : VAAL_OUTCOMES;
  return [
    { value: "random", label: t("altar.practice.random") },
    ...Object.values(list).map(option => ({ value: option.id, label: t(option.label) })),
  ];
});

const last = shallowRef<Attempt | null>(null);
const history = shallowRef<Attempt[]>([]);
const charging = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;
let attemptNumber = 0;

const displayedCard = computed(() => last.value ? last.value.result : offering.value);
const canApply = computed(() => Boolean(offering.value) && !charging.value);

function clearAttempt() {
  clearTimeout(timer);
  charging.value = false;
  last.value = null;
}

watch(activeStock, row => { variant.value = row?.normal ? "normal" : "foil"; });
watch([selectedUid, variant], () => {
  requested.value = "random";
  clearAttempt();
});
onBeforeUnmount(() => clearTimeout(timer));

onMounted(() => {
  watch([playerId, retry], async ([id], _, onCleanup) => {
    let current = true;
    onCleanup(() => { current = false; });
    loading.value = Boolean(id);
    failed.value = false;
    clearAttempt();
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

function applyOrb() {
  const input = offering.value;
  if (!input || charging.value) return;
  clearAttempt();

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
    result = { ...input, foil: true, synthesised: true };
  } else if (outcome === "lose_foil") {
    result = { ...input, foil: false };
  } else if (outcome === "destroyed") {
    result = null;
  }

  const attempt = { id: ++attemptNumber, input, outcome, result };
  const reveal = () => {
    last.value = attempt;
    history.value = [attempt, ...history.value].slice(0, 6);
    charging.value = false;
  };
  if (motion.value === "reduce") reveal();
  else {
    charging.value = true;
    timer = setTimeout(reveal, 560);
  }
}

const orbType = "application/x-collecteur-vaal";
function startDrag(event: DragEvent) {
  if (!canApply.value || !event.dataTransfer) {
    event.preventDefault();
    return;
  }
  event.dataTransfer.setData(orbType, "vaal");
  event.dataTransfer.effectAllowed = "move";
}
function allowDrop(event: DragEvent) {
  if (canApply.value && event.dataTransfer?.types.includes(orbType)) event.preventDefault();
}
function dropOrb(event: DragEvent) {
  if (event.dataTransfer?.getData(orbType) !== "vaal") return;
  event.preventDefault();
  applyOrb();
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
              <div v-if="variantOptions.length">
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

      <section class="altar-practice__stage" :class="{ 'is-charging': charging }" :data-outcome="last?.outcome"
        :aria-label="t('altar.practice.stage')" @dragover="allowDrop" @drop="dropOrb">
        <RunicWear seed="season-altar-stage" :frame="false" :intensity="0.65" />
        <RunicOrnament position="tl" seed="altar-stage-tl" class="altar-practice__corner altar-practice__corner--left" />
        <RunicOrnament position="tr" seed="altar-stage-tr" class="altar-practice__corner altar-practice__corner--right" />
        <h2 class="vault-kicker altar-practice__stage-title">{{ t("altar.practice.stage") }}</h2>
        <div class="altar-platform altar-practice__platform">
          <AltarRunes />
          <span class="altar-practice__pulse" aria-hidden="true"></span>
          <div class="altar-practice__card">
            <div v-if="displayedCard" :key="last?.id ?? 0" class="altar-practice__face">
              <GameCard :card="displayedCard" owned />
            </div>
            <div v-else class="altar-practice__vacancy">
              <OutcomeSigil :outcome="last?.outcome ?? 'nothing'" :size="54" />
              <span>{{ last ? t("vaalOutcomes.destroyed.label") : t("altar.practice.empty") }}</span>
            </div>
          </div>
        </div>
        <div class="altar-practice__verdict" role="status" aria-live="polite">
          <template v-if="last">
            <OutcomeSigil :outcome="last.outcome" :size="34" />
            <div>
              <strong>{{ t(`vaalOutcomes.${last.outcome}.label`) }}</strong>
              <p>{{ (last.result ?? last.input).name }}<template v-if="last.outcome === 'duplicate'"> ×2</template></p>
            </div>
          </template>
          <p v-else>{{ charging ? t("altar.practice.charging") : t("altar.practice.inspect") }}</p>
        </div>
      </section>

      <aside class="altar-practice__rite">
        <RunicBox padding="md">
          <h2 class="altar-practice__heading">{{ t("altar.practice.rite") }}</h2>
          <div class="altar-practice__orb">
            <img src="/images/vaal-risitas.png" alt="Vaal Orb" :draggable="canApply" @dragstart="startDrag" />
          </div>
          <fieldset :disabled="!canApply" class="altar-practice__fields">
            <RunicSelect v-model="requested" :options="outcomeOptions" :label="t('altar.practice.outcome')" />
            <RunicButton variant="danger" :disabled="!canApply" @click="applyOrb">
              {{ charging ? t("altar.practice.charging") : t("altar.practice.apply") }}
            </RunicButton>
          </fieldset>
          <p class="altar-practice__note">{{ t("altar.practice.guide") }}</p>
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

@media (min-width: 720px) and (max-width: 1099px) {
  .altar-practice__grid {
    grid-template-columns: minmax(0, 1fr) minmax(228px, 0.62fr);
    grid-template-areas: "stage offer" "stage rite" "history history";
  }
}

@media (min-width: 1100px) {
  .altar-practice__grid {
    grid-template-columns: minmax(228px, 0.65fr) minmax(0, 1.3fr) minmax(228px, 0.65fr);
    grid-template-areas: "offer stage rite" "history history history";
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

.altar-practice__orb {
  display: grid;
  place-items: center;
  min-height: 108px;
  margin: 0.3rem 0 0.85rem;
  background: radial-gradient(ellipse at 50% 58%, #54211b80, transparent 67%);
}

.altar-practice__orb img {
  width: 70px;
  height: 78px;
  object-fit: contain;
  filter: drop-shadow(0 8px 5px #000) drop-shadow(0 0 13px #a33523);
}
.altar-practice__orb img[draggable="true"] { cursor: grab; }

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
    radial-gradient(ellipse 62% 64% at 50% 47%, rgba(var(--rite-light), 0.25), transparent 88%),
    var(--mat-panel-face);
  box-shadow: inset 0 0 42px #070606, 0 20px 30px -24px #000;
}

.altar-practice__stage[data-outcome="foil"] { --rite-light: 168, 135, 70; }
.altar-practice__stage[data-outcome="synthesised"] { --rite-light: 126, 101, 173; }
.altar-practice__stage[data-outcome="destroyed"] { --rite-light: 190, 54, 35; }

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
  width: min(100%, 380px);
  height: clamp(290px, 51vw, 392px);
  margin: 0.65rem 0;
  --altar-rune-color: rgba(var(--rite-light), 0.76);
  --altar-accent: rgb(var(--rite-light));
  background: radial-gradient(ellipse at center, rgba(var(--rite-light), 0.16), transparent 76%), #100c0b;
  box-shadow: inset 0 0 36px #090605, 0 10px 34px -17px #000;
}

.altar-practice__pulse {
  position: absolute;
  z-index: 2;
  inset: 4%;
  border: 1px solid rgba(var(--rite-light), 0.85);
  border-radius: 50%;
  box-shadow: inset 0 0 35px rgba(var(--rite-light), 0.3), 0 0 21px rgba(var(--rite-light), 0.52);
  opacity: 0;
  pointer-events: none;
}

.is-charging .altar-practice__pulse { animation: altar-pulse 560ms ease-out; }
@keyframes altar-pulse {
  0% { opacity: 0; transform: scale(0.54); }
  55% { opacity: 0.95; }
  100% { opacity: 0; transform: scale(1.05); }
}

.altar-practice__card {
  position: relative;
  z-index: 3;
  width: min(67%, 215px);
}
.is-charging .altar-practice__card { pointer-events: none; }
.altar-practice__face { animation: altar-reveal 350ms ease-out; }
@keyframes altar-reveal {
  from { opacity: 0.55; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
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
  .altar-practice__face, .is-charging .altar-practice__pulse { animation: none; }
}
</style>
