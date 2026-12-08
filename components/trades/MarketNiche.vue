<script setup lang="ts">
// The way into the Marché from the sheet of the Coffre (validated in design/marche-niche.design):
// a niche of the retable of « Jouer » (PlayRetable, one place) with its illustration
// (components/nav/art/MarketArt.vue). Scaled to the width of the sheet; its state line says how
// many offers of the market the player can take.
import PlayRetable from '~/components/nav/PlayRetable.vue'
import type { NavPlace } from '~/composables/useNavPlaces'

const { t } = useI18n()
// The size of a retable of one place (PlayRetable: EDGE 24, niche 230, TOP 40 + 300 + 16 + 134).
const WIDTH = 278, HEIGHT = 490

const fitting = ref<number | null>(null)
onMounted(async () => {
  try {
    const market = await $fetch<{ offers: Array<{ matches: number[] }> }>('/api/sets/trades')
    fitting.value = market.offers.filter(offer => offer.matches.length).length
  } catch { /* the niche still leads to the Marché */ }
})
const places = computed<NavPlace[]>(() => [{
  id: 'market', to: '/trades', name: t('collection.vault.market.name'), line: t('collection.vault.market.line'),
  state: fitting.value === null ? null : fitting.value
    ? t('collection.vault.market.fitting', { count: fitting.value }, fitting.value)
    : t('collection.vault.market.none'),
  live: false,
}])

const box = ref<HTMLElement | null>(null)
const scale = ref(1)
let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(([entry]) => { scale.value = Math.min(1, (entry?.contentRect.width ?? WIDTH) / WIDTH) })
  if (box.value) observer.observe(box.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="box" class="market-niche" :style="{ height: `${HEIGHT * scale}px` }">
    <div class="market-niche__scale" :style="{ transform: `scale(${scale})` }">
      <PlayRetable :places="places" :label="t('collection.vault.market.name')" />
    </div>
  </div>
</template>

<style scoped>
.market-niche { position: relative; width: 100%; margin-top: 1.25rem; }
.market-niche__scale { position: absolute; top: 0; left: 50%; width: 278px; margin-left: -139px; transform-origin: top center; }
</style>
