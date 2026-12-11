<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import type { Card } from '~/types/card'
import { seasonCards } from '~/utils/staticCardCatalog'

// Working page for the corrupted finish (assets/css/card-finishes.css): on a strong card, large,
// then on a few others, then beside the same card standard and foil. Every card opens in the
// detailed view on a click. The other finishes wait for their own rework.
// A working page: development only, linked from nowhere.
definePageMeta({ middleware: () => { if (!import.meta.dev) return abortNavigation(createError({ statusCode: 404 })) } })
const { t } = useI18n()
useHead({ title: t('cards.finishesShowcase.title') })

const byTier = (tier: Card['tier']) => seasonCards.filter(card => card.tier === tier && card.gameData?.img)
const heroes = [...byTier('T0'), ...byTier('T1')]
const pick = (offset: number, count: number) => Array.from({ length: count }, (_, i) => heroes[(offset * 7 + i * 3) % heroes.length]!)
const hero = pick(3, 1)[0]!
const others = [...pick(6, 3), ...byTier('T2').slice(0, 1), ...byTier('T3').slice(0, 1)]
const compared = heroes[2] ?? heroes[0]!
// ?nombre=60: a grid of that many corrupted cards, like a Coffre full of them, to measure the page;`n// &sans: the same cards without their finish, to compare
const crowd = computed(() => {
  const count = Math.min(200, Math.max(0, Number(useRoute().query.nombre) || 0))
  return Array.from({ length: count }, (_, i) => seasonCards[(i * 7) % seasonCards.length]!)
})
const plain = computed(() => useRoute().query.sans !== undefined)
</script>

<template>
  <NuxtLayout>
    <div class="finishes">
      <RunicHeader :title="t('cards.finishesShowcase.title')" :subtitle="t('cards.finishesShowcase.subtitle')" />

      <RunicBox padding="md" class="finishes__finish">
        <div class="finishes__lead">
          <div class="finishes__hero"><GameCard :card="hero" owned finish="corrupted" :show-flavour="false" /></div>
          <div class="finishes__words">
            <h2>{{ t('cards.finishes.corrupted.name') }}</h2>
            <p class="finishes__line">{{ t('cards.finishes.corrupted.line') }}</p>
            <p class="finishes__unlock"><strong>{{ t('cards.finishesShowcase.unlock') }}</strong> {{ t('cards.finishes.corrupted.unlock') }}</p>
            <ul class="finishes__row">
              <li v-for="card in others" :key="card.uid"><GameCard :card="card" owned finish="corrupted" :show-flavour="false" /></li>
            </ul>
          </div>
        </div>
      </RunicBox>

      <RunicBox padding="md">
        <h2 class="finishes__compare-title">{{ t('cards.finishesShowcase.compare') }}</h2>
        <ul class="finishes__compare">
          <li><GameCard :card="compared" owned :show-flavour="false" /><span>{{ t('cards.finishesShowcase.standard') }}</span></li>
          <li><GameCard :card="{ ...compared, foil: true }" owned :show-flavour="false" /><span>{{ t('cards.finishesShowcase.foil') }}</span></li>
          <li><GameCard :card="compared" owned finish="corrupted" :show-flavour="false" /><span>{{ t('cards.finishes.corrupted.name') }}</span></li>
        </ul>
      </RunicBox>
      <ul v-if="crowd.length" class="finishes__crowd">
        <li v-for="(card, i) in crowd" :key="i"><GameCard :card="card" owned :finish="plain ? undefined : 'corrupted'" :show-flavour="false" /></li>
      </ul>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.finishes { display: grid; gap: 24px; width: min(1320px, 100% - 32px); margin: 0 auto; padding-bottom: 64px; font-family: "Crimson Text", Georgia, serif; }
.finishes__lead { display: grid; grid-template-columns: minmax(220px, 300px) 1fr; gap: 28px; align-items: center; }
.finishes__hero, .finishes__row li, .finishes__compare li { --card-width: 100%; --card-height: 100%; --card-border-radius: 10px; }
.finishes__words h2 { margin: 0; font: 700 1.6rem/1.2 Cinzel, Georgia, serif; letter-spacing: .05em; color: #f0d9b5; }
.finishes__line { margin: 6px 0 0; color: #cdbb9c; font-size: 1.15rem; font-style: italic; }
.finishes__unlock { margin: 12px 0 0; color: #b9a68e; }
.finishes__unlock strong { color: #c8955a; font: 700 .72rem/1 Cinzel, Georgia, serif; letter-spacing: .14em; text-transform: uppercase; margin-right: 6px; }
ul { list-style: none; margin: 0; padding: 0; }
.finishes__row { display: grid; grid-template-columns: repeat(5, minmax(0, 170px)); gap: 16px; margin-top: 18px; }
.finishes__compare-title { margin: 0 0 16px; font: 700 .86rem/1.4 Cinzel, Georgia, serif; letter-spacing: .14em; text-transform: uppercase; color: #daa158; }
.finishes__compare { display: grid; grid-template-columns: repeat(3, minmax(0, 220px)); gap: 18px; }
.finishes__compare li { display: grid; gap: 8px; justify-items: center; }
.finishes__compare span { font: 700 .74rem/1.2 Cinzel, Georgia, serif; letter-spacing: .1em; text-transform: uppercase; color: #c8955a; }
.finishes__crowd { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 14px; }
.finishes__crowd li { --card-width: 100%; --card-height: 100%; --card-border-radius: 10px; }
@media (max-width: 760px) { .finishes__lead { grid-template-columns: 1fr; } .finishes__row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
