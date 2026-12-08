<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import type { Card } from '~/types/card'
import { templeOutcomeName } from '~/utils/templeOutcomes'

// One card on the Altar of the Temple: who placed it, and what became of it.
defineProps<{
  card?: Card
  login: string
  foil: boolean
  outcome?: string | null
  result?: Card
  mine?: boolean
  locked?: boolean
}>()
const { t } = useI18n()
</script>

<template>
  <figure class="temple-tile" :class="{ 'temple-tile--mine': mine, 'temple-tile--locked': locked, [`temple-tile--${outcome}`]: outcome }">
    <div class="temple-tile__card">
      <GameCard v-if="card" :card="{ ...card, foil }" owned />
      <div v-else class="temple-tile__missing">{{ t('temple.tile.unknownCard') }}</div>
    </div>
    <figcaption>
      <strong>@{{ login }}</strong>
      <span v-if="outcome" class="temple-tile__outcome">{{ templeOutcomeName(t, outcome) ?? outcome }}</span>
      <span v-else class="temple-tile__finish">{{ foil ? t('temple.finish.foil') : t('temple.finish.standard') }}</span>
      <span v-if="result" class="temple-tile__result">→ {{ result.name }}</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.temple-tile { display: grid; gap: 8px; width: 150px; margin: 0; text-align: center; }
.temple-tile__card { --card-width: 150px; --card-height: 210px; position: relative; border-radius: 9px; }
.temple-tile--mine .temple-tile__card { outline: 1px solid #daa158; outline-offset: 4px; }
.temple-tile--locked .temple-tile__card { opacity: .62; }
.temple-tile--destroyed .temple-tile__card { filter: grayscale(.85) brightness(.45); }
.temple-tile__missing {
  display: grid; place-items: center; aspect-ratio: 2.5 / 3.5; border: 1px solid #3c3126; border-radius: 8px; color: #7d705f;
}
figcaption { display: grid; gap: 2px; font-family: "Crimson Text", Georgia, serif; }
figcaption strong { color: #ede0c4; font-size: 1rem; overflow-wrap: anywhere; }
.temple-tile--mine figcaption strong { color: #daa158; }
.temple-tile__finish { color: #8f8576; font-style: italic; font-size: .9rem; }
.temple-tile__result { color: #c9baa1; font-style: italic; font-size: .9rem; }
.temple-tile__outcome {
  color: #c9baa1; font: 700 .72rem/1.3 "Cinzel", Georgia, serif; letter-spacing: .08em; text-transform: uppercase;
}
.temple-tile--foil .temple-tile__outcome { color: #f0cf9a; }
.temple-tile--synthesised .temple-tile__outcome { color: #9fd3e6; }
.temple-tile--destroyed .temple-tile__outcome { color: #e08a6c; }
.temple-tile--duplicate .temple-tile__outcome { color: #a9d1a0; }
.temple-tile--nothing .temple-tile__outcome { color: #a2937c; }
</style>
