<script setup lang="ts">
// Atelier (development only): the event rarity (offering, sacrifice) and the gift screen, for
// design/cadeau-event-grave.design. The cards to touch by default; ?vue=ecran&moment=offer|kept|vaaled: the screen;
// ?vue=partage: the picture of a shared link.
import ShareImage from '~/components/atelier/event/ShareImage.vue'
import GameCard from '~/components/card/GameCard.vue'
import GiftScreen, { type GiftStep } from '~/components/event/GiftScreen.vue'
import type { Card, CardFinish } from '~/types/card'
import { eventCard } from '~/utils/eventCards'
import { seasonCards } from '~/utils/staticCardCatalog'

definePageMeta({ layout: false, middleware: () => { if (!import.meta.dev) return abortNavigation(createError({ statusCode: 404 })) } })
const route = useRoute()
const given = eventCard('merry-vaalmas-2026', 'keep')!
const vaaled = eventCard('merry-vaalmas-2026', 'vaal')!
const pick = (name: string) => seasonCards.find(card => card.name === name)!
const others: Array<{ label: string, card: Card, finish?: CardFinish }> = [
  { label: 'T0', card: pick('Heatshiver') }, { label: 'T0 foil', card: { ...pick('Heatshiver'), foil: true } },
  { label: 'Offrande', card: given, finish: 'offering' }, { label: 'Sacrifice', card: vaaled, finish: 'sacrifice' }, /* wording-ignore */
  { label: 'Corrompue', card: pick('Heatshiver'), finish: 'corrupted' }, /* wording-ignore */
]
const step = computed(() => (route.query.moment ?? 'offer') as GiftStep)
const screen = computed(() => route.query.vue === 'ecran')
const round = ref(0)
const LINKS = [{ to: '/atelier-cadeau', label: 'Les cartes', on: () => !screen.value && !route.query.vue }, { to: '/atelier-cadeau?vue=ecran', label: "L'écran du cadeau", on: () => screen.value }] /* wording-ignore */
const NOTES = { how: 'Passe la souris dessus, puis clique pour ouvrir la fiche.', kept: 'Offrande : prise telle quelle', dared: 'Sacrifice : vaalée', beside: 'En taille Coffre, à côté des autres' } /* wording-ignore */
</script>

<template>
  <div class="lab">
    <CardEffectsFilters />
    <nav v-if="route.query.vue !== 'partage'" class="lab__nav" :class="{ 'lab__nav--aside': screen }"><NuxtLink v-for="link in LINKS" :key="link.to" :to="link.to" :class="{ 'is-on': link.on() }">{{ link.label }}</NuxtLink></nav>
    <ClientOnly>
      <GiftScreen v-if="screen" :key="`${round}-${step}`" :card="given" :vaaled-card="vaaled" :step="step" @close="round++" />
      <ShareImage v-else-if="route.query.vue === 'partage'" :name="given.name" :picture="given.gameData.img" />
      <template v-else>
        <p class="lab__how">{{ NOTES.how }}</p>
        <div class="lab__heroes">
          <figure><GameCard :card="given" owned finish="offering" :show-flavour="false" /><figcaption>{{ NOTES.kept }}</figcaption></figure>
          <figure><GameCard :card="vaaled" owned finish="sacrifice" :show-flavour="false" /><figcaption>{{ NOTES.dared }}</figcaption></figure>
        </div>
        <p class="lab__how">{{ NOTES.beside }}</p>
        <ul class="lab__row"><li v-for="other in others" :key="other.label"><GameCard :card="other.card" owned :finish="other.finish" :show-flavour="false" /><span>{{ other.label }}</span></li></ul>
      </template>
    </ClientOnly>
  </div>
</template>

<style scoped>
.lab { min-height: 100vh; padding: 26px 24px 60px; background: radial-gradient(ellipse at 50% 30%, #17130f, #080706 70%); --card-width: 100%; --card-height: 100%; --card-border-radius: 12px; }
.lab__nav { position: relative; z-index: 960; display: flex; gap: 28px; justify-content: center; }
.lab__nav--aside { position: fixed; bottom: 14px; left: 20px; }
.lab__nav a { padding: 8px 4px; color: #a9997c; font: 700 15px Cinzel, serif; border-bottom: 2px solid transparent; }
.lab__nav a.is-on { color: #f3dfb4; border-color: #b9843c; }
.lab__how { margin: 22px 0; color: #b9ad97; font: 19px "Crimson Text", serif; text-align: center; }
.lab__heroes { display: flex; flex-wrap: wrap; gap: 70px; justify-content: center; }
.lab__heroes figure { display: grid; width: min(420px, 86vw); margin: 0; }
.lab__heroes figure > :first-child { aspect-ratio: 5 / 7; }
.lab__heroes figcaption { margin-top: 18px; color: #cbb48f; font: 700 15px Cinzel, serif; text-align: center; }
.lab__heroes :deep(.game-card__name) { font-size: 27px; }
.lab__heroes :deep(.game-card__class) { font-size: 12.5px; }
.lab__row { display: flex; flex-wrap: wrap; gap: 26px; justify-content: center; margin: 0; padding: 0; list-style: none; }
.lab__row li { display: grid; gap: 12px; width: 200px; }
.lab__row li > :first-child { aspect-ratio: 5 / 7; }
.lab__row span { color: #cbb48f; font: 700 14px Cinzel, serif; text-align: center; }
</style>
