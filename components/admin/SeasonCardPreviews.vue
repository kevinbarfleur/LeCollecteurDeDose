<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import type { Card } from '~/types/card'

const props = defineProps<{ card: Card; illustration?: string }>()
const variation = ref<string | boolean>('standard')
const variations = [
  { value: 'standard', label: 'Classique' },
  { value: 'foil', label: 'Foil', color: 't0' },
  { value: 'synthesised', label: 'Synthétisée', color: 'vaal' },
]

const preview = computed<Card>(() => ({
  ...props.card,
  id: props.card.id || 'community-draft',
  name: props.card.name.trim() || 'Nouvelle carte',
  itemClass: props.card.itemClass.trim(),
  variation: undefined,
  foil: variation.value === 'foil',
  synthesised: variation.value === 'synthesised',
  isLimited: false,
  gameData: {
    ...props.card.gameData,
    weight: props.card.weight ?? props.card.gameData.weight,
    img: props.illustration || props.card.gameData.img,
    foilImg: props.illustration || props.card.gameData.foilImg,
  },
}))
</script>

<template>
  <div class="card-previews">
    <div class="card-previews__heading">
      <h3>Aperçus</h3>
      <RunicRadio v-model="variation" :options="variations" size="sm" aria-label="Finition de l’aperçu" />
    </div>

    <div class="card-previews__grid">
      <figure class="card-previews__slot card-previews__slot--preview">
        <figcaption>Aperçu de la carte</figcaption>
        <div class="card-previews__card">
          <GameCard :card="preview" :owned="true" view-only />
        </div>
      </figure>

      <figure class="card-previews__slot card-previews__slot--detail">
        <figcaption>Vue détaillée</figcaption>
        <div class="card-previews__card">
          <GameCard :card="preview" :owned="true" embedded-detail />
        </div>
      </figure>
    </div>
  </div>
</template>

<style scoped>
.card-previews {
  padding: clamp(.85rem, 2vw, 1.15rem);
  border: 1px solid var(--admin-border);
  border-radius: 6px;
  background:
    radial-gradient(ellipse at 68% 28%, #4b321a38, transparent 70%),
    linear-gradient(155deg, #1d1712, #12100e);
}
.card-previews__heading {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: .55rem;
  margin-bottom: .95rem;
}
.card-previews__heading h3 {
  color: var(--admin-text);
  font: 700 .88rem/1.3 Cinzel, serif;
  margin: 0;
}
.card-previews__grid {
  display: grid;
  grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr);
  align-items: start;
  gap: .55rem;
}
.card-previews__slot {
  display: grid;
  min-width: 0;
  justify-items: center;
  margin: 0;
  padding: .65rem .38rem .9rem;
  border-top: 1px solid var(--admin-border);
}
.card-previews__slot figcaption {
  margin-bottom: .9rem;
  color: var(--admin-muted);
  font-size: .79rem;
  letter-spacing: .035em;
}
.card-previews__card {
  width: min(100%, 185px);
}
.card-previews__slot--detail .card-previews__card {
  width: min(100%, clamp(215px, 36dvh, 312px));
}
.card-previews__card :deep(.game-card-container) {
  width: 100%;
  height: auto;
  aspect-ratio: 5 / 7;
}
.card-previews__card :deep(.game-card--preview) {
  cursor: default;
}
@media (max-width: 495px) {
  .card-previews__grid { grid-template-columns: minmax(0, 1fr); gap: .8rem; }
  .card-previews__slot--preview .card-previews__card { width: min(100%, 150px); }
  .card-previews__slot--detail .card-previews__card { width: min(100%, 270px); }
}
</style>
