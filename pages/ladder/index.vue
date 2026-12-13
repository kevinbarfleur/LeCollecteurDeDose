<script setup lang="ts">
// The Panthéon (sprint-001, design/classement-saisons.design): the seasons as chapters under the title,
// the podium between two plaques (the season; your place), then one register under the blazons of the
// ascendancies. A hover lifts the glance of an exile; a click opens their stele (pages/ladder/[login].vue).
// The current season by default; ?season=1 for the archive of season 1.
import type { LadderExile, SeasonInfo, SeasonLadder } from '~/types/ladder'
import { rankLadder } from '~/utils/ladderOrder'
import { levelName } from '~/utils/noBalls'

definePageMeta({ middleware: ['auth'] })

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const { cardSets, setsLiveAltar } = useRuntimeConfig().public
const seasonPending = cardSets && !setsLiveAltar
useHead({ title: t('meta.ladder.title') })
const { user } = useUserSession()

const data = ref<SeasonLadder | null>(null)
const loading = ref(false)
const failed = ref(false)
const askedSeason = computed(() => (route.query.season ? Number(route.query.season) : undefined))
async function load() {
  if (seasonPending) return
  loading.value = true
  failed.value = false
  try {
    data.value = await $fetch<SeasonLadder>('/api/sets/ladder', { query: askedSeason.value ? { season: askedSeason.value } : {} })
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(askedSeason, load)

const season = computed(() => data.value?.season)
const archived = computed(() => Boolean(season.value?.archived))
const total = computed(() => data.value?.globalStats.totalUniqueCards ?? 0)
const romans = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
const roman = (n: number) => romans[n] ?? String(n)
const monthYear = (date: string) => new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric' }).format(new Date(date))
const longDate = (date: string) => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(date))
const period = (entry: SeasonInfo) => [entry.startedOn, entry.endedOn].filter(Boolean).map(date => monthYear(date!)).join(' – ')
const chooseSeason = (entry: SeasonInfo) => {
  const current = !entry.archived
  void router.replace({ query: { ...route.query, season: current ? undefined : String(entry.number) } })
}
const formatNumber = (n: number) => new Intl.NumberFormat(locale.value).format(n)
const ordinal = (n: number) => t(n === 1 ? 'ladder.ordinal.first' : 'ladder.ordinal.other')

// The order: each tab its measure, ties broken the same way everywhere (utils/ladderOrder.ts)
const measures = { completion: 'uniqueCards', t0: 't0Count', foils: 'foilCount', total: 'totalCards' } as const
const sort = ref<keyof typeof measures>('completion')
const sortTabs = computed(() => [
  { value: 'completion', label: t('ladder.sort.completion') },
  { value: 't0', label: t('ladder.sort.t0') },
  { value: 'foils', label: t('ladder.sort.foils') },
  { value: 'total', label: t('ladder.sort.total') },
])
const ranked = computed(() => rankLadder((data.value?.players ?? []).map(player => ({ ...player })), measures[sort.value]))
const search = ref('')
const listed = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return needle ? ranked.value.filter(player => player.twitchUsername.toLowerCase().includes(needle)) : ranked.value
})
const podium = computed(() => {
  if (search.value.trim()) return []
  const [first, second, third] = ranked.value
  if (!third) return [first, second].filter(Boolean).map((player, index) => ({ player: player!, place: (index + 1) as 1 | 2 | 3 }))
  return [{ player: second!, place: 2 as const }, { player: first!, place: 1 as const }, { player: third, place: 3 as const }]
})

// Your place, and who stands just before you on the cards owned
const isMe = (player: LadderExile) => Boolean(user.value?.id) && player.userId === String(user.value?.id)
const me = computed(() => ranked.value.find(isMe) ?? null)
const ahead = computed(() => {
  if (!me.value || sort.value !== 'completion') return null
  return [...ranked.value].reverse().find(player => player.uniqueCards > me.value!.uniqueCards) ?? null
})
const gap = computed(() => (ahead.value && me.value ? ahead.value.uniqueCards - me.value.uniqueCards + 1 : 0))

const shares = (player: LadderExile) => (['t0Count', 't1Count', 't2Count', 't3Count'] as const)
  .map((key, index) => ({ index, width: `${player[key] / Math.max(1, total.value) * 100}%` }))
const steleOf = (player: LadderExile) => ({ path: `/ladder/${encodeURIComponent(player.twitchUsername)}`, query: archived.value ? { season: season.value!.number } : {} })

// The glance follows the pointer, on screens that have one
const lifted = ref<string | null>(null)
const canHover = ref(false)
onMounted(() => { canHover.value = window.matchMedia('(hover: hover) and (min-width: 900px)').matches })
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide pantheon">
      <RunicHeader :title="t('ladder.title')" :subtitle="archived && season ? t('ladder.seasons.subtitleArchived', { number: season.number }) : t('ladder.subtitle')" class="pantheon__header" />

      <!-- The seasons, as chapters -->
      <nav v-if="data && data.seasons.length > 1" class="chapters" :aria-label="t('ladder.seasons.label')">
        <template v-for="(entry, index) in data.seasons" :key="entry.number">
          <span v-if="index" class="chapters__gem" aria-hidden="true">◆</span>
          <button type="button" class="chapter" :class="{ 'is-on': entry.number === season?.number }" :aria-pressed="entry.number === season?.number" @click="chooseSeason(entry)">
            <span class="chapter__numeral">{{ roman(entry.number) }}</span>
            <span class="chapter__text">
              <b>{{ entry.name }}</b>
              <small>{{ entry.archived ? t('ladder.seasons.archive', { period: period(entry) }) : t('ladder.seasons.current') }}</small>
            </span>
          </button>
        </template>
      </nav>

      <div v-if="loading && !data" class="pantheon__state" aria-busy="true"><p>{{ t('ladder.loading') }}</p></div>

      <RunicBox v-else-if="failed" padding="lg" class="pantheon__state">
        <OutcomeSigil outcome="destroyed" :size="52" />
        <h2 class="pantheon__state-title">{{ t('ladder.errorTitle') }}</h2>
        <p>{{ t('ladder.errorText') }}</p>
        <RunicButton variant="secondary" size="sm" @click="load">{{ t('ladder.retry') }}</RunicButton>
      </RunicBox>

      <RunicBox v-else-if="seasonPending || (data && !data.players.length)" padding="lg" class="pantheon__state">
        <h2 class="pantheon__state-title">{{ t(seasonPending ? 'ladder.seasonTitle' : 'ladder.waitingTitle') }}</h2>
        <p>{{ t(seasonPending ? 'ladder.seasonText' : 'ladder.waitingText') }}</p>
        <div class="pantheon__actions">
          <RunicButton href="https://www.twitch.tv/les_doseurs" variant="twitch" icon="twitch" size="sm">{{ t('ladder.waitingCta') }}</RunicButton>
          <RunicButton to="/collection" variant="secondary" size="sm">{{ t('home.cta.collection') }}</RunicButton>
        </div>
      </RunicBox>

      <template v-else-if="data">
        <!-- The podium, between the season and your place -->
        <section class="hall" :class="{ 'is-searching': !podium.length }">
          <aside class="plaque plaque--season">
            <span class="plaque__kicker">{{ archived ? t('ladder.hall.seasonArchived', { number: data.season.number }) : t('ladder.hall.season') }}</span>
            <dl class="plaque__ledger">
              <div><dt>{{ t('ladder.hall.exiles') }}</dt><dd>{{ formatNumber(data.globalStats.totalPlayers) }}</dd></div>
              <div><dt>{{ t('ladder.hall.copies') }}</dt><dd>{{ formatNumber(data.globalStats.totalCardsDistributed) }}</dd></div>
              <div><dt>{{ t('ladder.hall.registry') }}</dt><dd>{{ formatNumber(total) }}</dd></div>
            </dl>
            <p v-if="archived && data.season.endedOn" class="plaque__note">{{ t('ladder.hall.frozen', { date: longDate(data.season.endedOn) }) }}</p>
          </aside>

          <div v-if="podium.length" class="hall__podium" :aria-label="t('ladder.podium')">
            <NuxtLink v-for="entry in podium" :key="entry.player.userId" :to="steleOf(entry.player)" class="hall__stele">
              <LadderStele :player="entry.player" :place="entry.place" :tier-totals="data.tierTotals" :current="isMe(entry.player)" />
            </NuxtLink>
          </div>

          <aside class="plaque plaque--place">
            <span class="plaque__kicker">{{ t('ladder.myPlace') }}</span>
            <template v-if="me">
              <p class="plaque__rank">{{ me.rank }}<sup>{{ ordinal(me.rank) }}</sup></p>
              <p class="plaque__line">
                <template v-if="archived">{{ t('ladder.hall.archivedAs', { login: me.twitchUsername }) }}</template>
                <template v-else>{{ t('ladder.hall.placeLine', { count: formatNumber(data.globalStats.totalPlayers), percent: me.completionPercent }) }}</template>
              </p>
              <p class="plaque__goal">
                <template v-if="archived">{{ t('ladder.hall.archivedHint', { number: data.season.number }) }}</template>
                <template v-else-if="ahead">{{ t('ladder.hall.goal', { count: gap, login: ahead.twitchUsername }, gap) }}</template>
                <template v-else-if="me.rank === 1">{{ t('ladder.hall.leading') }}</template>
              </p>
            </template>
            <p v-else class="plaque__goal plaque__goal--alone">{{ archived ? t('ladder.hall.absent') : t('ladder.hall.absentCurrent') }}</p>
          </aside>
        </section>

        <!-- The register -->
        <section class="register" :aria-label="t('ladder.roll')">
          <header class="register__bar">
            <div class="register__sorts" role="tablist" :aria-label="t('ladder.sort.label')">
              <button v-for="tab in sortTabs" :key="tab.value" type="button" role="tab" class="register__sort" :class="{ 'is-on': sort === tab.value }"
                :aria-selected="sort === tab.value" @click="sort = tab.value as keyof typeof measures">{{ tab.label }}</button>
            </div>
            <details class="register__rules">
              <summary><span aria-hidden="true">?</span>{{ t('ladder.rules.toggle') }}</summary>
              <div class="register__rules-panel">
                <p>{{ t('ladder.rules.measure') }}</p>
                <p>{{ t('ladder.rules.ties') }}</p>
                <p>{{ t('ladder.rules.equal') }}</p>
              </div>
            </details>
            <label class="register__search">
              <span aria-hidden="true">⌕</span>
              <input v-model="search" type="search" :placeholder="t('ladder.search.placeholder')" :aria-label="t('ladder.search.placeholder')" />
            </label>
          </header>

          <div class="register__head" aria-hidden="true">
            <span>{{ t('ladder.columns.rank') }}</span><span>{{ t('ladder.register.exile') }}</span>
            <span>{{ t('ladder.register.registry') }}</span><span class="is-right">{{ t('ladder.columns.foils') }}</span>
          </div>
          <ol v-if="listed.length" class="register__rows">
            <li v-for="player in listed" :key="player.userId" class="ladder-row" :class="{ 'is-me': isMe(player), 'is-lifted': lifted === player.userId }"
              @mouseenter="canHover && (lifted = player.userId)" @mouseleave="lifted = null">
              <NuxtLink :to="steleOf(player)" class="ladder-row__line">
                <span class="ladder-row__rank">{{ player.rank }}</span>
                <span class="ladder-row__who">
                  <span class="ladder-row__blazon">
                    <AscendancyEmblem v-if="player.ascendancy" :id="player.ascendancy" :size="34" />
                    <span v-else class="ladder-row__seal">{{ player.twitchUsername[0]?.toUpperCase() }}</span>
                  </span>
                  <span class="ladder-row__name">{{ player.twitchUsername }}</span>
                  <span v-if="isMe(player)" class="ladder-row__me">{{ t('ladder.register.me') }}</span>
                  <span v-if="player.noBalls" class="ladder-row__nb">{{ levelName(t, player.noBalls) }}</span>
                  <span v-if="!player.linked" class="ladder-row__unlinked" :title="t('ladder.register.unlinkedTitle')">{{ t('ladder.register.unlinked') }}</span>
                </span>
                <span class="ladder-row__registry">
                  <span class="ladder-row__gauge" aria-hidden="true">
                    <i v-for="share in shares(player)" :key="share.index" :class="`is-t${share.index}`" :style="{ width: share.width }" />
                  </span>
                  <span class="ladder-row__pct">{{ player.completionPercent }} %</span>
                </span>
                <span class="ladder-row__foils">✦ {{ player.foilCount }}</span>
              </NuxtLink>
              <ExileGlance v-if="lifted === player.userId" :exile="player" :season="data.season.number" :archived="archived" :total="total" :tier-totals="data.tierTotals" />
            </li>
          </ol>
          <p v-else class="register__empty">{{ t('ladder.emptyFiltered') }}</p>
        </section>
      </template>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.pantheon { padding-bottom: 5rem; }
.pantheon__header { margin-bottom: 0; }
.is-t0 { --tc: #d4ad3a; } .is-t1 { --tc: #a48fc0; } .is-t2 { --tc: #7fa0b5; } .is-t3 { --tc: #8e8e93; }

.chapters { display: flex; width: max-content; max-width: 100%; align-items: center; margin: 1.5rem auto 2.6rem; padding: .35rem;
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
.chapter:focus-visible { outline: 1px solid #f0b06a; outline-offset: -4px; }
.chapters__gem { color: #7a5a3a; font-size: .6rem; }

.pantheon__state { display: grid; justify-items: center; gap: .8rem; max-width: 560px; margin: 3rem auto; color: var(--text-dim); font: 1.05rem "Crimson Text", serif; text-align: center; }
.pantheon__state-title { margin: 0; color: var(--text-strong); font: 700 1.3rem "Cinzel", serif; }
.pantheon__actions { display: flex; gap: .6rem; }

.hall { display: grid; grid-template-columns: 1fr auto 1fr; gap: 2.4rem; align-items: end; margin-bottom: 3rem; }
.hall.is-searching { grid-template-columns: 1fr 1fr; }
.hall__podium { display: flex; gap: 1.2rem; align-items: flex-end; zoom: .86; }
.hall__stele { color: inherit; text-decoration: none; transition: transform .25s ease, filter .25s ease; }
.hall__stele:hover { filter: brightness(1.12); transform: translateY(-4px); }
.plaque { position: relative; box-sizing: border-box; width: 260px; min-height: 236px; padding: 1.3rem 1.4rem 1.2rem;
  background: linear-gradient(180deg, rgba(34, 26, 21, .92), rgba(15, 12, 10, .95)); border: 1px solid rgba(201, 146, 90, .32);
  box-shadow: inset 0 0 0 4px rgba(0, 0, 0, .35), inset 0 0 0 5px rgba(201, 146, 90, .12); }
.plaque::before { content: ""; position: absolute; top: -1px; left: 50%; width: 46px; height: 3px; background: #c9925a; transform: translateX(-50%); }
.plaque--season { justify-self: end; text-align: right; }
.plaque--place { justify-self: start; }
.plaque__kicker { display: block; margin-bottom: .7rem; color: #c9925a; font: 700 .66rem "Cinzel", serif; letter-spacing: .22em; text-transform: uppercase; }
.plaque__ledger { display: grid; gap: .55rem; margin: 0; }
.plaque__ledger div { display: grid; }
.plaque__ledger dt { color: var(--text-dim); font: italic .95rem "Crimson Text", serif; }
.plaque__ledger dd { margin: 0; color: var(--text-strong); font: 700 1.5rem/1.1 "Cinzel", serif; }
.plaque__note { margin: .8rem 0 0; color: #b8a68b; font: italic .95rem/1.3 "Crimson Text", serif; }
.plaque__rank { margin: 0; color: #f0cf9a; font: 700 3.4rem/1 "Cinzel", serif; text-shadow: 0 0 22px rgba(240, 150, 70, .35); }
.plaque__rank sup { margin-left: .08em; font: italic 600 .5em "Crimson Text", serif; }
.plaque__line { margin: .35rem 0 0; color: var(--text-dim); font: 1.02rem "Crimson Text", serif; }
.plaque__goal { margin: .7rem 0 0; padding-top: .7rem; color: #cbb89b; border-top: 1px solid rgba(201, 146, 90, .18); font: italic 1rem/1.3 "Crimson Text", serif; }
.plaque__goal:empty { display: none; }
.plaque__goal--alone { margin: 0; padding: 0; border: 0; }

.register { max-width: 1120px; margin: 0 auto; }
.register__bar { display: flex; flex-wrap: wrap; gap: 1rem 1.6rem; align-items: center; margin-bottom: 1rem; }
.register__sorts { display: flex; gap: 1.6rem; }
.register__sort { position: relative; padding: .3rem 0; color: #8d8170; background: none; border: 0; font: 700 .74rem "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; cursor: pointer; }
.register__sort:hover { color: #c8b9a2; }
.register__sort.is-on { color: #f0cf9a; }
.register__sort.is-on::after { content: ""; position: absolute; right: 15%; bottom: -2px; left: 15%; height: 2px; background: linear-gradient(90deg, transparent, #f0b06a, transparent); }
.register__rules { position: relative; }
.register__rules summary { display: flex; gap: .45rem; align-items: center; color: #8d8170; font: italic .98rem "Crimson Text", serif; list-style: none; cursor: pointer; }
.register__rules summary::-webkit-details-marker { display: none; }
.register__rules summary span { display: grid; width: 1.15rem; height: 1.15rem; place-items: center; color: #c9925a; border: 1px solid rgba(201, 146, 90, .5); border-radius: 50%; font: 700 .62rem "Cinzel", serif; font-style: normal; }
.register__rules-panel { position: absolute; z-index: 25; top: 1.8rem; left: 0; width: 420px; padding: .9rem 1.1rem; color: var(--text-dim); background: #18120f;
  border: 1px solid rgba(201, 146, 90, .45); box-shadow: 0 18px 40px rgba(0, 0, 0, .6); font: 1rem/1.35 "Crimson Text", serif; }
.register__rules-panel p { margin: 0 0 .5rem; } .register__rules-panel p:last-child { margin: 0; }
.register__search { display: flex; gap: .5rem; align-items: center; width: 260px; margin-left: auto; padding: .35rem .8rem; color: #8d8170; background: rgba(0, 0, 0, .35); border-bottom: 1px solid rgba(201, 146, 90, .4); }
.register__search input { width: 100%; color: var(--text-strong); background: none; border: 0; outline: none; font: 1rem "Crimson Text", serif; }
.register__search input::placeholder { color: #6d6458; font-style: italic; }
.register__search:focus-within { border-color: #f0b06a; }
.register__head, .ladder-row__line { display: grid; grid-template-columns: 4.2rem minmax(0, 1.25fr) minmax(0, 1fr) 4.5rem; gap: 1.4rem; align-items: center; padding: 0 1.4rem; }
.register__head { padding-bottom: .6rem; color: #7d705f; border-bottom: 1px solid rgba(201, 146, 90, .35); font: 700 .58rem "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.register__head .is-right { text-align: right; }
.register__rows { margin: 0; padding: 0; list-style: none; }
.register__empty { padding: 2.4rem 1rem; color: var(--text-dim); font: italic 1.05rem "Crimson Text", serif; text-align: center; }
.ladder-row { position: relative; }
.ladder-row__line { height: 4rem; color: inherit; text-decoration: none; border-bottom: 1px solid rgba(201, 146, 90, .09); transition: background .2s; }
.ladder-row__line:hover, .ladder-row.is-lifted .ladder-row__line { background: linear-gradient(90deg, rgba(175, 96, 37, .16), rgba(175, 96, 37, .02) 70%); }
.ladder-row__line:focus-visible { outline: 1px solid #f0b06a; outline-offset: -1px; }
.ladder-row.is-me .ladder-row__line { background: linear-gradient(90deg, rgba(175, 96, 37, .3), rgba(175, 96, 37, .05)); box-shadow: inset 3px 0 0 #f0b06a; }
.ladder-row__rank { color: #c9b291; font: 700 1.15rem "Cinzel", serif; font-variant-numeric: tabular-nums; text-align: center; }
.ladder-row:nth-child(-n + 3) .ladder-row__rank { color: #f0cf9a; }
.ladder-row__who { display: flex; min-width: 0; gap: .85rem; align-items: center; }
.ladder-row__blazon { display: grid; flex: none; width: 34px; height: 34px; place-items: center; }
.ladder-row__seal { display: grid; width: 30px; height: 30px; place-items: center; color: #b8a68b; border: 1px solid rgba(201, 146, 90, .35); border-radius: 50%; font: 700 .78rem "Cinzel", serif; }
.ladder-row__name { overflow: hidden; color: var(--text-strong); font: 700 .98rem "Cinzel", serif; letter-spacing: .02em; text-overflow: ellipsis; white-space: nowrap; }
.ladder-row__me { color: #f0b06a; font: italic 1rem "Crimson Text", serif; }
.ladder-row__nb { flex: none; color: #e07a5a; font: 700 .6rem "Cinzel", serif; letter-spacing: .12em; text-transform: uppercase; }
.ladder-row__unlinked { overflow: hidden; color: #7f766a; font: italic .92rem "Crimson Text", serif; text-overflow: ellipsis; white-space: nowrap; }
.ladder-row__registry { display: grid; grid-template-columns: minmax(0, 1fr) 3.4rem; column-gap: .9rem; align-items: center; }
.ladder-row__gauge { display: flex; height: 5px; overflow: hidden; background: rgba(255, 255, 255, .05); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .4); }
.ladder-row__gauge i { display: block; height: 100%; background: var(--tc); }
.ladder-row__pct { color: var(--text-strong); font: 700 1rem "Cinzel", serif; text-align: right; }
.ladder-row__foils { color: #f0cf9a; font: 700 .92rem "Cinzel", serif; text-align: right; }

@media (max-width: 1100px) {
  .hall { grid-template-columns: 1fr 1fr; }
  .hall__podium { grid-column: 1 / -1; grid-row: 1; justify-content: center; }
  .plaque--season, .plaque--place { justify-self: stretch; width: auto; min-height: 0; }
}
@media (max-width: 720px) {
  .chapter { padding: .4rem .7rem; }
  .chapter__text small { display: none; }
  .hall { grid-template-columns: 1fr; gap: 1rem; }
  .hall__podium { zoom: .6; }
  .register__search { width: 100%; margin: 0; }
  .register__head { display: none; }
  .register__head, .ladder-row__line { grid-template-columns: 2.4rem minmax(0, 1fr) 3.2rem; gap: .7rem; padding: 0 .6rem; }
  .ladder-row__gauge, .ladder-row__nb, .ladder-row__unlinked { display: none; }
  .ladder-row__registry { display: block; }
  .ladder-row__foils { display: none; }
}
</style>
