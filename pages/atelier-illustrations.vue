<script setup lang="ts">
// Atelier (development only): the illustrations of « Jouer » (components/nav/art/), large and at
// their size in the triptych, to draw them.   ?live=1 shows the Temple open.
import AltarArt from '~/components/nav/art/AltarArt.vue'
import TempleArt from '~/components/nav/art/TempleArt.vue'
import LabyrinthArt from '~/components/nav/art/LabyrinthArt.vue'

if (!import.meta.dev) throw createError({ statusCode: 404 })
definePageMeta({ layout: false })
const route = useRoute()
const live = computed(() => route.query.live === '1')
const scale = computed(() => Number(route.query.scale ?? 2))
const only = computed(() => String(route.query.only ?? ''))
</script>

<template>
  <div class="atelier">
    <div v-for="art in ['altar', 'temple', 'labyrinth']" v-show="!only || only === art" :key="art" class="atelier__pair">
      <div class="atelier__frame" :style="{ width: `${230 * scale}px`, height: `${300 * scale}px` }">
        <AltarArt v-if="art === 'altar'" />
        <TempleArt v-else-if="art === 'temple'" :live="live" />
        <LabyrinthArt v-else worn="perandus_gambler" />
      </div>
      <div class="atelier__frame atelier__frame--small">
        <AltarArt v-if="art === 'altar'" />
        <TempleArt v-else-if="art === 'temple'" :live="live" />
        <LabyrinthArt v-else worn="perandus_gambler" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.atelier { display: flex; flex-wrap: wrap; gap: 30px; min-height: 100vh; padding: 30px; background: #0a0a0c; }
.atelier__pair { display: flex; align-items: flex-start; gap: 16px; }
.atelier__frame { position: relative; overflow: hidden; background: #000; }
.atelier__frame--small { width: 230px; height: 300px; }
</style>
