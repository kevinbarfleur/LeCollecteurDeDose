<script setup lang="ts">
import GameCard from '~/components/card/GameCard.vue'
import type { Card } from '~/types/card'

const props = defineProps<{ card: Card; illustration?: string }>()
const { t } = useI18n()
const variation = ref<string | boolean>('standard')
const variations = computed(() => [
  { value: 'standard', label: t('adminBalance.cardPreviews.finishes.standard') },
  { value: 'foil', label: t('adminBalance.cardPreviews.finishes.foil'), color: 't0' },
  { value: 'synthesised', label: t('adminBalance.cardPreviews.finishes.synthesised'), color: 'vaal' },
])

const preview = computed<Card>(() => ({
  ...props.card,
  id: props.card.id || 'community-draft',
  name: props.card.name.trim() || t('adminBalance.cardPreviews.newCard'),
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
  <RunicBox class="card-previews" padding="sm" :wear="false">
    <div class="card-previews__heading">
      <h3>{{ t('adminBalance.cardPreviews.title') }}</h3>
      <RunicRadio v-model="variation" :options="variations" size="sm" :aria-label="t('adminBalance.cardPreviews.finishLabel')" />
    </div>

    <div class="card-previews__grid">
      <figure class="card-previews__slot card-previews__slot--preview">
        <figcaption>{{ t('adminBalance.cardPreviews.preview') }}</figcaption>
        <div class="card-previews__card">
          <GameCard :card="preview" :owned="true" view-only />
        </div>
      </figure>

      <figure class="card-previews__slot card-previews__slot--detail">
        <figcaption>{{ t('adminBalance.cardPreviews.detail') }}</figcaption>
        <div class="card-previews__card">
          <GameCard :card="preview" :owned="true" embedded-detail />
        </div>
      </figure>
    </div>
  </RunicBox>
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
.card-previews :deep(.runic-box__corner) { --orn-size: 23px; opacity: .67; }
.card-previews__heading {
  display: grid;
  justify-items: start;
  gap: .66rem;
  margin-bottom: .95rem;
}
.card-previews__heading h3 {
  color: var(--admin-text);
  font: 700 clamp(1rem, 1.7vw, 1.38rem)/1.3 Cinzel, serif;
  margin: 0;
}
.card-previews__grid {
  display: grid;
  grid-template-columns: minmax(0, .83fr) minmax(0, 1.17fr);
  align-items: start;
  gap: .55rem;
}
.card-previews__slot {
  display: grid;
  min-width: 0;
  justify-items: center;
  margin: 0;
  padding: .65rem .38rem .9rem;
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
@media (max-width: 620px) {
  .card-previews { padding: .85rem .65rem; }
  .card-previews__heading { align-items: flex-start; }
  .card-previews__heading :deep(.runic-radio--sm) { --r-px: .48rem; --r-fs: .625rem; }
  .card-previews__grid { gap: .35rem; }
  .card-previews__slot { padding-inline: .04rem; }
  .card-previews__slot figcaption { margin-bottom: .65rem; font-size: .73rem; text-align: center; }
}
@media (max-width: 365px) {
  .card-previews__grid { grid-template-columns: minmax(0, 1fr); }
  .card-previews__slot--preview .card-previews__card { width: min(100%, 137px); }
  .card-previews__slot--detail .card-previews__card { width: min(100%, 239px); }
}
</style>
