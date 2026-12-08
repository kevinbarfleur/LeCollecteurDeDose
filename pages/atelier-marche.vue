<script setup lang="ts">
// Atelier (development only): the way into the Marché from the sheet of the Coffre, for
// design/marche-bouton.design. The Marché is a niche of the retable of « Jouer » (PlayRetable,
// one place), with its illustration (components/nav/art/MarketArt.vue) and its runic plate.
import PlayRetable from '~/components/nav/PlayRetable.vue'
import type { NavPlace } from '~/composables/useNavPlaces'

if (!import.meta.dev) throw createError({ statusCode: 404 })
const market: NavPlace[] = [{ id: 'market', to: '/trades', name: 'Le Marché', line: 'Tes doublons contre ceux des autres.', state: '2 offres pour toi', live: false }]
</script>

<template>
  <NuxtLayout>
    <div class="atelier-market">
      <RunicBox padding="md" class="vault-sheet atelier-market__sheet">
        <p class="vault-kicker">Par rareté</p>
        <ul class="atelier-market__tiers">
          <li v-for="tier in [['T0', 6, 42, '#e0a640'], ['T1', 4, 53, '#a070d0'], ['T2', 37, 121, '#5a90c8'], ['T3', 70, 222, '#9a9aa0']]" :key="tier[0]">
            <span><b :style="{ color: tier[3] }">◆</b> {{ tier[0] }}</span><span><b>{{ tier[1] }}</b> / {{ tier[2] }}</span>
            <i><i :style="{ width: `${Number(tier[1]) / Number(tier[2]) * 100}%`, background: String(tier[3]) }" /></i>
          </li>
        </ul>
        <div class="atelier-market__niche">
          <PlayRetable :places="market" label="Le Marché" />
        </div>
      </RunicBox>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.atelier-market { display: grid; place-items: start center; padding: 40px 0 80px; }
.atelier-market__sheet { width: 330px; }
.atelier-market__tiers { display: grid; gap: 14px; margin: 14px 0 22px; padding: 0; list-style: none; color: #cdbfa8; font: 700 .85rem "Cinzel", serif; }
.atelier-market__tiers li { display: grid; grid-template-columns: 1fr auto; gap: 6px; }
.atelier-market__tiers li > i { grid-column: 1 / -1; height: 4px; border-radius: 2px; background: rgba(0, 0, 0, .6); }
.atelier-market__tiers li > i > i { display: block; height: 100%; border-radius: 2px; }
.atelier-market__niche { display: flex; justify-content: center; }
.atelier-market__niche :deep(.retable) { position: relative; }
</style>
