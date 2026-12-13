<script setup lang="ts">
import type { SeasonAdminBotHolder, SeasonAdminBotSignal } from '~/types/seasonAdmin'

const props = defineProps<{
  signal: SeasonAdminBotSignal | null
  /** Where the bot runs (its lease), when it has one */
  holder?: SeasonAdminBotHolder | null
  online: boolean
  checkFailed: boolean
  now: number
  title?: string
}>()

const { t } = useI18n()
const tone = computed(() => props.checkFailed ? 'waiting' : props.online ? 'ok' : 'offline')
const label = computed(() => t(props.checkFailed ? 'adminEvents.bot.unavailable' : props.online ? 'adminEvents.bot.online' : 'adminEvents.bot.offline'))
const relative = new Intl.RelativeTimeFormat('fr-FR')
const date = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })
const hour = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', timeStyle: 'short' })
// The PC the bot runs on, or the one that went silent: the admin knows where to look before starting it
const place = computed(() => {
  const holder = props.holder
  if (!holder) return null
  return holder.silent_s < 30
    ? t('adminEvents.bot.runsOn', { host: holder.host, time: hour.format(Date.parse(holder.acquired_at)) })
    : t('adminEvents.bot.silentOn', { host: holder.host, seconds: holder.silent_s })
})
const lastSignal = computed(() => {
  if (!props.signal) return null
  const received = Date.parse(props.signal.seen_at)
  const minutes = Math.max(0, Math.floor((props.now - received) / 60_000))
  const exact = date.format(received)
  const description = minutes < 1 ? t('adminEvents.bot.justNow')
    : minutes < 60 ? relative.format(-minutes, 'minute') : t('adminEvents.bot.onDate', { date: exact })
  return { exact, description }
})
</script>

<template>
  <div class="admin-bot-connection">
    <div class="admin-bot-connection__details">
      <strong v-if="title">{{ title }}</strong>
      <small v-if="online && signal?.rehearsal" class="admin-bot-connection__mode">{{ t('adminEvents.bot.rehearsal') }}</small>
      <small v-if="place" class="admin-bot-connection__place">{{ place }}</small>
      <i18n-t v-if="signal && lastSignal" keypath="adminEvents.bot.lastSignal" scope="global" tag="small">
        <template #when><time :datetime="signal.seen_at" :title="lastSignal.exact">{{ lastSignal.description }}</time></template>
      </i18n-t>
      <small v-else>{{ t('adminEvents.bot.noSignal') }}</small>
    </div>
    <span class="admin-signal admin-bot-connection__badge" :data-tone="tone" role="status">{{ label }}</span>
  </div>
</template>

<style scoped>
.admin-bot-connection {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 7px 12px;
  min-width: 0;
  width: 100%;
}

.admin-bot-connection__details small { display: block; }
.admin-bot-connection__mode { font-weight: 650; }

.admin-bot-connection .admin-bot-connection__badge {
  --signal-border: #755739;
  --signal-background: #302416;
  flex: 0 0 auto;
  padding: .23rem .55rem;
  border: 1px solid var(--signal-border);
  border-radius: 4px;
  background: var(--signal-background);
  font-weight: 700;
}

.admin-bot-connection .admin-bot-connection__badge[data-tone="ok"] {
  --signal-border: #456b4b;
  --signal-background: #1b2d1f;
  color: #c4e7c2;
}

.admin-bot-connection .admin-bot-connection__badge[data-tone="offline"] {
  --signal-border: #744b42;
  --signal-background: #30201d;
  color: #f0b8a9;
}
</style>
