<script setup lang="ts">
// Atelier (development only): the day's harvest of the top bar (components/nav/DailyHarvest.vue),
// for design/recolte-et-avatars.design: the round seal chosen on December 16, 2026, in each state of
// a day, closed and opened.
import DailyHarvest from '~/components/nav/DailyHarvest.vue'
import type { DailyHarvest as Harvest } from '~/types/nav'

if (!import.meta.dev) throw createError({ statusCode: 404 })
const route = useRoute()

const reset = new Date(Date.now() + (3 * 60 + 12) * 60_000).toISOString()
const states: Array<{ id: string, caption: string, daily: Harvest }> = [
  { id: 'tout', caption: 'Tout est à prendre', daily: { boosters: 10, orbs: 25, boostersOpen: true, vaalsOpen: true, resetAt: reset } },
  { id: 'moitie', caption: 'Boosters pris, orbes à prendre', daily: { boosters: 0, orbs: 25, boostersOpen: true, vaalsOpen: true, resetAt: reset } },
  { id: 'fait', caption: 'Tout est pris', daily: { boosters: 0, orbs: 0, boostersOpen: true, vaalsOpen: true, resetAt: reset } },
  { id: 'ferme', caption: 'Commandes du chat fermées', daily: { boosters: 10, orbs: 25, boostersOpen: false, vaalsOpen: false, resetAt: reset } },
]
const only = computed(() => typeof route.query.state === 'string' ? states.filter(state => state.id === route.query.state) : states)
</script>

<template>
  <NuxtLayout>
    <div class="atelier-harvest">
      <section v-for="state in only" :key="state.id" class="atelier-harvest__row">
        <h2>{{ state.caption }}</h2>
        <div class="atelier-harvest__band"><DailyHarvest :daily="state.daily" /></div>
        <div class="atelier-harvest__band atelier-harvest__band--open"><DailyHarvest :daily="state.daily" open /></div>
      </section>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.atelier-harvest { display: grid; gap: 28px; max-width: 1300px; margin: 40px auto; padding: 0 24px; } /* wording-ignore */
.atelier-harvest__row { display: grid; grid-template-columns: 220px 1fr 1fr; gap: 24px; align-items: start; }
.atelier-harvest__row h2 { margin: 10px 0 0; color: #f0cf9a; font: 700 1rem "Cinzel", serif; }
.atelier-harvest__band { display: flex; align-items: flex-start; justify-content: flex-end; height: 232px; padding: 14px 16px; border: 1px solid rgba(120, 90, 60, .25); border-radius: 4px; background: linear-gradient(180deg, #17120f 0 66px, #0c0a09 66px); }
.atelier-harvest__band:not(.atelier-harvest__band--open) { height: 66px; }
</style>
