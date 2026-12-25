<script setup lang="ts">
// The glance of the Panthéon (pages/ladder/index.vue): a plaque lifted beside the name hovered, with
// what the line already knows (ascendancy, No Balls, the Registre by tier) and three of the exile's
// finest pieces, read from their stele once and kept for the visit.
import type { Card, CardTier } from '~/types/card'
import type { LadderExile, Stele } from '~/types/ladder'
import { ascendancyById } from '~/utils/ascendancies'
import { levelName } from '~/utils/noBalls'
import { eventCards } from '~/utils/eventCards'
import { setCards } from '~/utils/staticCardCatalog'

const props = defineProps<{ exile: LadderExile, season: number, archived: boolean, total: number, tierTotals: Record<CardTier, number> }>()
const { t } = useI18n()

const cache = useState<Record<string, Stele['seasons'][number]['vitrine']>>('ladder-glances', () => ({}))
const key = computed(() => `${props.season}:${props.exile.twitchUsername.toLowerCase()}`)
const pieces = computed(() => (cache.value[key.value] ?? []).slice(0, 3))
onMounted(async () => {
  if (cache.value[key.value]) return
  try {
    const stele = await $fetch<Stele>(`/api/sets/exiles/${encodeURIComponent(props.exile.twitchUsername)}`, { query: { season: props.season } })
    cache.value = { ...cache.value, [key.value]: stele.seasons.find(entry => entry.number === props.season)?.vitrine ?? [] }
  } catch { cache.value = { ...cache.value, [key.value]: [] } }
})

const byUid = new Map<number, Card>([...setCards, ...eventCards].map(card => [card.uid, card]))
const TIERS = ['T0', 'T1', 'T2', 'T3'] as const
const owned = (tier: CardTier) => props.exile[`${tier.toLowerCase() as 't0'}Count`]
const ascendancy = computed(() => (props.exile.ascendancy ? ascendancyById[props.exile.ascendancy] : null))
const rank = computed(() => `${props.exile.rank}${t(props.exile.rank === 1 ? 'ladder.ordinal.first' : 'ladder.ordinal.other')}`)
</script>

<template>
  <div class="glance" role="tooltip">
    <header class="glance__head">
      <AscendancyEmblem :id="exile.ascendancy" :size="56" :hidden="!exile.ascendancy" />
      <div>
        <b class="glance__name">{{ exile.twitchUsername }}</b>
        <span class="glance__line">{{ t('ladder.glance.line', { rank, percent: exile.completionPercent, owned: exile.uniqueCards, total }) }}</span>
      </div>
    </header>
    <dl v-if="!archived" class="glance__traits">
      <div>
        <dt>{{ t('ladder.glance.ascendancy') }}</dt>
        <dd>{{ ascendancy ? `${t(ascendancy.nameKey)}, ${t(ascendancy.epithetKey).toLowerCase()}` : t('ladder.glance.none') }}</dd>
      </div>
      <div>
        <dt>{{ t('noBalls.name') }}</dt>
        <dd :class="exile.noBalls ? 'is-nb' : 'is-clean'">{{ levelName(t, exile.noBalls) }}</dd>
      </div>
    </dl>
    <ul class="glance__tiers">
      <li v-for="(tier, index) in TIERS" :key="tier" :class="`is-t${index}`">
        <span>{{ tier }}</span><i><i :style="{ width: `${owned(tier) / Math.max(1, tierTotals[tier]) * 100}%` }" /></i><b>{{ owned(tier) }}</b>
      </li>
    </ul>
    <ul class="glance__pieces" :aria-busy="!cache[key]">
      <li v-for="piece in pieces" :key="piece.uid" :class="piece.event ? 'is-event' : `is-${(byUid.get(piece.uid)?.tier ?? 'T3').toLowerCase()}`" :title="byUid.get(piece.uid)?.name">
        <img v-if="byUid.get(piece.uid)?.gameData?.img" :src="byUid.get(piece.uid)!.gameData!.img" alt="" loading="lazy" />
      </li>
      <li v-if="!cache[key]" class="glance__waiting">{{ t('ladder.glance.loading') }}</li>
    </ul>
    <span class="glance__open">{{ t('ladder.glance.open') }} →</span>
  </div>
</template>

<style scoped>
.is-event { --tc: #ffb54a; }
.is-t0 { --tc: #d4ad3a; } .is-t1 { --tc: #a48fc0; } .is-t2 { --tc: #7fa0b5; } .is-t3 { --tc: #8e8e93; }
.glance { position: absolute; z-index: 20; top: -.6rem; left: 46%; width: 330px; padding: 1.1rem 1.2rem 1rem; pointer-events: none;
  background: linear-gradient(180deg, #221a15, #120e0c); border: 1px solid rgba(201, 146, 90, .55);
  box-shadow: 0 24px 50px rgba(0, 0, 0, .7), inset 0 0 0 4px rgba(0, 0, 0, .3), inset 0 0 0 5px rgba(201, 146, 90, .14);
  animation: glance-rise .18s ease-out; }
@keyframes glance-rise { from { opacity: 0; transform: translateY(6px); } }
@media (prefers-reduced-motion: reduce) { .glance { animation: none; } }
.glance::before { content: ""; position: absolute; top: 1.9rem; left: -7px; width: 12px; height: 12px; background: #221a15;
  border-bottom: 1px solid rgba(201, 146, 90, .55); border-left: 1px solid rgba(201, 146, 90, .55); transform: rotate(45deg); }
.glance__head { display: grid; grid-template-columns: auto 1fr; gap: .8rem; align-items: center; padding-bottom: .8rem; border-bottom: 1px solid rgba(201, 146, 90, .18); }
.glance__name { display: block; color: var(--text-strong); font: 700 1.05rem "Cinzel", serif; word-break: break-all; }
.glance__line { color: #d39a5f; font: 1rem "Crimson Text", serif; }
.glance__traits { display: grid; gap: .3rem; margin: .7rem 0 0; }
.glance__traits div { display: flex; justify-content: space-between; gap: 1rem; }
.glance__traits dt { color: var(--text-dim); font: italic .95rem "Crimson Text", serif; }
.glance__traits dd { margin: 0; color: #e6d6bd; font: 600 .98rem "Crimson Text", serif; text-align: right; }
.glance__traits dd.is-nb { color: #e88a6a; } .glance__traits dd.is-clean { color: #a8cf8f; }
.glance__tiers { display: grid; grid-template-columns: repeat(4, 1fr); gap: .5rem; margin: .8rem 0; padding: 0; list-style: none; }
.glance__tiers li { display: grid; gap: .2rem; justify-items: center; }
.glance__tiers span { color: var(--tc); font: 700 .62rem "Cinzel", serif; }
.glance__tiers i { display: block; width: 100%; height: 3px; background: rgba(255, 255, 255, .06); }
.glance__tiers i i { height: 100%; background: var(--tc); }
.glance__tiers b { color: var(--text-strong); font: 700 .85rem "Cinzel", serif; }
.glance__pieces { display: flex; min-height: 56px; gap: .5rem; margin: 0; padding: 0; list-style: none; }
.glance__pieces li { display: grid; width: 56px; height: 56px; place-items: center; background: radial-gradient(circle at 50% 40%, rgba(255, 255, 255, .08), rgba(0, 0, 0, .5)); border: 1px solid var(--tc); }
.glance__pieces img { max-width: 46px; max-height: 46px; object-fit: contain; }
.glance__pieces .glance__waiting { width: auto; padding: 0 .4rem; color: var(--text-dim); border: 0; background: none; font: italic .92rem "Crimson Text", serif; }
.glance__open { display: block; margin-top: .8rem; color: #d39a5f; font: italic 1rem "Crimson Text", serif; text-align: right; }
</style>
