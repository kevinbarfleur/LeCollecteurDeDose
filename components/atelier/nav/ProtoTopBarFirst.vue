<script setup lang="ts">
// Prototype of the top bar (pages/atelier-navigation.vue): four entries instead of seven, the three
// places grouped under « Jouer », the account and its orbs on the right. Two treatments of « Jouer »:
// a compact dropdown (a) or a wide panel with the live state of each place (b).
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'

const props = withDefaults(defineProps<{
  variant?: 'a' | 'b'
  open?: 'play' | 'account' | null
  active?: 'vault' | 'play' | 'ladder' | 'guide'
}>(), { variant: 'a', open: null, active: 'vault' })

const entries = [
  { id: 'vault', label: 'Mon Coffre' },
  { id: 'play', label: 'Jouer', menu: true },
  { id: 'ladder', label: 'Classement' },
  { id: 'guide', label: 'Guide' },
] as const

const places = [
  { id: 'altar', name: 'L’Autel', line: 'Une carte, une Vaal Orb, la RNG décide.', state: '12 orbes', tone: 'calm' },
  { id: 'temple', name: 'Le Temple', line: 'Pose ta carte : elle subit la Vaal du streamer.', state: 'En direct', tone: 'live' },
  { id: 'labyrinth', name: 'Le Labyrinthe', line: 'Ton ascendance et son pouvoir.', state: 'Karui Guardian', tone: 'worn' },
] as const
</script>

<template>
  <header class="bar">
    <div class="bar__row">
      <a class="bar__brand">
        <img src="/images/logo.png" alt="" class="bar__logo">
        <span class="bar__brand-text"><span class="bar__name">Le Collecteur</span><span class="bar__tag">de Dose</span></span>
      </a>

      <nav class="bar__groove" aria-label="Navigation">
        <a v-for="entry in entries" :key="entry.id" class="bar__item"
          :class="{ 'is-active': props.active === entry.id, 'is-open': 'menu' in entry && props.open === 'play' }">
          <span class="bar__rune" aria-hidden="true">◆</span>{{ entry.label }}
          <svg v-if="'menu' in entry" class="bar__chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
          <span v-if="'menu' in entry" class="bar__live" title="Temple en direct" />
        </a>
      </nav>

      <div class="bar__account">
        <span class="bar__orbs" title="12 orbes de Vaal"><img src="/images/vaal-risitas.png" alt=""><b>12</b></span>
        <button type="button" class="bar__me" :class="{ 'is-open': props.open === 'account' }">
          <AscendancyEmblem id="karui_guardian" :size="26" />
          <span class="bar__login">Kevin_Doseur</span>
          <svg class="bar__chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
        </button>
      </div>
    </div>

    <div class="bar__cornice" aria-hidden="true">
      <RunicCornice variant="eave" seed="app-header" />
    </div>

    <!-- (a) Compact dropdown under « Jouer » -->
    <div v-if="props.open === 'play' && props.variant === 'a'" class="menu menu--play">
      <a v-for="place in places" :key="place.id" class="menu__row" :class="`is-${place.tone}`">
        <span class="menu__glyph" :class="`menu__glyph--${place.id}`">
          <img v-if="place.id === 'altar'" src="/images/vaal-risitas.png" alt="">
          <AscendancyEmblem v-else-if="place.id === 'labyrinth'" id="karui_guardian" :size="34" />
          <svg v-else viewBox="0 0 40 40" aria-hidden="true"><path d="M8 36V16a12 12 0 0 1 24 0v20M14 36V18a6 6 0 0 1 12 0v18M4 36h32" /></svg>
        </span>
        <span class="menu__text"><b>{{ place.name }}</b><small>{{ place.line }}</small></span>
        <span class="menu__state"><i v-if="place.tone === 'live'" />{{ place.state }}</span>
      </a>
      <p class="menu__foot">Le Registre a disparu : les cartes manquantes s’affichent dans ton Coffre.</p>
    </div>

    <!-- (b) Wide panel: the three places side by side, with their live state -->
    <div v-if="props.open === 'play' && props.variant === 'b'" class="panel">
      <a v-for="place in places" :key="place.id" class="panel__tile" :class="`is-${place.tone}`">
        <span class="panel__art" :class="`panel__art--${place.id}`">
          <img v-if="place.id === 'altar'" src="/images/vaal-risitas.png" alt="">
          <AscendancyEmblem v-else-if="place.id === 'labyrinth'" id="karui_guardian" :size="88" />
          <svg v-else viewBox="0 0 120 90" aria-hidden="true"><path d="M20 88V40a40 40 0 0 1 80 0v48M38 88V44a22 22 0 0 1 44 0v44M6 88h108M60 4v8" /></svg>
        </span>
        <span class="panel__state"><i v-if="place.tone === 'live'" />{{ place.state }}</span>
        <b class="panel__name">{{ place.name }}</b>
        <small class="panel__line">{{ place.line }}</small>
      </a>
      <div class="panel__side">
        <p class="panel__kicker">Dernières Vaals</p>
        <p class="panel__feed"><b>Yami</b> · Headhunter <em>part en fumée</em></p>
        <p class="panel__feed"><b>Kevin_Doseur</b> · Mageblood <em>devient foil</em></p>
        <p class="panel__feed"><b>Exile42</b> · Tabula Rasa <em>rien</em></p>
        <a class="panel__more">Tout le classement →</a>
      </div>
    </div>

    <!-- The account: the orbs, the ascendancy worn, the No Balls gauge, the admin -->
    <div v-if="props.open === 'account'" class="menu menu--account">
      <div class="account__head">
        <AscendancyEmblem id="karui_guardian" :size="44" />
        <span><b>Kevin_Doseur</b><small>Karui Guardian · bouclier levé</small></span>
      </div>
      <div class="account__stats">
        <span><b>12</b><small>orbes</small></span>
        <span><b>137 / 438</b><small>cartes</small></span>
        <span><b>II</b><small>No Balls</small></span>
      </div>
      <a class="account__link">Mon Coffre</a>
      <a class="account__link">Mon ascendance</a>
      <a class="account__link">Mes échanges</a>
      <a class="account__link account__link--admin">Administration</a>
      <a class="account__link account__link--quiet">Se déconnecter</a>
    </div>
  </header>
</template>

<style scoped>
.bar { position: relative; z-index: 5; background: linear-gradient(180deg, #1b1916 0%, #13110f 60%, #0e0d0b 100%); box-shadow: inset 0 1px 0 rgba(255, 236, 212, .06); font-family: "Crimson Text", Georgia, serif; }
.bar__row { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 16px; max-width: 1480px; height: 64px; margin: 0 auto; padding: 0 24px; }
.bar__brand { display: flex; align-items: center; gap: .65rem; }
.bar__logo { width: 38px; height: 38px; object-fit: contain; filter: drop-shadow(0 2px 4px rgba(0, 0, 0, .8)); }
.bar__brand-text { display: flex; flex-direction: column; line-height: 1.05; }
.bar__name { color: #f1e6d2; font: 700 1.0625rem "Cinzel", serif; letter-spacing: .04em; text-shadow: 0 1px 0 #000; }
.bar__tag { color: #c9a26b; font-size: .875rem; font-style: italic; }
.bar__groove { display: flex; gap: .25rem; padding: 4px; border: 1px solid rgba(35, 32, 28, .7); border-bottom-color: rgba(55, 50, 45, .3); border-radius: 4px; background: linear-gradient(180deg, rgba(8, 8, 10, .9), rgba(14, 14, 16, .85) 50%, rgba(10, 10, 12, .9)); box-shadow: inset 0 2px 6px rgba(0, 0, 0, .7), 0 1px 0 rgba(45, 40, 35, .25); }
.bar__item { position: relative; display: flex; align-items: center; gap: .5rem; padding: .55rem 1.05rem; border: 1px solid transparent; border-radius: 3px; color: rgba(168, 158, 144, .88); font: 600 .78rem "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase; white-space: nowrap; cursor: pointer; }
.bar__rune { font-size: .4rem; opacity: 0; }
.bar__item.is-active, .bar__item.is-open { color: #c97a3a; background: linear-gradient(180deg, rgba(45, 40, 35, .9), rgba(28, 24, 20, .9)); border-color: rgba(201, 122, 58, .25); box-shadow: 0 1px 3px rgba(0, 0, 0, .4), inset 0 1px 0 rgba(100, 85, 65, .2); }
.bar__item.is-active .bar__rune, .bar__item.is-open .bar__rune { opacity: .7; }
.bar__chevron { width: 11px; height: 11px; fill: none; stroke: currentColor; stroke-width: 1.6; opacity: .8; }
.bar__item.is-open .bar__chevron, .bar__me.is-open .bar__chevron { transform: rotate(180deg); }
.bar__live { position: absolute; top: 6px; right: 6px; width: 6px; height: 6px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }
.bar__account { display: flex; align-items: center; justify-content: flex-end; gap: 12px; }
.bar__orbs { display: flex; align-items: center; gap: 6px; padding: 4px 10px 4px 6px; border: 1px solid rgba(120, 90, 60, .35); border-radius: 999px; background: rgba(10, 8, 7, .6); color: #f0cf9a; font: 700 .9rem "Cinzel", serif; }
.bar__orbs img { width: 22px; height: 22px; }
.bar__me { display: flex; align-items: center; gap: 8px; padding: 4px 10px 4px 5px; border: 1px solid rgba(120, 90, 60, .3); border-radius: 4px; background: rgba(20, 17, 14, .8); color: #e6dccb; cursor: pointer; }
.bar__me.is-open { border-color: rgba(201, 122, 58, .55); }
.bar__login { font: 600 .82rem "Cinzel", serif; letter-spacing: .05em; }
.bar__cornice { height: 30px; overflow: hidden; pointer-events: none; }
.bar__cornice :deep(svg) { display: block; width: 100%; }

.menu { position: absolute; top: 70px; padding: 10px; border: 1px solid rgba(120, 90, 60, .45); border-radius: 4px; background: linear-gradient(180deg, #1a1714, #0f0d0b); box-shadow: 0 18px 50px rgba(0, 0, 0, .7), inset 0 1px 0 rgba(255, 236, 212, .05); }
.menu::before { content: ""; position: absolute; top: -6px; width: 10px; height: 10px; border: 1px solid rgba(120, 90, 60, .45); border-right: 0; border-bottom: 0; background: #1a1714; transform: rotate(45deg); }
.menu--play { left: calc(50% - 150px); width: 430px; }
.menu--play::before { left: 122px; }
.menu__row { display: grid; grid-template-columns: 46px 1fr auto; align-items: center; gap: 12px; padding: 10px; border-radius: 3px; cursor: pointer; }
.menu__row:first-child { background: rgba(201, 122, 58, .08); box-shadow: inset 2px 0 0 #c97a3a; }
.menu__glyph { display: grid; place-items: center; width: 46px; height: 46px; border: 1px solid rgba(120, 90, 60, .35); border-radius: 50%; background: radial-gradient(circle, #241d17, #0c0a08); }
.menu__glyph img { width: 30px; }
.menu__glyph svg { width: 28px; fill: none; stroke: #c9a26b; stroke-width: 2; }
.menu__text { display: grid; gap: 1px; }
.menu__text b { color: #f1e2cc; font: 700 .95rem "Cinzel", serif; letter-spacing: .04em; }
.menu__text small { color: #a99a84; font-size: .95rem; line-height: 1.2; }
.menu__state { display: flex; align-items: center; gap: 6px; color: #c9a26b; font: 600 .7rem "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; }
.menu__row.is-live .menu__state { color: #f08a72; }
.menu__state i { width: 7px; height: 7px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }
.menu__foot { margin: 6px 10px 2px; padding-top: 10px; border-top: 1px solid rgba(120, 90, 60, .2); color: #8f8270; font-size: .88rem; font-style: italic; }

.panel { position: absolute; top: 94px; left: 50%; display: grid; grid-template-columns: repeat(3, 230px) 260px; gap: 14px; width: max-content; padding: 18px; border: 1px solid rgba(120, 90, 60, .45); border-radius: 4px; background: linear-gradient(180deg, #1a1714, #0d0b09); box-shadow: 0 24px 70px rgba(0, 0, 0, .75); transform: translateX(-50%); }
.panel__tile { position: relative; min-width: 0; overflow: hidden; display: grid; align-content: start; gap: 6px; padding: 12px 12px 16px; border: 1px solid rgba(120, 90, 60, .3); border-radius: 3px; background: linear-gradient(180deg, rgba(30, 25, 21, .9), rgba(14, 12, 10, .9)); cursor: pointer; }
.panel__tile.is-live { border-color: rgba(224, 86, 63, .55); box-shadow: inset 0 0 40px rgba(224, 86, 63, .08); }
.panel__art { display: grid; place-items: center; min-width: 0; height: 120px; overflow: hidden; margin-bottom: 6px; border-radius: 2px; background: radial-gradient(ellipse at 50% 70%, rgba(201, 122, 58, .18), transparent 70%), #0b0908; }
.panel__art--temple { background: radial-gradient(ellipse at 50% 80%, rgba(224, 86, 63, .3), transparent 70%), #0b0908; }
.panel__art img { width: 78px; filter: drop-shadow(0 0 18px rgba(224, 86, 63, .5)); }
.panel__art svg { width: 120px; fill: none; stroke: #d2a06b; stroke-width: 2.4; }
.panel__emblems { display: flex; align-items: center; justify-content: center; gap: 4px; max-width: 100%; }
.panel__emblems > * { flex: none; }
.panel__state { display: flex; align-items: center; gap: 6px; color: #c9a26b; font: 600 .68rem "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase; }
.panel__tile.is-live .panel__state { color: #f08a72; }
.panel__state i { width: 7px; height: 7px; border-radius: 50%; background: #e0563f; box-shadow: 0 0 8px #e0563f; }
.panel__name { color: #f6e8d2; font: 700 1.15rem "Cinzel", serif; letter-spacing: .04em; }
.panel__line { color: #a99a84; font-size: 1rem; line-height: 1.25; }
.panel__side { display: grid; align-content: start; gap: 8px; padding: 4px 4px 4px 18px; border-left: 1px solid rgba(120, 90, 60, .25); }
.panel__kicker { margin: 0 0 4px; color: #c97a3a; font: 700 .7rem "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.panel__feed { margin: 0; color: #cdbfa8; font-size: .98rem; line-height: 1.25; }
.panel__feed b { color: #f1e2cc; }
.panel__feed em { color: #e0806a; }
.panel__more { margin-top: 8px; color: #c9a26b; font: 600 .75rem "Cinzel", serif; letter-spacing: .08em; }

.menu--account { right: max(24px, calc(50% - 716px)); width: 290px; }
.menu--account::before { right: 40px; }
.account__head { display: flex; align-items: center; gap: 12px; padding: 6px 6px 12px; border-bottom: 1px solid rgba(120, 90, 60, .2); }
.account__head span { display: grid; }
.account__head b { color: #f1e2cc; font: 700 1rem "Cinzel", serif; }
.account__head small { color: #a99a84; font-size: .95rem; }
.account__stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 12px 4px; border-bottom: 1px solid rgba(120, 90, 60, .2); text-align: center; }
.account__stats span { display: grid; }
.account__stats b { color: #f0cf9a; font: 700 .95rem "Cinzel", serif; }
.account__stats small { color: #8f8270; font-size: .85rem; }
.account__link { display: block; padding: 8px 10px; border-radius: 3px; color: #e0d3bd; font: 600 .8rem "Cinzel", serif; letter-spacing: .06em; cursor: pointer; }
.account__link:nth-of-type(1) { background: rgba(201, 122, 58, .08); }
.account__link--admin { color: #c97a3a; }
.account__link--quiet { margin-top: 4px; border-top: 1px solid rgba(120, 90, 60, .2); border-radius: 0; color: #8f8270; }
</style>
