<script setup lang="ts">
import type { AscendancyContent, GameSetting, GameSettingUnit } from '~/types/seasonAdmin'
import EffectPoolEditor from '~/components/admin/content/EffectPoolEditor.vue'
import ExplorerContentEditor from '~/components/admin/content/ExplorerContentEditor.vue'

const props = withDefaults(defineProps<{ endpoint?: string }>(), { endpoint: '/api/sets/admin' })
const emit = defineEmits<{ change: [] }>()
const { user } = useUserSession()
const { data, error, refresh } = useFetch<{ settings: GameSetting[], content?: AscendancyContent }>(() => props.endpoint, {
  query: { view: 'balance' }, lazy: true, server: false, deep: false,
})

// One tab per feature. The next ones appear with their feature, already announced here.
const sections = [
  { value: 'altar', label: 'Autel' },
  { value: 'temple', label: 'Temple' },
  { value: 'no_balls', label: 'No Balls' },
  { value: 'ascendancies', label: 'Ascendances' },
  { value: 'trades', label: 'Échanges' },
  { value: 'gambler', label: 'Perandus Gambler' },
  { value: 'explorer', label: 'Kalguuran Explorer' },
]
const groupTitles: Record<string, string> = {
  'altar.normal': 'Autel · carte normale',
  'altar.foil': 'Autel · carte foil',
  'altar.atlas': 'Atlas Influence',
  no_balls: 'Vaal or No Balls',
  ascendancy: 'Ascendances · déblocage et changement',
  karui: 'Karui Guardian',
  priest: 'Vaal Priest',
  trades: 'Échanges',
  gambler: 'Perandus Gambler · mise',
  explorer: 'Kalguuran Explorer · paquets',
}
const units: Record<GameSettingUnit, string> = {
  percent: '%', orbs: 'orbes', points: 'points', hours: 'h', minutes: 'min', days: 'jours', count: '',
}
const colours: Record<string, string> = {
  nothing: '#7a7062', foil: '#d6a85a', destroyed: '#9a4330', transform: '#7d6a9e', duplicate: '#4f8a7e',
  synthesised: '#6fb1c9', lose_foil: '#8d8170', bonus: '#d6a85a',
}

const settings = computed(() => data.value?.settings ?? [])
const content = computed(() => data.value?.content)
// The Gambler's machine belongs to its tab; every other table (packs, events) to the Explorer's.
const sectionPools = computed(() => (content.value?.pools ?? [])
  .filter(pool => (pool.id === 'gambler' ? 'gambler' : 'explorer') === section.value))
async function contentSaved() {
  await refresh()
  emit('change')
}
const available = computed(() => new Set(settings.value.map(setting => setting.section)))
const section = ref('altar')
const draft = reactive<Record<string, number | null>>({})
const saving = ref(false)
const feedback = ref('')
const failure = ref('')
const retry = shallowRef<{ id: string, fingerprint: string }>()

watch(settings, list => {
  for (const key of Object.keys(draft)) delete draft[key]
  for (const setting of list) draft[setting.key] = setting.value
}, { immediate: true })

const format = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
const shortLabel = (setting: GameSetting) => {
  const label = setting.label.split(' · ').slice(1).join(' · ') || setting.label
  return label.charAt(0).toLocaleUpperCase('fr-FR') + label.slice(1)
}
const outcomeOf = (key: string) => key.split('.').at(-1) ?? ''
const valueOf = (setting: GameSetting) => draft[setting.key] ?? Number.NaN
const changed = (setting: GameSetting) => valueOf(setting) !== setting.value
const outOfBounds = (setting: GameSetting) => {
  const value = valueOf(setting)
  return !Number.isFinite(value) || value < setting.minimum || value > setting.maximum || Math.round(value * 100) !== value * 100
}

const groups = computed(() => {
  const byGroup = new Map<string, GameSetting[]>()
  for (const setting of settings.value.filter(entry => entry.section === section.value)) {
    // altar.normal.nothing → altar.normal; no_balls.level1 → no_balls (one panel per section).
    const parts = setting.key.split('.')
    const key = setting.totalGroup ?? (parts.length > 2 ? parts.slice(0, 2).join('.') : parts[0])
    byGroup.set(key, [...byGroup.get(key) ?? [], setting])
  }
  return [...byGroup].map(([key, rows]) => {
    const shares = Boolean(rows[0]?.totalGroup)
    const total = rows.reduce((sum, row) => sum + (Number.isFinite(valueOf(row)) ? valueOf(row) : 0), 0)
    return { key, title: groupTitles[key] ?? key, rows, shares, total: Math.round(total * 100) / 100 }
  })
})

const pending = computed(() => settings.value.filter(changed))
const problems = computed(() => {
  const list: string[] = []
  for (const setting of settings.value) {
    if (outOfBounds(setting)) list.push(`${setting.label} : entre ${format(setting.minimum)} et ${format(setting.maximum)}, deux décimales au plus.`)
  }
  const shareGroups = new Map<string, number>()
  for (const setting of settings.value) {
    if (setting.totalGroup) shareGroups.set(setting.totalGroup, (shareGroups.get(setting.totalGroup) ?? 0) + (valueOf(setting) || 0))
  }
  for (const [group, total] of shareGroups) {
    if (Math.round(total * 100) !== 10000) list.push(`${groupTitles[group] ?? group} : les parts doivent totaliser 100 % (actuellement ${format(total)} %).`)
  }
  const bonus = draft['altar.atlas.bonus'], nothing = draft['altar.normal.nothing']
  if (bonus != null && nothing != null && bonus > nothing) list.push('Le bonus Atlas ne peut pas dépasser la chance de « Rien ».')
  return list
})
const lastChange = computed(() => settings.value
  .filter(setting => setting.updatedAt)
  .sort((a, b) => Date.parse(b.updatedAt!) - Date.parse(a.updatedAt!))[0])
const dateLabel = (value: string) => new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short',
}).format(new Date(value))

function input(setting: GameSetting, event: Event) {
  const raw = (event.target as HTMLInputElement).value.replace(',', '.')
  draft[setting.key] = raw === '' ? null : Number(raw)
  feedback.value = ''
}

function reset() {
  for (const setting of settings.value) draft[setting.key] = setting.value
  failure.value = feedback.value = ''
}

async function save() {
  if (!pending.value.length || problems.value.length || saving.value) return
  const values = Object.fromEntries(pending.value.map(setting => [setting.key, valueOf(setting)]))
  const fingerprint = JSON.stringify(values)
  // A save that failed on the network is retried with the same request id: it is applied once.
  const requestId = retry.value?.fingerprint === fingerprint ? retry.value.id : crypto.randomUUID()
  retry.value = { id: requestId, fingerprint }
  saving.value = true
  failure.value = feedback.value = ''
  try {
    const result = await $fetch<{ updated: number }>(props.endpoint, {
      method: 'POST', body: { action: 'game_settings', requestId, data: { values } },
    })
    retry.value = undefined
    feedback.value = result.updated > 1 ? `${result.updated} réglages enregistrés.` : 'Réglage enregistré.'
    await refresh()
    emit('change')
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    if (status && status < 500) retry.value = undefined
    failure.value = (cause as { statusMessage?: string, data?: { statusMessage?: string } }).data?.statusMessage
      ?? 'L’enregistrement a échoué. Réessaie : il ne sera appliqué qu’une fois.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="season-balance" aria-label="Équilibrage">
    <div class="balance-tabs" role="tablist" aria-label="Sections">
      <button v-for="entry in sections" :key="entry.value" type="button" role="tab" class="balance-tab"
        :class="{ 'balance-tab--active': section === entry.value }" :aria-selected="section === entry.value"
        :disabled="!available.has(entry.value)" @click="section = entry.value">
        {{ entry.label }}<small v-if="!available.has(entry.value)">à venir</small>
      </button>
    </div>

    <RunicBox v-if="error && !data" padding="sm" :wear="false" class="admin-panel" role="alert">
      <p>Les réglages sont indisponibles.</p>
      <RunicButton size="sm" rune-left="" rune-right="" @click="refresh()">Réessayer</RunicButton>
    </RunicBox>
    <p v-else-if="!data" role="status">Chargement des réglages…</p>

    <template v-else>
      <RunicBox v-for="group in groups" :key="group.key" padding="sm" :wear="false" class="admin-panel balance-group"
        role="region" :aria-label="group.title">
        <h2>{{ group.title }}</h2>
        <div v-if="group.shares" class="balance-stack" aria-hidden="true">
          <span v-for="row in group.rows" :key="row.key"
            :style="{ flexGrow: Math.max(0, valueOf(row) || 0), background: colours[outcomeOf(row.key)] }" />
          <span v-if="group.total < 100" class="balance-stack__gap" :style="{ flexGrow: 100 - group.total }" />
        </div>
        <p v-if="group.shares" class="balance-total" :class="{ 'balance-total--error': group.total !== 100 }">
          Total : {{ format(group.total) }} %
          <template v-if="group.total === 100"> · le tirage est complet</template>
          <template v-else-if="group.total < 100"> · il manque {{ format(100 - group.total) }} points</template>
          <template v-else> · {{ format(group.total - 100) }} points de trop</template>
        </p>
        <div class="balance-table" role="table" :aria-label="group.title">
          <div class="balance-row balance-row--head" role="row">
            <span role="columnheader">Issue</span><span role="columnheader">Part</span>
            <span role="columnheader">Valeur</span><span role="columnheader">Par défaut</span>
          </div>
          <div v-for="row in group.rows" :key="row.key" class="balance-row" role="row"
            :class="{ 'balance-row--changed': changed(row) }">
            <div role="cell">
              <h3>{{ shortLabel(row) }}</h3>
              <p v-if="row.help" class="admin-muted">{{ row.help }}</p>
            </div>
            <div role="cell" class="balance-bar" aria-hidden="true">
              <span :style="{ width: Math.min(100, Math.max(0, (valueOf(row) || 0) / row.maximum * 100)) + '%', background: colours[outcomeOf(row.key)] ?? '#a8743f' }" />
            </div>
            <label role="cell" class="balance-field" :class="{ 'balance-field--error': outOfBounds(row) }">
              <input class="admin-groove" type="number" inputmode="decimal" :min="row.minimum" :max="row.maximum" step="0.01"
                :value="draft[row.key] ?? ''" :aria-label="row.label" :disabled="saving" @input="input(row, $event)">
              <span>{{ units[row.unit] }}</span>
            </label>
            <div role="cell" class="balance-default">
              <button v-if="changed(row)" type="button" :disabled="saving" @click="draft[row.key] = row.defaultValue">
                {{ format(row.defaultValue) }} {{ units[row.unit] }} · rétablir
              </button>
              <span v-else>{{ format(row.defaultValue) }} {{ units[row.unit] }}</span>
            </div>
          </div>
        </div>
      </RunicBox>

      <div class="balance-save" :class="{ 'balance-save--pending': pending.length }">
        <div>
          <strong v-if="pending.length">{{ pending.length }} modification{{ pending.length > 1 ? 's' : '' }} non enregistrée{{ pending.length > 1 ? 's' : '' }}</strong>
          <strong v-else>Aucune modification en attente</strong>
          <p v-for="problem in problems" :key="problem" class="balance-save__error" role="alert">{{ problem }}</p>
          <p v-if="failure" class="balance-save__error" role="alert">{{ failure }}</p>
          <p v-else-if="feedback" role="status">{{ feedback }}</p>
        </div>
        <RunicButton size="sm" variant="secondary" rune-left="" rune-right="" :disabled="saving || !pending.length" @click="reset">Annuler</RunicButton>
        <RunicButton size="sm" rune-left="" rune-right="" :disabled="saving || !pending.length || problems.length > 0" @click="save">
          {{ saving ? 'Enregistrement…' : 'Enregistrer' }}
        </RunicButton>
      </div>
      <p class="admin-muted balance-last">
        <template v-if="lastChange">
          Dernière modification : {{ dateLabel(lastChange.updatedAt!) }},
          {{ lastChange.updatedBy === user?.id ? 'par ton compte' : 'par le compte Twitch ' + lastChange.updatedBy }}.
        </template>
        <template v-else>Toutes les valeurs sont celles de départ.</template>
        Chaque changement est inscrit au Journal admin.
      </p>

      <template v-if="content">
        <EffectPoolEditor v-for="pool in sectionPools" :key="pool.id" :pool="pool" :pools="content.pools" :runes="content.runes"
          :endpoint="endpoint" @saved="contentSaved" />
        <ExplorerContentEditor v-if="section === 'explorer'" :runes="content.runes" :recipes="content.recipes" :pools="content.pools"
          :endpoint="endpoint" @saved="contentSaved" />
      </template>
    </template>
  </section>
</template>

<style scoped>
.season-balance { display: grid; gap: var(--admin-gap); min-width: 0; }

.balance-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
.balance-tab {
  display: inline-flex; align-items: baseline; gap: .9rem; min-height: 38px; padding: 0 14px;
  color: var(--admin-text); background: #14110f; border: 1px solid #2e261e; border-radius: 4px;
  font: 600 .86rem/1 system-ui, sans-serif; cursor: pointer;
}
.balance-tab small { color: #6d6356; font: 500 .64rem/1 ui-monospace, monospace; letter-spacing: .04em; }
.balance-tab:disabled { color: #8f8576; font-weight: 450; cursor: default; }
.balance-tab--active {
  color: #ffdab5; background: linear-gradient(90deg, #46301e, #211912); border-color: #745333;
  box-shadow: inset 0 -2px 0 #d68642;
}

.balance-stack { display: flex; gap: 2px; height: 14px; }
.balance-stack span { min-width: 0; border-radius: 2px; }
.balance-stack__gap { background: #1a1411; outline: 1px solid #c46a4c; outline-offset: -1px; }
.balance-total { justify-self: end; color: #a9b98d; font-size: .82rem; }
.balance-total--error { color: #e08a6c; }

.balance-table { display: grid; }
.balance-row {
  position: relative; display: grid; align-items: center; gap: 16px;
  grid-template-columns: minmax(160px, 1.1fr) minmax(120px, 1.5fr) 104px 150px;
  padding: 8px 0;
}
.balance-row--head {
  padding: 0 0 8px; border-bottom: 1px solid #4a3828; color: #af926b;
  font: 500 .64rem/1.2 ui-monospace, monospace; letter-spacing: .1em; text-transform: uppercase;
}
.balance-row--head span:nth-child(n + 3) { text-align: right; }
.balance-row--changed::before {
  content: ""; position: absolute; left: -12px; top: 12px; width: 3px; height: 16px; border-radius: 1px; background: #d68642;
}
.balance-row p { font-size: .8rem; }

.balance-bar { height: 8px; border-radius: 4px; background: #231d17; overflow: hidden; }
.balance-bar span { display: block; height: 100%; border-radius: 4px; }

.balance-field { position: relative; display: block; }
.balance-field input {
  min-height: 32px; padding-right: 2.6rem; text-align: right;
  font: 500 .95rem/1 ui-monospace, monospace;
}
.balance-row--changed .balance-field input { border-color: #b07a45; color: #ffdab5; }
.balance-field--error input { border-color: #c46a4c; }
.balance-field span {
  position: absolute; right: .7rem; top: 50%; transform: translateY(-50%);
  color: #8f8576; font-size: .78rem; pointer-events: none;
}
.balance-field input::-webkit-inner-spin-button { appearance: none; }

.balance-default { text-align: right; color: #8f8576; font-size: .8rem; }
.balance-default button {
  padding: 0; color: var(--admin-accent); background: none; border: 0; font: inherit; cursor: pointer;
}
.balance-default button:hover { text-decoration: underline; }

.balance-save {
  display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 10px;
  padding: 12px 18px; background: #171310; border: 1px solid #5a4330; border-radius: 4px;
}
.balance-save--pending { border-left: 3px solid #d68642; }
.balance-save p { font-size: .82rem; }
.balance-save__error { color: #e08a6c; }
.balance-last { font-size: .8rem; }

@media (max-width: 760px) {
  .balance-row { grid-template-columns: minmax(0, 1fr) 104px; row-gap: 6px; }
  .balance-row--head { display: none; }
  .balance-bar { grid-column: 1 / -1; grid-row: 2; }
  .balance-default { grid-column: 1 / -1; text-align: left; }
  .balance-save { grid-template-columns: 1fr 1fr; }
  .balance-save > div { grid-column: 1 / -1; }
}
</style>
