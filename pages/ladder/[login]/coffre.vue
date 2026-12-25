<script setup lang="ts">
// The Coffre of an exile, read only (sprint-001), opened from their stele: their cards of a season by
// tier, with a search, in the grid of the Coffre. ?season=1 for their season 1.
import type { Card } from '~/types/card'
import type { ExileCoffre } from '~/server/api/sets/exiles/[login]/cards.get'
import { rarityOf, useCardGrouping, type Rarity } from '~/composables/useCardGrouping'
import { claimedCards } from '~/utils/eventCards'
import { setCards } from '~/utils/staticCardCatalog'
import SeasonChapters from '~/components/ladder/SeasonChapters.vue'

definePageMeta({ middleware: ['auth'] })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const login = computed(() => String(route.params.login ?? ''))
const { data, error, status } = await useFetch<ExileCoffre>(() => `/api/sets/exiles/${encodeURIComponent(login.value)}/cards`, {
  query: computed(() => (route.query.season ? { season: route.query.season } : {})),
  watch: [() => route.query.season],
})
useHead({ title: computed(() => t('ladder.coffre.title', { login: data.value?.login ?? login.value })) })

const current = computed(() => data.value?.seasons.find(season => !season.archived)?.number)
function chooseSeason(number: number) {
  void router.replace({ query: { ...route.query, season: number === current.value ? undefined : String(number) } })
}
const seasonQuery = computed(() => (data.value?.season.archived ? { season: data.value.season.number } : {}))

// Their copies, one card each, as the Coffre lists them
const byUid = new Map(setCards.map(card => [card.uid, card]))
const copies = computed<Card[]>(() => [...claimedCards(data.value?.events), ...(data.value?.cards ?? []).flatMap((row) => {
  const card = byUid.get(row.uid)
  if (!card) return []
  return [
    ...Array.from({ length: row.normal }, (_, i) => ({ ...card, foil: false, instanceId: `${row.uid}-normal-${i}` })),
    ...Array.from({ length: row.foil }, (_, i) => ({ ...card, foil: true, instanceId: `${row.uid}-foil-${i}` })),
    ...Array.from({ length: row.synthesised }, (_, i) => ({ ...card, foil: true, synthesised: true, instanceId: `${row.uid}-synthesised-${i}` })),
    ...Array.from({ length: row.corrupted }, (_, i) => ({ ...card, corrupted: true, instanceId: `${row.uid}-corrupted-${i}` })),
  ] as Card[]
})])

const TIERS = ['T0', 'T1', 'T2', 'T3'] as const
const tier = ref<'all' | Rarity>('all')
const search = ref('')
const shown = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return copies.value.filter(card => (tier.value === 'all' || rarityOf(card) === tier.value) && (!needle || card.name.toLowerCase().includes(needle)))
})
const { groupedCards } = useCardGrouping(shown)
const { groupedCards: allGroups } = useCardGrouping(copies)
const events = computed(() => allGroups.value.filter(group => group.event).length)
const tierTabs = computed(() => [
  { value: 'all', label: t('collection.vault.tabAll'), count: allGroups.value.length },
  ...(events.value ? [{ value: 'event', label: t('cards.eventShort'), color: 'event', count: events.value }] : []),
  ...TIERS.map(entry => ({ value: entry, label: entry, color: entry.toLowerCase(), count: allGroups.value.filter(group => rarityOf(group) === entry).length })),
])
const ordinal = (n: number) => `${n}${t(n === 1 ? 'ladder.ordinal.first' : 'ladder.ordinal.other')}`
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide exile-vault">
      <nav class="crumbs" :aria-label="t('ladder.stele.back')">
        <NuxtLink :to="{ path: '/ladder', query: seasonQuery }">{{ t('ladder.stele.back') }}</NuxtLink>
        <span aria-hidden="true">›</span>
        <NuxtLink :to="{ path: `/ladder/${encodeURIComponent(login)}`, query: seasonQuery }">{{ data?.login ?? login }}</NuxtLink>
        <span aria-hidden="true">›</span><b>{{ t('ladder.coffre.crumb') }}</b>
      </nav>

      <RunicBox v-if="error" padding="lg" class="exile-vault__state">
        <h1 class="exile-vault__state-title">{{ t('ladder.stele.errorTitle') }}</h1>
        <p>{{ t('ladder.stele.unknown') }}</p>
        <RunicButton to="/ladder" variant="secondary" size="sm">{{ t('ladder.stele.back') }}</RunicButton>
      </RunicBox>

      <template v-else-if="data">
        <RunicHeader :title="t('ladder.coffre.title', { login: data.login })"
          :subtitle="t('ladder.coffre.subtitle', { number: data.season.number, rank: ordinal(data.rank), percent: data.completion, owned: data.owned, total: data.total })" />
        <SeasonChapters v-if="data.seasons.length > 1" :seasons="data.seasons" :model-value="data.season.number" @update:model-value="chooseSeason" />

        <section class="exile-vault__main" :aria-label="t('ladder.coffre.title', { login: data.login })">
          <div class="exile-vault__head">
            <RunicTabs v-model="tier" :tabs="tierTabs" :label="t('collection.vault.tabsLabel')" />
            <div class="exile-vault__search">
              <RunicInput v-model="search" :placeholder="t('catalogue.search.placeholder')" icon="search" size="md" clearable />
            </div>
          </div>
          <RunicBox padding="md" attached>
            <CardGrid virtual :grouped-cards="groupedCards" :is-loading="status === 'pending'"
              :empty-message="search || tier !== 'all' ? t('ladder.coffre.emptyFiltered') : t('ladder.coffre.empty')" />
          </RunicBox>
        </section>
      </template>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.exile-vault { padding-bottom: 5rem; }
.crumbs { display: flex; gap: .55rem; align-items: baseline; margin: 0 0 1rem; color: #7d705f; font: 1rem "Crimson Text", serif; }
.crumbs a { color: #d39a5f; text-decoration: none; }
.crumbs a:hover { text-decoration: underline; }
.crumbs b { color: var(--text-strong); font-weight: 600; }
.exile-vault__state { display: grid; justify-items: center; gap: .8rem; max-width: 560px; margin: 3rem auto; color: var(--text-dim); font: 1.05rem "Crimson Text", serif; text-align: center; }
.exile-vault__state-title { margin: 0; color: var(--text-strong); font: 700 1.3rem "Cinzel", serif; }
.exile-vault__main { margin-top: 1.4rem; }
.exile-vault__head { display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-end; justify-content: space-between; }
.exile-vault__search { width: 320px; max-width: 100%; margin-bottom: .5rem; }
</style>
