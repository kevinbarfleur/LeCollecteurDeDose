<script setup lang="ts">
// The bot's journal in the admin's bot tab, from the operations log (db/neon/032, server/utils/botJournal.ts):
// the bot's health in the overview's own stat cards, then every line of what the bot and the site did
// (commands, replies, announcements, the connection to Twitch, every game operation, every error),
// filtered by level, source, period or text, refreshed every few seconds; beside the list, the chosen
// line (its facts, the timeline of its operation across the chat, the site and the database, its
// context); below, the errors of the day by kind. Built from the admin's components (season-admin.css,
// Runic*); only the log line, the activity strip and the timeline are its own.
import AdminEmblem from '~/components/admin/AdminEmblem.vue'
import type { AdminEmblemId } from '~/utils/adminEmblems'
import type { BotJournal, BotLogEntry, BotLogLevel } from './types'

const props = withDefaults(defineProps<{ now: number, online: boolean, endpoint?: string }>(), { endpoint: '/api/sets/admin' })
const { t, te } = useI18n()

const sourceEmblems: Record<string, AdminEmblemId> = {
  loot: 'boosters', boosters: 'boosters', vaals: 'vaal', rewards: 'boosters', temple: 'temple', openings: 'cards', events: 'events',
  twitch: 'bot', bot: 'bot', market: 'market', ascendancies: 'players', admin: 'admins', site: 'system',
}
const sources = Object.keys(sourceEmblems)
const sourceName = (source: string) => te(`seasonAdmin.botJournal.sources.${source}`) ? t(`seasonAdmin.botJournal.sources.${source}`) : source

// ---- Filters, and the journal they ask for ----
const level = ref<'all' | BotLogLevel>('all')
const source = ref('all')
const period = ref('hour')
const search = ref('')
const searched = ref('')
let typing: ReturnType<typeof setTimeout> | undefined
watch(search, value => { clearTimeout(typing); typing = setTimeout(() => { searched.value = value }, 300) })
const query = computed(() => ({
  view: 'botJournal', period: period.value, ...(level.value === 'all' ? {} : { level: level.value }),
  ...(source.value === 'all' ? {} : { source: source.value }), ...(searched.value.trim() ? { search: searched.value.trim() } : {}),
}))
const { data, error, refresh } = useFetch<BotJournal>(() => props.endpoint, { query, lazy: true, server: false, deep: false })

// Live: every five seconds, unless paused or the tab hidden
const paused = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { if (!paused.value && !document.hidden) void refresh() }, 5000) })
onBeforeUnmount(() => { clearInterval(timer); clearTimeout(typing) })

// Older lines, page after page
const older = ref<BotLogEntry[]>([])
const loadingOlder = ref(false)
watch(query, () => { older.value = [] })
const entries = computed(() => [...(data.value?.entries ?? []), ...older.value])
async function loadOlder() {
  const last = entries.value.at(-1)
  if (!last) return
  loadingOlder.value = true
  try {
    const page = await $fetch<BotJournal>(props.endpoint, { query: { ...query.value, before: last.id } })
    older.value = [...older.value, ...page.entries]
  } finally {
    loadingOlder.value = false
  }
}

const counts = computed(() => data.value?.counts ?? { all: 0, info: 0, warn: 0, error: 0 })
const levelOptions = computed(() => (['all', 'info', 'warn', 'error'] as const).map(value => ({ value, label: `${t(`seasonAdmin.botJournal.levels.${value}`)} · ${counts.value[value].toLocaleString('fr-FR')}` })))
const sourceOptions = computed(() => [{ value: 'all', label: t('seasonAdmin.botJournal.sources.all') }, ...sources.map(value => ({ value, label: sourceName(value) }))])
const periodOptions = computed(() => ['hour', 'day', 'week'].map(value => ({ value, label: t(`seasonAdmin.botJournal.periods.${value}`) })))

// ---- The chosen line, and the timeline of its operation ----
const chosen = ref<BotLogEntry | null>(null)
watch(entries, list => { if (!chosen.value) chosen.value = list.find(entry => entry.level === 'error') ?? list[0] ?? null }, { immediate: true })
const timeline = ref<BotLogEntry[]>([])
watch(chosen, async entry => {
  timeline.value = []
  if (!entry?.requestId) return
  const result = await $fetch<{ entries: BotLogEntry[] }>(props.endpoint, { query: { view: 'botRequest', id: entry.requestId } }).catch(() => null)
  if (chosen.value?.id === entry.id) timeline.value = result?.entries ?? []
})
const related = (entry: BotLogEntry) => entry.id !== chosen.value?.id && Boolean(entry.requestId) && entry.requestId === chosen.value?.requestId
const facts = computed(() => {
  const entry = chosen.value
  if (!entry) return []
  const context = entry.context ?? {}
  return [
    { label: t('seasonAdmin.botJournal.facts.at'), value: fullDate.format(new Date(entry.at)) + entry.at.slice(19, 23) },
    { label: t('seasonAdmin.botJournal.facts.origin'), value: t(`seasonAdmin.botJournal.where.${entry.origin}`) },
    { label: t('seasonAdmin.botJournal.facts.actor'), value: entry.actor, kind: 'player' },
    { label: t('seasonAdmin.botJournal.facts.request'), value: entry.requestId, kind: 'id' },
    { label: t('seasonAdmin.botJournal.facts.duration'), value: duration(entry.durationMs) },
    { label: t('seasonAdmin.botJournal.facts.route'), value: typeof context.route === 'string' ? `${context.method ?? ''} ${context.route}`.trim() : null, kind: 'id' },
    { label: t('seasonAdmin.botJournal.facts.status'), value: context.status == null ? null : String(context.status) },
    { label: t('seasonAdmin.botJournal.facts.code'), value: typeof context.code === 'string' ? context.code : null, kind: 'code' },
  ].filter(fact => fact.value)
})
const copied = ref(false)
async function copy(entry: BotLogEntry) {
  await navigator.clipboard?.writeText(JSON.stringify({ ...entry, timeline: timeline.value }, null, 2)).catch(() => {})
  copied.value = true
  setTimeout(() => { copied.value = false }, 1600)
}
function sameRequest(entry: BotLogEntry) {
  if (!entry.requestId) return
  search.value = searched.value = entry.requestId
  level.value = 'all'
  source.value = 'all'
}

// ---- Formats ----
const clock = (iso: string) => time.format(new Date(iso)) + iso.slice(19, 23)
const time = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit' })
const fullDate = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit' })
const duration = (ms: number | null) => ms == null ? '' : `${ms.toLocaleString('fr-FR')} ms`
const health = computed(() => data.value?.health ?? null)
const secondsAgo = computed(() => health.value ? Math.max(0, Math.round((props.now - Date.parse(health.value.seenAt)) / 1000)) : null)
const signal = computed(() => secondsAgo.value == null ? '-' : secondsAgo.value < 90 ? t('seasonAdmin.botJournal.health.ago', { seconds: secondsAgo.value })
  : t('seasonAdmin.botJournal.health.agoMinutes', { minutes: Math.round(secondsAgo.value / 60) }))
const since = computed(() => {
  if (!props.online || !health.value?.connectedSince) return t('seasonAdmin.botJournal.health.notConnected')
  const minutes = Math.max(0, Math.round((props.now - Date.parse(health.value.connectedSince)) / 60_000))
  return t('seasonAdmin.botJournal.health.since', { hours: Math.floor(minutes / 60), minutes: String(minutes % 60).padStart(2, '0') })
})
const listeners = computed(() => Object.entries(health.value?.listeners ?? {}))
const activeListeners = computed(() => listeners.value.filter(([, active]) => active).length)
const peak = computed(() => Math.max(1, ...(data.value?.activity ?? []).map(bar => bar.info + bar.warn + bar.error)))
</script>

<template>
  <div class="bot-journal">
    <!-- The bot's health, in the overview's stat cards -->
    <dl class="admin-overview__stats">
      <div class="admin-stat">
        <dt>{{ t('seasonAdmin.botJournal.health.signal') }}</dt>
        <dd>{{ signal }}</dd>
        <small>{{ health?.version ? t('seasonAdmin.botJournal.health.version', { version: health.version }) : t('seasonAdmin.botJournal.health.noVersion') }} · {{ since }}</small>
        <AdminEmblem id="bot" :size="46" class="admin-stat__emblem" :dim="!online" />
      </div>
      <div class="admin-stat">
        <dt>{{ t('seasonAdmin.botJournal.health.listeners') }}</dt>
        <dd>{{ listeners.length ? `${activeListeners} / ${listeners.length}` : '-' }}</dd>
        <small>{{ listeners.length ? listeners.map(([name]) => t(`seasonAdmin.botJournal.listeners.${name}`)).join(', ') : t('seasonAdmin.botJournal.health.unknown') }}</small>
        <AdminEmblem id="events" :size="46" class="admin-stat__emblem" :dim="!listeners.length || activeListeners < listeners.length" />
      </div>
      <div class="admin-stat">
        <dt>{{ t('seasonAdmin.botJournal.health.messages') }}</dt>
        <dd :class="{ 'bot-journal__warm': (health?.messages30s ?? 0) >= 15 }">{{ health?.messages30s ?? '-' }}</dd>
        <small>{{ t('seasonAdmin.botJournal.health.messagesWindow') }}</small>
        <AdminEmblem id="lines" :size="46" class="admin-stat__emblem" />
      </div>
      <div class="admin-stat">
        <dt>{{ t('seasonAdmin.botJournal.health.errors') }}</dt>
        <dd :class="{ 'bot-journal__alarm': (health?.errors24h ?? 0) > 0 }">{{ data ? (health?.errors24h ?? data.errors.reduce((n, group) => n + group.count, 0)) : '-' }}</dd>
        <small>{{ data?.errors.length ? data.errors.slice(0, 3).map(group => group.signature.split(' · ')[0]).join(', ') : t('seasonAdmin.botJournal.health.noErrors') }}</small>
        <AdminEmblem id="audit" :size="46" class="admin-stat__emblem" :dim="!data?.errors.length" />
      </div>
    </dl>

    <div class="bot-journal__layout">
      <!-- The journal itself -->
      <RunicBox padding="md" :wear="false" class="admin-panel bot-journal__log">
        <div class="admin-panel__heading bot-journal__heading">
          <div>
            <h2>{{ t('seasonAdmin.botJournal.title') }}</h2>
            <p class="admin-muted">{{ t('seasonAdmin.botJournal.count', { count: counts.all.toLocaleString('fr-FR'), period: t(`seasonAdmin.botJournal.periods.${period}`).toLowerCase() }) }}</p>
          </div>
          <span class="admin-signal" :data-tone="paused ? undefined : 'ok'">{{ t(paused ? 'seasonAdmin.botJournal.paused' : 'seasonAdmin.botJournal.live') }}</span>
          <RunicButton size="sm" variant="secondary" @click="paused = !paused">{{ t(paused ? 'seasonAdmin.botJournal.resume' : 'seasonAdmin.botJournal.pause') }}</RunicButton>
        </div>

        <div class="bot-journal__filters">
          <RunicRadio v-model="level" :options="levelOptions" size="sm" />
          <div class="bot-journal__selects">
            <RunicSelect v-model="source" :options="sourceOptions" size="sm" />
            <RunicSelect v-model="period" :options="periodOptions" size="sm" />
          </div>
          <RunicInput v-model="search" size="sm" icon="search" :placeholder="t('seasonAdmin.botJournal.search')"
            :input-attrs="{ 'aria-label': t('seasonAdmin.botJournal.search') }" />
        </div>

        <!-- Sixty bars over the period: the volume, the warnings and the errors standing out -->
        <figure v-if="data" class="bot-journal__activity" :aria-label="t('seasonAdmin.botJournal.activity')">
          <figcaption>{{ t('seasonAdmin.botJournal.activity') }}<span>{{ data.activity[0]?.minute }} → {{ data.activity.at(-1)?.minute }}</span></figcaption>
          <div class="bot-journal__bars">
            <span v-for="(bar, index) in data.activity" :key="index" class="bot-journal__bar"
              :data-tone="bar.error ? 'error' : bar.warn ? 'warn' : !(bar.info + bar.warn + bar.error) ? 'empty' : undefined"
              :style="{ height: `${Math.max(4, Math.round((bar.info + bar.warn + bar.error) / peak * 100))}%` }"
              :title="`${bar.minute} · ${bar.info + bar.warn + bar.error}`" />
          </div>
        </figure>

        <p v-if="error && !data" class="admin-feedback admin-feedback--error" role="alert">{{ t('seasonAdmin.botJournal.unavailable') }}</p>
        <p v-else-if="!data" class="admin-muted" role="status">{{ t('seasonAdmin.botJournal.loading') }}</p>
        <template v-else>
          <div class="bot-journal__columns" aria-hidden="true">
            <span>{{ t('seasonAdmin.botJournal.columns.time') }}</span>
            <span>{{ t('seasonAdmin.botJournal.columns.level') }}</span>
            <span>{{ t('seasonAdmin.botJournal.columns.source') }}</span>
            <span>{{ t('seasonAdmin.botJournal.columns.message') }}</span>
            <span class="bot-journal__num">{{ t('seasonAdmin.botJournal.columns.duration') }}</span>
          </div>
          <ol v-if="entries.length" class="bot-journal__rows">
            <li v-for="entry in entries" :key="entry.id">
              <button type="button" class="bot-journal__row" :class="{ 'is-chosen': entry.id === chosen?.id, 'is-related': related(entry) }"
                :data-level="entry.level" :aria-pressed="entry.id === chosen?.id" @click="chosen = entry">
                <time :datetime="entry.at">{{ clock(entry.at) }}</time>
                <span class="admin-state bot-journal__level" :data-level="entry.level">{{ t(`seasonAdmin.botJournal.levelTags.${entry.level}`) }}</span>
                <span class="bot-journal__source"><AdminEmblem :id="sourceEmblems[entry.source] ?? 'system'" :size="24" />{{ sourceName(entry.source) }}</span>
                <span class="bot-journal__message"><b v-if="entry.actor">{{ entry.actor }}</b>{{ entry.message }}</span>
                <span class="bot-journal__num">{{ duration(entry.durationMs) }}</span>
              </button>
            </li>
          </ol>
          <p v-else class="admin-muted bot-journal__empty">{{ t('seasonAdmin.botJournal.empty') }}</p>
          <div class="bot-journal__foot">
            <p class="admin-muted">{{ t('seasonAdmin.botJournal.hint') }}</p>
            <RunicButton v-if="entries.length >= 100" size="sm" variant="secondary" :disabled="loadingOlder" @click="loadOlder()">{{ t('seasonAdmin.botJournal.older') }}</RunicButton>
          </div>
        </template>
      </RunicBox>

      <!-- The chosen line -->
      <RunicBox v-if="chosen" padding="md" :wear="false" class="admin-panel bot-journal__detail">
        <div class="bot-journal__detail-tags">
          <span class="admin-state bot-journal__level" :data-level="chosen.level">{{ t(`seasonAdmin.botJournal.levelTags.${chosen.level}`) }}</span>
          <span class="admin-state">{{ sourceName(chosen.source) }}</span>
          <time :datetime="chosen.at">{{ clock(chosen.at) }}</time>
        </div>
        <h3>{{ chosen.message }}</h3>
        <dl class="bot-journal__facts">
          <div v-for="fact in facts" :key="fact.label">
            <dt>{{ fact.label }}</dt>
            <dd :data-kind="fact.kind">{{ fact.value }}</dd>
          </div>
        </dl>
        <template v-if="timeline.length > 1">
          <h4>{{ t('seasonAdmin.botJournal.timeline') }}</h4>
          <ol class="bot-journal__steps">
            <li v-for="step in timeline" :key="step.id" :data-outcome="step.level === 'error' ? 'failed' : step.level === 'warn' ? 'neutral' : 'ok'" :class="{ 'is-chosen': step.id === chosen.id }">
              <span class="bot-journal__step-head"><time>{{ clock(step.at) }}</time><span>{{ t(`seasonAdmin.botJournal.where.${step.origin}`) }} · {{ sourceName(step.source) }}</span></span>
              <span>{{ step.message }}</span>
            </li>
          </ol>
        </template>
        <template v-if="chosen.context">
          <h4>{{ t('seasonAdmin.botJournal.context') }}</h4>
          <pre class="bot-journal__context">{{ JSON.stringify(chosen.context, null, 2) }}</pre>
        </template>
        <div class="bot-journal__actions">
          <RunicButton v-if="chosen.requestId" size="sm" @click="sameRequest(chosen)">{{ t('seasonAdmin.botJournal.sameRequest') }}</RunicButton>
          <RunicButton size="sm" variant="secondary" @click="copy(chosen)">{{ t(copied ? 'seasonAdmin.botJournal.copied' : 'seasonAdmin.botJournal.copy') }}</RunicButton>
        </div>
      </RunicBox>
    </div>

    <!-- The errors of the day, by kind -->
    <RunicBox padding="md" :wear="false" class="admin-panel">
      <div class="admin-panel__heading admin-panel__heading--emblem">
        <AdminEmblem id="audit" :size="46" :dim="!data?.errors.length" />
        <div>
          <h2>{{ t('seasonAdmin.botJournal.errors.title') }}</h2>
          <p class="admin-muted">{{ t('seasonAdmin.botJournal.errors.help') }}</p>
        </div>
      </div>
      <ul v-if="data?.errors.length" class="admin-log admin-log--recent">
        <li v-for="group in data.errors" :key="group.signature">
          <div>
            <strong class="bot-journal__signature">{{ group.signature }}</strong>
            <small>{{ group.cause }}</small>
          </div>
          <span class="admin-state bot-journal__level" data-level="error">× {{ group.count }}</span>
          <time v-if="group.lastAt" :datetime="group.lastAt">{{ clock(group.lastAt).slice(0, 5) }}</time>
        </li>
      </ul>
      <p v-else class="admin-muted">{{ t('seasonAdmin.botJournal.errors.none') }}</p>
    </RunicBox>
  </div>
</template>

<style scoped>
.bot-journal { display: grid; gap: var(--admin-gap); }
.bot-journal__warm { color: var(--admin-gold) !important; }
.bot-journal__alarm { color: #ecb4a9 !important; }
.bot-journal__layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(300px, 360px); gap: var(--admin-gap); align-items: start; }

/* Heading: title, live signal, pause */
.bot-journal__heading { display: flex; align-items: center; gap: 14px; }
.bot-journal__heading > div { flex: 1; }

/* Filters, as in the admin journal: the levels on their own row */
.bot-journal__filters { display: grid; grid-template-columns: auto minmax(180px, 1fr); gap: 10px 12px; align-items: center; margin-top: 14px; }
.bot-journal__filters > :first-child { grid-column: 1 / -1; justify-self: start; }
.bot-journal__selects { display: flex; gap: 8px; }
.bot-journal__selects :deep(.runic-select) { width: 178px; }

/* Activity: one bar per sixtieth of the period, in the admin's bronze; warnings gold, errors the malus red */
.bot-journal__activity { margin: 14px 0 0; padding: 8px 12px 10px; border: 1px solid var(--admin-border); border-radius: 6px; background: #100e0c; }
.bot-journal__activity figcaption { display: flex; justify-content: space-between; color: var(--admin-gold-dim); font: 700 .58rem/1.4 var(--admin-display); letter-spacing: .18em; text-transform: uppercase; }
.bot-journal__activity figcaption span { color: var(--admin-muted); letter-spacing: .06em; }
.bot-journal__bars { display: flex; align-items: flex-end; gap: 2px; height: 44px; margin-top: 6px; }
.bot-journal__bar { flex: 1; min-height: 2px; border-radius: 1px; background: #5a4532; }
.bot-journal__bar[data-tone="warn"] { background: #b9874f; }
.bot-journal__bar[data-tone="error"] { background: #c46a5a; }
.bot-journal__bar[data-tone="empty"] { background: #2a211a; }

/* The rows: a dense register, one baseline per line */
.bot-journal__columns, .bot-journal__row {
  display: grid; grid-template-columns: 96px 78px 128px minmax(0, 1fr) 72px; gap: 10px; align-items: center;
}
.bot-journal__columns { margin-top: 16px; padding: 0 10px 6px; border-bottom: 1px solid var(--admin-border); color: var(--admin-gold-dim); font: 700 .58rem/1.4 var(--admin-display); letter-spacing: .18em; text-transform: uppercase; }
.bot-journal__num { text-align: right; }
.bot-journal__rows { max-height: 640px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
.bot-journal__row {
  width: 100%; min-height: 36px; padding: 3px 10px; border: 0; border-left: 2px solid transparent; border-bottom: 1px solid #ffffff08;
  background: transparent; color: var(--admin-text); font: .98rem/1.3 var(--admin-body); text-align: left; cursor: pointer;
  transition: background .15s ease;
}
.bot-journal__row:hover { background: #ffffff06; }
.bot-journal__row.is-related { background: #e1a35c0d; border-left-color: #8a643f; }
.bot-journal__row.is-chosen { background: #e1a35c1a; border-left-color: var(--admin-accent); }
.bot-journal__row[data-level="error"] .bot-journal__message { color: #ecb4a9; }
.bot-journal__row time, .bot-journal__row .bot-journal__num { color: var(--admin-muted); font-variant-numeric: tabular-nums; font-size: .92rem; }
.bot-journal__source { display: inline-flex; align-items: center; gap: 6px; color: var(--admin-gold); font: 700 .66rem/1.2 var(--admin-display); letter-spacing: .08em; text-transform: uppercase; }
.bot-journal__message { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bot-journal__message b { margin-right: .45em; color: var(--admin-gold); font-weight: 700; }
.bot-journal__empty { padding: 18px 10px; }

/* Levels: the admin's tags, in its mixed and malus tones */
.bot-journal__level[data-level="warn"] { color: #f7cd8b; background: #372816; border-color: #765231; }
.bot-journal__level[data-level="error"] { color: #ecb4a9; background: #33211e; border-color: #724536; }
.bot-journal__level { justify-self: start; }

.bot-journal__foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; }

/* The detail of the chosen line */
.bot-journal__detail { position: sticky; top: calc(var(--admin-header) + 16px); max-height: calc(100dvh - var(--admin-header) - 32px); overflow-y: auto; }
.bot-journal__detail h3 { margin-top: 10px; font: 700 1rem/1.35 var(--admin-display); letter-spacing: .02em; overflow-wrap: anywhere; }
.bot-journal__detail h4 { margin: 16px 0 8px; padding-top: 12px; border-top: 1px solid var(--admin-border); color: var(--admin-gold-dim); font: 700 .58rem/1.4 var(--admin-display); letter-spacing: .18em; text-transform: uppercase; }
.bot-journal__detail-tags { display: flex; align-items: center; gap: 6px; }
.bot-journal__detail-tags time { margin-left: auto; color: var(--admin-muted); font-variant-numeric: tabular-nums; }
.bot-journal__facts { display: grid; gap: 6px; margin-top: 12px; }
.bot-journal__facts > div { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 10px; }
.bot-journal__facts dt { color: var(--admin-gold-dim); font: 700 .62rem/1.6 var(--admin-display); letter-spacing: .1em; text-transform: uppercase; }
.bot-journal__facts dd { margin: 0; overflow-wrap: anywhere; }
.bot-journal__facts dd[data-kind="player"] { color: var(--admin-gold); font-weight: 700; }
.bot-journal__facts dd[data-kind="id"], .bot-journal__facts dd[data-kind="code"] { font-family: Consolas, "Cascadia Mono", monospace; font-size: .86rem; color: #c9bba6; }
.bot-journal__steps { display: grid; gap: 10px; margin: 0; padding: 0 0 0 16px; list-style: none; border-left: 1px solid var(--admin-border); }
.bot-journal__steps li { position: relative; display: grid; gap: 1px; }
.bot-journal__steps li.is-chosen > span:last-child { color: var(--admin-gold); }
.bot-journal__steps li::before { content: ""; position: absolute; left: -21px; top: 6px; width: 9px; height: 9px; border-radius: 50%; background: #8f7a62; box-shadow: 0 0 0 3px #141110; }
.bot-journal__steps li[data-outcome="ok"]::before { background: #afc8a9; }
.bot-journal__steps li[data-outcome="failed"]::before { background: #e59a88; }
.bot-journal__steps li[data-outcome="failed"] > span:last-child { color: #ecb4a9; }
.bot-journal__step-head { display: flex; gap: 10px; color: var(--admin-muted); font-size: .88rem; font-variant-numeric: tabular-nums; }
.bot-journal__step-head span { color: var(--admin-gold-dim); font: 700 .6rem/1.7 var(--admin-display); letter-spacing: .12em; text-transform: uppercase; }
.bot-journal__context { margin: 0; padding: 10px 12px; border: 1px solid var(--admin-border); border-radius: 6px; background: #100e0c; color: #d8cbb6; font: .82rem/1.5 Consolas, "Cascadia Mono", monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
.bot-journal__actions { display: grid; gap: 8px; margin-top: 14px; }
.bot-journal__signature { font-family: Consolas, "Cascadia Mono", monospace; font-size: .9rem; color: #ecb4a9 !important; }

@media (max-width: 1180px) {
  .bot-journal__layout { grid-template-columns: minmax(0, 1fr); }
  .bot-journal__detail { position: static; max-height: none; }
  .bot-journal__filters { grid-template-columns: 1fr; }
}
</style>
