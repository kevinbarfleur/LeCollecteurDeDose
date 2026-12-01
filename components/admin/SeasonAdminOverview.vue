<script setup lang="ts">
import type { SeasonAdminMetrics, SeasonAdminSummary, SeasonAdminRequest } from '~/types/seasonAdmin'
import { seasonAdminLink } from '~/utils/seasonAdminNavigation'
import { seasonLaunchDate, seasonLaunchLabel } from '~/utils/seasonLaunch'
import SeasonEventQueue from './SeasonEventQueue.vue'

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
  botLabel: string
  botOnline: boolean
  eventsReady: boolean
  eventAvailability: string
}>()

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
  { title: 'Cartes actives', value: props.activeCards, icon: 'cards', detail: 'Set actif et easter eggs' },
  { title: 'Joueurs actifs', value: props.metrics?.activePlayers, icon: 'users', detail: 'Boosters ou rituels · 7 jours' },
  { title: 'Boosters ouverts', value: props.metrics?.boosters, icon: 'pack', detail: '7 derniers jours' },
  { title: 'Rituels réalisés', value: props.metrics?.rituals, icon: 'altar', detail: '7 derniers jours' },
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
    title: props.actionLabels[action.action] ?? action.action, detail: 'Intervention admin',
    icon: action.action === 'backup' ? 'archive' as const : 'edit' as const,
  })),
  ...props.summary.events.map(event => ({
    id: 'event-' + event.id, at: event.applied_at,
    title: (props.titles.get(event.scenario) ?? event.scenario) + ' exécuté',
    detail: event.source === 'automatic' ? 'Déclenchement automatique' : 'Déclenchement manuel',
    icon: 'bolt' as const,
  })),
].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 3))

const latestBackup = computed(() => props.summary.backups[0])
const siteLabel = computed(() => props.prelaunch ? 'Préouverture' : props.summary.settings.maintenance ? 'Maintenance' : 'Ouvert')
const siteDescription = computed(() => ({
  Préouverture: 'Accès réservé aux admins',
  Maintenance: 'Le jeu est temporairement fermé',
  Ouvert: 'Accessible aux joueurs',
})[siteLabel.value])
</script>

<template>
  <div class="admin-overview">
    <RunicBox padding="sm" :wear="false" class="admin-panel admin-season">
      <div class="admin-season__content">
        <div>
          <p class="admin-eyebrow">Saison active</p>
          <h2>{{ setName }}</h2>
          <p class="admin-season__status"><span aria-hidden="true">◆</span> {{ siteDescription }}</p>
        </div>
        <LabyrinthKeystone class="admin-season__seal" />
        <div class="admin-season__opening">
          <p class="admin-eyebrow">{{ prelaunch ? 'Ouverture annoncée' : 'Site public' }}</p>
          <time v-if="prelaunch" :datetime="seasonLaunchDate">{{ seasonLaunchLabel }}</time>
          <strong v-else>{{ siteLabel }}</strong>
          <RunicOrnament variant="fleuron" class="admin-season__fleuron" />
        </div>
      </div>
    </RunicBox>

    <dl class="admin-overview__stats">
      <div v-for="stat in stats" :key="stat.title" class="admin-stat">
        <dt>{{ stat.title }}</dt>
        <dd>{{ stat.value == null ? '—' : number.format(stat.value) }}</dd>
        <small>{{ stat.detail }}</small>
        <span class="admin-emblem"><RunicIcon :name="stat.icon" size="sm" /></span>
      </div>
    </dl>

    <div class="admin-overview__grid">
      <RunicBox padding="sm" :wear="false" class="admin-panel admin-booster-chart">
        <div class="admin-panel__heading">
          <div>
            <h2>Activité des boosters</h2>
            <p v-if="period" class="admin-muted">Ouvertures du {{ period }}</p>
          </div>
        </div>
        <div v-if="days.length" class="admin-chart">
          <div class="admin-chart__grid" aria-hidden="true">
            <span v-for="(tick, index) in scale.ticks" :key="tick" :style="{ top: index * 25 + '%' }">{{ tick }}</span>
          </div>
          <ol class="admin-chart__days" aria-label="Boosters ouverts par jour">
            <li v-for="entry in days" :key="entry.day"
              :style="{ '--bar-height': entry.packs / scale.max * 100 + '%' }"
              :title="weekDate.format(dayTime(entry.day)) + ' · ' + entry.packs + ' booster(s)'">
              <div class="admin-chart__column" aria-hidden="true">
                <span v-if="entry.packs" class="admin-chart__bar"></span>
                <span v-if="entry.packs" class="admin-chart__value">{{ entry.packs }}</span>
              </div>
              <time :datetime="entry.day">
                <span aria-hidden="true">{{ Number(entry.day.slice(-2)) }}</span>
                <span class="sr-only">{{ weekDate.format(dayTime(entry.day)) }} · {{ entry.packs }} booster(s)</span>
              </time>
            </li>
          </ol>
        </div>
        <p v-if="days.length && !metrics?.boosters" class="admin-muted">Aucun booster ouvert sur cette période.</p>
        <p v-else-if="metricsUnavailable" class="admin-muted">Les statistiques sont indisponibles pour le moment.</p>
        <p v-else-if="!days.length" class="admin-muted" role="status">Chargement de l’activité…</p>
      </RunicBox>

      <SeasonEventQueue compact title="File Twitch" :requests="requests" :titles="titles" :now="now"
        :available="eventsReady" :availability="eventAvailability">
        <template #footer>
          <RunicButton size="sm" :to="seasonAdminLink('events')" icon="arrow-right">Voir les événements</RunicButton>
        </template>
      </SeasonEventQueue>

      <RunicBox padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading"><h2>Activité récente</h2><span class="admin-muted">{{ today }}</span></div>
        <ul v-if="recent.length" class="admin-log admin-log--recent">
          <li v-for="entry in recent" :key="entry.id">
            <span class="admin-emblem"><RunicIcon :name="entry.icon" size="sm" /></span>
            <div><strong>{{ entry.title }}</strong><small>{{ entry.detail }}</small></div>
            <time :datetime="entry.at" :title="logDate.format(Date.parse(entry.at))">{{ timeOnly.format(Date.parse(entry.at)) }}</time>
          </li>
        </ul>
        <p v-else class="admin-muted">Aucune action enregistrée pour l’instant.</p>
      </RunicBox>

      <RunicBox padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading"><h2>État du service</h2></div>
        <ul class="admin-log admin-service">
          <li>
            <div><strong>Site public</strong><small>{{ siteDescription }}</small></div>
            <span class="admin-signal" :data-tone="siteLabel === 'Ouvert' ? 'ok' : 'waiting'">{{ siteLabel }}</span>
          </li>
          <li>
            <div><strong>Bot Twitch</strong><small>{{ summary.bot ? 'Dernier signal le ' + logDate.format(Date.parse(summary.bot.seen_at)) : 'Aucun signal reçu' }}</small></div>
            <span class="admin-signal" :data-tone="botOnline && !summary.bot?.rehearsal ? 'ok' : 'waiting'">{{ botLabel }}</span>
          </li>
          <li>
            <div><strong>Sauvegarde</strong><small>{{ latestBackup ? logDate.format(Date.parse(latestBackup.created_at)) : 'Aucune sauvegarde disponible' }}</small></div>
            <span class="admin-signal" :data-tone="latestBackup ? 'ok' : 'waiting'">{{ latestBackup ? 'Terminée' : 'À créer' }}</span>
          </li>
        </ul>
      </RunicBox>
    </div>
  </div>
</template>
