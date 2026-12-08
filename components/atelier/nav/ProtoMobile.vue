<script setup lang="ts">
// Prototype of the phone navigation (pages/atelier-navigation.vue): four tabs under the thumb, the
// same as the top bar; « Jouer » opens a sheet with the three places and their live state.
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'

const props = withDefaults(defineProps<{ sheet?: boolean }>(), { sheet: true })
</script>

<template>
  <div class="phone">
    <header class="phone__top">
      <img src="/images/logo.png" alt="">
      <span class="phone__orbs"><img src="/images/vaal-risitas.png" alt=""><b>12</b></span>
      <AscendancyEmblem id="karui_guardian" :size="30" />
    </header>
    <div class="phone__page">
      <p class="phone__kicker">Saison Path of Exile 2</p>
      <h1 class="phone__title">Mon Coffre</h1>
      <p class="phone__lede">137 / 438 cartes</p>
      <div class="phone__cards"><span v-for="n in 6" :key="n" :class="{ 'is-missing': n % 3 === 0 }" /></div>
    </div>

    <div v-if="props.sheet" class="sheet">
      <span class="sheet__grip" />
      <p class="sheet__title">Jouer</p>
      <a class="sheet__row"><img src="/images/vaal-risitas.png" alt=""><span><b>L’Autel</b><small>Une carte, une Vaal Orb, la RNG décide.</small></span><em>12 orbes</em></a>
      <a class="sheet__row is-live"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 36V16a12 12 0 0 1 24 0v20M14 36V18a6 6 0 0 1 12 0v18M4 36h32" /></svg><span><b>Le Temple</b><small>Pose ta carte : elle subit la Vaal du streamer.</small></span><em><i />En direct</em></a>
      <a class="sheet__row"><AscendancyEmblem id="karui_guardian" :size="34" /><span><b>Le Labyrinthe</b><small>Ton ascendance et son pouvoir.</small></span><em>Karui</em></a>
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
.phone__top { display: flex; align-items: center; gap: 10px; height: 56px; padding: 0 14px; background: linear-gradient(180deg, #1b1916, #0e0d0b); border-bottom: 1px solid rgba(120, 90, 60, .3); }
.phone__top > img { width: 32px; }
.phone__orbs { display: flex; align-items: center; gap: 4px; margin-left: auto; padding: 3px 9px 3px 4px; border: 1px solid rgba(120, 90, 60, .35); border-radius: 999px; color: #f0cf9a; font: 700 .85rem "Cinzel", serif; }
.phone__orbs img { width: 20px; }
.phone__page { padding: 20px 16px; filter: brightness(.45); }
.phone__kicker { margin: 0; color: #c97a3a; font: 700 .65rem "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.phone__title { margin: 4px 0; color: #f6e8d2; font: 700 1.7rem "Cinzel", serif; }
.phone__lede { margin: 0 0 16px; color: #a99a84; }
.phone__cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.phone__cards span { aspect-ratio: 63 / 88; border-radius: 6px; background: linear-gradient(160deg, #3a2a1c, #15100c); }
.phone__cards span.is-missing { border: 1px dashed rgba(120, 100, 80, .4); background: #0b0a09; }
.sheet { position: absolute; right: 0; bottom: 64px; left: 0; padding: 10px 14px 16px; border-top: 1px solid rgba(201, 122, 58, .45); border-radius: 14px 14px 0 0; background: linear-gradient(180deg, #1c1814, #0f0d0b); box-shadow: 0 -20px 50px rgba(0, 0, 0, .7); }
.sheet__grip { display: block; width: 44px; height: 4px; margin: 0 auto 10px; border-radius: 2px; background: #4a4036; }
.sheet__title { margin: 0 0 8px 4px; color: #c97a3a; font: 700 .72rem "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.sheet__row { display: grid; grid-template-columns: 40px 1fr auto; align-items: center; gap: 12px; padding: 12px 8px; border-top: 1px solid rgba(120, 90, 60, .18); }
.sheet__row > img { width: 34px; }
.sheet__row > svg { width: 30px; fill: none; stroke: #c9a26b; stroke-width: 2; }
.sheet__row span { display: grid; }
.sheet__row b { color: #f1e2cc; font: 700 .95rem "Cinzel", serif; }
.sheet__row small { color: #a99a84; font-size: .95rem; line-height: 1.2; }
.sheet__row em { display: flex; align-items: center; gap: 5px; color: #c9a26b; font: normal 600 .62rem "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; }
.sheet__row.is-live em { color: #f08a72; }
.sheet__row em i { width: 6px; height: 6px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }
.tabs { position: absolute; right: 0; bottom: 0; left: 0; display: grid; grid-template-columns: repeat(4, 1fr); height: 64px; border-top: 1px solid rgba(120, 90, 60, .35); background: #12100e; }
.tabs__item { position: relative; display: grid; justify-items: center; align-content: center; gap: 3px; color: #8f8270; font: 600 .62rem "Cinzel", serif; letter-spacing: .06em; text-transform: uppercase; }
.tabs__item svg { width: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.tabs__item.is-active { color: #f0b06a; }
.tabs__item i { position: absolute; top: 10px; right: calc(50% - 16px); width: 6px; height: 6px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }
</style>
