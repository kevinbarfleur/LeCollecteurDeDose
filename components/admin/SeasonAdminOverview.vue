<script setup lang="ts">
import type { SeasonAdminMetrics, SeasonAdminSummary, SeasonAdminRequest, SeasonAdminBotSignal, SeasonAdminBotHolder } from '~/types/seasonAdmin'
import { seasonAdminLink } from '~/utils/seasonAdminNavigation'
import { seasonLaunchDate, seasonLaunchLabel } from '~/utils/seasonLaunch'
import { ascendancies } from '~/utils/ascendancies'
import { actionEmblems } from '~/utils/adminEmblems'
import AdminEmblem from './AdminEmblem.vue'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import SeasonEventQueue from './SeasonEventQueue.vue'
import SeasonBotConnection from './SeasonBotConnection.vue'

const props = defineProps<{
  summary: SeasonAdminSummary
  metrics?: SeasonAdminMetrics | null
  metricsUnavailable: boolean
  activeCards: number
  setName: string
  prelaunch: boolean
  now: number
  requests: SeasonAdminRequest[]
  titles: Map<string, string>
  actionLabels: Record<string, string>
  bot: SeasonAdminBotSignal | null
  botHolder?: SeasonAdminBotHolder | null
  botOnline: boolean
  botCheckFailed: boolean
  eventsReady: boolean
  eventAvailability: string
}>()

const { t } = useI18n()
const shortDate = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'medium' })
const weekDate = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long' })
const logDate = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
})
const timeOnly = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
const number = new Intl.NumberFormat('fr-FR')
const dayTime = (day: string) => Date.parse(day + 'T00:00:00Z')
const today = computed(() => shortDate.format(props.now))
const stats = computed(() => [
  { title: t('seasonAdmin.overview.stats.activeCards.title'), value: props.activeCards, icon: 'cards' as const, to: seasonAdminLink('registry'), detail: t('seasonAdmin.overview.stats.activeCards.detail') },
  { title: t('seasonAdmin.overview.stats.activePlayers.title'), value: props.metrics?.activePlayers, icon: 'players' as const, to: seasonAdminLink('players'), detail: t('seasonAdmin.overview.stats.activePlayers.detail') },
  { title: t('seasonAdmin.overview.stats.boosters.title'), value: props.metrics?.boosters, icon: 'boosters' as const, to: null, detail: t('seasonAdmin.overview.stats.lastSevenDays') },
  { title: t('seasonAdmin.overview.stats.rituals.title'), value: props.metrics?.rituals, icon: 'vaal' as const, to: null, detail: t('seasonAdmin.overview.stats.lastSevenDays') },
] as const)
const days = computed(() => props.metrics?.days ?? [])
const period = computed(() => {
  const start = days.value[0]
  const end = days.value.at(-1)
  return start && end ? weekDate.formatRange(dayTime(start.day), dayTime(end.day)) : ''
})
const scale = computed(() => {
  const peak = Math.max(0, ...days.value.map(day => day.packs))
  const step = peak <= 4 ? 1 : Math.ceil(peak / 20) * 5
  return { max: step * 4, ticks: [4, 3, 2, 1, 0].map(tick => tick * step) }
})

const recent = computed(() => [
  ...props.summary.audit.map(action => ({
    id: 'audit-' + action.request_id, at: action.created_at,
    title: props.actionLabels[action.action] ?? action.action, detail: t('seasonAdmin.overview.recent.adminAction'),
    icon: actionEmblems[action.action] ?? 'audit',
  })),
  ...props.summary.events.map(event => ({
    id: 'event-' + event.id, at: event.applied_at,
    title: t('seasonAdmin.overview.recent.eventApplied', { scenario: props.titles.get(event.scenario) ?? event.scenario }),
    detail: event.source === 'automatic' ? t('seasonAdmin.overview.recent.automatic') : t('seasonAdmin.overview.recent.manual'),
    icon: 'events' as const,
  })),
].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 3))

const pulse = computed(() => props.metrics?.season)
// Who wears which ascendancy this season.
const wornBy = computed(() => ascendancies.map(info => ({
  id: info.id, name: t(info.nameKey), count: pulse.value?.ascendancies[info.id] ?? 0,
})))

const latestBackup = computed(() => props.summary.backups[0])
const siteState = computed(() => props.prelaunch ? 'prelaunch' : props.summary.settings.maintenance ? 'maintenance' : 'open')
const siteLabel = computed(() => t(`seasonAdmin.overview.site.${siteState.value}.label`))
const siteDescription = computed(() => t(`seasonAdmin.overview.site.${siteState.value}.description`))
</script>

<template>
  <div class="admin-overview">
    <RunicBox padding="sm" :wear="false" class="admin-panel admin-season">
      <div class="admin-season__content">
        <div>
          <p class="admin-eyebrow">{{ t('seasonAdmin.overview.activeSeason') }}</p>
          <h2>{{ setName }}</h2>
          <p class="admin-season__status"><span aria-hidden="true">◆</span> {{ siteDescription }}</p>
        </div>
        <LabyrinthKeystone class="admin-season__seal" />
        <div class="admin-season__opening">
          <p class="admin-eyebrow">{{ prelaunch ? t('seasonAdmin.overview.announcedOpening') : t('seasonAdmin.overview.publicSite') }}</p>
          <time v-if="prelaunch" :datetime="seasonLaunchDate">{{ seasonLaunchLabel }}</time>
          <strong v-else>{{ siteLabel }}</strong>
          <RunicOrnament variant="fleuron" class="admin-season__fleuron" />
        </div>
      </div>
    </RunicBox>

    <dl class="admin-overview__stats">
      <div v-for="stat in stats" :key="stat.title" class="admin-stat" :class="{ 'admin-stat--link': stat.to }">
        <dt>{{ stat.title }}</dt>
        <dd>{{ stat.value == null ? '—' : number.format(stat.value) }}</dd>
        <small>{{ stat.detail }}</small>
        <AdminEmblem :id="stat.icon" :size="46" class="admin-stat__emblem" />
        <NuxtLink v-if="stat.to" :to="stat.to" class="admin-stat__link" :aria-label="stat.title" />
      </div>
    </dl>

    <div class="admin-overview__grid">
      <RunicBox padding="sm" :wear="false" class="admin-panel admin-booster-chart">
        <div class="admin-panel__heading">
          <div>
            <h2>{{ t('seasonAdmin.overview.chart.title') }}</h2>
            <p v-if="period" class="admin-muted">{{ t('seasonAdmin.overview.chart.period', { period }) }}</p>
          </div>
        </div>
        <div v-if="days.length" class="admin-chart">
          <div class="admin-chart__grid" aria-hidden="true">
            <span v-for="(tick, index) in scale.ticks" :key="tick" :style="{ top: index * 25 + '%' }">{{ tick }}</span>
          </div>
          <ol class="admin-chart__days" :aria-label="t('seasonAdmin.overview.chart.label')">
            <li v-for="entry in days" :key="entry.day"
              :style="{ '--bar-height': entry.packs / scale.max * 100 + '%' }"
              :title="t('seasonAdmin.overview.chart.day', { day: weekDate.format(dayTime(entry.day)), count: entry.packs })">
              <div class="admin-chart__column" aria-hidden="true">
                <span v-if="entry.packs" class="admin-chart__bar"></span>
                <span v-if="entry.packs" class="admin-chart__value">{{ entry.packs }}</span>
              </div>
              <time :datetime="entry.day">
                <span aria-hidden="true">{{ Number(entry.day.slice(-2)) }}</span>
                <span class="sr-only">{{ t('seasonAdmin.overview.chart.day', { day: weekDate.format(dayTime(entry.day)), count: entry.packs }) }}</span>
              </time>
            </li>
          </ol>
        </div>
        <p v-if="days.length && !metrics?.boosters" class="admin-muted">{{ t('seasonAdmin.overview.chart.empty') }}</p>
        <p v-else-if="metricsUnavailable" class="admin-muted">{{ t('seasonAdmin.overview.chart.unavailable') }}</p>
        <p v-else-if="!days.length" class="admin-muted" role="status">{{ t('seasonAdmin.overview.chart.loading') }}</p>
      </RunicBox>

      <SeasonEventQueue compact :title="t('seasonAdmin.overview.queueTitle')" :requests="requests" :titles="titles" :now="now"
        :available="eventsReady" :availability="eventAvailability">
        <template #footer>
          <RunicButton size="sm" :to="seasonAdminLink('events')" icon="arrow-right">{{ t('seasonAdmin.overview.seeEvents') }}</RunicButton>
        </template>
      </SeasonEventQueue>

      <RunicBox padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading"><h2>{{ t('seasonAdmin.overview.recent.title') }}</h2><span class="admin-muted">{{ today }}</span></div>
        <ul v-if="recent.length" class="admin-log admin-log--recent">
          <li v-for="entry in recent" :key="entry.id">
            <AdminEmblem :id="entry.icon" :size="34" />
            <div><strong>{{ entry.title }}</strong><small>{{ entry.detail }}</small></div>
            <time :datetime="entry.at" :title="logDate.format(Date.parse(entry.at))">{{ timeOnly.format(Date.parse(entry.at)) }}</time>
          </li>
        </ul>
        <p v-else class="admin-muted">{{ t('seasonAdmin.overview.recent.empty') }}</p>
      </RunicBox>

      <RunicBox padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading"><h2>{{ t('seasonAdmin.overview.service.title') }}</h2></div>
        <ul class="admin-log admin-service">
          <li>
            <div class="admin-service__who"><AdminEmblem id="overview" :size="34" /><div><strong>{{ t('seasonAdmin.overview.publicSite') }}</strong><small>{{ siteDescription }}</small></div></div>
            <span class="admin-signal" :data-tone="siteState === 'open' ? 'ok' : 'waiting'">{{ siteLabel }}</span>
          </li>
          <li>
            <AdminEmblem id="bot" :size="34" :dim="!botOnline" />
            <SeasonBotConnection :title="t('seasonAdmin.overview.service.bot')" :signal="bot" :holder="botHolder" :online="botOnline" :check-failed="botCheckFailed" :now="now" />
          </li>
          <li>
            <div class="admin-service__who"><AdminEmblem id="backups" :size="34" :dim="!latestBackup" /><div><strong>{{ t('seasonAdmin.overview.service.backup') }}</strong><small>{{ latestBackup ? logDate.format(Date.parse(latestBackup.created_at)) : t('seasonAdmin.overview.service.noBackup') }}</small></div></div>
            <span class="admin-signal" :data-tone="latestBackup ? 'ok' : 'waiting'">{{ latestBackup ? t('seasonAdmin.overview.service.backupDone') : t('seasonAdmin.overview.service.backupMissing') }}</span>
          </li>
        </ul>
      </RunicBox>

      <!-- The features of season 2 at a glance (db/neon/024): each under its sign. -->
      <RunicBox v-if="pulse" padding="md" :wear="false" class="admin-panel admin-pulse">
        <div class="admin-panel__heading"><h2>{{ t('seasonAdmin.overview.pulse.title') }}</h2></div>
        <ul class="admin-pulse__list">
          <li>
            <AdminEmblem id="temple" :size="52" />
            <div>
              <NuxtLink :to="seasonAdminLink('temple')" class="admin-pulse__name">{{ t('seasonAdmin.overview.pulse.temple') }}</NuxtLink>
              <p>{{ pulse.temple.live
                ? t('seasonAdmin.overview.pulse.templeLive', { since: timeOnly.format(Date.parse(pulse.temple.live.openedAt)), count: pulse.temple.live.entries }, pulse.temple.live.entries)
                : t('seasonAdmin.overview.pulse.templeWeek', { count: pulse.temple.week }, pulse.temple.week) }}</p>
              <span class="admin-signal" :data-tone="pulse.temple.live ? 'ok' : 'waiting'">{{ t(pulse.temple.live ? `seasonAdmin.overview.pulse.templeStatus.${pulse.temple.live.status}` : 'seasonAdmin.overview.pulse.templeStatus.none') }}</span>
            </div>
          </li>
          <li>
            <AdminEmblem id="market" :size="52" />
            <div>
              <NuxtLink :to="seasonAdminLink('market')" class="admin-pulse__name">{{ t('seasonAdmin.overview.pulse.market') }}</NuxtLink>
              <p>{{ t('seasonAdmin.overview.pulse.marketWeek', { count: pulse.market.week }, pulse.market.week) }}</p>
              <span class="admin-signal" :data-tone="pulse.market.open ? 'ok' : 'waiting'">{{ t('seasonAdmin.overview.pulse.marketOpen', { count: pulse.market.open }, pulse.market.open) }}</span>
            </div>
          </li>
          <li>
            <AdminEmblem id="vaal" :size="52" :dim="!pulse.noBalls.enabled" />
            <div>
              <NuxtLink :to="seasonAdminLink('balance')" class="admin-pulse__name">{{ t('seasonAdmin.overview.pulse.noBalls') }}</NuxtLink>
              <p>{{ t('seasonAdmin.overview.pulse.noBallsPlayers', { count: pulse.noBalls.players }, pulse.noBalls.players) }}</p>
              <span class="admin-signal" :data-tone="pulse.noBalls.enabled ? 'ok' : 'waiting'">{{ t(pulse.noBalls.enabled ? 'seasonAdmin.overview.pulse.noBallsOn' : 'seasonAdmin.overview.pulse.noBallsOff') }}</span>
            </div>
          </li>
          <li class="admin-pulse__ascendancies">
            <span class="admin-pulse__name">{{ t('seasonAdmin.overview.pulse.ascendancies') }}</span>
            <div class="admin-pulse__worn">
              <span v-for="entry in wornBy" :key="entry.id" :title="entry.name" :class="{ 'is-empty': !entry.count }">
                <AscendancyEmblem :id="entry.id" :size="40" :dim="!entry.count" />
                <b>{{ number.format(entry.count) }}</b>
              </span>
            </div>
          </li>
        </ul>
      </RunicBox>
    </div>
  </div>
</template>
