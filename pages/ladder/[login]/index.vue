<script setup lang="ts">
// The stele of an exile (sprint-001, design/classement-saisons.design): their blazon in a niche, their
// name carved, their rank and the seal of their Registre; their seasons as tabs; the case of their five
// finest pieces; their Registre by tier and their feats. ?season=1 opens their season 1.
import type { Card, CardTier } from '~/types/card'
import type { Stele, SteleCard } from '~/types/ladder'
import { ascendancyById } from '~/utils/ascendancies'
import { levelName } from '~/utils/noBalls'
import { eventCards } from '~/utils/eventCards'
import { setCards } from '~/utils/staticCardCatalog'

definePageMeta({ middleware: ['auth'] })

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const login = computed(() => String(route.params.login ?? ''))
const { data, error, refresh } = await useFetch<Stele>(() => `/api/sets/exiles/${encodeURIComponent(login.value)}`, {
  query: computed(() => (route.query.season ? { season: route.query.season } : {})),
  watch: [() => route.query.season],
})
useHead({ title: computed(() => t('ladder.stele.title', { login: data.value?.login ?? login.value })) })

const shown = computed(() => data.value?.seasons.find(season => season.number === data.value!.shown) ?? null)
const current = computed(() => data.value?.seasons.find(season => !season.archived) ?? null)
const romans = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
const roman = (n: number) => romans[n] ?? String(n)
const ordinal = (n: number) => `${n}${t(n === 1 ? 'ladder.ordinal.first' : 'ladder.ordinal.other')}`
const formatNumber = (n: number) => new Intl.NumberFormat(locale.value).format(n)
const choose = (number: number) => {
  void router.replace({ query: { ...route.query, season: current.value?.number === number ? undefined : String(number) } })
}

const ascendancy = computed(() => (shown.value?.ascendancy ? ascendancyById[shown.value.ascendancy] : null))
const TIERS = ['T0', 'T1', 'T2', 'T3'] as const
const segments = computed(() => TIERS.map(tier => ({ key: tier.toLowerCase(), total: shown.value?.tiers[tier].total ?? 0, owned: shown.value?.tiers[tier].owned ?? 0 })))

const byUid = new Map<number, Card>([...setCards, ...eventCards].map(card => [card.uid, card]))
const pieces = computed(() => (shown.value?.vitrine ?? []).flatMap(piece => {
  const card = byUid.get(piece.uid)
  return card ? [{ piece, card: { ...card, foil: piece.foil, synthesised: piece.synthesised, corrupted: piece.corrupted } as Card }] : []
}))
const events = computed(() => pieces.value.filter(({ piece }) => piece.event))
const finishOf = (piece: SteleCard) => piece.event ? t(`cards.finishes.${piece.event}.name`) : t(`cards.stack.variations.${piece.synthesised ? 'synthesised' : piece.corrupted ? 'corrupted' : piece.foil ? 'foil' : 'standard'}`)
const tierOf = (card: Card) => card.tier as CardTier

// The feats of the season shown: a closed season had no trades nor Temples
const feats = computed(() => {
  const value = shown.value?.feats
  if (!value) return []
  return (['vaals', 'synthesised', 'corrupted', 'trades', 'temples', 'boosters', 'copies'] as const)
    .filter(key => value[key] !== null && !(shown.value!.archived && key === 'corrupted'))
    .map(key => ({ key, label: t(`ladder.feats.${key}`), value: formatNumber(value[key] as number) }))
})
// The name the exile had in another season, when it differs
const otherName = computed(() => data.value?.seasons.find(season => season.number !== shown.value?.number && season.login.toLowerCase() !== shown.value?.login.toLowerCase()) ?? null)
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide stele-page">
      <nav class="crumbs" :aria-label="t('ladder.stele.back')">
        <NuxtLink :to="{ path: '/ladder', query: shown?.archived ? { season: shown.number } : {} }">{{ t('ladder.stele.back') }}</NuxtLink>
        <template v-if="shown"><span aria-hidden="true">›</span><span>{{ t('ladder.stele.seasonTab', { number: shown.number }) }}</span></template>
        <span aria-hidden="true">›</span><b>{{ data?.login ?? login }}</b>
      </nav>

      <RunicBox v-if="error || !shown" padding="lg" class="stele-page__state">
        <OutcomeSigil outcome="nothing" :size="52" />
        <h1 class="stele-page__state-title">{{ t('ladder.stele.errorTitle') }}</h1>
        <p>{{ t('ladder.stele.unknown') }}</p>
        <div class="stele-page__actions">
          <RunicButton to="/ladder" variant="secondary" size="sm">{{ t('ladder.stele.back') }}</RunicButton>
          <RunicButton v-if="error && error.statusCode !== 404" variant="secondary" size="sm" @click="refresh()">{{ t('ladder.retry') }}</RunicButton>
        </div>
      </RunicBox>

      <template v-else>
        <RunicBox padding="lg" class="stele">
          <div class="stele__hero">
            <figure class="stele__niche">
              <div class="stele__arch">
                <AscendancyEmblem v-if="!shown.archived" :id="shown.ascendancy" :size="132" :hidden="!shown.ascendancy" />
                <span v-else class="stele__numeral">{{ roman(shown.number) }}</span>
              </div>
              <figcaption v-if="!shown.archived">
                <b>{{ ascendancy ? t(ascendancy.nameKey) : t('ladder.glance.none') }}</b>
                <span v-if="ascendancy">{{ t(ascendancy.epithetKey) }}</span>
              </figcaption>
              <figcaption v-else><b>{{ shown.name }}</b><span>{{ t('ladder.stele.seasonTab', { number: shown.number }) }}</span></figcaption>
            </figure>

            <div class="stele__title">
              <span class="stele__kicker">{{ t('ladder.stele.season', { number: shown.number, name: shown.name }) }}</span>
              <h1 class="stele__name">{{ shown.login }}</h1>
              <div class="stele__fleuron" aria-hidden="true"><i /><span>◆</span><i /></div>
              <p class="stele__rank">
                {{ shown.archived
                  ? t('ladder.stele.rankArchived', { rank: ordinal(shown.rank), number: shown.number, percent: shown.completion })
                  : t('ladder.stele.rank', { rank: ordinal(shown.rank), percent: shown.completion }) }}
              </p>
              <p v-if="!shown.archived" class="stele__nb" :class="shown.noBalls ? 'is-nb' : 'is-clean'">
                {{ shown.noBalls ? levelName(t, shown.noBalls) : t('ladder.stele.noBallsClean') }}
              </p>
              <p v-if="otherName" class="stele__since">{{ t('ladder.stele.previousName', { number: otherName.number, login: otherName.login }) }}</p>
              <p v-else-if="!data!.linked" class="stele__since">{{ t('ladder.stele.noAccount', { number: shown.number }) }}</p>
            </div>

            <div class="stele__seal">
              <RegistrySeal :segments="segments" :caption="t('ladder.register.registry')" :size="172" />
            </div>
          </div>
        </RunicBox>

        <div v-if="data!.seasons.length > 1" class="stele__seasons" role="tablist" :aria-label="t('ladder.stele.seasonsLabel')">
          <button v-for="season in [...data!.seasons].reverse()" :key="season.number" type="button" role="tab" class="stele__season"
            :class="{ 'is-on': season.number === shown.number }" :aria-selected="season.number === shown.number" @click="choose(season.number)">
            <span>{{ roman(season.number) }}</span>
            <b>{{ t('ladder.stele.seasonTab', { number: season.number }) }}</b>
            <small>{{ t('ladder.stele.seasonLine', { rank: ordinal(season.rank), percent: season.completion }) }}</small>
          </button>
        </div>

        <!-- The case: the finest pieces, under the light -->
        <section class="case" :aria-label="t('ladder.stele.vitrine')">
          <h2 class="section-title"><i /><span>{{ t('ladder.stele.vitrine') }}</span><i /></h2>
          <ul v-if="pieces.length" class="case__shelf">
            <li v-for="{ piece, card } in pieces" :key="piece.uid" class="case__item">
              <div class="case__card"><GameCard :card="card" :owned="true" :show-flavour="false" /></div>
              <span class="case__label" :class="piece.event ? 'is-event' : `is-${tierOf(card).toLowerCase()}`">{{ t('ladder.stele.finish', { tier: piece.event ? t('cards.eventShort') : card.tier, finish: finishOf(piece) }) }}</span>
            </li>
          </ul>
          <p v-else class="case__empty">{{ t('ladder.stele.vitrineEmpty') }}</p>
          <div class="case__ledge" aria-hidden="true" />
        </section>

        <div class="stele__lower">
          <RunicBox padding="md">
            <h2 class="section-title section-title--left"><span>{{ t('ladder.stele.tiers') }}</span><i /></h2>
            <ul class="tiers">
              <li v-if="events.length" class="is-event">
                <span class="tiers__name">{{ t('cards.eventShort') }}</span>
                <span class="tiers__track"><i style="width: 100%" /></span>
                <span class="tiers__count"><b>{{ events.length }}</b></span>
              </li>
              <li v-for="(tier, index) in TIERS" :key="tier" :class="`is-t${index}`">
                <span class="tiers__name">{{ tier }}</span>
                <span class="tiers__track"><i :style="{ width: `${shown.tiers[tier].owned / Math.max(1, shown.tiers[tier].total) * 100}%` }" /></span>
                <span class="tiers__count"><b>{{ shown.tiers[tier].owned }}</b> / {{ shown.tiers[tier].total }}</span>
              </li>
            </ul>
            <p class="tiers__note">
              {{ t('ladder.stele.among') }}
              <b>{{ t('ladder.stele.counts.foils', { count: shown.foils }, shown.foils) }}</b>
              · <b>{{ t('ladder.stele.counts.synthesised', { count: shown.synthesised }, shown.synthesised) }}</b>
              <template v-if="!shown.archived"> · <b>{{ t('ladder.stele.counts.corrupted', { count: shown.corrupted }, shown.corrupted) }}</b></template>
            </p>
          </RunicBox>

          <RunicBox padding="md">
            <h2 class="section-title section-title--left"><span>{{ t('ladder.stele.feats') }}</span><i /></h2>
            <dl class="feats">
              <div v-for="feat in feats" :key="feat.key"><dt>{{ feat.label }}</dt><span aria-hidden="true" /><dd>{{ feat.value }}</dd></div>
            </dl>
          </RunicBox>
        </div>

        <!-- Their whole Coffre, read only -->
        <p class="stele__coffre">
          <NuxtLink :to="{ path: `/ladder/${encodeURIComponent(login)}/coffre`, query: shown.archived ? { season: shown.number } : {} }">{{ t('ladder.coffre.open') }} →</NuxtLink>
        </p>
      </template>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.stele-page { padding-bottom: 5rem; }
.is-event { --tc: #ffb54a; }
.is-t0 { --tc: #d4ad3a; } .is-t1 { --tc: #a48fc0; } .is-t2 { --tc: #7fa0b5; } .is-t3 { --tc: #8e8e93; }
.crumbs { display: flex; gap: .55rem; align-items: baseline; margin: 0 0 1rem; color: #7d705f; font: 1rem "Crimson Text", serif; }
.crumbs a { color: #d39a5f; text-decoration: none; }
.crumbs a:hover { text-decoration: underline; }
.crumbs b { color: var(--text-strong); font-weight: 600; }
.stele-page__state { display: grid; justify-items: center; gap: .8rem; max-width: 560px; margin: 3rem auto; color: var(--text-dim); font: 1.05rem "Crimson Text", serif; text-align: center; }
.stele-page__state-title { margin: 0; color: var(--text-strong); font: 700 1.3rem "Cinzel", serif; }
.stele-page__actions { display: flex; gap: .6rem; }

.stele__hero { display: grid; grid-template-columns: 230px minmax(0, 1fr) 230px; gap: 2rem; align-items: center; }
.stele__niche { display: grid; justify-items: center; gap: .7rem; margin: 0; }
.stele__arch { display: grid; width: 190px; height: 228px; place-items: center; background: radial-gradient(ellipse at 50% 38%, rgba(175, 96, 37, .3), rgba(0, 0, 0, .55) 70%);
  border: 1px solid rgba(201, 146, 90, .5); border-radius: 95px 95px 4px 4px; box-shadow: inset 0 0 0 5px rgba(0, 0, 0, .35), inset 0 0 0 6px rgba(201, 146, 90, .16), inset 0 -30px 40px rgba(0, 0, 0, .5); }
.stele__numeral { color: #f0cf9a; font: 700 5rem/1 "Cinzel", serif; text-shadow: 0 0 28px rgba(240, 150, 70, .45); }
.stele__niche figcaption { display: grid; justify-items: center; }
.stele__niche b { color: var(--text-strong); font: 700 .95rem "Cinzel", serif; letter-spacing: .05em; }
.stele__niche span { color: #d39a5f; font: italic 1rem "Crimson Text", serif; }
.stele__title { display: grid; justify-items: center; min-width: 0; text-align: center; }
.stele__kicker { color: #c9925a; font: 700 .68rem "Cinzel", serif; letter-spacing: .24em; text-transform: uppercase; }
.stele__name { max-width: 100%; margin: .35rem 0 0; color: var(--text-strong); font: 700 2.5rem/1.1 "Cinzel", serif; letter-spacing: .05em; text-shadow: 0 2px 0 rgba(0, 0, 0, .6); overflow-wrap: anywhere; }
.stele__fleuron { display: flex; width: min(340px, 100%); gap: .7rem; align-items: center; margin: .7rem 0 .8rem; color: #c9925a; font-size: .6rem; }
.stele__fleuron i { flex: 1; height: 1px; background: linear-gradient(90deg, transparent, rgba(201, 146, 90, .7)); }
.stele__fleuron i:last-child { background: linear-gradient(90deg, rgba(201, 146, 90, .7), transparent); }
.stele__rank { margin: 0; color: #e6d6bd; font: 1.25rem "Crimson Text", serif; }
.stele__nb { margin: .6rem 0 0; padding: .2rem .8rem; font: 1rem "Crimson Text", serif; border: 1px solid; }
.stele__nb.is-clean { color: #a8cf8f; border-color: rgba(150, 190, 100, .35); background: rgba(60, 90, 40, .15); }
.stele__nb.is-nb { color: #e88a6a; border-color: rgba(220, 90, 60, .45); background: rgba(110, 30, 20, .2); }
.stele__since { margin: .7rem 0 0; color: #7d705f; font: italic .98rem "Crimson Text", serif; }
.stele__seal { display: grid; justify-items: center; }

.stele__seasons { display: flex; gap: .6rem; justify-content: center; margin: 1.4rem 0 0; }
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

.case { position: relative; margin: 2.6rem 0; }
.case::before { content: ""; position: absolute; inset: 2.6rem 8% 0; background: radial-gradient(ellipse at 50% 0%, rgba(240, 170, 100, .12), transparent 65%); pointer-events: none; }
.case__shelf { position: relative; z-index: 1; display: flex; flex-wrap: wrap; gap: 2.2rem; justify-content: center; margin: 0; padding: 0 0 1.4rem; list-style: none; }
.case__item { display: grid; justify-items: center; gap: .9rem; }
.case__card { width: 215px; zoom: .86; }
.case__label { color: var(--tc); font: 700 .62rem "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.case__empty { margin: 0 0 1.4rem; color: var(--text-dim); font: italic 1.05rem "Crimson Text", serif; text-align: center; }
.case__ledge { height: 14px; margin: 0 6%; background: linear-gradient(180deg, #3a2c22, #17110d); border-top: 1px solid rgba(201, 146, 90, .55); box-shadow: 0 14px 24px rgba(0, 0, 0, .6); }

.stele__lower { display: grid; grid-template-columns: 1fr 1fr; gap: 1.4rem; }
.tiers { display: grid; gap: .85rem; margin: 0; padding: 0; list-style: none; }
.tiers li { display: grid; grid-template-columns: 3.6rem 1fr 5.5rem; gap: .9rem; align-items: center; }
.tiers__name { color: var(--tc); font: 700 .9rem "Cinzel", serif; }
.tiers__track { height: 7px; background: rgba(255, 255, 255, .05); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .4); }
.tiers__track i { display: block; height: 100%; background: linear-gradient(90deg, color-mix(in srgb, var(--tc) 60%, #000), var(--tc)); }
.tiers .is-event .tiers__track i { background: linear-gradient(90deg, #ffd98a, #e08a2c 52%, #c62a18); }
.tiers__count { color: var(--text-dim); font: 1rem "Crimson Text", serif; text-align: right; }
.tiers__count b { color: var(--text-strong); font: 700 1rem "Cinzel", serif; }
.tiers__note { margin: 1.1rem 0 0; color: var(--text-dim); font: italic 1.02rem "Crimson Text", serif; }
.tiers__note b { color: #e6d6bd; font-style: normal; font-weight: 600; }
.feats { display: grid; gap: .55rem; margin: 0; }
.feats div { display: grid; grid-template-columns: auto 1fr auto; gap: .6rem; align-items: baseline; }
.feats dt { color: #d8c8ad; font: 1.05rem "Crimson Text", serif; }
.feats div > span { border-bottom: 1px dotted rgba(201, 146, 90, .35); transform: translateY(-.25rem); }
.feats dd { margin: 0; color: var(--text-strong); font: 700 1.05rem "Cinzel", serif; }
.stele__coffre { margin: 1.6rem 0 0; text-align: center; }
.stele__coffre a { color: #d39a5f; font: italic 1.1rem "Crimson Text", serif; text-decoration: none; }
.stele__coffre a:hover { color: #f0cf9a; text-decoration: underline; }

@media (max-width: 960px) {
  .stele__hero { grid-template-columns: 1fr; justify-items: center; }
  .stele__lower { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .stele__name { font-size: 1.7rem; }
  .case__card { zoom: .62; }
  .case__shelf { gap: 1rem; }
}
</style>
