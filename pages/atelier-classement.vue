<script setup lang="ts">
// Working page for the ladder of the seasons and the profiles (sprint-001). The ladder keeps its
// podium; below it the list and, beside it, the profile of the player picked in it. A switch of
// seasons on top, the current one by default; season 1 is a frozen archive. Scenes: ?scene=saison
// (default), s1 (the archive of season 1), coffre-s1 (the season-1 tab of the Coffre). Mock data,
// development only.
import type { Card, CardTier } from '~/types/card'
import type { LadderPlayer } from '~/composables/useLadder'
import type { AscendancyId } from '~/types/ascendancy'
import { legacyCards, seasonCards } from '~/utils/staticCardCatalog'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Classement · Atelier' })

const route = useRoute()
const scene = computed(() => String(route.query.scene ?? 'saison'))
const s1 = computed(() => scene.value === 's1')

const withArt = (cards: Card[], tier: CardTier) => cards.filter(card => card.tier === tier && card.gameData?.img
  && !/missing|\.gif$/i.test(card.gameData.img) && !/dose|golden mask/i.test(card.itemClass ?? ''))
const from = (cards: Card[], tier: CardTier, index: number, extra: Partial<Card> = {}) => ({ ...withArt(cards, tier)[index]!, foil: false, ...extra }) as Card

type Row = { login: string, owned: number, foils: number, t: [number, number, number, number], asc: AscendancyId | null, nb: number, linked?: boolean }
const season2: Row[] = [
  { login: 'kalandra77', owned: 216, foils: 14, t: [6, 28, 71, 111], asc: 'vaal_priest', nb: 0 },
  { login: 'orangusflagellumfidei', owned: 187, foils: 35, t: [4, 22, 60, 101], asc: 'perandus_gambler', nb: 0 },
  { login: 'Doseur_Fou', owned: 173, foils: 9, t: [3, 19, 55, 96], asc: 'karui_guardian', nb: 2 },
  { login: 'mirage_qc', owned: 132, foils: 4, t: [2, 14, 41, 75], asc: 'kalguuran_explorer', nb: 1 },
  { login: 'e2e_9', owned: 131, foils: 2, t: [1, 15, 40, 75], asc: null, nb: 3 },
  { login: 'les_doseurs', owned: 84, foils: 7, t: [1, 8, 25, 50], asc: 'vaal_priest', nb: 0 },
  { login: 'mamie_vaal', owned: 61, foils: 3, t: [0, 6, 19, 36], asc: null, nb: 4 },
  { login: 'frost', owned: 49, foils: 5, t: [1, 4, 14, 30], asc: 'karui_guardian', nb: 1 },
  { login: 'sirus_en_short', owned: 47, foils: 2, t: [0, 4, 13, 30], asc: null, nb: 0 },
  { login: 'atziri_fanclub', owned: 33, foils: 1, t: [0, 2, 9, 22], asc: null, nb: 2 },
]
const season1: Row[] = [
  { login: 'orange_mecanique', owned: 389, foils: 61, t: [9, 48, 129, 203], asc: null, nb: 0, linked: true },
  { login: 'kalandra77', owned: 341, foils: 40, t: [7, 41, 113, 180], asc: null, nb: 0, linked: true },
  { login: 'sinangmc', owned: 102, foils: 6, t: [1, 9, 30, 62], asc: null, nb: 0, linked: false },
  { login: 'jaedenwe', owned: 98, foils: 11, t: [2, 10, 28, 58], asc: null, nb: 0, linked: true },
  { login: 'frost', owned: 77, foils: 4, t: [0, 8, 22, 47], asc: null, nb: 0, linked: true },
  { login: 'mamie_vaal', owned: 54, foils: 3, t: [0, 5, 16, 33], asc: null, nb: 0, linked: true },
]
const rows = computed(() => (s1.value ? season1 : season2))
const total = computed(() => (s1.value ? 505 : 438))
const totals = computed(() => (s1.value ? { T0: 12, T1: 60, T2: 160, T3: 273 } : { T0: 10, T1: 52, T2: 140, T3: 236 }))
const asLadder = (row: Row, index: number): LadderPlayer => ({
  userId: row.login, twitchUsername: row.login, displayName: row.login, avatarUrl: null, uniqueCards: row.owned,
  totalCards: Math.round(row.owned * 1.3), foilCount: row.foils, t0Count: row.t[0], t1Count: row.t[1], t2Count: row.t[2], t3Count: row.t[3],
  completionPercent: Math.floor(row.owned / total.value * 100), rank: index + 1,
})
const podium = computed(() => {
  const [a, b, c] = rows.value.slice(0, 3).map(asLadder)
  return [{ player: b!, place: 2 as const }, { player: a!, place: 1 as const }, { player: c!, place: 3 as const }]
})
const selected = ref(1)
watch(s1, value => { selected.value = value ? 0 : 1 })
const picked = computed(() => rows.value[selected.value]!)
const share = (row: Row, tier: number) => row.t[tier]! / total.value * 100

const ascendancyName: Record<AscendancyId, string> = { vaal_priest: 'Vaal Priest', perandus_gambler: 'Perandus Gambler', karui_guardian: 'Karui Guardian', kalguuran_explorer: 'Kalguuran Explorer' }
const ascendancyEpithet: Record<AscendancyId, string> = { vaal_priest: 'La spirale', perandus_gambler: 'La machine', karui_guardian: 'Le bouclier', kalguuran_explorer: 'Le livre' }
const romans = ['', 'I', 'II', 'III', 'IV', 'V']
const showcase = computed(() => s1.value
  ? [from(legacyCards, 'T0', 2, { foil: true }), from(legacyCards, 'T0', 5), from(legacyCards, 'T1', 3, { synthesised: true, foil: true }), from(legacyCards, 'T1', 8, { foil: true }), from(legacyCards, 'T2', 4)]
  : [from(seasonCards, 'T0', 1, { synthesised: true, foil: true }), from(seasonCards, 'T0', 3, { foil: true }), from(seasonCards, 'T1', 5, { corrupted: true }), from(seasonCards, 'T1', 2, { foil: true }), from(seasonCards, 'T2', 7)])
const feats = computed(() => s1.value
  ? [['Vaals à l’Autel', '1 204'], ['Synthétisées', '7'], ['Boosters ouverts', '312'], ['Exemplaires', '986']]
  : [['Vaals à l’Autel', '412'], ['Synthétisées', '3'], ['Corrompues', '1'], ['Échanges conclus', '6'], ['Temples joués', '4'], ['Boosters ouverts', '88']])

// The Coffre of season 1, read only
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
      <template v-if="scene !== 'coffre-s1'">
        <RunicHeader title="Classement" :subtitle="s1 ? 'Les collectionneurs de la saison 1, tels qu’ils l’ont finie.' : 'Les plus gros collectionneurs de la saison.'" class="pantheon__header" />

        <!-- The seasons: the current one first, the closed ones as archives -->
        <nav class="seasons" aria-label="Saisons">
          <button type="button" class="season" :class="{ 'is-on': !s1 }" :aria-pressed="!s1">
            <span class="season__mark">II</span>
            <span class="season__text"><b>Saison 2 · Path of Exile 2</b><span>En cours · 47 exilés</span></span>
          </button>
          <button type="button" class="season" :class="{ 'is-on': s1 }" :aria-pressed="s1">
            <span class="season__mark">I</span>
            <span class="season__text"><b>Saison 1 · Path of Exile</b><span>Close · 31 exilés · archive</span></span>
          </button>
        </nav>

        <p v-if="s1" class="pantheon__archive">
          Classement figé à la fin de la saison 1. Les collections sont gardées telles quelles : rien ne s’y joue plus.
        </p>

        <div class="pantheon__podium">
          <LadderStele v-for="entry in podium" :key="entry.player.userId" :player="entry.player" :place="entry.place" :tier-totals="totals" />
        </div>

        <div class="pantheon__layout">
          <!-- The list: a click opens the profile beside it -->
          <section class="board" aria-label="Classement">
            <header class="board__head">
              <span>Rang</span><span>Exilé</span><span>Cartes par rang</span><span>Complétion</span><span>Foils</span>
            </header>
            <ol class="board__rows">
              <li v-for="(row, index) in rows" :key="row.login">
                <button type="button" class="board__row" :class="{ 'is-picked': selected === index }" :aria-current="selected === index" @click="selected = index">
                  <span class="board__rank">{{ index + 1 }}</span>
                  <span class="board__who">
                    <span class="board__seal">{{ row.login[0]!.toUpperCase() }}</span>
                    <span class="board__name">{{ row.login }}</span>
                    <AscendancyEmblem v-if="!s1 && row.asc" :id="row.asc" :size="22" class="board__asc" />
                    <span v-if="!s1 && row.nb" class="board__nb" :title="`No Balls ${romans[row.nb]}`">NB {{ romans[row.nb] }}</span>
                    <span v-if="s1 && row.linked === false" class="board__unlinked">non rattaché</span>
                  </span>
                  <span class="board__bar" aria-hidden="true">
                    <i v-for="tier in 4" :key="tier" :class="`is-t${tier - 1}`" :style="{ width: `${share(row, tier - 1)}%` }" />
                  </span>
                  <span class="board__pct">{{ Math.floor(row.owned / total * 100) }} %<small>{{ row.owned }}/{{ total }}</small></span>
                  <span class="board__foils">✦ {{ row.foils }}</span>
                </button>
              </li>
            </ol>
          </section>

          <!-- The profile of the player picked -->
          <aside class="profile" :aria-label="`Fiche de ${picked.login}`">
            <RunicBox padding="md">
              <header class="profile__head">
                <span class="profile__seal">{{ picked.login[0]!.toUpperCase() }}</span>
                <div>
                  <h2 class="profile__name">{{ picked.login }}</h2>
                  <p class="profile__line">{{ selected + 1 }}<sup>{{ selected ? 'e' : 'er' }}</sup> {{ s1 ? 'de la saison 1' : 'du classement' }} · {{ Math.floor(picked.owned / total * 100) }} % du Registre</p>
                  <p class="profile__since">{{ s1 ? 'A joué la saison 1 du 14 au 31 décembre 2025' : 'Exilé depuis le 2 décembre 2026' }}</p>
                </div>
              </header>

              <div v-if="!s1" class="profile__plaques">
                <div class="plaque">
                  <AscendancyEmblem :id="picked.asc" :size="52" :hidden="!picked.asc" />
                  <div><span class="profile__kicker">Ascendance</span><b>{{ picked.asc ? ascendancyName[picked.asc] : 'Aucune' }}</b><small>{{ picked.asc ? ascendancyEpithet[picked.asc] : 'Pas encore sortie du Labyrinthe' }}</small></div>
                </div>
                <div class="plaque">
                  <span class="plaque__nb" :class="{ 'is-clean': !picked.nb }">{{ picked.nb ? romans[picked.nb] : '✓' }}</span>
                  <div><span class="profile__kicker">Vaal or No Balls</span><b>{{ picked.nb ? `No Balls ${romans[picked.nb]}` : 'Aucun malus' }}</b><small>{{ picked.nb ? 'Garde ses cartes au chaud' : 'Vaale sans trembler' }}</small></div>
                </div>
              </div>

              <div class="profile__section">
                <span class="profile__kicker">Registre par rang</span>
                <ul class="profile__tiers">
                  <li v-for="(tier, index) in (['T0', 'T1', 'T2', 'T3'] as const)" :key="tier">
                    <span class="profile__tier" :class="`is-t${index}`">{{ tier }}</span>
                    <span class="profile__track"><i :class="`is-t${index}`" :style="{ width: `${picked.t[index]! / totals[tier] * 100}%` }" /></span>
                    <span class="profile__count">{{ picked.t[index] }}<small>/{{ totals[tier] }}</small></span>
                  </li>
                </ul>
              </div>

              <div class="profile__section">
                <span class="profile__kicker">Ses plus belles pièces</span>
                <ul class="profile__showcase">
                  <li v-for="card in showcase" :key="card.uid"><div class="profile__card"><GameCard :card="card" :owned="true" :show-flavour="false" preview-only /></div></li>
                </ul>
              </div>

              <dl class="profile__feats" :class="{ 'is-pairs': feats.length === 4 }">
                <div v-for="[label, value] in feats" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
              </dl>

              <div class="profile__section">
                <span class="profile__kicker">Ses saisons</span>
                <ul class="profile__seasons">
                  <li :class="{ 'is-on': !s1 }"><b>Saison 2</b><span>{{ s1 ? '2e · 49 %' : `${selected + 1}e · ${Math.floor(picked.owned / total * 100)} %` }}</span></li>
                  <li :class="{ 'is-on': s1 }"><b>Saison 1</b><span>{{ s1 ? `${selected + 1}e · ${Math.floor(picked.owned / total * 100)} %` : '2e · 67 %' }}</span></li>
                </ul>
              </div>
              <RunicButton size="sm" variant="secondary" class="profile__open">Ouvrir son Coffre</RunicButton>
            </RunicBox>
          </aside>
        </div>
      </template>

      <!-- The Coffre, with its tab for season 1 -->
      <template v-else>
        <RunicHeader title="Ton Coffre" subtitle="Toutes tes cartes, saison par saison." class="pantheon__header" />
        <div class="vault-seasons">
          <RunicTabs v-model="coffreTab" label="Saisons" :tabs="[{ value: 's2', label: 'Saison 2 · en cours', count: 135 }, { value: 's1', label: 'Saison 1 · archive', count: 389 }]" />
        </div>
        <RunicBox padding="md" attached class="vault-s1">
          <div class="vault-s1__banner">
            <span class="vault-s1__mark">I</span>
            <div>
              <b>Ta collection de la saison 1, sous le nom orange_mecanique.</b>
              <span>Gardée telle qu’elle était à la fin de la saison : 389 cartes sur 505, 61 foils, 7 synthétisées. Elle ne se vaale plus et ne s’échange pas ; elle compte pour le classement de la saison 1.</span>
            </div>
            <dl class="vault-s1__ledger">
              <div><dt>Registre</dt><dd>77 %</dd></div>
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
.pantheon { padding-bottom: 4rem; }
.pantheon__header { margin-bottom: 1.2rem; }
.profile__kicker { display: block; color: #c9925a; font: 700 .64rem "Cinzel", serif; letter-spacing: .18em; text-transform: uppercase; }

.seasons { display: flex; gap: .8rem; justify-content: center; margin-bottom: 1.2rem; }
.season { display: flex; min-width: 300px; gap: .8rem; align-items: center; padding: .6rem 1.1rem .6rem .6rem; text-align: left; background: rgba(0, 0, 0, .35);
  border: 1px solid rgba(201, 146, 90, .22); border-radius: 4px; cursor: pointer; opacity: .7; transition: opacity .2s, border-color .2s; }
.season.is-on { opacity: 1; border-color: #c9925a; box-shadow: inset 0 0 0 1px rgba(240, 176, 106, .35), 0 0 22px rgba(175, 96, 37, .18);
  background: linear-gradient(180deg, rgba(60, 38, 22, .55), rgba(20, 14, 11, .8)); }
.season__mark { display: grid; width: 2.6rem; height: 2.6rem; place-items: center; color: #f0cf9a; border: 1px solid rgba(201, 146, 90, .55); border-radius: 50%; font: 700 1rem "Cinzel", serif; }
.season__text b { display: block; color: var(--text-strong); font: 700 .92rem "Cinzel", serif; }
.season__text span { color: var(--text-dim); font: italic .98rem "Crimson Text", serif; }
.pantheon__archive { max-width: 46rem; margin: 0 auto 1.2rem; color: #d8c8ad; font: italic 1.05rem/1.35 "Crimson Text", serif; text-align: center; }

.pantheon__podium { display: flex; gap: 1.4rem; align-items: flex-end; justify-content: center; margin-bottom: 1.6rem; zoom: .82; }

.pantheon__layout { display: grid; grid-template-columns: minmax(0, 1fr) 420px; gap: 1.4rem; align-items: start; }
.board { background: rgba(14, 11, 9, .85); border: 1px solid rgba(201, 146, 90, .2); border-radius: 4px; }
.board__head, .board__row { display: grid; grid-template-columns: 3rem minmax(0, 1.5fr) minmax(0, 1.2fr) 6.5rem 3.5rem; gap: 1rem; align-items: center; padding: 0 1rem; }
.board__head { height: 2.4rem; color: var(--text-dim); border-bottom: 1px solid rgba(201, 146, 90, .2); font: 700 .58rem "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.board__rows { margin: 0; padding: 0; list-style: none; }
.board__row { width: 100%; height: 3.1rem; color: inherit; text-align: left; background: none; border: 0; border-bottom: 1px solid rgba(201, 146, 90, .08); cursor: pointer; }
.board__row:hover { background: rgba(201, 146, 90, .06); }
.board__row.is-picked { background: linear-gradient(90deg, rgba(175, 96, 37, .28), rgba(175, 96, 37, .04)); box-shadow: inset 3px 0 0 #f0b06a; }
.board__rank { color: #f0cf9a; font: 700 1rem "Cinzel", serif; text-align: center; }
.board__who { display: flex; min-width: 0; gap: .55rem; align-items: center; }
.board__seal { display: grid; flex: none; width: 1.8rem; height: 1.8rem; place-items: center; color: #f0cf9a; background: rgba(0, 0, 0, .4); border: 1px solid rgba(201, 146, 90, .4); border-radius: 50%; font: 700 .75rem "Cinzel", serif; }
.board__name { overflow: hidden; color: var(--text-strong); font: 700 .85rem "Cinzel", serif; text-overflow: ellipsis; white-space: nowrap; }
.board__asc { flex: none; }
.board__nb { flex: none; padding: 0 .35rem; color: #ff9a7a; border: 1px solid rgba(220, 90, 60, .5); border-radius: 2px; font: 700 .6rem/1.5 "Cinzel", serif; }
.board__unlinked { color: #7f766a; font: italic .9rem "Crimson Text", serif; }
.board__bar { display: flex; height: .45rem; overflow: hidden; background: rgba(255, 255, 255, .06); border-radius: 1px; }
.board__bar i, .profile__track i { display: block; height: 100%; }
.is-t0 { --tc: #c9a227; } .is-t1 { --tc: #9c88b4; } .is-t2 { --tc: #7a98ab; } .is-t3 { --tc: #85858a; }
.board__bar i, .profile__track i { background: var(--tc); }
.board__pct { color: var(--text-strong); font: 700 .95rem "Cinzel", serif; text-align: right; }
.board__pct small { display: block; color: var(--text-dim); font: 400 .8rem "Crimson Text", serif; }
.board__foils { color: #f0cf9a; font: 700 .85rem "Cinzel", serif; text-align: right; }

.profile { position: sticky; top: 1rem; }
.profile__head { display: grid; grid-template-columns: auto 1fr; gap: 1rem; align-items: center; padding-bottom: 1rem; border-bottom: 1px solid rgba(201, 146, 90, .18); }
.profile__seal { display: grid; width: 4rem; height: 4rem; place-items: center; color: #f0cf9a; background: radial-gradient(circle, rgba(175, 96, 37, .35), rgba(0, 0, 0, .5)); border: 1px solid #c9925a; border-radius: 50%; font: 700 1.6rem "Cinzel", serif; }
.profile__name { margin: 0; color: var(--text-strong); font: 700 1.25rem "Cinzel", serif; word-break: break-all; }
.profile__line { margin: .1rem 0 0; color: #f0cf9a; font: 1.05rem "Crimson Text", serif; }
.profile__since { margin: 0; color: var(--text-dim); font: italic .95rem "Crimson Text", serif; }
.profile__plaques { display: grid; gap: .5rem; margin-top: 1rem; }
.plaque { display: grid; grid-template-columns: auto 1fr; gap: .6rem; align-items: center; padding: .6rem; background: rgba(0, 0, 0, .3); border: 1px solid rgba(201, 146, 90, .2); border-radius: 3px; }
.plaque b { display: inline; color: var(--text-strong); font: 700 .9rem "Cinzel", serif; }
.plaque b + small::before { content: " · "; }
.plaque small { color: var(--text-dim); font: italic .9rem "Crimson Text", serif; }
.plaque__nb { display: grid; width: 52px; height: 52px; place-items: center; color: #ff9a7a; background: radial-gradient(circle, rgba(160, 30, 10, .45), rgba(0, 0, 0, .5)); border: 1px solid rgba(220, 90, 60, .6); border-radius: 50%; font: 700 1.1rem "Cinzel", serif; }
.plaque__nb.is-clean { color: #9fd08a; background: radial-gradient(circle, rgba(60, 110, 40, .35), rgba(0, 0, 0, .5)); border-color: rgba(150, 190, 100, .5); }
.profile__section { margin-top: 1.1rem; }
.profile__tiers { display: grid; gap: .45rem; margin: .5rem 0 0; padding: 0; list-style: none; }
.profile__tiers li { display: grid; grid-template-columns: 2rem 1fr 4.2rem; gap: .6rem; align-items: center; }
.profile__tier { color: var(--tc); font: 700 .75rem "Cinzel", serif; }
.profile__track { height: .5rem; overflow: hidden; background: rgba(255, 255, 255, .06); border-radius: 1px; }
.profile__count { color: var(--text-strong); font: 700 .85rem "Cinzel", serif; text-align: right; }
.profile__count small { color: var(--text-dim); font-weight: 400; }
.profile__showcase { display: grid; grid-template-columns: repeat(5, 1fr); gap: .35rem; justify-items: center; margin: .55rem 0 0; padding: 0; list-style: none; }
.profile__card { width: 215px; zoom: .3; }
.profile__feats { display: grid; grid-template-columns: repeat(3, 1fr); gap: .4rem; margin: 1.1rem 0 0; }
.profile__feats.is-pairs { grid-template-columns: repeat(4, 1fr); }
.profile__feats div { padding: .45rem .5rem; text-align: center; background: rgba(0, 0, 0, .3); border: 1px solid rgba(201, 146, 90, .15); border-radius: 3px; }
.profile__feats dt { color: var(--text-dim); font: 700 .52rem "Cinzel", serif; letter-spacing: .12em; text-transform: uppercase; }
.profile__feats dd { margin: .1rem 0 0; color: var(--text-strong); font: 700 1.05rem "Cinzel", serif; }
.profile__seasons { display: grid; grid-template-columns: 1fr 1fr; gap: .4rem; margin: .5rem 0 0; padding: 0; list-style: none; }
.profile__seasons li { padding: .45rem .6rem; background: rgba(0, 0, 0, .25); border: 1px solid rgba(201, 146, 90, .15); border-radius: 3px; }
.profile__seasons li.is-on { border-color: rgba(240, 176, 106, .55); }
.profile__seasons b { display: block; color: var(--text-strong); font: 700 .75rem "Cinzel", serif; }
.profile__seasons span { color: var(--text-dim); font: .95rem "Crimson Text", serif; }
.profile__open { margin-top: 1.1rem; width: 100%; }

.vault-seasons { margin-top: .4rem; }
.vault-s1__banner { display: grid; grid-template-columns: auto 1fr auto; gap: 1rem; align-items: center; margin-bottom: 1.4rem; padding: .9rem 1.1rem;
  background: linear-gradient(90deg, rgba(60, 38, 22, .5), rgba(14, 11, 9, .4)); border: 1px solid rgba(201, 146, 90, .35); border-radius: 3px; }
.vault-s1__mark { display: grid; width: 3rem; height: 3rem; place-items: center; color: #f0cf9a; border: 1px solid #c9925a; border-radius: 50%; font: 700 1.2rem "Cinzel", serif; }
.vault-s1__banner b { display: block; color: var(--text-strong); font: 700 .95rem "Cinzel", serif; }
.vault-s1__banner span { color: var(--text-dim); font: 1.02rem/1.3 "Crimson Text", serif; }
.vault-s1__ledger { display: flex; gap: .4rem; margin: 0; }
.vault-s1__ledger div { min-width: 5.5rem; padding: .4rem .7rem; text-align: center; background: rgba(0, 0, 0, .35); border: 1px solid rgba(201, 146, 90, .25); border-radius: 3px; }
.vault-s1__ledger dt { color: var(--text-dim); font: 700 .55rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.vault-s1__ledger dd { margin: 0; color: var(--text-strong); font: 700 1.3rem "Cinzel", serif; }
.vault-s1__grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 1.4rem 1rem; margin: 0; padding: 0; list-style: none; }
</style>
