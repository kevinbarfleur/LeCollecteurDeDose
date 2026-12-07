<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import { TIER_CONFIG, type Card } from '~/types/card'
import { templeOutcomeLabels } from '~/utils/templeOutcomes'

// The assembly of the Temple: every participant and the card they placed, small enough for all of
// them to stay in sight beside the Altar. One's own card is marked; a new one arrives glowing;
// once the doors are closed every card is sealed; after the verdict each shows its fate.
export type AssemblyEntry = { login: string, card?: Card, foil: boolean, mine?: boolean, fresh?: boolean, outcome?: string | null, result?: Card }

const props = defineProps<{
  entries: AssemblyEntry[]
  status: 'open' | 'closed' | 'resolved' | 'cancelled'
  /** Index of the card shown large (hover), for the mockups. */
  inspect?: number
}>()

const hovered = ref<number | null>(null)
const shown = computed(() => hovered.value ?? props.inspect ?? null)
const lead = computed(() => {
  if (props.status === 'open') return 'Ce que subira la carte du streamer, chacune de ces cartes le subira.'
  if (props.status === 'closed') return 'Les portes sont fermées : chaque carte est scellée sur l’Autel.'
  if (props.status === 'resolved') return 'Le sort de chaque carte.'
  return 'Session annulée : chaque carte est revenue à son propriétaire.'
})
</script>

<template>
  <RunicBox padding="md" class="assembly" :class="`assembly--${status}`">
    <header class="assembly__head">
      <p class="assembly__kicker">L’Assemblée</p>
      <span class="assembly__count">{{ entries.length }} carte{{ entries.length > 1 ? 's' : '' }}</span>
    </header>
    <p class="assembly__lead">{{ lead }}</p>
    <ul v-if="entries.length" class="assembly__grid">
      <li v-for="(entry, index) in entries" :key="entry.login" class="assembly__tile"
        :class="{ 'assembly__tile--mine': entry.mine, 'assembly__tile--fresh': entry.fresh, 'assembly__tile--shown': shown === index, [`assembly__tile--${entry.outcome}`]: entry.outcome }"
        tabindex="0" @mouseenter="hovered = index" @mouseleave="hovered = null" @focus="hovered = index" @blur="hovered = null">
        <!-- Small, a card is only its art, framed in the colour of its tier; a foil shimmers. -->
        <div class="assembly__card" :class="{ 'assembly__card--foil': entry.foil }"
          :style="{ '--tier': entry.card ? TIER_CONFIG[entry.card.tier].glowColor : '#5a4a3a' }">
          <img v-if="entry.card?.gameData?.img" :src="(entry.foil && entry.card.gameData.foilImg) || entry.card.gameData.img" :alt="entry.card.name" loading="lazy">
          <span v-if="status === 'closed'" class="assembly__seal" aria-hidden="true">◆</span>
        </div>
        <span class="assembly__login">{{ entry.mine ? 'toi' : `@${entry.login}` }}</span>
        <span v-if="entry.outcome" class="assembly__outcome">{{ templeOutcomeLabels[entry.outcome] ?? entry.outcome }}</span>
        <!-- Inspection: the card large, its owner, its finish. -->
        <div v-if="shown === index && entry.card" class="assembly__inspect" role="tooltip">
          <div class="assembly__inspect-card"><GameCard :card="{ ...entry.card, foil: entry.foil }" owned /></div>
          <strong>{{ entry.mine ? 'Ta carte' : `@${entry.login}` }}</strong>
          <span>{{ entry.card.name }} · {{ entry.foil ? 'Foil' : 'Standard' }}</span>
        </div>
      </li>
    </ul>
    <p v-else class="assembly__empty">Personne n’a encore posé de carte. Le lien est dans le chat.</p>
    <p class="assembly__foot">Survole une carte pour l’inspecter. Les nouvelles poses apparaissent d’elles-mêmes.</p>
  </RunicBox>
</template>

<style scoped>
.assembly :deep(.runic-box__content) { display: grid; gap: 10px; }
.assembly__head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.assembly__kicker { margin: 0; color: #daa158; font: 700 .8rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; }
.assembly__count {
  padding: 2px 10px; color: #f0cf9a; background: #1d1712; border: 1px solid #6b4c2e; border-radius: 999px;
  font: 700 .7rem/1.5 "Cinzel", Georgia, serif; letter-spacing: .08em; text-transform: uppercase;
}
.assembly__lead, .assembly__foot, .assembly__empty { margin: 0; color: #a2937c; font: italic 1rem/1.35 "Crimson Text", Georgia, serif; }
.assembly__foot { font-size: .88rem; color: #7d705f; }
.assembly__grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 14px 10px;
  max-height: min(560px, calc(100vh - 330px)); margin: 0; padding: 6px 4px 4px; overflow: auto; list-style: none;
  scrollbar-width: thin; scrollbar-color: #5a4330 transparent;
}
.assembly { position: relative; }
.assembly__tile { display: grid; gap: 4px; justify-items: center; min-width: 0; outline: none; cursor: zoom-in; }
.assembly__card {
  position: relative; width: 64px; height: 90px; border: 1px solid var(--tier); border-radius: 5px; background: #0d0a09;
  box-shadow: inset 0 0 0 2px #0d0a09, 0 0 8px color-mix(in srgb, var(--tier) 35%, transparent);
  transition: transform .18s ease, filter .3s ease;
}
.assembly__card img { width: 100%; height: 100%; border-radius: 4px; object-fit: cover; object-position: 50% 30%; }
.assembly__card--foil::after {
  content: ""; position: absolute; inset: 0; border-radius: 4px; mix-blend-mode: color-dodge; opacity: .55; pointer-events: none;
  background: linear-gradient(125deg, transparent 20%, rgba(255, 120, 200, .5) 38%, rgba(120, 220, 255, .55) 50%, rgba(255, 240, 140, .5) 62%, transparent 80%);
  background-size: 250% 250%; animation: assembly-foil 4s linear infinite;
}
@keyframes assembly-foil { from { background-position: 100% 0; } to { background-position: -150% 0; } }
.assembly__tile:hover .assembly__card, .assembly__tile--shown .assembly__card { transform: translateY(-3px); }
.assembly__login {
  max-width: 100%; overflow: hidden; color: #c9baa1; font: .78rem/1.2 "Crimson Text", Georgia, serif; text-overflow: ellipsis; white-space: nowrap;
}
.assembly__tile--mine .assembly__card { outline: 2px solid #daa158; outline-offset: 3px; }
.assembly__tile--mine .assembly__login { color: #f0cf9a; font-weight: 700; }
.assembly__tile--fresh .assembly__card { animation: assembly-arrive 2.4s ease-out both; }
@keyframes assembly-arrive {
  0% { box-shadow: 0 0 0 0 rgba(255, 170, 90, 0); transform: translateY(-14px) scale(.8); opacity: 0; }
  20% { box-shadow: 0 0 22px 6px rgba(255, 150, 70, .65); transform: none; opacity: 1; }
  100% { box-shadow: 0 0 0 0 rgba(255, 150, 70, 0); }
}
/* Sealed: the cards sink into the stone, a small seal over each. */
.assembly--closed .assembly__card { filter: saturate(.55) brightness(.72); }
.assembly__seal {
  position: absolute; left: 50%; bottom: -7px; display: grid; place-items: center; width: 18px; height: 18px; transform: translateX(-50%);
  color: #ff9a5a; background: #241510; border: 1px solid #9a5a35; border-radius: 50%; font-size: .62rem; box-shadow: 0 0 8px rgba(255, 120, 60, .5);
}
.assembly__outcome { color: #c9baa1; font: 700 .58rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .06em; text-transform: uppercase; text-align: center; }
.assembly__tile--foil .assembly__outcome { color: #f0cf9a; }
.assembly__tile--synthesised .assembly__outcome { color: #9fd3e6; }
.assembly__tile--destroyed .assembly__outcome { color: #e08a6c; }
.assembly__tile--destroyed .assembly__card { filter: grayscale(.85) brightness(.45); }
.assembly__inspect {
  position: absolute; z-index: 30; top: 40px; right: calc(100% + 18px); display: grid; gap: 4px; justify-items: center; width: 190px; padding: 12px;
  background: linear-gradient(180deg, #1c1511, #120d0b); border: 1px solid #6b4c2e; border-radius: 6px; box-shadow: 0 18px 40px rgba(0, 0, 0, .7);
  pointer-events: none; text-align: center; font-family: "Crimson Text", Georgia, serif;
}
.assembly__inspect-card { --card-width: 166px; --card-height: 232px; width: 166px; }
.assembly__inspect strong { margin-top: 6px; color: #ede0c4; font-size: 1.05rem; }
.assembly__inspect span { color: #a2937c; font-style: italic; font-size: .9rem; }
</style>
