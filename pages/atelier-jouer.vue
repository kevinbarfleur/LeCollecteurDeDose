<script setup lang="ts">
// Atelier (development only): the fourth round of the « Jouer » menu, for design/navigation.design.
//   ?variant=a   reliquaries hung on chains     ?variant=b   a retable under the cornice
//   &hover=temple|altar|labyrinth   the window under the pointer     &live=1   the Temple open
// The real top bar is on the page, « Jouer » open; its own triptych is hidden and the proposal
// is laid in its place, between the veil and the cornice.
import AppNav from '~/components/nav/AppNav.vue'
import ProtoReliquary from '~/components/atelier/nav/ProtoReliquary.vue'
import ProtoRetable from '~/components/atelier/nav/ProtoRetable.vue'
import ProtoVault from '~/components/atelier/nav/ProtoVault.vue'
import ArtChain from '~/components/nav/art/ArtChain.vue'

if (!import.meta.dev) throw createError({ statusCode: 404 })
definePageMeta({ layout: false })
const route = useRoute()
const variant = computed(() => String(route.query.variant ?? 'a'))
const hover = computed(() => (route.query.hover as string | undefined) ?? null)
const live = computed(() => route.query.live === '1')
const places = computed(() => [
  { id: 'altar' as const, name: 'L’Autel', line: 'Une carte, une Vaal Orb, la RNG décide.', state: '500 orbes' },
  { id: 'temple' as const, name: 'Le Temple', line: 'Ta carte prend la Vaal du streamer.', state: live.value ? 'En direct' : 'Fermé', live: live.value },
  { id: 'labyrinth' as const, name: 'Le Labyrinthe', line: 'Ton ascendance et son pouvoir.', state: 'Perandus Gambler' },
])
// Variant A: centres from the middle of the page, chains on the piers of the cornice (44 px).
const centres = [-462, -154, 154]
const FRAME_TOP = 124 // page y of the top of each arch frame
const PIER = 97 // page y of the tip of a pier of the cornice

const playOpen = useState('nav-play-open', () => false)
onMounted(() => { playOpen.value = true })
</script>

<template>
  <div class="atelier-jouer">
    <AppNav />
    <ProtoVault :missing="true" :hint="false" class="atelier-jouer__page" />
    <div class="atelier-jouer__veil" />

    <div class="atelier-jouer__stage">
      <template v-if="variant === 'a'">
        <div v-for="(place, i) in places" :key="place.id" class="atelier-jouer__item" :style="{ left: `calc(50% + ${centres[i]}px)`, top: `${FRAME_TOP}px` }">
          <ArtChain v-for="side in [-1, 1]" :key="side" class="atelier-jouer__chain" :length="FRAME_TOP - PIER + 2" :style="{ left: `calc(50% + ${side * 44 - 5}px)`, top: `${PIER - FRAME_TOP}px` }" />
          <ProtoReliquary :place="place" :hover="hover === place.id" :chain="44" />
        </div>
      </template>
      <div v-else class="atelier-jouer__item" :style="{ left: 'calc(50% - 154px)', top: '92px' }">
        <ProtoRetable :places="places" :hover="hover" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.atelier-jouer { position: relative; min-height: 100vh; background: #0a0a0c; --app-header-height: 64px; --app-cornice-height: 36px; --vault-sticky-top: 100px; }
.atelier-jouer :deep(.nav__veil), .atelier-jouer :deep(.triptych) { display: none; }
.atelier-jouer__page { padding-top: 40px; }
/* the proposal sits between the veil and the cornice: under the top bar, over the page */
.atelier-jouer__veil { position: fixed; top: 64px; right: 0; bottom: 0; left: 0; z-index: 48; background: linear-gradient(180deg, rgba(5, 4, 3, .9), rgba(5, 4, 3, .82) 45%, rgba(5, 4, 3, .7)); }
.atelier-jouer__stage { position: absolute; inset: 0; z-index: 49; pointer-events: none; }
.atelier-jouer__item { position: absolute; transform: translateX(-50%); }
.atelier-jouer__chain { position: absolute; }
</style>
