<script setup lang="ts">
// Development workshop: the emblems of the ascendancies (utils/ascendancyEmblems.ts), old and new,
// large, small and in place, for the Hideout proposal (design/ascendances-emblemes.design).
// ?vue=comparaison|planche|tailles|contexte
import type { AscendancyId } from '~/types/ascendancy'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import AscendancySigil from '~/components/ascendancy/AscendancySigil.vue'
import { ascendancies } from '~/utils/ascendancies'
import { emblemNotes } from '~/utils/ascendancyEmblems'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Emblèmes des ascendances · atelier' })
definePageMeta({ layout: false })

const route = useRoute()
const view = computed(() => String(route.query.vue ?? 'planche'))
const ids = ascendancies.map(entry => entry.id) as AscendancyId[]
</script>

<template>
  <main class="sheet">
    <!-- Old and new, side by side -->
    <section v-if="view === 'comparaison'" class="compare">
      <h1 class="sheet__title">Avant · après</h1>
      <div class="compare__row">
        <p class="compare__label">Aujourd’hui</p>
        <div v-for="entry in ascendancies" :key="entry.id" class="compare__cell" :style="{ '--sigil-hue': entry.hue }">
          <div class="compare__old"><AscendancySigil :id="entry.id" /></div>
          <span>{{ entry.name }}</span>
        </div>
      </div>
      <div class="compare__row">
        <p class="compare__label compare__label--new">Proposition</p>
        <div v-for="entry in ascendancies" :key="entry.id" class="compare__cell">
          <AscendancyEmblem :id="entry.id" :size="150" />
          <span>{{ entry.name }}</span>
        </div>
      </div>
    </section>

    <!-- One plate per emblem -->
    <section v-else-if="view === 'planche'" class="plates">
      <article v-for="entry in ascendancies" :key="entry.id" class="plate" :style="{ '--hue': entry.hue }">
        <div class="plate__halo"><AscendancyEmblem :id="entry.id" :size="250" /></div>
        <p class="plate__eyebrow">{{ entry.epithet }}</p>
        <h2 class="plate__name">{{ entry.name }}</h2>
        <p class="plate__note">{{ emblemNotes[entry.id] }}</p>
      </article>
    </section>

    <!-- From the chat to the door -->
    <section v-else-if="view === 'tailles'" class="sizes">
      <h1 class="sheet__title">Du plus petit au plus grand</h1>
      <div v-for="id in [...ids, null]" :key="id ?? 'sealed'" class="sizes__row">
        <AscendancyEmblem v-for="size in [20, 28, 40, 64, 110]" :key="size" :id="id" :size="size" />
        <span class="sizes__name">{{ id ? ascendancies.find(entry => entry.id === id)!.name : 'Épreuve scellée' }}</span>
      </div>
    </section>

    <!-- In place: plaques under the doors, the crest of the ascendancy worn, a line of the ladder -->
    <section v-else class="context">
      <h1 class="sheet__title">En place</h1>
      <div class="context__plaques">
        <div v-for="(entry, k) in ascendancies" :key="entry.id" class="context__plaque" :class="{ 'is-active': k === 1 }" :style="{ '--hue': entry.hue }">
          <AscendancyEmblem :id="entry.id" :size="54" :dim="k === 3" />
          <div>
            <strong>{{ entry.name }}</strong>
            <span>{{ k === 3 ? 'Épreuve en cours · 2/5' : k === 1 ? 'Ton ascendance' : entry.epithet }}</span>
          </div>
        </div>
      </div>
      <div class="context__crest" :style="{ '--hue': ascendancies[1]!.hue }">
        <AscendancyEmblem id="perandus_gambler" :size="92" />
        <div>
          <p>Ton ascendance</p>
          <h2>Perandus Gambler</h2>
          <em>La machine</em>
        </div>
      </div>
      <div class="context__ladder">
        <div v-for="(row, k) in [['Kyrogue', 'vaal_priest', 412], ['Mélinda', 'kalguuran_explorer', 377], ['Bertrand', 'karui_guardian', 351], ['Zoé', 'perandus_gambler', 298]]" :key="k" class="context__line">
          <b>{{ k + 1 }}</b>
          <AscendancyEmblem :id="row[1] as AscendancyId" :size="26" />
          <span>{{ row[0] }}</span>
          <small>{{ row[2] }} cartes</small>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.sheet { min-height: 100vh; padding: 56px 64px; background: radial-gradient(ellipse at 50% 20%, #1d1611 0%, #0b0908 70%); color: #d9c9b2; font-family: "Crimson Text", Georgia, serif; box-sizing: border-box; }
.sheet__title { margin: 0 0 40px; color: #daa158; font: 700 1.1rem/1 "Cinzel", serif; letter-spacing: .22em; text-transform: uppercase; }

.compare__row { display: grid; grid-template-columns: 160px repeat(4, 1fr); align-items: center; gap: 24px; padding: 28px 0; border-bottom: 1px solid #2a221b; }
.compare__label { margin: 0; color: #8f7a62; font: 600 .8rem/1.3 "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.compare__label--new { color: #daa158; }
.compare__cell { display: grid; justify-items: center; gap: 14px; }
.compare__cell span { color: #f1e2cc; font: 600 .95rem/1 "Cinzel", serif; letter-spacing: .06em; }
.compare__old { width: 150px; height: 150px; }

.plates { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 22px; }
.plate { display: grid; justify-items: center; align-content: start; gap: 10px; padding: 28px 22px 26px; border: 1px solid #3a2e24; border-radius: 6px; background: linear-gradient(180deg, #17120e, #0d0a08); text-align: center; }
.plate__halo { display: grid; place-items: center; width: 100%; aspect-ratio: 1; margin-bottom: 8px; background: radial-gradient(circle, color-mix(in srgb, var(--hue) 22%, transparent) 0%, transparent 62%); }
.plate__eyebrow { margin: 0; color: color-mix(in srgb, var(--hue) 70%, #f1e2cc); font: 600 .78rem/1 "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.plate__name { margin: 0; color: #f1e2cc; font: 700 1.5rem/1.1 "Cinzel", serif; letter-spacing: .05em; }
.plate__note { margin: 6px 0 0; color: #bfae96; font-size: 1.08rem; line-height: 1.45; font-style: italic; }

.sizes__row { display: flex; align-items: center; gap: 36px; padding: 18px 0; border-bottom: 1px solid #2a221b; }
.sizes__name { margin-left: 20px; color: #f1e2cc; font: 600 1rem/1 "Cinzel", serif; letter-spacing: .06em; }

.context { display: grid; gap: 48px; }
.context__plaques { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; }
.context__plaque { display: flex; align-items: center; gap: 14px; padding: 14px 18px; border: 1px solid #3a2e24; border-radius: 4px; background: linear-gradient(180deg, #1a140f, #0e0b09); }
.context__plaque.is-active { border-color: color-mix(in srgb, var(--hue) 60%, #3a2e24); box-shadow: 0 0 24px color-mix(in srgb, var(--hue) 25%, transparent); }
.context__plaque strong { display: block; color: #f1e2cc; font: 700 1rem/1.2 "Cinzel", serif; letter-spacing: .04em; }
.context__plaque span { color: color-mix(in srgb, var(--hue) 60%, #bfae96); font-size: .95rem; font-style: italic; }
.context__crest { display: flex; align-items: center; gap: 22px; }
.context__crest p { margin: 0; color: color-mix(in srgb, var(--hue) 70%, #f1e2cc); font: 600 .78rem/1 "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.context__crest h2 { margin: 6px 0 2px; color: #f1e2cc; font: 700 2.2rem/1.1 "Cinzel", serif; letter-spacing: .06em; text-shadow: 0 0 22px color-mix(in srgb, var(--hue) 55%, transparent); }
.context__crest em { color: #bfae96; font-size: 1.1rem; }
.context__ladder { display: grid; max-width: 520px; }
.context__line { display: grid; grid-template-columns: 28px 26px 1fr auto; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid #2a221b; }
.context__line b { color: #daa158; font: 700 .95rem/1 "Cinzel", serif; }
.context__line span { color: #f1e2cc; font-size: 1.05rem; }
.context__line small { color: #a8977f; font-size: .95rem; }
</style>
