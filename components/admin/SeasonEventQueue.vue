<script setup lang="ts">
import type { SeasonAdminRequest } from '~/types/seasonAdmin'

const props = defineProps<{
  requests: SeasonAdminRequest[]
  titles: Map<string, string>
  now: number
  title: string
  available: boolean
  availability: string
  compact?: boolean
}>()
const { t } = useI18n()
const shown = computed(() => props.compact ? props.requests.slice(0, 1) : props.requests)
const heading = useId()
const relative = new Intl.RelativeTimeFormat('fr', { style: 'short' })
const formatter = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })
function elapsed(when: string) {
  const seconds = Math.max(0, Math.floor((props.now - Date.parse(when)) / 1000))
  return seconds < 60 ? relative.format(-seconds, 'second') : relative.format(-Math.floor(seconds / 60), 'minute')
}
</script>

<template>
  <RunicBox padding="sm" :wear="false" class="admin-panel admin-queue" role="region" :aria-labelledby="heading">
    <div class="admin-panel__heading">
      <h2 :id="heading">{{ title }}</h2>
      <span class="admin-state" :class="{ 'is-pending': requests.length }">{{ t('adminEvents.queue.pending', { count: requests.length }) }}</span>
    </div>
    <ul v-if="shown.length" class="admin-log admin-log--queue">
      <li v-for="request in shown" :key="request.id">
        <span class="admin-emblem"><RunicIcon name="bolt" size="sm" /></span>
        <div>
          <strong>{{ titles.get(request.scenario) ?? request.scenario }}</strong>
          <small>{{ request.target_login ? t('adminEvents.queue.target', { login: request.target_login }) : t('adminEvents.queue.manual') }} ·
            <time :datetime="request.created_at" :title="formatter.format(Date.parse(request.created_at))">{{ elapsed(request.created_at) }}</time>
          </small>
        </div>
      </li>
    </ul>
    <p v-else class="admin-muted">{{ t('adminEvents.queue.empty') }}</p>
    <p class="admin-queue__status">
      {{ requests.length && available ? t('adminEvents.queue.waiting') : availability }}
    </p>
    <p v-if="requests.length" class="admin-muted">{{ t('adminEvents.queue.expiry') }}</p>
    <div v-if="$slots.footer" class="admin-queue__footer"><slot name="footer" /></div>
  </RunicBox>
</template>
