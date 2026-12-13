<script setup lang="ts">
// Working page for the ladder of the seasons and the exiles' steles (sprint-001), second direction:
// « Le Panthéon ». The podium is framed by two plaques (the season, your place); below it one register,
// every exile under the blazon of their ascendancy; a hover lifts a plaque with their glance, a click
// opens their stele, a page of their own built like a museum case. Scenes: ?scene=classement (default,
// a plaque lifted), fiche (a stele), s1 (the archive of season 1), coffre-s1 (the season-1 tab of the
// Coffre). Mock data, development only.
import type { Card, CardTier } from '~/types/card'
import type { LadderPlayer } from '~/composables/useLadder'
import type { AscendancyId } from '~/types/ascendancy'
import { legacyCards, seasonCards } from '~/utils/staticCardCatalog'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Classement · Atelier' })

const route = useRoute()
const scene = computed(() => String(route.query.scene ?? 'classement'))
const s1 = computed(() => scene.value === 's1')

const withArt = (cards: Card[], tier: CardTier) => cards.filter(card => card.tier === tier && card.gameData?.img
  && !/missing|\.gif$/i.test(card.gameData.img) && !/dose|golden mask/i.test(card.itemClass ?? ''))
const from = (cards: Card[], tier: CardTier, index: number, extra: Partial<Card> = {}) => ({ ...withArt(cards, tier)[index]!, foil: false, ...extra }) as Card

type Row = { login: string, owned: number, foils: number, t: [number, number, number, number], asc: AscendancyId | null, nb: number, me?: boolean, unlinked?: boolean }
const season2: Row[] = [
  { login: 'kalandra77', owned: 216, foils: 14, t: [6, 28, 71, 111], asc: 'vaal_priest', nb: 0 },
  { login: 'orangusflagellumfidei', owned: 187, foils: 35, t: [4, 22, 60, 101], asc: 'perandus_gambler', nb: 0 },
  { login: 'Doseur_Fou', owned: 173, foils: 9, t: [3, 19, 55, 96], asc: 'karui_guardian', nb: 2 },
  { login: 'mirage_qc', owned: 132, foils: 4, t: [2, 14, 41, 75], asc: 'kalguuran_explorer', nb: 1 },
  { login: 'e2e_9', owned: 131, foils: 2, t: [1, 15, 40, 75], asc: null, nb: 3, me: true },
  { login: 'les_doseurs', owned: 84, foils: 7, t: [1, 8, 25, 50], asc: 'vaal_priest', nb: 0 },
  { login: 'mamie_vaal', owned: 61, foils: 3, t: [0, 6, 19, 36], asc: null, nb: 4 },
  { login: 'frost', owned: 49, foils: 5, t: [1, 4, 14, 30], asc: 'karui_guardian', nb: 1 },
  { login: 'sirus_en_short', owned: 47, foils: 2, t: [0, 4, 13, 30], asc: null, nb: 0 },
  { login: 'atziri_fanclub', owned: 33, foils: 1, t: [0, 2, 9, 22], asc: 'kalguuran_explorer', nb: 2 },
]
const season1: Row[] = [
  { login: 'orange_mecanique', owned: 389, foils: 61, t: [9, 48, 129, 203], asc: null, nb: 0 },
  { login: 'kalandra77', owned: 341, foils: 40, t: [7, 41, 113, 180], asc: null, nb: 0 },
  { login: 'sinangmc', owned: 102, foils: 6, t: [1, 9, 30, 62], asc: null, nb: 0, unlinked: true },
  { login: 'jaedenwe', owned: 98, foils: 11, t: [2, 10, 28, 58], asc: null, nb: 0 },
  { login: 'frost', owned: 77, foils: 4, t: [0, 8, 22, 47], asc: null, nb: 0 },
  { login: 'mamie_vaal', owned: 54, foils: 3, t: [0, 5, 16, 33], asc: null, nb: 0 },
  { login: 'nuclearbomb_code_is_1234', owned: 6, foils: 0, t: [0, 0, 2, 4], asc: null, nb: 0, unlinked: true },
]
const rows = computed(() => (s1.value ? season1 : season2))
const total = computed(() => (s1.value ? 505 : 438))
const totals = computed(() => (s1.value ? { T0: 12, T1: 60, T2: 160, T3: 273 } : { T0: 10, T1: 52, T2: 140, T3: 236 }))
const TIERS = ['T0', 'T1', 'T2', 'T3'] as const
const pct = (row: Row) => Math.floor(row.owned / total.value * 100)
const share = (row: Row, tier: number) => row.t[tier]! / total.value * 100
const asLadder = (row: Row, index: number): LadderPlayer => ({
  userId: row.login, twitchUsername: row.login, displayName: row.login, avatarUrl: null, uniqueCards: row.owned,
  totalCards: Math.round(row.owned * 1.3), foilCount: row.foils, t0Count: row.t[0], t1Count: row.t[1], t2Count: row.t[2], t3Count: row.t[3],
  completionPercent: pct(row), rank: index + 1,
})
const podium = computed(() => {
  const [a, b, c] = rows.value.slice(0, 3).map(asLadder)
  return [{ player: b!, place: 2 as const }, { player: a!, place: 1 as const }, { player: c!, place: 3 as const }]
})
const meIndex = computed(() => rows.value.findIndex(row => row.me))
const ahead = computed(() => (meIndex.value > 0 ? rows.value[meIndex.value - 1]! : null))

const ASC: Record<AscendancyId, { name: string, epithet: string }> = {
  vaal_priest: { name: 'Vaal Priest', epithet: 'La spirale' }, perandus_gambler: { name: 'Perandus Gambler', epithet: 'La machine' },
  karui_guardian: { name: 'Karui Guardian', epithet: 'Le bouclier' }, kalguuran_explorer: { name: 'Kalguuran Explorer', epithet: 'Le livre' },
}
const ROMANS = ['', 'I', 'II', 'III', 'IV', 'V']
const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`)

// The glance: a plaque lifted over the register by a hover (the scene keeps one lifted)
const lifted = ref<number | null>(scene.value === 'classement' ? 1 : null)
const glance = (index: number) => [from(seasonCards, 'T0', index + 1, { synthesised: true, foil: true }), from(seasonCards, 'T0', index + 3, { foil: true }), from(seasonCards, 'T1', index + 5, { corrupted: true })]
const art = (card: Card) => card.gameData?.img ?? ''
const finishOf = (card: Card) => (card.synthesised ? 'Synthétisée' : card.corrupted ? 'Corrompue' : card.foil ? 'Foil' : 'Standard')

// The stele of an exile
const stele = season2[1]!
const vitrine = [
  from(seasonCards, 'T0', 1, { synthesised: true, foil: true }), from(seasonCards, 'T0', 3, { foil: true }), from(seasonCards, 'T1', 5, { corrupted: true }),
  from(seasonCards, 'T1', 2, { foil: true }), from(seasonCards, 'T2', 7, { foil: true }),
]
const feats = [
  ['Vaals à l’Autel', '412'], ['Cartes synthétisées', '3'], ['Cartes corrompues', '1'], ['Échanges conclus', '6'],
  ['Temples joués', '4'], ['Boosters ouverts', '88'], ['Exemplaires au Coffre', '243'],
]
const steleSeason = ref('s2')

const coffre = computed(() => [
  from(legacyCards, 'T0', 2, { foil: true }), from(legacyCards, 'T0', 5), from(legacyCards, 'T1', 3, { synthesised: true, foil: true }), from(legacyCards, 'T1', 8, { foil: true }),
  from(legacyCards, 'T1', 1), from(legacyCards, 'T2', 4), from(legacyCards, 'T2', 9), from(legacyCards, 'T2', 11, { foil: true }), from(legacyCards, 'T2', 14),
  from(legacyCards, 'T3', 2), from(legacyCards, 'T3', 6), from(legacyCards, 'T3', 9),
])
const coffreTab = ref('s1')
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide pantheon">
      <!-- ============ The ladder ============ -->
      <template v-if="scene === 'classement' || scene === 's1'">
        <RunicHeader title="Classement" :subtitle="s1 ? 'Les collectionneurs de la saison 1, tels qu’ils l’ont finie.' : 'Les plus gros collectionneurs de la saison.'" class="pantheon__header" />

        <!-- The seasons: a chapter selector under the title, the current season by default -->
        <nav class="chapters" aria-label="Saisons">
          <button type="button" class="chapter" :class="{ 'is-on': s1 }" :aria-pressed="s1">
            <span class="chapter__numeral">I</span>
            <span class="chapter__text"><b>Path of Exile</b><small>Archive · décembre 2025</small></span>
          </button>
          <span class="chapters__gem" aria-hidden="true">◆</span>
          <button type="button" class="chapter" :class="{ 'is-on': !s1 }" :aria-pressed="!s1">
            <span class="chapter__numeral">II</span>
            <span class="chapter__text"><b>Path of Exile 2</b><small>En cours</small></span>
          </button>
        </nav>

        <!-- The podium, framed by the season and by your place -->
        <section class="hall">
          <aside class="plaque plaque--left">
            <span class="plaque__kicker">{{ s1 ? 'La saison 1' : 'La saison' }}</span>
            <dl class="plaque__ledger">
              <div><dt>Exilés</dt><dd>{{ s1 ? 31 : 47 }}</dd></div>
              <div><dt>Exemplaires</dt><dd>{{ s1 ? '15 157' : '2 251' }}</dd></div>
              <div><dt>Cartes au Registre</dt><dd>{{ total }}</dd></div>
            </dl>
            <p v-if="s1" class="plaque__note">Figée le 31 décembre 2025. Rien ne s’y joue plus.</p>
          </aside>

          <div class="hall__podium">
            <LadderStele v-for="entry in podium" :key="entry.player.userId" :player="entry.player" :place="entry.place" :tier-totals="totals" />
          </div>

          <aside class="plaque plaque--right" :class="{ 'is-quiet': s1 }">
            <span class="plaque__kicker">Ta place</span>
            <template v-if="!s1 && meIndex >= 0">
              <p class="plaque__rank">{{ meIndex + 1 }}<sup>e</sup></p>
              <p class="plaque__line">sur 47 exilés · {{ pct(rows[meIndex]!) }} % du Registre</p>
              <p v-if="ahead" class="plaque__goal">Encore <b>{{ ahead.owned - rows[meIndex]!.owned + 1 }}</b> {{ ahead.owned - rows[meIndex]!.owned + 1 > 1 ? 'cartes' : 'carte' }} pour passer devant <b>{{ ahead.login }}</b>.</p>
            </template>
            <template v-else>
              <p class="plaque__rank">1<sup>er</sup></p>
              <p class="plaque__line">sous le nom <b>orange_mecanique</b></p>
              <p class="plaque__goal">Ta collection de la saison 1 est dans ton Coffre.</p>
            </template>
          </aside>
        </section>

        <!-- The register -->
        <section class="register" aria-label="Le registre des exilés">
          <header class="register__bar">
            <div class="register__sorts" role="tablist" aria-label="Classer par">
              <button v-for="(label, index) in ['Complétion', 'T0', 'Foils', 'Exemplaires']" :key="label" type="button" role="tab" :aria-selected="index === 0" class="register__sort" :class="{ 'is-on': index === 0 }">{{ label }}</button>
            </div>
            <label class="register__search"><span aria-hidden="true">⌕</span><input type="search" placeholder="Chercher un exilé" /></label>
          </header>

          <div class="register__head" aria-hidden="true">
            <span>Rang</span><span>Exilé</span><span>Registre</span><span class="is-right">Foils</span>
          </div>
          <ol class="register__rows">
            <li v-for="(row, index) in rows" :key="row.login" class="entry" :class="{ 'is-me': row.me, 'is-lifted': lifted === index }"
              @mouseenter="lifted = index" @mouseleave="lifted = scene === 'classement' ? 1 : null">
              <a class="entry__line" href="#" @click.prevent>
                <span class="entry__rank">{{ index + 1 }}</span>
                <span class="entry__who">
                  <span class="entry__blazon">
                    <AscendancyEmblem v-if="row.asc" :id="row.asc" :size="34" />
                    <span v-else class="entry__seal">{{ row.login[0]!.toUpperCase() }}</span>
                  </span>
                  <span class="entry__name">{{ row.login }}</span>
                  <span v-if="row.me" class="entry__me">toi</span>
                  <span v-if="row.nb" class="entry__nb" :title="`No Balls ${ROMANS[row.nb]}`">No Balls {{ ROMANS[row.nb] }}</span>
                  <span v-if="row.unlinked" class="entry__unlinked" title="Ce pseudo de la saison 1 n’a pas de compte Twitch aujourd’hui">sans compte retrouvé</span>
                </span>
                <span class="entry__registry">
                  <span class="entry__gauge" aria-hidden="true"><i v-for="tier in 4" :key="tier" :class="`is-t${tier - 1}`" :style="{ width: `${share(row, tier - 1)}%` }" /></span>
                  <span class="entry__pct">{{ pct(row) }} %</span>
                </span>
                <span class="entry__foils">✦ {{ row.foils }}</span>
              </a>

              <!-- The glance -->
              <div v-if="lifted === index && !s1" class="glance" role="tooltip">
                <header class="glance__head">
                  <AscendancyEmblem :id="row.asc" :size="56" :hidden="!row.asc" />
                  <div>
                    <b class="glance__name">{{ row.login }}</b>
                    <span class="glance__line">{{ ordinal(index + 1) }} · {{ pct(row) }} % du Registre · {{ row.owned }} / {{ total }}</span>
                  </div>
                </header>
                <dl class="glance__traits">
                  <div><dt>Ascendance</dt><dd>{{ row.asc ? `${ASC[row.asc].name}, ${ASC[row.asc].epithet.toLowerCase()}` : 'Aucune' }}</dd></div>
                  <div><dt>Vaal or No Balls</dt><dd :class="row.nb ? 'is-nb' : 'is-clean'">{{ row.nb ? `No Balls ${ROMANS[row.nb]}` : 'Aucun malus' }}</dd></div>
                </dl>
                <ul class="glance__tiers">
                  <li v-for="(tier, t) in TIERS" :key="tier" :class="`is-t${t}`"><span>{{ tier }}</span><i><i :style="{ width: `${row.t[t]! / totals[tier] * 100}%` }" /></i><b>{{ row.t[t] }}</b></li>
                </ul>
                <ul class="glance__pieces">
                  <li v-for="card in glance(index)" :key="card.uid" :class="`is-${card.tier.toLowerCase()}`" :title="`${card.name} · ${finishOf(card)}`">
                    <img :src="art(card)" alt="" />
                  </li>
                </ul>
                <span class="glance__open">Ouvrir sa stèle →</span>
              </div>
            </li>
          </ol>
        </section>
      </template>

      <!-- ============ The stele of an exile ============ -->
      <template v-else-if="scene === 'fiche'">
        <nav class="crumbs"><a href="#">Classement</a><span>›</span><span>Saison 2</span><span>›</span><b>{{ stele.login }}</b></nav>

        <section class="stele">
          <RunicBox padding="lg" class="stele__box">
            <div class="stele__hero">
              <figure class="stele__niche">
                <div class="stele__arch"><AscendancyEmblem :id="stele.asc" :size="132" /></div>
                <figcaption><b>{{ ASC[stele.asc!].name }}</b><span>{{ ASC[stele.asc!].epithet }}</span></figcaption>
              </figure>

              <div class="stele__title">
                <span class="stele__kicker">Saison 2 · Path of Exile 2</span>
                <h1 class="stele__name">{{ stele.login }}</h1>
                <div class="stele__fleuron" aria-hidden="true"><i /><span>◆</span><i /></div>
                <p class="stele__rank"><b>2<sup>e</sup></b> du classement · <b>42 %</b> du Registre</p>
                <p class="stele__nb is-clean"><span>✓</span> Aucun malus No Balls · vaale sans trembler</p>
                <p class="stele__since">Exilé depuis le 2 décembre 2026 · en saison 1 sous le nom orange_mecanique</p>
              </div>

              <div class="stele__seal">
                <RegistrySeal :segments="TIERS.map((tier, t) => ({ key: tier.toLowerCase(), total: totals[tier], owned: stele.t[t]! }))" caption="Registre" :size="172" />
              </div>
            </div>
          </RunicBox>

          <div class="stele__seasons" role="tablist" aria-label="Ses saisons">
            <button type="button" role="tab" class="stele__season" :class="{ 'is-on': steleSeason === 's2' }" :aria-selected="steleSeason === 's2'" @click="steleSeason = 's2'">
              <span>II</span><b>Saison 2</b><small>2e · 42 %</small>
            </button>
            <button type="button" role="tab" class="stele__season" :class="{ 'is-on': steleSeason === 's1' }" :aria-selected="steleSeason === 's1'" @click="steleSeason = 's1'">
              <span>I</span><b>Saison 1</b><small>1er · 77 %</small>
            </button>
          </div>

          <!-- The case: the finest pieces, under the light -->
          <section class="case" aria-label="Sa vitrine">
            <h2 class="section-title"><i /><span>La vitrine</span><i /></h2>
            <ul class="case__shelf">
              <li v-for="card in vitrine" :key="card.uid" class="case__item">
                <div class="case__card"><GameCard :card="card" :owned="true" :show-flavour="false" preview-only /></div>
                <span class="case__label" :class="`is-${card.tier.toLowerCase()}`">{{ card.tier }} · {{ finishOf(card) }}</span>
              </li>
            </ul>
            <div class="case__ledge" aria-hidden="true" />
          </section>

          <div class="stele__lower">
            <RunicBox padding="md" class="stele__panel">
              <h2 class="section-title section-title--left"><span>Le Registre, rang par rang</span><i /></h2>
              <ul class="tiers">
                <li v-for="(tier, t) in TIERS" :key="tier" :class="`is-t${t}`">
                  <span class="tiers__name">{{ tier }}</span>
                  <span class="tiers__track"><i :style="{ width: `${stele.t[t]! / totals[tier] * 100}%` }" /></span>
                  <span class="tiers__count"><b>{{ stele.t[t] }}</b> / {{ totals[tier] }}</span>
                </li>
              </ul>
              <p class="tiers__note">Dont <b>35</b> foils, <b>3</b> synthétisées et <b>1</b> corrompue.</p>
            </RunicBox>

            <RunicBox padding="md" class="stele__panel">
              <h2 class="section-title section-title--left"><span>Hauts faits de la saison</span><i /></h2>
              <dl class="feats">
                <div v-for="[label, value] in feats" :key="label"><dt>{{ label }}</dt><span aria-hidden="true" /><dd>{{ value }}</dd></div>
              </dl>
            </RunicBox>
          </div>

          <p class="stele__coffre"><a href="#">Parcourir tout son Coffre →</a></p>
        </section>
      </template>

      <!-- ============ The Coffre, with its tab for season 1 ============ -->
      <template v-else>
        <RunicHeader title="Ton Coffre" subtitle="Toutes tes cartes, saison par saison." class="pantheon__header" />
        <RunicTabs v-model="coffreTab" label="Saisons" :tabs="[{ value: 's2', label: 'Saison II · en cours', count: 135 }, { value: 's1', label: 'Saison I · archive', count: 389 }]" />
        <RunicBox padding="md" attached class="vault-s1">
          <div class="vault-s1__banner">
            <span class="vault-s1__numeral">I</span>
            <div>
              <b>Ta collection de la saison 1, sous le nom orange_mecanique</b>
              <span>Gardée telle qu’elle était le 31 décembre 2025. Elle ne se vaale plus et ne s’échange pas.</span>
            </div>
            <dl class="vault-s1__ledger">
              <div><dt>Registre</dt><dd>77 %</dd></div>
              <div><dt>Foils</dt><dd>61</dd></div>
              <div><dt>Rang</dt><dd>1<sup>er</sup></dd></div>
            </dl>
          </div>
          <ul class="vault-s1__grid">
            <li v-for="card in coffre" :key="card.uid"><GameCard :card="card" :owned="true" :show-flavour="false" preview-only /></li>
          </ul>
        </RunicBox>
      </template>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.pantheon { padding-bottom: 5rem; }
.pantheon__header { margin-bottom: 0; }
.is-t0 { --tc: #d4ad3a; } .is-t1 { --tc: #a48fc0; } .is-t2 { --tc: #7fa0b5; } .is-t3 { --tc: #8e8e93; }

/* ---------- The chapters (seasons) ---------- */
.chapters { position: relative; z-index: 2; display: flex; width: max-content; gap: 0; align-items: center; margin: 1.5rem auto 2.6rem; padding: .35rem;
  background: linear-gradient(180deg, #1d1713, #0f0c0a); border: 1px solid rgba(201, 146, 90, .45);
  clip-path: polygon(14px 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 14px 100%, 0 50%); box-shadow: 0 10px 30px rgba(0, 0, 0, .5); }
.chapter { display: flex; gap: .75rem; align-items: center; padding: .45rem 1.6rem; color: inherit; text-align: left; background: none; border: 0; cursor: pointer; }
.chapter__numeral { color: #6d5d4b; font: 700 1.5rem/1 "Cinzel", serif; transition: color .2s, text-shadow .2s; }
.chapter__text b { display: block; color: #8d8170; font: 700 .82rem "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; transition: color .2s; }
.chapter__text small { color: #6d6458; font: italic .92rem "Crimson Text", serif; }
.chapter.is-on .chapter__numeral { color: #f0cf9a; text-shadow: 0 0 14px rgba(240, 150, 70, .55); }
.chapter.is-on .chapter__text b { color: var(--text-strong); }
.chapter.is-on .chapter__text small { color: #d39a5f; }
.chapter:not(.is-on):hover .chapter__text b { color: #c8b9a2; }
.chapters__gem { color: #7a5a3a; font-size: .6rem; }

/* ---------- The hall: podium between two plaques ---------- */
.hall { display: grid; grid-template-columns: 1fr auto 1fr; gap: 2.4rem; align-items: end; margin-bottom: 3rem; }
.hall__podium { display: flex; gap: 1.2rem; align-items: flex-end; zoom: .86; }
.plaque { position: relative; box-sizing: border-box; width: 260px; min-height: 236px; padding: 1.3rem 1.4rem 1.2rem; background: linear-gradient(180deg, rgba(34, 26, 21, .92), rgba(15, 12, 10, .95));
  border: 1px solid rgba(201, 146, 90, .32); box-shadow: inset 0 0 0 4px rgba(0, 0, 0, .35), inset 0 0 0 5px rgba(201, 146, 90, .12); }
.plaque--left { justify-self: end; text-align: right; }
.plaque--right { justify-self: start; }
.plaque::before { content: ""; position: absolute; top: -1px; left: 50%; width: 46px; height: 3px; background: #c9925a; transform: translateX(-50%); }
.plaque__kicker { display: block; margin-bottom: .7rem; color: #c9925a; font: 700 .66rem "Cinzel", serif; letter-spacing: .22em; text-transform: uppercase; }
.plaque__ledger { display: grid; gap: .55rem; margin: 0; }
.plaque__ledger div { display: grid; }
.plaque__ledger dt { color: var(--text-dim); font: italic .95rem "Crimson Text", serif; }
.plaque__ledger dd { margin: 0; color: var(--text-strong); font: 700 1.5rem/1.1 "Cinzel", serif; }
.plaque__note { margin: .8rem 0 0; color: #b8a68b; font: italic .95rem/1.3 "Crimson Text", serif; }
.plaque__rank { margin: 0; color: #f0cf9a; font: 700 3.4rem/1 "Cinzel", serif; text-shadow: 0 0 22px rgba(240, 150, 70, .35); }
.plaque__rank sup, .stele__rank sup, .vault-s1__ledger sup { margin-left: .08em; font: italic 600 .5em "Crimson Text", serif; }
.plaque__line { margin: .35rem 0 0; color: var(--text-dim); font: 1.02rem "Crimson Text", serif; }
.plaque__line b, .plaque__goal b { color: #e6d6bd; font-weight: 600; }
.plaque__goal { margin: .7rem 0 0; padding-top: .7rem; color: #cbb89b; border-top: 1px solid rgba(201, 146, 90, .18); font: italic 1rem/1.3 "Crimson Text", serif; }

/* ---------- The register ---------- */
.register { max-width: 1120px; margin: 0 auto; }
.register__bar { display: flex; gap: 1rem; align-items: center; justify-content: space-between; margin-bottom: 1rem; }
.register__sorts { display: flex; gap: 1.6rem; }
.register__sort { position: relative; padding: .3rem 0; color: #8d8170; background: none; border: 0; font: 700 .74rem "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; cursor: pointer; }
.register__sort.is-on { color: #f0cf9a; }
.register__sort.is-on::after { content: ""; position: absolute; right: 15%; bottom: -2px; left: 15%; height: 2px; background: linear-gradient(90deg, transparent, #f0b06a, transparent); }
.register__search { display: flex; gap: .5rem; align-items: center; width: 260px; padding: .35rem .8rem; color: #8d8170; background: rgba(0, 0, 0, .35); border-bottom: 1px solid rgba(201, 146, 90, .4); }
.register__search input { width: 100%; color: var(--text-strong); background: none; border: 0; outline: none; font: 1rem "Crimson Text", serif; }
.register__search input::placeholder { color: #6d6458; font-style: italic; }
.register__head, .entry__line { display: grid; grid-template-columns: 4.2rem minmax(0, 1.25fr) minmax(0, 1fr) 4.5rem; gap: 1.4rem; align-items: center; padding: 0 1.4rem; }
.register__head { padding-bottom: .6rem; color: #7d705f; border-bottom: 1px solid rgba(201, 146, 90, .35); font: 700 .58rem "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.register__head .is-right { text-align: right; }
.register__rows { margin: 0; padding: 0; list-style: none; }
.entry { position: relative; }
.entry__line { height: 4rem; color: inherit; text-decoration: none; border-bottom: 1px solid rgba(201, 146, 90, .09); transition: background .2s; }
.entry:hover .entry__line, .entry.is-lifted .entry__line { background: linear-gradient(90deg, rgba(175, 96, 37, .16), rgba(175, 96, 37, .02) 70%); }
.entry.is-me .entry__line { background: linear-gradient(90deg, rgba(175, 96, 37, .3), rgba(175, 96, 37, .05)); box-shadow: inset 3px 0 0 #f0b06a; }
.entry__rank { color: #c9b291; font: 700 1.15rem "Cinzel", serif; font-variant-numeric: tabular-nums; text-align: center; }
.entry:nth-child(-n + 3) .entry__rank { color: #f0cf9a; }
.entry__who { display: flex; min-width: 0; gap: .85rem; align-items: center; }
.entry__blazon { display: grid; flex: none; width: 34px; height: 34px; place-items: center; }
.entry__seal { display: grid; width: 30px; height: 30px; place-items: center; color: #b8a68b; border: 1px solid rgba(201, 146, 90, .35); border-radius: 50%; font: 700 .78rem "Cinzel", serif; }
.entry__name { overflow: hidden; color: var(--text-strong); font: 700 .98rem "Cinzel", serif; letter-spacing: .02em; text-overflow: ellipsis; white-space: nowrap; }
.entry__me { color: #f0b06a; font: italic 1rem "Crimson Text", serif; }
.entry__nb { flex: none; color: #e07a5a; font: 700 .6rem "Cinzel", serif; letter-spacing: .12em; text-transform: uppercase; }
.entry__unlinked { overflow: hidden; color: #7f766a; font: italic .92rem "Crimson Text", serif; text-overflow: ellipsis; white-space: nowrap; }
.entry__registry { display: grid; grid-template-columns: minmax(0, 1fr) 3.4rem; column-gap: .9rem; align-items: center; }
.entry__gauge { display: flex; height: 5px; overflow: hidden; background: rgba(255, 255, 255, .05); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .4); }
.entry__gauge i { display: block; height: 100%; background: var(--tc); }
.entry__pct { color: var(--text-strong); font: 700 1rem "Cinzel", serif; text-align: right; }
.entry__count { grid-column: 1; color: #7d705f; font: italic .86rem "Crimson Text", serif; }
.entry__foils { color: #f0cf9a; font: 700 .92rem "Cinzel", serif; text-align: right; }

/* ---------- The glance ---------- */
.glance { position: absolute; z-index: 20; top: -.6rem; left: 46%; width: 330px; padding: 1.1rem 1.2rem 1rem;
  background: linear-gradient(180deg, #221a15, #120e0c); border: 1px solid rgba(201, 146, 90, .55);
  box-shadow: 0 24px 50px rgba(0, 0, 0, .7), inset 0 0 0 4px rgba(0, 0, 0, .3), inset 0 0 0 5px rgba(201, 146, 90, .14); }
.glance::before { content: ""; position: absolute; top: 1.9rem; left: -7px; width: 12px; height: 12px; background: #221a15; border-bottom: 1px solid rgba(201, 146, 90, .55); border-left: 1px solid rgba(201, 146, 90, .55); transform: rotate(45deg); }
.glance__head { display: grid; grid-template-columns: auto 1fr; gap: .8rem; align-items: center; padding-bottom: .8rem; border-bottom: 1px solid rgba(201, 146, 90, .18); }
.glance__name { display: block; color: var(--text-strong); font: 700 1.05rem "Cinzel", serif; word-break: break-all; }
.glance__line { color: #d39a5f; font: 1rem "Crimson Text", serif; }
.glance__traits { display: grid; gap: .3rem; margin: .7rem 0; }
.glance__traits div { display: flex; justify-content: space-between; gap: 1rem; }
.glance__traits dt { color: var(--text-dim); font: italic .95rem "Crimson Text", serif; }
.glance__traits dd { margin: 0; color: #e6d6bd; font: 600 .98rem "Crimson Text", serif; text-align: right; }
.glance__traits dd.is-nb { color: #e88a6a; } .glance__traits dd.is-clean { color: #a8cf8f; }
.glance__tiers { display: grid; grid-template-columns: repeat(4, 1fr); gap: .5rem; margin: 0 0 .8rem; padding: 0; list-style: none; }
.glance__tiers li { display: grid; gap: .2rem; justify-items: center; }
.glance__tiers span { color: var(--tc); font: 700 .62rem "Cinzel", serif; }
.glance__tiers i { display: block; width: 100%; height: 3px; background: rgba(255, 255, 255, .06); }
.glance__tiers i i { height: 100%; background: var(--tc); }
.glance__tiers b { color: var(--text-strong); font: 700 .85rem "Cinzel", serif; }
.glance__pieces { display: flex; gap: .5rem; margin: 0; padding: 0; list-style: none; }
.glance__pieces li { display: grid; width: 56px; height: 56px; place-items: center; background: radial-gradient(circle at 50% 40%, rgba(255, 255, 255, .08), rgba(0, 0, 0, .5)); border: 1px solid var(--tc); }
.glance__pieces li.is-t0 { --tc: #d4ad3a; } .glance__pieces li.is-t1 { --tc: #a48fc0; } .glance__pieces li.is-t2 { --tc: #7fa0b5; }
.glance__pieces img { max-width: 46px; max-height: 46px; object-fit: contain; }
.glance__open { display: block; margin-top: .8rem; color: #d39a5f; font: italic 1rem "Crimson Text", serif; text-align: right; }

/* ---------- The stele ---------- */
.crumbs { display: flex; gap: .55rem; align-items: baseline; margin: 0 0 1rem; color: #7d705f; font: 1rem "Crimson Text", serif; }
.crumbs a { color: #d39a5f; text-decoration: none; }
.crumbs b { color: var(--text-strong); font-weight: 600; }
.stele__hero { display: grid; grid-template-columns: 230px minmax(0, 1fr) 230px; gap: 2rem; align-items: center; }
.stele__niche { display: grid; justify-items: center; gap: .7rem; margin: 0; }
.stele__arch { display: grid; width: 190px; height: 228px; place-items: center; background: radial-gradient(ellipse at 50% 38%, rgba(175, 96, 37, .3), rgba(0, 0, 0, .55) 70%);
  border: 1px solid rgba(201, 146, 90, .5); border-radius: 95px 95px 4px 4px; box-shadow: inset 0 0 0 5px rgba(0, 0, 0, .35), inset 0 0 0 6px rgba(201, 146, 90, .16), inset 0 -30px 40px rgba(0, 0, 0, .5); }
.stele__niche figcaption { display: grid; justify-items: center; }
.stele__niche b { color: var(--text-strong); font: 700 .95rem "Cinzel", serif; letter-spacing: .05em; }
.stele__niche span { color: #d39a5f; font: italic 1rem "Crimson Text", serif; }
.stele__title { display: grid; justify-items: center; text-align: center; }
.stele__kicker { color: #c9925a; font: 700 .68rem "Cinzel", serif; letter-spacing: .24em; text-transform: uppercase; }
.stele__name { margin: .35rem 0 0; color: var(--text-strong); font: 700 2.5rem/1.1 "Cinzel", serif; letter-spacing: .05em; text-shadow: 0 2px 0 rgba(0, 0, 0, .6); word-break: break-all; }
.stele__fleuron { display: flex; width: 340px; gap: .7rem; align-items: center; margin: .7rem 0 .8rem; color: #c9925a; font-size: .6rem; }
.stele__fleuron i { flex: 1; height: 1px; background: linear-gradient(90deg, transparent, rgba(201, 146, 90, .7)); }
.stele__fleuron i:last-child { background: linear-gradient(90deg, rgba(201, 146, 90, .7), transparent); }
.stele__rank { margin: 0; color: var(--text-dim); font: 1.25rem "Crimson Text", serif; }
.stele__rank b { color: #f0cf9a; font: 700 1.2rem "Cinzel", serif; }
.stele__nb { margin: .6rem 0 0; padding: .2rem .8rem; font: 1rem "Crimson Text", serif; border: 1px solid; }
.stele__nb.is-clean { color: #a8cf8f; border-color: rgba(150, 190, 100, .35); background: rgba(60, 90, 40, .15); }
.stele__since { margin: .7rem 0 0; color: #7d705f; font: italic .98rem "Crimson Text", serif; }
.stele__seal { display: grid; justify-items: center; }

.stele__seasons { display: flex; gap: .6rem; justify-content: center; margin: 1.4rem 0 2.6rem; }
.stele__season { display: grid; grid-template-columns: auto auto; grid-template-rows: auto auto; column-gap: .7rem; align-items: center; padding: .5rem 1.2rem .5rem .8rem; text-align: left;
  color: inherit; background: rgba(0, 0, 0, .3); border: 1px solid rgba(201, 146, 90, .2); cursor: pointer; }
.stele__season span { grid-row: 1 / 3; color: #6d5d4b; font: 700 1.4rem "Cinzel", serif; }
.stele__season b { color: #8d8170; font: 700 .78rem "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase; }
.stele__season small { color: #6d6458; font: italic .95rem "Crimson Text", serif; }
.stele__season.is-on { border-color: #c9925a; box-shadow: 0 0 18px rgba(175, 96, 37, .2); }
.stele__season.is-on span { color: #f0cf9a; } .stele__season.is-on b { color: var(--text-strong); } .stele__season.is-on small { color: #d39a5f; }

.section-title { display: flex; gap: 1rem; align-items: center; margin: 0 0 1.6rem; color: #e6d6bd; font: 700 .86rem "Cinzel", serif; letter-spacing: .24em; text-transform: uppercase; }
.section-title i { flex: 1; height: 1px; background: linear-gradient(90deg, transparent, rgba(201, 146, 90, .55)); }
.section-title i:last-child { background: linear-gradient(90deg, rgba(201, 146, 90, .55), transparent); }
.section-title--left { margin-bottom: 1.1rem; font-size: .72rem; }
.section-title--left i { background: linear-gradient(90deg, rgba(201, 146, 90, .45), transparent); }

.case { position: relative; margin-bottom: 2.6rem; }
.case__shelf { position: relative; z-index: 1; display: flex; gap: 2.2rem; justify-content: center; margin: 0; padding: 0 0 1.4rem; list-style: none; }
.case::before { content: ""; position: absolute; inset: 2.6rem 8% 0; background: radial-gradient(ellipse at 50% 0%, rgba(240, 170, 100, .12), transparent 65%); pointer-events: none; }
.case__item { display: grid; justify-items: center; gap: .9rem; }
.case__card { width: 215px; zoom: .86; }
.case__label { color: var(--tc); font: 700 .62rem "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.case__label.is-t0 { --tc: #d4ad3a; } .case__label.is-t1 { --tc: #a48fc0; } .case__label.is-t2 { --tc: #7fa0b5; }
.case__ledge { height: 14px; margin: 0 6%; background: linear-gradient(180deg, #3a2c22, #17110d); border-top: 1px solid rgba(201, 146, 90, .55); box-shadow: 0 14px 24px rgba(0, 0, 0, .6); }

.stele__lower { display: grid; grid-template-columns: 1fr 1fr; gap: 1.4rem; }
.tiers { display: grid; gap: .85rem; margin: 0; padding: 0; list-style: none; }
.tiers li { display: grid; grid-template-columns: 2.4rem 1fr 5.5rem; gap: .9rem; align-items: center; }
.tiers__name { color: var(--tc); font: 700 .9rem "Cinzel", serif; }
.tiers__track { height: 7px; background: rgba(255, 255, 255, .05); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .4); }
.tiers__track i { display: block; height: 100%; background: linear-gradient(90deg, color-mix(in srgb, var(--tc) 60%, #000), var(--tc)); }
.tiers__count { color: var(--text-dim); font: 1rem "Crimson Text", serif; text-align: right; }
.tiers__count b { color: var(--text-strong); font: 700 1rem "Cinzel", serif; }
.tiers__note { margin: 1.1rem 0 0; color: var(--text-dim); font: italic 1.02rem "Crimson Text", serif; }
.tiers__note b { color: #e6d6bd; font-style: normal; }
.feats { display: grid; gap: .55rem; margin: 0; }
.feats div { display: grid; grid-template-columns: auto 1fr auto; gap: .6rem; align-items: baseline; }
.feats dt { color: #d8c8ad; font: 1.05rem "Crimson Text", serif; }
.feats div > span { border-bottom: 1px dotted rgba(201, 146, 90, .35); transform: translateY(-.25rem); }
.feats dd { margin: 0; color: var(--text-strong); font: 700 1.05rem "Cinzel", serif; }
.stele__coffre { margin: 1.4rem 0 0; text-align: center; }
.stele__coffre a { color: #d39a5f; font: italic 1.08rem "Crimson Text", serif; text-decoration: none; }

/* ---------- The Coffre of season 1 ---------- */
.vault-s1__banner { display: grid; grid-template-columns: auto 1fr auto; gap: 1.2rem; align-items: center; margin-bottom: 1.6rem; padding: 1rem 1.2rem;
  background: linear-gradient(90deg, rgba(60, 38, 22, .45), rgba(14, 11, 9, .3)); border-left: 2px solid #c9925a; }
.vault-s1__banner .vault-s1__numeral { color: #f0cf9a; font-style: normal; font: 700 2.4rem/1 "Cinzel", serif; text-shadow: 0 0 16px rgba(240, 150, 70, .4); }
.vault-s1__banner b { display: block; color: var(--text-strong); font: 700 .95rem "Cinzel", serif; letter-spacing: .03em; }
.vault-s1__banner span { color: var(--text-dim); font: italic 1.02rem "Crimson Text", serif; }
.vault-s1__ledger { display: flex; gap: 1.6rem; margin: 0; }
.vault-s1__ledger div { text-align: center; }
.vault-s1__ledger dt { color: #7d705f; font: 700 .56rem "Cinzel", serif; letter-spacing: .18em; text-transform: uppercase; }
.vault-s1__ledger dd { margin: 0; color: var(--text-strong); font: 700 1.4rem "Cinzel", serif; }
.vault-s1__grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 1.4rem 1rem; margin: 0; padding: 0; list-style: none; }
</style>
