<script setup lang="ts">
// Every number of the game, laid out by the system it tunes: the Altar's roll drawn as the band of
// its outcomes, each ascendancy on its own plate (the feat that unlocks it, the powers it gives),
// No Balls as its gauge and its three levels. Nothing is saved until the bar at the bottom says so;
// a value is checked against its bounds, and every roll must total 100 %.
import type { AscendancyContent, GameSetting, GameSettingUnit } from '~/types/seasonAdmin'
import type { AscendancyId } from '~/types/ascendancy'
import EffectPoolEditor from '~/components/admin/content/EffectPoolEditor.vue'
import ExplorerContentEditor from '~/components/admin/content/ExplorerContentEditor.vue'
import BalanceSetting from '~/components/admin/balance/BalanceSetting.vue'
import AdminEmblem from '~/components/admin/AdminEmblem.vue'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import NoBallsGauge from '~/components/noBalls/NoBallsGauge.vue'
import { ascendancyById } from '~/utils/ascendancies'
import type { AdminEmblemId } from '~/utils/adminEmblems'

const props = withDefaults(defineProps<{ endpoint?: string }>(), { endpoint: '/api/sets/admin' })
const emit = defineEmits<{ change: [] }>()
const { user } = useUserSession()
const { t, te } = useI18n()
const { data, error, refresh } = useFetch<{ settings: GameSetting[], content?: AscendancyContent }>(() => props.endpoint, {
  query: { view: 'balance' }, lazy: true, server: false, deep: false,
})

// One tab per system with numbers to tune. The Temple has none: its verdict is the Altar's roll,
// and its sessions have their own view (Admin › Temple).
const sections: { value: string, labelKey: string, emblem: AdminEmblemId | null, ascendancy?: AscendancyId }[] = [
  { value: 'altar', labelKey: 'adminBalance.sections.altar', emblem: 'altar' },
  { value: 'no_balls', labelKey: 'adminBalance.sections.noBalls', emblem: 'vaal' },
  { value: 'ascendancies', labelKey: 'adminBalance.sections.ascendancies', emblem: 'balance' },
  { value: 'trades', labelKey: 'adminBalance.sections.trades', emblem: 'market' },
  { value: 'gambler', labelKey: 'adminBalance.sections.gambler', emblem: null, ascendancy: 'perandus_gambler' },
  { value: 'explorer', labelKey: 'adminBalance.sections.explorer', emblem: null, ascendancy: 'kalguuran_explorer' },
]
const route = useRoute()
const router = useRouter()
const section = ref(typeof route.query.section === 'string' && sections.some(entry => entry.value === route.query.section) ? route.query.section : 'altar')
watch(section, value => { void router.replace({ query: { ...route.query, section: value === 'altar' ? undefined : value } }) })
const current = computed(() => sections.find(entry => entry.value === section.value)!)

// A count has no unit, except the feats, which count something precise.
const unitLabel = (setting: GameSetting) => te(`adminBalance.featUnits.${setting.key}`)
  ? t(`adminBalance.featUnits.${setting.key}`) : setting.unit === 'count' ? '' : t(`adminBalance.units.${setting.unit as GameSettingUnit}`)
const colours: Record<string, string> = {
  nothing: '#8a7f70', foil: '#d9ab5c', destroyed: '#a8452f', transform: '#8a73b0', duplicate: '#4f9a8a',
  synthesised: '#6fb1c9', lose_foil: '#9c8c76',
}

const settings = computed(() => data.value?.settings ?? [])
const byKey = computed(() => new Map(settings.value.map(setting => [setting.key, setting])))
const content = computed(() => data.value?.content)
// The Gambler's machine belongs to its tab; every other table (packs, events) to the Explorer's.
const sectionPools = computed(() => (content.value?.pools ?? [])
  .filter(pool => (pool.id === 'gambler' ? 'gambler' : 'explorer') === section.value))
async function contentSaved() {
  await refresh()
  emit('change')
}
const available = computed(() => new Set(settings.value.map(setting => setting.section)))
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
// A setting added by a later migration keeps the label and help stored with it until the dictionary has its own.
const settingLabel = (setting: GameSetting) => te(`adminBalance.settings.${setting.key}.label`)
  ? t(`adminBalance.settings.${setting.key}.label`) : setting.label
const settingHelp = (setting: GameSetting) => te(`adminBalance.settings.${setting.key}.help`)
  ? t(`adminBalance.settings.${setting.key}.help`) : setting.help
/** The label without the name of its group ("Carte normale · détruite" → "Détruite"). */
const shortLabel = (setting: GameSetting) => {
  const full = settingLabel(setting)
  const label = full.split(' · ').slice(1).join(' · ') || full
  return label.charAt(0).toLocaleUpperCase('fr-FR') + label.slice(1)
}
const outcomeOf = (key: string) => key.split('.').at(-1) ?? ''
const valueOf = (setting: GameSetting) => draft[setting.key] ?? Number.NaN
const changed = (setting: GameSetting) => valueOf(setting) !== setting.value
const outOfBounds = (setting: GameSetting) => {
  const value = valueOf(setting)
  return !Number.isFinite(value) || value < setting.minimum || value > setting.maximum || Math.round(value * 100) !== value * 100
}
const pick = (keys: string[]) => keys.map(key => byKey.value.get(key)).filter((setting): setting is GameSetting => Boolean(setting))
const inSection = (name: string) => settings.value.filter(setting => setting.section === name)

// ---- The Altar: the two rolls, drawn as the band of their outcomes ----
const rolls = computed(() => ['altar.normal', 'altar.foil'].map(group => {
  const rows = settings.value.filter(setting => setting.totalGroup === group)
  const total = Math.round(rows.reduce((sum, row) => sum + (Number.isFinite(valueOf(row)) ? valueOf(row) : 0), 0) * 100) / 100
  return { group, title: t(`adminBalance.rolls.${group === 'altar.normal' ? 'normal' : 'foil'}.title`),
    lead: t(`adminBalance.rolls.${group === 'altar.normal' ? 'normal' : 'foil'}.lead`), rows, total }
}).filter(roll => roll.rows.length))

// ---- The ascendancies: one plate each, its feat and its powers ----
const ascendancyPlates: { id: AscendancyId, feat: string, powers: string[], machine?: string }[] = [
  { id: 'vaal_priest', feat: 'ascendancy.feat_priest', powers: ['priest.daily_bonus', 'priest.reprieve_minutes', 'priest.redeem_cost'] },
  { id: 'perandus_gambler', feat: 'ascendancy.feat_gambler', powers: [], machine: 'gambler' },
  { id: 'karui_guardian', feat: 'ascendancy.feat_karui', powers: ['karui.shield_cost'] },
  { id: 'kalguuran_explorer', feat: 'ascendancy.feat_explorer', powers: [], machine: 'explorer' },
]

// ---- No Balls: the gauge and its three levels ----
const gaugeOn = computed({
  get: () => (draft['no_balls.enabled'] ?? 0) >= 1,
  set: (on: boolean) => { draft['no_balls.enabled'] = on ? 1 : 0 },
})
const levels = computed(() => [1, 2, 3].map(level => ({
  level,
  roman: 'I'.repeat(level),
  threshold: byKey.value.get(`no_balls.level${level}`),
  multiplier: byKey.value.get(`no_balls.multiplier${level}`),
  at: Math.min(100, Math.max(0, draft[`no_balls.level${level}`] ?? 0)),
  keep: draft[`no_balls.multiplier${level}`] ?? 0,
})))

const pending = computed(() => settings.value.filter(changed))
const pendingIn = (name: string) => pending.value.filter(setting => setting.section === name).length
const tabs = computed(() => sections.filter(entry => available.value.has(entry.value)).map(entry => ({
  value: entry.value, label: t(entry.labelKey), count: pendingIn(entry.value) || undefined,
})))
const problems = computed(() => {
  const list: string[] = []
  for (const setting of settings.value) {
    if (outOfBounds(setting)) {
      list.push(t('adminBalance.problems.bounds', { label: settingLabel(setting), minimum: format(setting.minimum), maximum: format(setting.maximum) }))
    }
  }
  for (const roll of rolls.value) {
    if (Math.round(roll.total * 100) !== 10000) list.push(t('adminBalance.problems.shares', { group: roll.title, total: format(roll.total) }))
  }
  const bonus = draft['altar.atlas.bonus'], nothing = draft['altar.normal.nothing']
  if (bonus != null && nothing != null && bonus > nothing) list.push(t('adminBalance.problems.atlasBonus'))
  return list
})
const lastChange = computed(() => settings.value
  .filter(setting => setting.updatedAt)
  .sort((a, b) => Date.parse(b.updatedAt!) - Date.parse(a.updatedAt!))[0])
const dateLabel = (value: string) => new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short',
}).format(new Date(value))

function set(setting: GameSetting, value: number | null) {
  draft[setting.key] = value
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
    feedback.value = t('adminBalance.saved', { count: result.updated }, result.updated)
    await refresh()
    emit('change')
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    if (status && status < 500) retry.value = undefined
    failure.value = (cause as { statusMessage?: string, data?: { statusMessage?: string } }).data?.statusMessage
      ?? t('adminBalance.saveFailed')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="season-balance" :aria-label="t('adminBalance.label')">
    <RunicTabs v-model="section" :tabs="tabs" :label="t('adminBalance.sectionsLabel')" />

    <RunicBox v-if="error && !data" padding="sm" :wear="false" class="admin-panel" role="alert">
      <p>{{ t('adminBalance.unavailable') }}</p>
      <RunicButton size="sm" @click="refresh()">{{ t('adminBalance.retry') }}</RunicButton>
    </RunicBox>
    <p v-else-if="!data" class="admin-muted" role="status">{{ t('adminBalance.loading') }}</p>

    <template v-else>
      <!-- What this system is, in one sentence, under its sign. -->
      <header class="balance-intro">
        <AscendancyEmblem v-if="current.ascendancy" :id="current.ascendancy" :size="58" />
        <AdminEmblem v-else-if="current.emblem" :id="current.emblem" :size="58" />
        <div>
          <h2>{{ t(current.labelKey) }}</h2>
          <p>{{ t(`adminBalance.intro.${section}`) }}</p>
        </div>
      </header>

      <!-- ===== The Altar ===== -->
      <template v-if="section === 'altar'">
        <RunicBox v-for="roll in rolls" :key="roll.group" padding="md" :wear="false" class="admin-panel balance-roll"
          role="region" :aria-label="roll.title">
          <div class="balance-roll__heading">
            <div>
              <h3 class="balance-title">{{ roll.title }}</h3>
              <p class="balance-lead">{{ roll.lead }}</p>
            </div>
            <span class="balance-roll__total" :class="{ 'is-wrong': roll.total !== 100 }">
              <template v-if="roll.total === 100">{{ t('adminBalance.total.complete', { total: format(roll.total) }) }}</template>
              <template v-else-if="roll.total < 100">{{ t('adminBalance.total.missing', { total: format(roll.total), gap: format(100 - roll.total) }) }}</template>
              <template v-else>{{ t('adminBalance.total.excess', { total: format(roll.total), excess: format(roll.total - 100) }) }}</template>
            </span>
          </div>
          <!-- The roll itself: one band, each outcome its share. -->
          <div class="balance-band" aria-hidden="true">
            <span v-for="row in roll.rows" :key="row.key" class="balance-band__share"
              :style="{ flexGrow: Math.max(0, valueOf(row) || 0), '--share': colours[outcomeOf(row.key)] }">
              <OutcomeSigil v-if="(valueOf(row) || 0) >= 8" :outcome="outcomeOf(row.key)" :size="22" />
              <b v-if="(valueOf(row) || 0) >= 8">{{ format(valueOf(row) || 0) }} %</b>
            </span>
            <span v-if="roll.total < 100" class="balance-band__gap" :style="{ flexGrow: 100 - roll.total }" />
          </div>
          <div class="balance-outcomes">
            <BalanceSetting v-for="row in roll.rows" :key="row.key" card :setting="row" :model-value="draft[row.key] ?? null"
              :label="shortLabel(row)" :help="settingHelp(row)" :unit="unitLabel(row)" :disabled="saving" :invalid="outOfBounds(row)"
              @update:model-value="set(row, $event)">
              <template #sign><OutcomeSigil :outcome="outcomeOf(row.key)" :size="34" /></template>
            </BalanceSetting>
          </div>
        </RunicBox>
        <RunicBox v-for="row in pick(['altar.atlas.bonus'])" :key="row.key" padding="md" :wear="false" class="admin-panel">
          <h3 class="balance-title">{{ t('adminBalance.groups.altarAtlas') }}</h3>
          <BalanceSetting :setting="row" :model-value="draft[row.key] ?? null" :label="shortLabel(row)" :help="settingHelp(row)"
            :unit="unitLabel(row)" :disabled="saving" :invalid="outOfBounds(row)" @update:model-value="set(row, $event)">
            <template #sign><OutcomeSigil outcome="foil" :size="26" /></template>
          </BalanceSetting>
        </RunicBox>
        <!-- The series of « rien » that corrupts a standard card (db/neon/036) -->
        <RunicBox v-if="pick(['corruption.streak', 'corruption.priest_streak']).length" padding="md" :wear="false" class="admin-panel">
          <h3 class="balance-title">{{ t('adminBalance.groups.altarCorruption') }}</h3>
          <p class="balance-lead">{{ t('adminBalance.groups.altarCorruptionLead') }}</p>
          <div class="balance-settings">
            <BalanceSetting v-for="row in pick(['corruption.streak', 'corruption.priest_streak'])" :key="row.key" :setting="row"
              :model-value="draft[row.key] ?? null" :label="settingLabel(row)" :help="settingHelp(row)" :unit="unitLabel(row)"
              :disabled="saving" :invalid="outOfBounds(row)" @update:model-value="set(row, $event)">
              <template #sign><OutcomeSigil outcome="corrupted" :size="26" /></template>
            </BalanceSetting>
          </div>
        </RunicBox>
      </template>

      <!-- ===== The ascendancies ===== -->
      <template v-else-if="section === 'ascendancies'">
        <RunicBox padding="md" :wear="false" class="admin-panel">
          <h3 class="balance-title">{{ t('adminBalance.ascendancy.access') }}</h3>
          <p class="balance-lead">{{ t('adminBalance.ascendancy.accessLead') }}</p>
          <div class="balance-settings">
            <BalanceSetting v-for="row in pick(['ascendancy.registry_percent', 'ascendancy.change_cost'])" :key="row.key" :setting="row"
              :model-value="draft[row.key] ?? null" :label="settingLabel(row)" :help="settingHelp(row)" :unit="unitLabel(row)"
              :disabled="saving" :invalid="outOfBounds(row)" @update:model-value="set(row, $event)" />
          </div>
        </RunicBox>
        <div class="balance-plates">
          <RunicBox v-for="plate in ascendancyPlates" :key="plate.id" padding="md" :wear="false" class="admin-panel balance-plate"
            :style="{ '--hue': ascendancyById[plate.id].hue }" role="region" :aria-label="t(ascendancyById[plate.id].nameKey)">
            <header class="balance-plate__head">
              <AscendancyEmblem :id="plate.id" :size="64" />
              <div>
                <h3 class="balance-title">{{ t(ascendancyById[plate.id].nameKey) }}</h3>
                <p class="balance-lead">{{ t(`adminBalance.ascendancy.lead.${plate.id}`) }}</p>
              </div>
            </header>
            <p class="balance-caption">{{ t('adminBalance.ascendancy.feat') }}</p>
            <BalanceSetting v-for="row in pick([plate.feat])" :key="row.key" :setting="row" :model-value="draft[row.key] ?? null"
              :label="t('adminBalance.ascendancy.featLabel')" :help="settingHelp(row)" :unit="unitLabel(row)" :disabled="saving"
              :invalid="outOfBounds(row)" @update:model-value="set(row, $event)" />
            <p class="balance-caption">{{ t('adminBalance.ascendancy.powers') }}</p>
            <BalanceSetting v-for="row in pick(plate.powers)" :key="row.key" :setting="row" :model-value="draft[row.key] ?? null"
              :label="settingLabel(row)" :help="settingHelp(row)" :unit="unitLabel(row)" :disabled="saving" :invalid="outOfBounds(row)"
              @update:model-value="set(row, $event)" />
            <div v-if="plate.machine" class="balance-plate__machine">
              <p>{{ t(`adminBalance.ascendancy.machine.${plate.machine}`) }}</p>
              <RunicButton size="sm" variant="secondary" @click="section = plate.machine">{{ t('adminBalance.ascendancy.open') }}</RunicButton>
            </div>
          </RunicBox>
        </div>
      </template>

      <!-- ===== No Balls ===== -->
      <template v-else-if="section === 'no_balls'">
        <RunicBox padding="md" :wear="false" class="admin-panel">
          <div class="balance-roll__heading">
            <div>
              <h3 class="balance-title">{{ t('adminBalance.noBalls.gauge') }}</h3>
              <p class="balance-lead">{{ t('adminBalance.noBalls.gaugeLead') }}</p>
            </div>
            <label class="balance-switch">
              <RunicRadio v-model="gaugeOn" toggle toggle-color="vaal" :disabled="saving" />
              {{ t(gaugeOn ? 'adminBalance.noBalls.on' : 'adminBalance.noBalls.off') }}
            </label>
          </div>
          <!-- The gauge, from 0 to 100, its three thresholds and what each level keeps of the foil chance. -->
          <div class="balance-gauge" :class="{ 'is-off': !gaugeOn }" aria-hidden="true">
            <div class="balance-gauge__levels">
              <b v-for="level in levels" :key="level.level" :style="{ left: level.at + '%' }">{{ level.roman }}</b>
            </div>
            <NoBallsGauge :points="100" :thresholds="levels.map(level => level.at)" scale :paused="!gaugeOn" />
          </div>
          <div class="balance-settings">
            <BalanceSetting v-for="row in pick(['no_balls.points_per_hour', 'no_balls.vaal_debit'])" :key="row.key" :setting="row"
              :model-value="draft[row.key] ?? null" :label="shortLabel(row)" :help="settingHelp(row)" :unit="unitLabel(row)"
              :disabled="saving" :invalid="outOfBounds(row)" @update:model-value="set(row, $event)" />
          </div>
        </RunicBox>
        <div class="balance-plates balance-plates--three">
          <RunicBox v-for="level in levels" :key="level.level" padding="md" :wear="false" class="admin-panel balance-level">
            <header class="balance-level__head">
              <span class="balance-level__roman">{{ level.roman }}</span>
              <div>
                <h3 class="balance-title">{{ t('adminBalance.noBalls.level', { level: level.roman }) }}</h3>
                <p class="balance-lead">{{ t('adminBalance.noBalls.keeps', { keep: format(level.keep) }) }}</p>
              </div>
            </header>
            <BalanceSetting v-if="level.threshold" :setting="level.threshold" :model-value="draft[level.threshold.key] ?? null"
              :label="t('adminBalance.noBalls.threshold')" :unit="unitLabel(level.threshold)" :disabled="saving"
              :invalid="outOfBounds(level.threshold)" @update:model-value="set(level.threshold, $event)" />
            <BalanceSetting v-if="level.multiplier" :setting="level.multiplier" :model-value="draft[level.multiplier.key] ?? null"
              :label="t('adminBalance.noBalls.multiplier')" :help="settingHelp(level.multiplier)" :unit="unitLabel(level.multiplier)"
              :disabled="saving" :invalid="outOfBounds(level.multiplier)" @update:model-value="set(level.multiplier, $event)" />
          </RunicBox>
        </div>
        <RunicBox padding="md" :wear="false" class="admin-panel">
          <h3 class="balance-title">{{ t('adminBalance.noBalls.taunts') }}</h3>
          <p class="balance-lead">{{ t('adminBalance.noBalls.tauntsLead') }}</p>
          <div class="balance-settings">
            <BalanceSetting v-for="row in pick(['no_balls.taunt_level', 'no_balls.taunt_player_days', 'no_balls.taunt_channel_hours'])"
              :key="row.key" :setting="row" :model-value="draft[row.key] ?? null" :label="shortLabel(row)" :help="settingHelp(row)"
              :unit="unitLabel(row)" :disabled="saving" :invalid="outOfBounds(row)" @update:model-value="set(row, $event)" />
          </div>
        </RunicBox>
      </template>

      <!-- ===== The Marché, the Gambler, the Explorer: their numbers, then their tables ===== -->
      <RunicBox v-else padding="md" :wear="false" class="admin-panel">
        <div class="balance-settings">
          <BalanceSetting v-for="row in inSection(section)" :key="row.key" :setting="row" :model-value="draft[row.key] ?? null"
            :label="settingLabel(row)" :help="settingHelp(row)" :unit="unitLabel(row)" :disabled="saving" :invalid="outOfBounds(row)"
            @update:model-value="set(row, $event)" />
        </div>
      </RunicBox>

      <!-- The bar that saves: it lights up as soon as something changed. -->
      <div class="balance-save" :class="{ 'is-pending': pending.length, 'is-sticky': !sectionPools.length && section !== 'explorer' }" role="region" :aria-label="t('adminBalance.saveBar')">
        <div class="balance-save__state">
          <strong v-if="pending.length">{{ t('adminBalance.pending', { count: pending.length }, pending.length) }}</strong>
          <strong v-else>{{ t('adminBalance.noPending') }}</strong>
          <p v-for="problem in problems" :key="problem" class="balance-save__error" role="alert">{{ problem }}</p>
          <p v-if="failure" class="balance-save__error" role="alert">{{ failure }}</p>
          <p v-else-if="feedback" class="balance-save__ok" role="status">{{ feedback }}</p>
          <p v-else-if="!problems.length" class="balance-save__note">
            <template v-if="lastChange">
              {{ lastChange.updatedBy === user?.id
                ? t('adminBalance.lastChange.byYou', { date: dateLabel(lastChange.updatedAt!) })
                : t('adminBalance.lastChange.byAccount', { date: dateLabel(lastChange.updatedAt!), account: lastChange.updatedByLogin ?? t('adminBalance.lastChange.someone') }) }}
            </template>
            <template v-else>{{ t('adminBalance.lastChange.none') }}</template>
          </p>
        </div>
        <RunicButton size="sm" variant="secondary" :disabled="saving || !pending.length" @click="reset">{{ t('adminBalance.cancel') }}</RunicButton>
        <RunicButton :disabled="saving || !pending.length || problems.length > 0" @click="save">
          {{ t(saving ? 'adminBalance.saving' : 'adminBalance.save') }}
        </RunicButton>
      </div>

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

/* What the system is, under its sign. */
.balance-intro { display: flex; align-items: center; gap: 18px; padding: 6px 4px 2px; }
.balance-intro h2 { color: var(--text-strong); font: 700 1.35rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .03em; }
.balance-intro p { max-width: 72ch; margin-top: 4px; color: var(--text-dim); font: italic 1.08rem/1.4 "Crimson Text", Georgia, serif; }

.balance-title { color: var(--text-strong); font: 700 1.05rem/1.25 "Cinzel", Georgia, serif; letter-spacing: .03em; }
.balance-lead { margin-top: 3px; color: var(--text-dim); font: italic 1rem/1.38 "Crimson Text", Georgia, serif; }
.balance-caption {
  display: flex; align-items: center; gap: .7em; margin-top: 10px;
  color: #b48a5c; font: 700 .6rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .24em; text-transform: uppercase;
}
.balance-caption::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, #8a643f88, transparent); }
.balance-settings { display: grid; }
.balance-outcomes { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin-top: 6px; }

/* ---- The Altar's rolls ---- */
.balance-roll__heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; }
.balance-roll__total {
  padding: .3rem .7rem; border: 1px solid #4f6a43; border-radius: 3px; color: #bcd3a8; background: #18210f99;
  font: 700 .62rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase;
}
.balance-roll__total.is-wrong { border-color: #8a4433; color: #f0b3a2; background: #2a120d99; }
.balance-band {
  display: flex; gap: 3px; height: 46px; margin: 14px 0 6px; padding: 4px;
  border: 1px solid var(--mat-groove-border); border-radius: 4px; background: var(--mat-groove); box-shadow: var(--mat-groove-shadow);
}
.balance-band__share {
  display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; overflow: hidden;
  border-radius: 2px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--share) 78%, #fff 6%), color-mix(in srgb, var(--share) 58%, #000));
  box-shadow: inset 0 1px 0 #ffffff22, inset 0 -1px 0 #0006;
  transition: flex-grow .35s ease;
}
.balance-band__share b { color: #fff7ea; font: 700 .78rem/1 "Cinzel", Georgia, serif; text-shadow: 0 1px 2px #000c; white-space: nowrap; }
.balance-band__gap { border: 1px dashed #c46a4c; border-radius: 2px; background: #2a120d66; }

/* ---- The ascendancies' plates ---- */
.balance-plates { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--admin-gap); }
.balance-plates--three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.balance-plate { background: radial-gradient(ellipse at 12% 0%, color-mix(in srgb, var(--hue) 16%, transparent), transparent 55%), var(--admin-stone) !important; }
.balance-plate__head { display: flex; align-items: center; gap: 16px; }
.balance-plate :deep(.balance-setting) { grid-template-columns: minmax(0, 1fr) 196px; }
.balance-plate__machine {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 10px; padding: 12px 14px;
  border: 1px solid rgba(144, 111, 73, .3); border-radius: 4px; background: #0b090866;
}
.balance-plate__machine p { color: var(--text-dim); font: italic 1rem/1.35 "Crimson Text", Georgia, serif; }

/* ---- No Balls ---- */
.balance-switch { display: inline-flex; align-items: center; gap: .7rem; color: var(--text-strong); font: 700 .72rem/1 "Cinzel", Georgia, serif; letter-spacing: .1em; text-transform: uppercase; cursor: pointer; }
.balance-gauge { margin: 18px 2px 4px; }
.balance-gauge.is-off { filter: grayscale(.85); opacity: .55; }
.balance-gauge__levels { position: relative; height: 16px; }
.balance-gauge__levels b {
  position: absolute; bottom: 0; transform: translateX(-50%); transition: left .3s ease;
  color: #e9b38c; font: 700 .74rem/1 "Cinzel", Georgia, serif; text-shadow: 0 1px 2px #000;
}
.balance-level__head { display: flex; align-items: center; gap: 14px; }
.balance-level__roman {
  display: grid; place-items: center; flex: none; width: 46px; height: 46px; border-radius: 50%;
  color: #ffe2b0; font: 700 1.05rem/1 "Cinzel", Georgia, serif;
  background: radial-gradient(circle at 35% 30%, #6b2a1c, #1a0b08);
  box-shadow: 0 0 0 1px #0a0705, 0 0 0 2px #b98546, 0 0 0 3px #0a0705, 0 0 16px #8e1f1666;
}
.balance-level :deep(.balance-setting) { grid-template-columns: minmax(0, 1fr); }
.balance-level :deep(.balance-setting__default) { justify-self: start; }

/* ---- The bar that saves ---- */
.balance-save.is-sticky { position: sticky; bottom: 12px; z-index: 6; }
.balance-save {
  display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 12px;
  padding: 12px 18px; border: 1px solid #4a3828; border-radius: 6px;
  background: linear-gradient(180deg, #1d1712f2, #120f0df2), url("/textures/craquelure.webp") 30% 20% / 600px;
  box-shadow: 0 12px 32px #000c, inset 0 0 0 4px #0e0b0a80, inset 0 0 0 5px #94714826;
  transition: border-color .3s ease, box-shadow .3s ease;
}
.balance-save.is-pending { border-color: #c08a4e; box-shadow: 0 12px 32px #000c, 0 0 22px -6px #e1a35c, inset 0 0 0 4px #0e0b0a80, inset 0 0 0 5px #e1a35c40; }
.balance-save__state strong { color: var(--text-strong); font: 700 .8rem/1.3 "Cinzel", Georgia, serif; letter-spacing: .06em; }
.balance-save__state p { margin-top: 2px; font: italic .98rem/1.35 "Crimson Text", Georgia, serif; }
.balance-save__note { color: var(--text-dim); }
.balance-save__ok { color: #c9dcb4; }
.balance-save__error { color: #f0a58f; }

@media (max-width: 1100px) {
  .balance-plates--three { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 900px) {
  .balance-plates { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 620px) {
  .balance-save { grid-template-columns: 1fr 1fr; }
  .balance-save__state { grid-column: 1 / -1; }
  .balance-intro { align-items: flex-start; }
}
</style>
