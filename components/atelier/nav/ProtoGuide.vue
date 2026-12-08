<script setup lang="ts">
// Prototype of the Guide (pages/atelier-navigation.vue), in place of « À propos »: a wiki with its
// sections and pages on the left, the article in the middle, its plan on the right; the Cave
// (Twitch, both YouTube channels) and the original booklet stay at hand in the sidebar.
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'

const sections = [
  { title: 'Démarrer', pages: ['Le jeu en deux minutes', 'Les commandes du chat', 'Boosters et quota du jour'] },
  { title: 'Le Coffre', pages: ['Rangs T0 à T3', 'Foils et synthétisées', 'Doublons et cartes manquantes'] },
  { title: 'L’Autel', open: true, pages: ['Vaaler une carte', 'Les issues et leurs chances', 'No Balls', 'Les Vaals en direct'] },
  { title: 'Le Temple', pages: ['Une session', 'Le verdict'] },
  { title: 'Les ascendances', pages: ['Le Labyrinthe', 'Vaal Priest', 'Perandus Gambler', 'Karui Guardian', 'Kalguuran Explorer'] },
  { title: 'Échanges', pages: ['Proposer un échange'] },
  { title: 'Classement', pages: ['Comment on est classé'] },
]
const standard = [
  ['Rien', 40, 'La carte ne bouge pas.'],
  ['Foil', 20, 'Elle devient foil.'],
  ['Détruite', 15, 'Elle part en fumée.'],
  ['Transformée', 15, 'Elle devient une autre carte du set, même finition.'],
  ['Dupliquée', 10, 'Tu en reçois une copie.'],
] as const
const foil = [
  ['Foil perdu', 50, 'Elle redevient standard.'],
  ['Détruite', 40, 'Elle part en fumée.'],
  ['Synthétisée', 10, 'Elle monte d’un cran, et ne se vaale plus.'],
] as const
</script>

<template>
  <div class="guide">
    <aside class="guide__nav">
      <label class="guide__search"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" /></svg><span>Chercher dans le guide…</span></label>
      <div v-for="section in sections" :key="section.title" class="guide__group" :class="{ 'is-open': section.open }">
        <p class="guide__group-title"><span class="guide__caret">{{ section.open ? '▾' : '▸' }}</span>{{ section.title }}</p>
        <template v-if="section.open">
          <a v-for="(page, index) in section.pages" :key="page" class="guide__page" :class="{ 'is-current': index === 1 }">{{ page }}</a>
        </template>
      </div>
      <div class="guide__cave">
        <p class="guide__cave-title">La Cave</p>
        <a class="guide__social guide__social--twitch"><span>Les Doseurs</span><small>Twitch ↗</small></a>
        <a class="guide__social guide__social--youtube"><span>Les Doseurs</span><small>YouTube ↗</small></a>
        <a class="guide__social guide__social--youtube"><span>Les Doseurs POE</span><small>YouTube ↗</small></a>
        <a class="guide__social guide__social--pdf"><span>Le livret d’origine</span><small>PDF ↓</small></a>
      </div>
    </aside>

    <article class="guide__article">
      <p class="guide__crumbs">Guide <span>›</span> L’Autel <span>›</span> Les issues et leurs chances</p>
      <h1 class="guide__title">Les issues et leurs chances</h1>
      <p class="guide__lede">Une Vaal Orb sur une carte, et la RNG tire une issue. Les chances dépendent de la finition de la carte. Elles sont réglées par le streamer et peuvent changer en cours de saison : ce tableau affiche toujours les valeurs du moment.</p>

      <h2 id="standard" class="guide__h2">Une carte standard</h2>
      <table class="guide__table">
        <thead><tr><th>Issue</th><th>Chance</th><th>Ce qui se passe</th></tr></thead>
        <tbody>
          <tr v-for="[name, chance, text] in standard" :key="name">
            <td><b>{{ name }}</b></td>
            <td><span class="guide__bar"><span :style="{ width: `${chance * 2}%` }" /></span><b class="guide__pct">{{ chance }} %</b></td>
            <td>{{ text }}</td>
          </tr>
        </tbody>
      </table>

      <h2 id="foil" class="guide__h2">Une carte foil</h2>
      <table class="guide__table">
        <thead><tr><th>Issue</th><th>Chance</th><th>Ce qui se passe</th></tr></thead>
        <tbody>
          <tr v-for="[name, chance, text] in foil" :key="name">
            <td><b>{{ name }}</b></td>
            <td><span class="guide__bar"><span :style="{ width: `${chance * 2}%` }" /></span><b class="guide__pct">{{ chance }} %</b></td>
            <td>{{ text }}</td>
          </tr>
        </tbody>
      </table>

      <div class="guide__callout">
        <AscendancyEmblem id="karui_guardian" :size="40" />
        <p><b>Les ascendances changent la donne.</b> Le bouclier du Karui Guardian annule la prochaine destruction ou perte de foil, le Vaal Priest peut racheter une carte détruite. <a>Voir les ascendances →</a></p>
      </div>

      <h2 id="atlas" class="guide__h2">L’influence de l’Atlas</h2>
      <p class="guide__p">Gagnée pendant un événement du chat : <b>+10 points de chance de foil</b> sur ta prochaine Vaal d’une carte standard. Elle ne se cumule pas.</p>

      <nav class="guide__pager">
        <a><small>← Précédent</small>Vaaler une carte</a>
        <a class="is-next"><small>Suivant →</small>No Balls</a>
      </nav>
    </article>

    <aside class="guide__toc">
      <p class="guide__toc-title">Sur cette page</p>
      <a class="is-current">Une carte standard</a>
      <a>Une carte foil</a>
      <a>L’influence de l’Atlas</a>
    </aside>
  </div>
</template>

<style scoped>
.guide { display: grid; grid-template-columns: 270px minmax(0, 1fr) 190px; gap: 40px; width: min(1320px, 100% - 48px); margin: 34px auto 60px; font-family: "Crimson Text", Georgia, serif; }
.guide__nav { position: sticky; top: 20px; align-self: start; display: grid; gap: 4px; padding: 14px; border: 1px solid rgba(120, 90, 60, .3); border-radius: 4px; background: linear-gradient(180deg, rgba(26, 22, 19, .92), rgba(12, 10, 9, .92)); }
.guide__search { display: flex; align-items: center; gap: 8px; height: 38px; margin-bottom: 10px; padding: 0 12px; border: 1px solid rgba(70, 60, 50, .6); border-radius: 3px; background: #0b0a09; color: #7d7263; font-style: italic; }
.guide__search svg { width: 15px; fill: none; stroke: currentColor; stroke-width: 1.8; }
.guide__group-title { display: flex; align-items: center; gap: 8px; margin: 0; padding: 7px 6px; color: #cdbfa8; font: 700 .8rem "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; cursor: pointer; }
.guide__group.is-open .guide__group-title { color: #f0cf9a; }
.guide__caret { width: 10px; color: #8f7a62; font-size: .7rem; }
.guide__page { display: block; margin-left: 15px; padding: 5px 10px; border-left: 1px solid rgba(120, 90, 60, .3); color: #a99a84; font-size: 1.02rem; cursor: pointer; }
.guide__page.is-current { border-left: 2px solid #c97a3a; background: rgba(201, 122, 58, .1); color: #f6e8d2; }
.guide__cave { display: grid; gap: 6px; margin-top: 14px; padding-top: 14px; border-top: 1px solid rgba(120, 90, 60, .25); }
.guide__cave-title { margin: 0 0 2px 6px; color: #c97a3a; font: 700 .7rem "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.guide__social { display: flex; justify-content: space-between; padding: 8px 10px; border: 1px solid rgba(120, 90, 60, .25); border-radius: 3px; color: #e6dccb; font: 600 .78rem "Cinzel", serif; cursor: pointer; }
.guide__social small { color: #8f8270; font: italic .95rem "Crimson Text", serif; }
.guide__social--twitch { border-left: 3px solid #9146ff; }
.guide__social--youtube { border-left: 3px solid #e0302a; }
.guide__social--pdf { border-left: 3px solid #c97a3a; }
.guide__article { min-width: 0; }
.guide__crumbs { margin: 0; color: #8f8270; font: 600 .72rem "Cinzel", serif; letter-spacing: .12em; text-transform: uppercase; }
.guide__crumbs span { margin: 0 6px; color: #5d5347; }
.guide__title { margin: 8px 0 10px; color: #f6e8d2; font: 700 2.3rem/1.1 "Cinzel", serif; letter-spacing: .03em; }
.guide__lede { max-width: 68ch; margin: 0 0 8px; color: #d8c8ad; font-size: 1.22rem; line-height: 1.45; }
.guide__h2 { margin: 30px 0 12px; padding-bottom: 6px; border-bottom: 1px solid rgba(120, 90, 60, .25); color: #f0cf9a; font: 700 1.25rem "Cinzel", serif; letter-spacing: .04em; }
.guide__p { max-width: 68ch; color: #cdbfa8; font-size: 1.12rem; line-height: 1.45; }
.guide__p b { color: #f0cf9a; }
.guide__table { width: 100%; border-collapse: collapse; color: #cdbfa8; font-size: 1.08rem; }
.guide__table th { padding: 8px 10px; border-bottom: 1px solid rgba(120, 90, 60, .35); color: #8f8270; font: 700 .68rem "Cinzel", serif; letter-spacing: .14em; text-align: left; text-transform: uppercase; }
.guide__table td { padding: 10px; border-bottom: 1px solid rgba(120, 90, 60, .15); }
.guide__table td:first-child { width: 150px; color: #f1e2cc; }
.guide__table td:nth-child(2) { width: 240px; }
.guide__bar { display: inline-block; width: 150px; height: 6px; margin-right: 10px; border-radius: 3px; background: #1c1814; vertical-align: middle; }
.guide__bar span { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, #8c4a22, #c97a3a); }
.guide__pct { color: #f0cf9a; font-family: "Cinzel", serif; }
.guide__callout { display: flex; align-items: center; gap: 16px; margin: 26px 0 0; padding: 14px 18px; border: 1px solid rgba(201, 122, 58, .35); border-left: 3px solid #c97a3a; border-radius: 3px; background: rgba(201, 122, 58, .06); }
.guide__callout p { margin: 0; color: #d8c8ad; font-size: 1.08rem; line-height: 1.4; }
.guide__callout b { color: #f1e2cc; }
.guide__callout a { color: #f0b06a; white-space: nowrap; }
.guide__pager { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 40px; }
.guide__pager a { display: grid; gap: 2px; padding: 14px 16px; border: 1px solid rgba(120, 90, 60, .3); border-radius: 3px; color: #f1e2cc; font: 600 1rem "Cinzel", serif; cursor: pointer; }
.guide__pager a.is-next { text-align: right; }
.guide__pager small { color: #8f8270; font: italic .95rem "Crimson Text", serif; }
.guide__toc { position: sticky; top: 20px; align-self: start; display: grid; gap: 6px; padding-left: 14px; border-left: 1px solid rgba(120, 90, 60, .25); }
.guide__toc-title { margin: 0 0 4px; color: #8f8270; font: 700 .68rem "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.guide__toc a { color: #a99a84; font-size: 1rem; cursor: pointer; }
.guide__toc a.is-current { color: #f0b06a; }
</style>
