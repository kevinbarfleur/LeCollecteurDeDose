<script setup lang="ts">
// What the bot says in the chat, editable without touching the code: the announcements of the
// Temple (opening, doors closed, verdict by outcome, cancellation), its reactions when a player finds a T0 in their
// boosters (twitch-bot/opening-reactions.mjs), and the lines of the ascendancies (the Karui
// ancestors when a shield holds, the Explorer's runes when a ward holds), No Balls' taunts and the
// Vaal Priest's !vaals (twitch-bot/bot-lines.mjs). A Temple or opening line left without variant goes back
// to its defaults; the other kinds always keep at least one line.
import AdminEmblem from './AdminEmblem.vue'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import type { AscendancyId } from '~/types/ascendancy'
// The sign of each kind of line: the ascendancy that speaks, or the emblem of what it is about.
const kindSigns: Record<string, { ascendancy?: AscendancyId, emblem?: 'vaal' }> = {
  karui_shield: { ascendancy: 'karui_guardian' }, explorer_ward: { ascendancy: 'kalguuran_explorer' },
  no_balls_orbs: { emblem: 'vaal' }, no_balls_gauge: { emblem: 'vaal' }, priest_claim: { ascendancy: 'vaal_priest' },
}
type TempleSlot = { slot: string, label: string, tokens: string[], defaults: string[], variants: string[] }
type Lines = { temple: TempleSlot[], openings: TempleSlot[], ascendancy: { kind: string, tokens?: string[], lines: string[] }[] }
// The lines spoken on an event, slot by slot, each with its defaults: the Temple, the openings.
type Section = { key: 'temple' | 'openings', action: 'temple_lines' | 'opening_lines', emblem: 'temple' | 'boosters' }
const sections: Section[] = [
  { key: 'temple', action: 'temple_lines', emblem: 'temple' },
  { key: 'openings', action: 'opening_lines', emblem: 'boosters' },
]

const props = withDefaults(defineProps<{ endpoint?: string }>(), { endpoint: '/api/sets/admin' })
const { data, error, refresh } = useFetch<Lines>(() => props.endpoint, { query: { view: 'lines' }, lazy: true, server: false, deep: false })

const { t, te } = useI18n()
const tokenLabel = (token: string, section?: string) => section && te(`adminEvents.lines.${section}.tokens.${token}`)
  ? t(`adminEvents.lines.${section}.tokens.${token}`)
  : te(`adminEvents.lines.tokens.${token}`) ? t(`adminEvents.lines.tokens.${token}`) : ''
const kindLabels: Record<string, { titleKey: string, textKey: string }> = {
  karui_shield: { titleKey: 'adminEvents.lines.kinds.karuiShield.title', textKey: 'adminEvents.lines.kinds.karuiShield.text' },
  explorer_ward: { titleKey: 'adminEvents.lines.kinds.explorerWard.title', textKey: 'adminEvents.lines.kinds.explorerWard.text' },
  no_balls_orbs: { titleKey: 'adminEvents.lines.kinds.noBallsOrbs.title', textKey: 'adminEvents.lines.kinds.noBallsOrbs.text' },
  no_balls_gauge: { titleKey: 'adminEvents.lines.kinds.noBallsGauge.title', textKey: 'adminEvents.lines.kinds.noBallsGauge.text' },
  priest_claim: { titleKey: 'adminEvents.lines.kinds.priestClaim.title', textKey: 'adminEvents.lines.kinds.priestClaim.text' },
}
const tokensOf = (item: { tokens?: string[] }) => item.tokens ?? ['username']
// A value may mean something else for a kind ({count}: cards placed in the Temple, orbs for No Balls).
const kindToken = (kind: string, token: string) => {
  const key = `${kindLabels[kind]?.titleKey.replace(/\.title$/, '')}.tokens.${token}`
  return te(key) ? t(key) : tokenLabel(token)
}
const kindTitle = (kind: string) => {
  const entry = kindLabels[kind]
  return entry ? t(entry.titleKey) : undefined
}
const kindText = (kind: string) => {
  const entry = kindLabels[kind]
  return entry ? t(entry.textKey) : ''
}
const examples: Record<string, string> = { login: 'Exile', card: 'Mageblood', host: 'LeStreamer', count: '12', url: 'https://collecteur.lesdoseurs.com/temple/k3f9x2m1qa', username: 'Exile',
  level: 'II', points: '64', bonus: '1', balance: '7' }
// {count} is a number of T0 for the openings, of cards placed for the Temple
const sectionExamples: Record<string, Record<string, string>> = { openings: { count: '2' } }
const preview = (template: string, section?: string) => template.replace(/\{([A-Za-z]+)\}/g, (match, key) => (section && sectionExamples[section]?.[key]) ?? examples[key] ?? match)
const validTemplate = (template: string, tokens: string[]) => Boolean(template.trim()) && Array.from(template).length <= 260
  && !/[{}]/.test(template.replace(/\{([A-Za-z]+)\}/g, (match, key) => tokens.includes(key) ? '' : match))

// One draft per slot or kind: a textarea, one variant per line.
const drafts = reactive<Record<string, string>>({})
watch(data, value => {
  for (const section of sections) for (const slot of value?.[section.key] ?? []) drafts[`${section.key}:${slot.slot}`] = slot.variants.join('\n')
  for (const item of value?.ascendancy ?? []) drafts[`ascendancy:${item.kind}`] = item.lines.join('\n')
}, { immediate: true })
const variantsOf = (key: string) => (drafts[key] ?? '').split('\n').map(line => line.trim()).filter(Boolean)

const busy = ref('')
const feedback = ref('')
const failure = ref('')
const retry = new Map<string, { id: string, body: string }>()
async function save(key: string, action: Section['action'] | 'ascendancy_lines', data: Record<string, unknown>) {
  busy.value = key
  feedback.value = failure.value = ''
  const body = JSON.stringify(data)
  // The same change sent twice is recorded once.
  if (retry.get(key)?.body !== body) retry.set(key, { id: crypto.randomUUID(), body })
  try {
    await $fetch(props.endpoint, { method: 'POST', body: { action, requestId: retry.get(key)!.id, data } })
    retry.delete(key)
    feedback.value = t('adminEvents.lines.saved')
    await refresh()
  } catch (cause) {
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? t('adminEvents.lines.saveFailed')
  } finally {
    busy.value = ''
  }
}
// A reaction to an opening, said in the chat at once by the bot, for the admin to hear it live.
const tested = ref('')
async function rehearse(slot: string) {
  busy.value = `test:${slot}`
  feedback.value = failure.value = tested.value = ''
  try {
    await $fetch(props.endpoint, { method: 'POST', body: { action: 'opening_test', requestId: crypto.randomUUID(), data: { slot } } })
    tested.value = slot
  } catch (cause) {
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? t('adminEvents.lines.openings.testFailed')
  } finally {
    busy.value = ''
  }
}
function changed(key: string, saved: string[]) { return JSON.stringify(variantsOf(key)) !== JSON.stringify(saved) }
</script>

<template>
  <div class="season-lines">
    <p v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</p>
    <p v-if="feedback" class="admin-feedback" role="status">{{ feedback }}</p>
    <p v-if="error && !data" class="admin-feedback admin-feedback--error" role="alert">{{ t('adminEvents.lines.unavailable') }}</p>
    <p v-else-if="!data" role="status">{{ t('adminEvents.lines.loading') }}</p>
    <template v-else>
      <RunicBox v-for="section in sections" :key="section.key" padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading admin-panel__heading--emblem">
          <AdminEmblem :id="section.emblem" :size="46" />
          <div>
            <h2>{{ t(`adminEvents.lines.${section.key}.title`) }}</h2>
            <p class="admin-muted">{{ t(`adminEvents.lines.${section.key}.help`) }}</p>
          </div>
        </div>
        <ul class="season-lines__list">
          <li v-for="slot in data[section.key]" :key="slot.slot" class="season-lines__item">
            <h3>{{ slot.label }}</h3>
            <p class="admin-muted">
              {{ t('adminEvents.lines.temple.variables') }} <span v-for="token in slot.tokens" :key="token"><code>{{ '{' + token + '}' }}</code> {{ tokenLabel(token, section.key) }} · </span>
            </p>
            <textarea v-model="drafts[`${section.key}:${slot.slot}`]" class="admin-groove" rows="3" :disabled="Boolean(busy)"
              :placeholder="slot.defaults.join('\n')" :aria-label="slot.label" />
            <p v-if="variantsOf(`${section.key}:${slot.slot}`).some(line => !validTemplate(line, slot.tokens))" class="admin-feedback admin-feedback--error">
              {{ t('adminEvents.lines.temple.invalid') }}
            </p>
            <p class="season-lines__preview"><b>{{ t('adminEvents.lines.botName') }}</b><span>{{ preview(variantsOf(`${section.key}:${slot.slot}`)[0] ?? slot.defaults[0] ?? '', section.key) }}</span></p>
            <div class="admin-inline">
              <RunicButton size="xs"
                :disabled="Boolean(busy) || !changed(`${section.key}:${slot.slot}`, slot.variants) || variantsOf(`${section.key}:${slot.slot}`).length > 8
                  || variantsOf(`${section.key}:${slot.slot}`).some(line => !validTemplate(line, slot.tokens))"
                @click="save(`${section.key}:${slot.slot}`, section.action, { slot: slot.slot, variants: variantsOf(`${section.key}:${slot.slot}`) })">
                {{ t(busy === `${section.key}:${slot.slot}` ? 'adminEvents.lines.saving' : 'adminEvents.lines.save') }}
              </RunicButton>
              <RunicButton v-if="slot.variants.length" size="xs" variant="secondary" :disabled="Boolean(busy)"
                @click="save(`${section.key}:${slot.slot}`, section.action, { slot: slot.slot, variants: [] })">{{ t('adminEvents.lines.resetDefault') }}</RunicButton>
              <RunicButton v-if="section.key === 'openings'" size="xs" variant="secondary" :disabled="Boolean(busy)"
                :title="changed(`${section.key}:${slot.slot}`, slot.variants) ? t('adminEvents.lines.openings.testUnsaved') : undefined"
                @click="rehearse(slot.slot)">
                {{ t(busy === `test:${slot.slot}` ? 'adminEvents.lines.openings.testing' : 'adminEvents.lines.openings.test') }}
              </RunicButton>
              <span v-if="tested === slot.slot" class="admin-state" role="status">{{ t('adminEvents.lines.openings.testSent') }}</span>
              <span v-if="slot.variants.length" class="admin-state">{{ t('adminEvents.lines.custom') }}</span>
            </div>
          </li>
        </ul>
      </RunicBox>

      <RunicBox v-for="item in data.ascendancy" :key="item.kind" padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading admin-panel__heading--emblem">
          <AscendancyEmblem v-if="kindSigns[item.kind]?.ascendancy" :id="kindSigns[item.kind]!.ascendancy!" :size="46" />
          <AdminEmblem v-else :id="kindSigns[item.kind]?.emblem ?? 'lines'" :size="46" />
          <div>
            <h2>{{ kindTitle(item.kind) ?? item.kind }}</h2>
            <p class="admin-muted">{{ kindText(item.kind) }} {{ t('adminEvents.lines.ascendancyHelp') }}</p>
            <p class="admin-muted">
              {{ t('adminEvents.lines.temple.variables') }} <span v-for="token in tokensOf(item)" :key="token"><code>{{ '{' + token + '}' }}</code> {{ kindToken(item.kind, token) }} · </span>
            </p>
          </div>
        </div>
        <textarea v-model="drafts[`ascendancy:${item.kind}`]" class="admin-groove" rows="7" :disabled="Boolean(busy)" :aria-label="kindTitle(item.kind)" />
        <p v-if="variantsOf(`ascendancy:${item.kind}`).some(line => !validTemplate(line, tokensOf(item)))" class="admin-feedback admin-feedback--error">
          {{ t('adminEvents.lines.temple.invalid') }}
        </p>
        <p class="season-lines__preview"><b>{{ t('adminEvents.lines.botName') }}</b><span>{{ preview((item.kind === 'priest_claim' ? '@{username} ' : '') + (variantsOf(`ascendancy:${item.kind}`)[0] ?? '')) }}</span></p>
        <div class="admin-inline">
          <RunicButton size="xs"
            :disabled="Boolean(busy) || !changed(`ascendancy:${item.kind}`, item.lines) || !variantsOf(`ascendancy:${item.kind}`).length
              || variantsOf(`ascendancy:${item.kind}`).length > 12 || variantsOf(`ascendancy:${item.kind}`).some(line => !validTemplate(line, tokensOf(item)))"
            @click="save(`ascendancy:${item.kind}`, 'ascendancy_lines', { kind: item.kind, lines: variantsOf(`ascendancy:${item.kind}`) })">
            {{ t(busy === `ascendancy:${item.kind}` ? 'adminEvents.lines.saving' : 'adminEvents.lines.save') }}
          </RunicButton>
        </div>
      </RunicBox>
    </template>
  </div>
</template>

<style scoped>
.season-lines { display: grid; gap: 16px; }
.season-lines__list { display: grid; gap: 18px; margin: 0; padding: 0; list-style: none; }
.season-lines__item { display: grid; gap: 6px; }
.season-lines__item h3 { margin: 0; }
.season-lines textarea { width: 100%; resize: vertical; }
/* The preview, as the line will read in the Twitch chat. */
.season-lines__preview {
  margin: 0; padding: .55rem .8rem; border-left: 3px solid #9147ff; border-radius: 0 4px 4px 0;
  background: #120f16cc; color: var(--text-strong); font: 1.02rem/1.45 "Crimson Text", Georgia, serif;
}
.season-lines__preview b { margin-right: .5em; color: #c9a2f0; font: 700 .78rem/1 "Cinzel", Georgia, serif; letter-spacing: .04em; }
.season-lines__preview b::after { content: " :"; color: var(--text-dim); }
</style>
