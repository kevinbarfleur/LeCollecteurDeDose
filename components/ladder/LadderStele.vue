<script setup lang="ts">
/**
 * Stèle du Panthéon : une dalle à arc brisé où l'on grave le nom des meilleurs exilés.
 * La première est la plus haute, coiffée d'une couronne ; l'arc est découpé
 * dans la pierre (clip-path), le filet gravé et l'usure suivent sa forme.
 */
import type { LadderPlayer } from "~/composables/useLadder";

const props = defineProps<{
  player: LadderPlayer;
  place: 1 | 2 | 3;
  tierTotals: Record<string, number>;
  current?: boolean;
}>();

const { t } = useI18n();

const NUMERALS: Record<number, string> = { 1: "I", 2: "II", 3: "III" };
// The rank shown is the player's own: two ex aequo both read « I » (utils/ladderOrder.ts); the place only
// sets where the stele stands.
const rank = computed(() => Math.min(3, Math.max(1, props.player.rank || props.place)));
const W = 236;
const H = computed(() => (props.place === 1 ? 436 : props.place === 2 ? 414 : 400));
const ARCH = 74; // hauteur de l'arc brisé

const outline = computed(() => {
  const h = H.value;
  return `M0 ${h} V${ARCH} C0 ${ARCH * 0.45} ${W * 0.28} ${ARCH * 0.12} ${W / 2} 0 C${W * 0.72} ${ARCH * 0.12} ${W} ${ARCH * 0.45} ${W} ${ARCH} V${h} Z`;
});

const inner = computed(() => {
  const h = H.value;
  const i = 8;
  return `M${i} ${h - i} V${ARCH + 2} C${i} ${ARCH * 0.52 + 4} ${W * 0.3} ${ARCH * 0.2 + 5} ${W / 2} ${i + 3} C${W * 0.7} ${ARCH * 0.2 + 5} ${W - i} ${ARCH * 0.52 + 4} ${W - i} ${ARCH + 2} V${h - i} Z`;
});

const segments = computed(() => [
  { key: "t0", total: props.tierTotals.T0 || 0, owned: props.player.t0Count },
  { key: "t1", total: props.tierTotals.T1 || 0, owned: props.player.t1Count },
  { key: "t2", total: props.tierTotals.T2 || 0, owned: props.player.t2Count },
  { key: "t3", total: props.tierTotals.T3 || 0, owned: props.player.t3Count },
]);

const initial = computed(() => props.player.displayName?.charAt(0)?.toUpperCase() || "?");
const avatarFailed = ref(false);
</script>

<template>
  <article
    class="stele"
    :class="[`stele--${place}`, { 'stele--current': current }]"
    :style="{ '--stele-w': `${W}px`, '--stele-h': `${H}px`, '--stele-clip': `path('${outline}')` }"
  >
    <div class="stele__stone">
      <RunicWear :seed="`stele-${place}`" :frame="false" :intensity="0.7" />
      <svg class="stele__frame" :viewBox="`0 0 ${W} ${H}`" aria-hidden="true">
        <path class="stele__frame-shadow" :d="inner" transform="translate(0 1.2)" />
        <path class="stele__frame-line" :d="inner" />
      </svg>

      <div class="stele__content">
        <div class="stele__rank">
          <svg v-if="rank === 1" class="stele__crown" viewBox="0 0 60 18" aria-hidden="true">
            <path d="M4 17 L8 5 L16 12 L22 2 L30 10 L38 2 L44 12 L52 5 L56 17 Z" />
          </svg>
          <span class="stele__numeral">{{ NUMERALS[rank] }}</span>
        </div>

        <div class="stele__avatar">
          <img
            v-if="player.avatarUrl && !avatarFailed"
            :src="player.avatarUrl"
            alt=""
            @error="avatarFailed = true"
          />
          <span v-else aria-hidden="true">{{ initial }}</span>
        </div>

        <h3 class="stele__name">
          {{ player.displayName }}
          <span v-if="current" class="stele__you">{{ t("ladder.you") }}</span>
        </h3>

        <RegistrySeal :segments="segments" :size="100" class="stele__seal" />

        <dl class="stele__stats">
          <div>
            <dt>{{ t("ladder.columns.unique") }}</dt>
            <dd>{{ player.uniqueCards }}</dd>
          </div>
          <div class="stele__stat--foil">
            <dt>{{ t("ladder.columns.foils") }}</dt>
            <dd>✦ {{ player.foilCount }}</dd>
          </div>
          <div>
            <dt>{{ t("ladder.columns.total") }}</dt>
            <dd>{{ player.totalCards }}</dd>
          </div>
        </dl>
      </div>
    </div>
  </article>
</template>

<style scoped>
.stele {
  --metal: 175, 110, 55;
  position: relative;
  width: var(--stele-w);
  height: var(--stele-h);
  filter: drop-shadow(0 18px 24px rgba(0, 0, 0, 0.75));
}

.stele--1 { --metal: 226, 178, 92; }
.stele--2 { --metal: 186, 186, 196; }
.stele--3 { --metal: 196, 126, 70; }

.stele__stone {
  position: relative;
  isolation: isolate;
  width: 100%;
  height: 100%;
  clip-path: var(--stele-clip);
  background:
    radial-gradient(ellipse 70% 40% at 50% 0%, rgba(var(--metal), 0.16), transparent 70%),
    var(--mat-panel-face);
}

.stele__stone::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--mat-panel-texture) 0 0 / 300px;
  mix-blend-mode: overlay;
  opacity: var(--mat-panel-texture-opacity);
}

.stele--1 .stele__stone {
  background:
    radial-gradient(ellipse 80% 45% at 50% 0%, rgba(255, 140, 60, 0.2), transparent 70%),
    var(--mat-panel-face);
}

.stele__frame {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.stele__frame-line,
.stele__frame-shadow {
  fill: none;
  stroke-width: 1.1;
}

.stele__frame-line {
  stroke: rgba(var(--metal), 0.7);
}

.stele__frame-shadow {
  stroke: rgba(0, 0, 0, 0.9);
}

.stele__content {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
  padding: 18px 18px 20px;
  text-align: center;
}

.stele__rank,
.stele__avatar,
.stele__name,
.stele__seal,
.stele__stats {
  flex-shrink: 0;
}

.stele__rank {
  position: relative;
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  margin-top: 6px;
}

.stele__crown {
  position: absolute;
  top: -12px;
  width: 44px;
  fill: rgba(var(--metal), 0.85);
  stroke: #050404;
  stroke-width: 0.8;
  filter: drop-shadow(0 0 6px rgba(255, 160, 70, 0.5));
}

.stele__numeral {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, rgba(var(--metal), 0.22), #0b0a09 72%);
  box-shadow:
    inset 0 0 0 1px #000,
    inset 0 0 0 2px rgba(var(--metal), 0.75),
    0 4px 10px rgba(0, 0, 0, 0.7);
  font-family: "Cinzel", serif;
  font-size: 1rem;
  font-weight: 700;
  color: rgb(var(--metal));
  text-shadow: 0 1px 0 #000, 0 0 10px rgba(var(--metal), 0.45);
}

.stele__avatar {
  display: grid;
  place-items: center;
  width: 58px;
  height: 58px;
  margin-top: 0.9rem;
  overflow: hidden;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, #2a2018, #0e0c0a);
  box-shadow: 0 0 0 2px rgba(var(--metal), 0.7), 0 0 0 4px rgba(0, 0, 0, 0.7);
  font-family: "Cinzel", serif;
  font-size: 1.4rem;
  font-weight: 700;
  color: var(--text-strong);
}

.stele__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.stele__name {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
  max-width: 100%;
  margin: 0.65rem 0 0.35rem;
  overflow: hidden;
  font-family: "Cinzel", serif;
  font-size: 1rem;
  font-weight: 700;
  color: var(--text-strong);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stele__you {
  padding: 0 0.45rem;
  border: 1px solid rgba(201, 122, 58, 0.6);
  border-radius: 2px;
  font-size: 0.5625rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--bronze-glow);
}

.stele__seal {
  margin: 0.2rem auto 0;
}

.stele__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.25rem;
  width: 100%;
  margin: auto 0 0;
  padding-top: 0.75rem;
  border-top: 1px solid rgba(var(--metal), 0.22);
}

.stele__stats div {
  display: flex;
  flex-direction: column-reverse;
  gap: 0.1rem;
}

.stele__stats dt {
  font-family: "Cinzel", serif;
  font-size: 0.5625rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-mute);
}

.stele__stats dd {
  margin: 0;
  font-family: "Cinzel", serif;
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--text-strong);
  font-variant-numeric: tabular-nums;
}

.stele__stat--foil dd {
  color: #e9c66a;
}

.stele--current .stele__frame-line {
  stroke: var(--bronze-glow);
}
</style>
