<script setup lang="ts">
// Prototype of the top bar, second proposal (pages/atelier-navigation.vue). No carved groove any
// more: the entries are gold lettering on the band, two on each side of the Labyrinth's seal, each
// one over a whole number of arches of the cornice (one every 44 px, the seal on the middle one).
// The entry in use lights its arches and lets a gold drop bead under them. « Jouer » lets down a
// triptych of gothic windows hung from the cornice by chains, each showing its place in 3D.
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import AltarArt from '~/components/atelier/nav/art/AltarArt.vue'
import TempleArt from '~/components/atelier/nav/art/TempleArt.vue'
import LabyrinthArt from '~/components/atelier/nav/art/LabyrinthArt.vue'

const props = withDefaults(defineProps<{
  open?: 'play' | 'account' | null
  active?: 'vault' | 'play' | 'ladder' | 'guide'
  hover?: 'altar' | 'temple' | 'labyrinth' | null
}>(), { open: null, active: 'vault', hover: null })

// Each entry: its centre from the middle of the page and the arches it covers (44 px each).
const entries = [
  { id: 'vault', label: 'Mon Coffre', center: -352, arches: 5 },
  { id: 'play', label: 'Jouer', center: -154, arches: 4, menu: true },
  { id: 'ladder', label: 'Classement', center: 154, arches: 4 },
  { id: 'guide', label: 'Guide', center: 352, arches: 5 },
] as const
const lit = computed(() => entries.find(entry => props.open === 'play' ? entry.id === 'play' : entry.id === props.active)!)

const places = [
  { id: 'altar', name: 'L’Autel', line: 'Une carte, une Vaal Orb, la RNG décide.', state: '12 orbes' },
  { id: 'temple', name: 'Le Temple', line: 'Ta carte subit la Vaal du streamer.', state: 'En direct', live: true },
  { id: 'labyrinth', name: 'Le Labyrinthe', line: 'Ton ascendance et son pouvoir.', state: 'Karui Guardian' },
] as const
</script>

<template>
  <header class="bar">
    <div class="bar__band">
      <a class="bar__brand">
        <img src="/images/logo.png" alt="" class="bar__logo">
        <span class="bar__brand-text"><span class="bar__name">Le Collecteur</span><span class="bar__tag">de Dose</span></span>
      </a>

      <nav class="bar__nav" aria-label="Navigation">
        <a v-for="entry in entries" :key="entry.id" class="bar__entry"
          :class="{ 'is-lit': lit.id === entry.id }"
          :style="{ left: `calc(50% + ${entry.center}px)`, width: `${entry.arches * 44}px` }">
          <span class="bar__label">{{ entry.label }}</span>
          <svg v-if="'menu' in entry" class="bar__chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
          <i v-if="'menu' in entry" class="bar__live" title="Temple en direct" />
        </a>
      </nav>

      <div class="bar__account">
        <span class="bar__values">
          <span class="bar__value" title="12 orbes de Vaal"><img src="/images/vaal-risitas.png" alt=""><b>12</b></span>
          <span class="bar__value" title="137 cartes sur 438"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="2.5" width="10" height="14" rx="1.5" /><path d="M7 18h8.5a1.5 1.5 0 0 0 1.5-1.5V6" /></svg><b>137</b><small>/438</small></span>
        </span>
        <button type="button" class="bar__me" :class="{ 'is-open': props.open === 'account' }" title="Kevin_Doseur">
          <AscendancyEmblem id="karui_guardian" :size="30" />
        </button>
      </div>
    </div>

    <!-- « Jouer » open: the page darkens from the band down, behind the cornice -->
    <div v-if="props.open === 'play'" class="bar__veil" aria-hidden="true" />

    <!-- The cornice of the chapel, its arches and the seal: the entry in use lights its arches -->
    <div class="bar__cornice" aria-hidden="true">
      <RunicCornice variant="eave" seed="app-header" class="bar__eave" />
      <span class="bar__mark" :style="{ left: `calc(50% + ${lit.center}px)`, width: `${lit.arches * 44}px` }"><i class="bar__rail" /><i class="bar__glow" /></span>
      <LabyrinthKeystone class="bar__keystone" />
    </div>

    <!-- « Jouer »: three windows let down on chains from the arches -->
    <div v-if="props.open === 'play'" class="triptych">
      <a v-for="place in places" :key="place.id" class="window"
        :class="{ 'is-live': 'live' in place, 'is-hover': props.hover === place.id }">
        <span class="window__chains" aria-hidden="true"><i /><i /></span>
        <span class="window__arch">
          <AltarArt v-if="place.id === 'altar'" />
          <TempleArt v-else-if="place.id === 'temple'" :live="'live' in place" />
          <LabyrinthArt v-else worn="karui_guardian" />
          <span class="window__shade" />
          <svg class="window__frame" viewBox="0 0 230 300" preserveAspectRatio="none" aria-hidden="true">
            <path d="M2 300V113C2 52 52 2 115 2s113 50 113 111v187" />
            <path class="window__inner" d="M10 300V115C10 58 57 10 115 10s105 48 105 105v185" />
          </svg>
          <span class="window__gem" />
        </span>
        <span class="window__plate">
          <b>{{ place.name }}</b>
          <small>{{ place.line }}</small>
          <em><i v-if="'live' in place" />{{ place.state }}</em>
        </span>
      </a>
    </div>

    <!-- The account (kept from the first proposal) -->
    <div v-if="props.open === 'account'" class="account">
      <div class="account__head">
        <AscendancyEmblem id="karui_guardian" :size="44" />
        <span><b>Kevin_Doseur</b><small>Karui Guardian · bouclier levé</small></span>
      </div>
      <div class="account__stats">
        <span><b>12</b><small>orbes</small></span>
        <span><b>137 / 438</b><small>cartes</small></span>
        <span><b>II</b><small>No Balls</small></span>
      </div>
      <a class="account__link is-first">Mon Coffre</a>
      <a class="account__link">Mon ascendance</a>
      <a class="account__link">Mes échanges</a>
      <a class="account__link account__link--admin">Administration</a>
      <a class="account__link account__link--quiet">Se déconnecter</a>
    </div>
  </header>
</template>

<style scoped>
.bar { position: relative; z-index: 60; font-family: "Crimson Text", Georgia, serif; }
.bar__band { position: relative; height: 64px; background: linear-gradient(180deg, #1b1916 0%, #13110f 60%, #0e0d0b 100%); box-shadow: inset 0 1px 0 rgba(255, 236, 212, .06); }
.bar__band::after { content: ""; position: absolute; inset: 0; background: radial-gradient(ellipse 40% 140% at 50% 120%, rgba(201, 122, 58, .07), transparent 70%); pointer-events: none; }
.bar__brand { position: absolute; top: 13px; left: 24px; display: flex; align-items: center; gap: .65rem; }
.bar__logo { width: 38px; height: 38px; object-fit: contain; filter: drop-shadow(0 2px 4px rgba(0, 0, 0, .8)); }
.bar__brand-text { display: flex; flex-direction: column; line-height: 1.05; }
.bar__name { color: #f1e6d2; font: 700 1.0625rem "Cinzel", serif; letter-spacing: .04em; text-shadow: 0 1px 0 #000; }
.bar__tag { color: #c9a26b; font-size: .875rem; font-style: italic; }

/* The entries: gold leaf on the band, no box */
.bar__entry { position: absolute; top: 0; display: flex; align-items: center; justify-content: center; gap: 7px; height: 64px; transform: translateX(-50%); cursor: pointer; }
.bar__label { color: #b6a68c; font: 600 .84rem "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; text-shadow: 0 1px 0 #000; }
.bar__entry.is-lit .bar__label { background: linear-gradient(180deg, #ffe7b3 0%, #e0a95c 55%, #b9773a 100%); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; text-shadow: none; filter: drop-shadow(0 0 10px rgba(240, 176, 106, .45)) drop-shadow(0 1px 0 #000); }
.bar__chevron { width: 10px; height: 10px; fill: none; stroke: #b6a68c; stroke-width: 1.6; }
.bar__entry.is-lit .bar__chevron { stroke: #f0b06a; }
.bar__live { position: relative; top: -7px; left: -3px; width: 6px; height: 6px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 9px #e0563f; }

.bar__account { position: absolute; top: 12px; right: 24px; display: flex; align-items: center; gap: 10px; }
.bar__values { display: flex; height: 38px; border: 1px solid rgba(201, 122, 58, .3); border-radius: 19px; background: rgba(10, 8, 7, .55); }
.bar__values .bar__value + .bar__value { border-left: 1px solid rgba(201, 122, 58, .22); }
.bar__value { display: flex; align-items: center; gap: 6px; padding: 0 12px 0 8px; color: #f0cf9a; font: 700 .92rem "Cinzel", serif; }
.bar__value img { width: 24px; height: 24px; }
.bar__value svg { width: 18px; margin-left: 3px; fill: none; stroke: #c9a26b; stroke-width: 1.5; }
.bar__value small { color: #8f8270; font: 600 .75rem "Cinzel", serif; }
.bar__me { display: grid; place-items: center; width: 42px; height: 42px; padding: 0; border: 1px solid rgba(201, 122, 58, .35); border-radius: 50%; background: radial-gradient(circle, #241d17, #0c0a08); cursor: pointer; }
.bar__me.is-open { border-color: rgba(240, 176, 106, .7); box-shadow: 0 0 14px rgba(201, 122, 58, .3); }
.bar__login { font: 600 .82rem "Cinzel", serif; letter-spacing: .05em; }

/* The cornice, its lit arches and the drop */
.bar__cornice { position: relative; z-index: 2; height: 36px; pointer-events: none; }
.bar__band { z-index: 3; }
.bar__veil { position: absolute; top: 64px; left: 0; right: 0; z-index: 1; height: 100vh; background: linear-gradient(180deg, rgba(5, 4, 3, .9), rgba(5, 4, 3, .82) 45%, rgba(5, 4, 3, .7)); pointer-events: none; }
.bar__eave { position: absolute; top: 0; left: 50%; width: 2400px; transform: translateX(-50%); }
.bar__mark { position: absolute; top: 0; height: 36px; overflow: hidden; transform: translateX(-50%); }
/* the gold of the rail under the entry, and its light caught in the arches: never past the cornice */
.bar__rail { position: absolute; top: 1px; right: 8%; left: 8%; height: 3px; border-radius: 2px; background: linear-gradient(90deg, transparent, #ffd793 20%, #fff1c6 50%, #ffd793 80%, transparent); box-shadow: 0 0 8px #f0b06a; }
.bar__glow { position: absolute; inset: 0; background: radial-gradient(ellipse 55% 90% at 50% 0%, rgba(255, 200, 120, .55), rgba(224, 140, 60, .15) 60%, transparent 85%); mix-blend-mode: screen; }
.bar__keystone { position: absolute; top: -3px; left: 50%; width: 120px; height: 68px; transform: translateX(-50%); }

/* « Jouer »: the triptych hung under the cornice */
.triptych { position: absolute; z-index: 2; top: 116px; left: calc(50% - 154px); display: grid; grid-template-columns: repeat(3, 230px); gap: 26px; transform: translateX(-50%); }
.window { position: relative; display: grid; justify-items: center; gap: 10px; cursor: pointer; }
.window__chains { position: absolute; top: -24px; right: 0; left: 0; height: 26px; }
.window__chains i { position: absolute; top: 0; width: 2px; height: 100%; background: repeating-linear-gradient(180deg, #c9a26b 0 4px, transparent 4px 6px); opacity: .75; }
.window__chains i:first-child { left: 44px; }
.window__chains i:last-child { right: 44px; }
.window__arch { position: relative; width: 230px; height: 300px; clip-path: path("M0 300V113C0 51 51 0 115 0s115 51 115 113v187Z"); background: #0b0908; transition: transform .3s; }
.window__shade { position: absolute; inset: 0; background: radial-gradient(ellipse 95% 80% at 50% 45%, transparent 60%, rgba(8, 6, 5, .55)); pointer-events: none; }
.window__frame { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; }
.window__frame path { stroke: #c9a26b; stroke-width: 3; }
.window__frame .window__inner { stroke: rgba(240, 207, 154, .35); stroke-width: 1; }
.window__gem { position: absolute; top: 9px; left: 50%; width: 12px; height: 12px; transform: translateX(-50%) rotate(45deg); background: radial-gradient(circle at 35% 35%, #ffd793, #b9773a); box-shadow: 0 0 10px rgba(240, 176, 106, .8); }
.window__emblem { position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%); filter: drop-shadow(0 0 12px rgba(70, 200, 170, .6)); }
.window.is-live .window__gem { background: radial-gradient(circle at 35% 35%, #ffb09c, #c2321e); box-shadow: 0 0 14px #e0563f; }
.window.is-live .window__frame path:first-child { stroke: #e7895f; }
.window.is-hover .window__arch { transform: translateY(6px); }
.window.is-hover .window__frame path:first-child { stroke: #ffd793; stroke-width: 4; }
.window.is-hover .window__shade { background: radial-gradient(ellipse 95% 80% at 50% 45%, transparent 70%, rgba(8, 6, 5, .4)); }
.window__plate { display: grid; align-content: center; justify-items: center; gap: 2px; width: 214px; height: 96px; box-sizing: border-box; padding: 9px 10px 10px; border-top: 1px solid rgba(201, 122, 58, .5); border-bottom: 1px solid rgba(201, 122, 58, .2); background: linear-gradient(180deg, rgba(24, 20, 17, .92), rgba(12, 10, 9, .92)); text-align: center; }
.window__plate b { color: #f6e8d2; font: 700 1.05rem "Cinzel", serif; letter-spacing: .06em; }
.window__plate small { color: #b3a48d; font-size: .98rem; line-height: 1.2; }
.window__plate em { display: flex; align-items: center; gap: 6px; margin-top: 3px; color: #d2a06b; font: normal 600 .66rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.window.is-live .window__plate em { color: #f08a72; }
.window__plate em i { width: 7px; height: 7px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }

/* The account */
.account { position: absolute; top: 70px; right: 24px; width: 290px; padding: 10px; border: 1px solid rgba(120, 90, 60, .45); border-radius: 4px; background: linear-gradient(180deg, #1a1714, #0f0d0b); box-shadow: 0 18px 50px rgba(0, 0, 0, .7); }
.account__head { display: flex; align-items: center; gap: 12px; padding: 6px 6px 12px; border-bottom: 1px solid rgba(120, 90, 60, .2); }
.account__head span { display: grid; }
.account__head b { color: #f1e2cc; font: 700 1rem "Cinzel", serif; }
.account__head small { color: #a99a84; font-size: .95rem; }
.account__stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 12px 4px; border-bottom: 1px solid rgba(120, 90, 60, .2); text-align: center; }
.account__stats span { display: grid; }
.account__stats b { color: #f0cf9a; font: 700 .95rem "Cinzel", serif; }
.account__stats small { color: #8f8270; font-size: .85rem; }
.account__link { display: block; padding: 8px 10px; border-radius: 3px; color: #e0d3bd; font: 600 .8rem "Cinzel", serif; letter-spacing: .06em; cursor: pointer; }
.account__link.is-first { background: rgba(201, 122, 58, .08); }
.account__link--admin { color: #c97a3a; }
.account__link--quiet { margin-top: 4px; border-top: 1px solid rgba(120, 90, 60, .2); border-radius: 0; color: #8f8270; }
</style>
