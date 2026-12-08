<script setup lang="ts">
// Prototype of the phone navigation (pages/atelier-navigation.vue), in the language of the top bar:
// the values and the emblem at the top, four tabs under the thumb, and « Jouer » letting up a sheet
// with the three windows of the triptych, smaller, side by side.
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import AltarArt from '~/components/atelier/nav/art/AltarArt.vue'
import TempleArt from '~/components/atelier/nav/art/TempleArt.vue'
import LabyrinthArt from '~/components/atelier/nav/art/LabyrinthArt.vue'

const props = withDefaults(defineProps<{ sheet?: boolean }>(), { sheet: true })
const places = [
  { id: 'altar', name: 'L’Autel', state: '12 orbes' },
  { id: 'temple', name: 'Le Temple', state: 'En direct', live: true },
  { id: 'labyrinth', name: 'Labyrinthe', state: 'Karui' },
] as const
</script>

<template>
  <div class="phone">
    <header class="phone__top">
      <img src="/images/logo.png" alt="" class="phone__logo">
      <span class="phone__values"><span><img src="/images/vaal-risitas.png" alt=""><b>12</b></span><span><b>137</b><small>/438</small></span></span>
      <span class="phone__me"><AscendancyEmblem id="karui_guardian" :size="26" /></span>
    </header>
    <div class="phone__cornice" aria-hidden="true">
      <RunicCornice variant="eave" seed="app-header" class="phone__eave" />
      <LabyrinthKeystone class="phone__keystone" />
    </div>
    <div class="phone__page">
      <p class="phone__kicker">Saison Path of Exile 2</p>
      <h1 class="phone__title">Mon Coffre</h1>
      <p class="phone__lede">137 / 438 cartes</p>
      <div class="phone__cards"><span v-for="n in 6" :key="n" :class="{ 'is-missing': n % 3 === 0 }" /></div>
    </div>

    <div v-if="props.sheet" class="sheet">
      <span class="sheet__grip" />
      <p class="sheet__title">Jouer</p>
      <div class="sheet__windows">
        <a v-for="place in places" :key="place.id" class="mini" :class="{ 'is-live': 'live' in place }">
          <span class="mini__arch">
            <AltarArt v-if="place.id === 'altar'" />
            <TempleArt v-else-if="place.id === 'temple'" :live="'live' in place" />
            <LabyrinthArt v-else worn="karui_guardian" />
            <span class="mini__shade" />
            <svg class="mini__frame" viewBox="0 0 104 140" preserveAspectRatio="none" aria-hidden="true"><path d="M1.5 140V52C1.5 24 24 1.5 52 1.5S102.5 24 102.5 52v88" /></svg>
          </span>
          <b>{{ place.name }}</b>
          <em><i v-if="'live' in place" />{{ place.state }}</em>
        </a>
      </div>
    </div>

    <nav class="tabs">
      <a class="tabs__item"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 5 6h14l2 4.5V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /><path d="M3 10.5h18M10 10.5v3h4v-3" /></svg>Coffre</a>
      <a class="tabs__item is-active"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c2.5 3 4 5.2 4 7.5a4 4 0 0 1-8 0C8 8.2 9.5 6 12 3z" /><path d="M5 17h14M7 17v4M17 17v4M4 21h16" /></svg>Jouer<i /></a>
      <a class="tabs__item"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7l-1-3h-5z" /></svg>Classement</a>
      <a class="tabs__item"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4z" /><path d="M9 9h6M9 13h6" /></svg>Guide</a>
    </nav>
  </div>
</template>

<style scoped>
.phone { position: relative; width: 390px; height: 844px; overflow: hidden; background: #0a0a0c; font-family: "Crimson Text", Georgia, serif; }
.phone__top { position: relative; z-index: 2; display: flex; align-items: center; gap: 10px; height: 54px; padding: 0 14px; background: linear-gradient(180deg, #1b1916, #0e0d0b); }
.phone__logo { width: 32px; }
.phone__values { display: flex; height: 32px; margin-left: auto; border: 1px solid rgba(201, 122, 58, .3); border-radius: 16px; background: rgba(10, 8, 7, .55); }
.phone__values > span { display: flex; align-items: center; gap: 4px; padding: 0 10px 0 7px; color: #f0cf9a; font: 700 .85rem "Cinzel", serif; }
.phone__values > span + span { border-left: 1px solid rgba(201, 122, 58, .22); }
.phone__values img { width: 20px; }
.phone__values small { color: #8f8270; font-size: .7rem; }
.phone__me { display: grid; place-items: center; width: 36px; height: 36px; border: 1px solid rgba(201, 122, 58, .35); border-radius: 50%; background: radial-gradient(circle, #241d17, #0c0a08); }
.phone__cornice { position: relative; z-index: 1; height: 30px; }
.phone__eave { position: absolute; top: 0; left: 50%; width: 2400px; transform: translateX(-50%); }
.phone__keystone { position: absolute; top: -3px; left: 50%; width: 100px; height: 57px; transform: translateX(-50%); }
.phone__page { padding: 18px 16px; filter: brightness(.4); }
.phone__kicker { margin: 0; color: #c97a3a; font: 700 .65rem "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.phone__title { margin: 4px 0; color: #f6e8d2; font: 700 1.7rem "Cinzel", serif; }
.phone__lede { margin: 0 0 16px; color: #a99a84; }
.phone__cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.phone__cards span { aspect-ratio: 63 / 88; border-radius: 6px; background: linear-gradient(160deg, #3a2a1c, #15100c); }
.phone__cards span.is-missing { border: 1px dashed rgba(120, 100, 80, .4); background: #0b0a09; }
.sheet { position: absolute; right: 0; bottom: 64px; left: 0; padding: 10px 14px 18px; border-top: 1px solid rgba(201, 122, 58, .5); border-radius: 16px 16px 0 0; background: linear-gradient(180deg, #1c1814, #0e0c0a); box-shadow: 0 -24px 60px rgba(0, 0, 0, .8); }
.sheet__grip { display: block; width: 44px; height: 4px; margin: 0 auto 10px; border-radius: 2px; background: #4a4036; }
.sheet__title { margin: 0 0 12px; color: #c97a3a; font: 700 .72rem "Cinzel", serif; letter-spacing: .24em; text-align: center; text-transform: uppercase; }
.sheet__windows { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.mini { display: grid; justify-items: center; gap: 5px; text-align: center; }
.mini__arch { position: relative; width: 104px; height: 140px; clip-path: path("M0 140V52C0 23 23 0 52 0s52 23 52 52v88Z"); background: #0b0908; }
.mini__arch > :first-child { position: absolute; inset: 0; }
.mini__shade { position: absolute; inset: 0; background: radial-gradient(ellipse 85% 70% at 50% 45%, transparent 45%, rgba(8, 6, 5, .7)); }
.mini__frame { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke: #c9a26b; stroke-width: 2.5; }
.mini.is-live .mini__frame { stroke: #e7895f; }
.mini b { color: #f1e2cc; font: 700 .8rem "Cinzel", serif; letter-spacing: .04em; }
.mini em { display: flex; align-items: center; gap: 5px; color: #c9a26b; font: normal 600 .58rem "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase; }
.mini.is-live em { color: #f08a72; }
.mini em i { width: 6px; height: 6px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }
.tabs { position: absolute; right: 0; bottom: 0; left: 0; display: grid; grid-template-columns: repeat(4, 1fr); height: 64px; border-top: 1px solid rgba(201, 122, 58, .35); background: #12100e; }
.tabs__item { position: relative; display: grid; justify-items: center; align-content: center; gap: 3px; color: #8f8270; font: 600 .62rem "Cinzel", serif; letter-spacing: .06em; text-transform: uppercase; }
.tabs__item svg { width: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.tabs__item.is-active { color: #f0b06a; }
.tabs__item.is-active::before { content: ""; position: absolute; top: -1px; width: 40px; height: 2px; background: linear-gradient(90deg, transparent, #ffd793, transparent); box-shadow: 0 0 10px #f0b06a; }
.tabs__item i { position: absolute; top: 10px; right: calc(50% - 16px); width: 6px; height: 6px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }
</style>
