<script setup lang="ts">
// The admin log as a chronicle (db/neon/025): day by day, each action under its emblem, who did it,
// to whom, and what changed. Filtered by kind of action or by a login.
import AdminEmblem from './AdminEmblem.vue'
import { actionEmblems } from '~/utils/adminEmblems'
import { ascendancyById } from '~/utils/ascendancies'
import type { AscendancyId } from '~/types/ascendancy'

type Entry = {
  requestId: string, action: string, at: string, actor: string, actorLogin: string | null,
  player: string | null, playerLogin: string | null, payload: Record<string, any> | null, result: Record<string, any> | null
}
const props = defineProps<{ titles: Map<string, string>, actionLabels: Record<string, string> }>()
const { t, te } = useI18n()
const { user } = useUserSession()
const { data, error, refresh } = useFetch<{ entries: Entry[] }>('/api/sets/admin', { query: { view: 'journal' }, lazy: true, server: false, deep: false })

// The kinds of action, as the admin thinks of them.
const families: Record<string, string[]> = {
  players: ['give_boosters', 'give_vaals', 'reset_limits', 'ascendancy', 'player_power', 'restore_inventory'],
  game: ['game_settings', 'effect_pool', 'explorer_content', 'settings'],
  live: ['event', 'event_messages', 'temple_lines', 'ascendancy_lines', 'temple_cancel', 'event_gift'],
  registry: ['card'],
  access: ['admin_role', 'backup'],
}
const family = ref('all')
const search = ref('')
const familyOptions = computed(() => ['all', ...Object.keys(families)].map(value => ({ value, label: t(`seasonAdmin.journal.families.${value}`) })))
const shown = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return (data.value?.entries ?? []).filter(entry => (family.value === 'all' || families[family.value]!.includes(entry.action))
    && (!needle || [entry.actorLogin, entry.playerLogin].some(login => login?.toLowerCase().includes(needle))))
})
const dayFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' })
const timeFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })


const number = (value: unknown) => typeof value === 'number' ? value.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) : String(value ?? '')
const settingLabel = (key: string) => te(`adminBalance.settings.${key}.label`) ? t(`adminBalance.settings.${key}.label`) : key
const ascendancyName = (id: unknown) => typeof id === 'string' && id in ascendancyById ? t(ascendancyById[id as AscendancyId].nameKey) : t('seasonAdmin.journal.noAscendancy')
const lineKinds: Record<string, string> = { karui_shield: 'karuiShield', explorer_ward: 'explorerWard', no_balls_orbs: 'noBallsOrbs', no_balls_gauge: 'noBallsGauge', priest_claim: 'priestClaim' }

/** What changed, in a few short lines. */
function details(entry: Entry): string[] {
  const payload = entry.payload ?? {}
  const result = entry.result ?? {}
  switch (entry.action) {
    case 'game_settings':
      return Object.entries(result.changes ?? {}).map(([key, change]: [string, any]) => `${settingLabel(key)} : ${number(change.from)} → ${number(change.to)}`)
    case 'give_boosters': return [t('seasonAdmin.journal.boosters', { count: payload.amount }, payload.amount)]
    case 'give_vaals': return [t('seasonAdmin.journal.vaals', { count: payload.amount }, payload.amount)]
    case 'ascendancy': return [ascendancyName(payload.ascendancy)]
    case 'player_power': {
      const power = String(payload.action ?? payload.power ?? '')
      const data = payload.data ?? payload.details ?? {}
      const base = te(`seasonAdmin.journal.powers.${power}`) ? t(`seasonAdmin.journal.powers.${power}`) : power
      return [data.ascendancy ? `${base} · ${ascendancyName(data.ascendancy)}` : data.amount ? `${base} · ${data.amount > 0 ? '+' : ''}${data.amount}` : base]
    }
    case 'event': return [props.titles.get(payload.scenario) ?? String(payload.scenario ?? ''), ...(payload.target ? [t('seasonAdmin.journal.target', { login: payload.target })] : [])]
    case 'settings': return Object.entries(payload).map(([key, on]) => `${te(`seasonAdmin.settings.labels.${key}`) ? t(`seasonAdmin.settings.labels.${key}`) : key} : ${t(on ? 'seasonAdmin.journal.on' : 'seasonAdmin.journal.off')}`)
    case 'event_gift': return [t(payload.paused ? 'seasonAdmin.gifts.state.paused' : 'seasonAdmin.gifts.state.open')]
    case 'admin_role': return [t(`seasonAdmin.journal.role.${payload.change === 'revoke' ? 'revoke' : 'grant'}`)]
    case 'ascendancy_lines': return [lineKinds[payload.kind] ? t(`adminEvents.lines.kinds.${lineKinds[payload.kind]}.title`) : String(payload.kind ?? '')]
    case 'event_messages':
    case 'temple_lines': return [props.titles.get(payload.scenario) ?? String(payload.scenario ?? ''), String(payload.slot ?? '')].filter(Boolean)
    case 'card': return payload.descriptor?.name ? [payload.descriptor.name] : []
    case 'effect_pool': return payload.pool ? [String(payload.pool)] : []
    default: return []
  }
}
// Day by day; the same action repeated by the same admin on the same player is told once, with its count.
type Line = { entry: Entry, count: number, details: string[], since: string }
const days = computed(() => {
  const groups: { day: string, lines: Line[] }[] = []
  for (const entry of shown.value) {
    const day = dayFormat.format(new Date(entry.at))
    if (groups.at(-1)?.day !== day) groups.push({ day, lines: [] })
    const lines = groups.at(-1)!.lines
    const last = lines.at(-1)
    if (last && last.entry.action === entry.action && last.entry.actor === entry.actor && last.entry.player === entry.player) {
      last.count++
      last.since = entry.at
      for (const detail of details(entry)) if (!last.details.includes(detail)) last.details.push(detail)
    } else lines.push({ entry, count: 1, details: details(entry), since: entry.at })
  }
  return groups
})
const who = (entry: Entry) => entry.actor === user.value?.id ? t('seasonAdmin.journal.you') : entry.actorLogin ?? t('seasonAdmin.journal.unknown')
</script>

<template>
  <div class="season-journal">
    <RunicBox padding="md" :wear="false" class="admin-panel">
      <div class="season-journal__filters">
        <RunicRadio v-model="family" :options="familyOptions" size="sm" />
        <RunicInput v-model="search" size="sm" icon="search" :placeholder="t('seasonAdmin.journal.search')"
          :input-attrs="{ 'aria-label': t('seasonAdmin.journal.search') }" />
      </div>
    </RunicBox>

    <RunicBox v-if="error && !data" padding="md" :wear="false" class="admin-panel">
      <p role="alert">{{ t('seasonAdmin.journal.failed') }}</p>
      <RunicButton size="sm" @click="refresh()">{{ t('seasonAdmin.feedback.retry') }}</RunicButton>
    </RunicBox>
    <p v-else-if="!data" class="admin-muted" role="status">{{ t('seasonAdmin.journal.loading') }}</p>
    <RunicBox v-else-if="!days.length" padding="md" :wear="false" class="admin-panel season-journal__empty">
      <AdminEmblem id="audit" :size="56" dim />
      <p>{{ t('seasonAdmin.journal.empty') }}</p>
    </RunicBox>

    <RunicBox v-for="group in days" v-else :key="group.day" padding="md" :wear="false" class="admin-panel">
      <h2 class="season-journal__day">{{ group.day }}</h2>
      <ol class="season-journal__entries">
        <li v-for="{ entry, count, details: lineDetails, since } in group.lines" :key="entry.requestId" class="season-journal__entry">
          <AdminEmblem :id="actionEmblems[entry.action] ?? 'audit'" :size="38" />
          <div class="season-journal__text">
            <strong>{{ actionLabels[entry.action] ?? entry.action }}<span v-if="count > 1" class="season-journal__count">× {{ count }}</span></strong>
            <p>
              <i18n-t keypath="seasonAdmin.journal.by" scope="global" tag="span"><template #who><b>{{ who(entry) }}</b></template></i18n-t>
              <template v-if="entry.player">
                · <i18n-t keypath="seasonAdmin.journal.for" scope="global" tag="span"><template #who><b>{{ entry.playerLogin ?? t('seasonAdmin.journal.gonePlayer') }}</b></template></i18n-t>
              </template>
            </p>
            <ul v-if="lineDetails.length" class="season-journal__details">
              <li v-for="(detail, k) in lineDetails.slice(0, 8)" :key="k">{{ detail }}</li>
              <li v-if="lineDetails.length > 8" class="season-journal__more">{{ t('seasonAdmin.journal.more', { count: lineDetails.length - 8 }) }}</li>
            </ul>
          </div>
          <time :datetime="entry.at">
            <template v-if="count > 1">{{ timeFormat.format(new Date(since)) }} · </template>{{ timeFormat.format(new Date(entry.at)) }}
          </time>
        </li>
      </ol>
    </RunicBox>
  </div>
</template>

<style scoped>
.season-journal { display: grid; gap: var(--admin-gap); }
.season-journal__filters { display: flex; flex-wrap: wrap; gap: 12px 18px; align-items: center; justify-content: space-between; }
.season-journal__filters .runic-input { flex: 0 1 300px; }
.season-journal__empty :deep(.runic-box__content) { justify-items: center; text-align: center; }
.season-journal__empty p { color: var(--text-dim); font: italic 1.05rem/1.4 "Crimson Text", Georgia, serif; }
.season-journal__day {
  display: flex; align-items: center; gap: .8em;
  color: #c9a06e !important; font: 700 .72rem/1.2 "Cinzel", Georgia, serif !important; letter-spacing: .22em; text-transform: uppercase;
}
.season-journal__day::first-letter { text-transform: uppercase; }
.season-journal__day::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, #8a643f88, transparent); }
.season-journal__entries { display: grid; margin: 0; padding: 0; list-style: none; }
.season-journal__entry {
  display: grid; grid-template-columns: 38px minmax(0, 1fr) auto; gap: 14px; align-items: start;
  padding: 12px 0; border-top: 1px solid rgba(144, 111, 73, .2);
}
.season-journal__entry:first-child { border-top: 0; }
.season-journal__text strong { color: var(--text-strong); font: 700 .86rem/1.3 "Cinzel", Georgia, serif; letter-spacing: .03em; }
.season-journal__text p { margin-top: 2px; color: var(--text-dim); font: italic 1rem/1.35 "Crimson Text", Georgia, serif; }
.season-journal__text b { color: var(--text-body); font-style: normal; font-weight: 700; }
.season-journal__details { display: flex; flex-wrap: wrap; gap: 6px; margin: 7px 0 0; padding: 0; list-style: none; }
.season-journal__details li {
  padding: .2rem .55rem; border: 1px solid rgba(144, 111, 73, .3); border-radius: 3px; background: #0b090899;
  color: var(--text-body); font: 1rem/1.3 "Crimson Text", Georgia, serif;
}
.season-journal__count {
  margin-left: .6em; padding: .1rem .4rem; border: 1px solid #765231; border-radius: 3px;
  color: #f7cd8b; background: #372816; font-size: .68rem; letter-spacing: .06em;
}
.season-journal__more { color: var(--text-dim) !important; font-style: italic !important; }
.season-journal__entry time { padding-top: 3px; color: var(--text-mute); font: 700 .72rem/1 "Cinzel", Georgia, serif; letter-spacing: .08em; }
</style>
