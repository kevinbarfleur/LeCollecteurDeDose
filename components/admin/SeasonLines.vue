<script setup lang="ts">
// What the bot says in the chat, editable without touching the code: the announcements of the
// Temple (opening, verdict by outcome, cancellation) and the lines of the ascendancies (the Karui
// ancestors when a shield holds, the Explorer's runes when a ward holds). A Temple line left
// without variant goes back to its defaults; an ascendancy always keeps at least one line.
type TempleSlot = { slot: string, label: string, tokens: string[], defaults: string[], variants: string[] }
type Lines = { temple: TempleSlot[], ascendancy: { kind: string, lines: string[] }[] }

const props = withDefaults(defineProps<{ endpoint?: string }>(), { endpoint: '/api/sets/admin' })
const { data, error, refresh } = useFetch<Lines>(() => props.endpoint, { query: { view: 'lines' }, lazy: true, server: false, deep: false })

const { t, te } = useI18n()
const tokenLabel = (token: string) => te(`adminEvents.lines.tokens.${token}`) ? t(`adminEvents.lines.tokens.${token}`) : ''
const kindLabels: Record<string, { titleKey: string, textKey: string }> = {
  karui_shield: { titleKey: 'adminEvents.lines.kinds.karuiShield.title', textKey: 'adminEvents.lines.kinds.karuiShield.text' },
  explorer_ward: { titleKey: 'adminEvents.lines.kinds.explorerWard.title', textKey: 'adminEvents.lines.kinds.explorerWard.text' },
}
const kindTitle = (kind: string) => {
  const entry = kindLabels[kind]
  return entry ? t(entry.titleKey) : undefined
}
const kindText = (kind: string) => {
  const entry = kindLabels[kind]
  return entry ? t(entry.textKey) : ''
}
const examples: Record<string, string> = { host: 'LeStreamer', count: '12', url: 'https://le-collecteur-de-dose.vercel.app/temple/k3f9x2m1qa', username: 'Exile' }
const preview = (template: string) => template.replace(/\{([A-Za-z]+)\}/g, (match, key) => examples[key] ?? match)
const validTemplate = (template: string, tokens: string[]) => Boolean(template.trim()) && Array.from(template).length <= 260
  && !/[{}]/.test(template.replace(/\{([A-Za-z]+)\}/g, (match, key) => tokens.includes(key) ? '' : match))

// One draft per slot or kind: a textarea, one variant per line.
const drafts = reactive<Record<string, string>>({})
watch(data, value => {
  for (const slot of value?.temple ?? []) drafts[`temple:${slot.slot}`] = slot.variants.join('\n')
  for (const item of value?.ascendancy ?? []) drafts[`ascendancy:${item.kind}`] = item.lines.join('\n')
}, { immediate: true })
const variantsOf = (key: string) => (drafts[key] ?? '').split('\n').map(line => line.trim()).filter(Boolean)

const busy = ref('')
const feedback = ref('')
const failure = ref('')
const retry = new Map<string, { id: string, body: string }>()
async function save(key: string, action: 'temple_lines' | 'ascendancy_lines', data: Record<string, unknown>) {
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
function changed(key: string, saved: string[]) { return JSON.stringify(variantsOf(key)) !== JSON.stringify(saved) }
</script>

<template>
  <div class="season-lines">
    <p v-if="failure" class="admin-feedback admin-feedback--error" role="alert">{{ failure }}</p>
    <p v-if="feedback" class="admin-feedback" role="status">{{ feedback }}</p>
    <p v-if="error && !data" class="admin-feedback admin-feedback--error" role="alert">{{ t('adminEvents.lines.unavailable') }}</p>
    <p v-else-if="!data" role="status">{{ t('adminEvents.lines.loading') }}</p>
    <template v-else>
      <RunicBox padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading">
          <div>
            <h2>{{ t('adminEvents.lines.temple.title') }}</h2>
            <p class="admin-muted">{{ t('adminEvents.lines.temple.help') }}</p>
          </div>
        </div>
        <ul class="season-lines__list">
          <li v-for="slot in data.temple" :key="slot.slot" class="season-lines__item">
            <h3>{{ slot.label }}</h3>
            <p class="admin-muted">
              {{ t('adminEvents.lines.temple.variables') }} <span v-for="token in slot.tokens" :key="token"><code>{{ '{' + token + '}' }}</code> {{ tokenLabel(token) }} · </span>
            </p>
            <textarea v-model="drafts[`temple:${slot.slot}`]" class="admin-groove" rows="3" :disabled="Boolean(busy)"
              :placeholder="slot.defaults.join('\n')" :aria-label="slot.label" />
            <p v-if="variantsOf(`temple:${slot.slot}`).some(line => !validTemplate(line, slot.tokens))" class="admin-feedback admin-feedback--error">
              {{ t('adminEvents.lines.temple.invalid') }}
            </p>
            <p class="season-lines__preview">{{ t('adminEvents.lines.preview', { line: preview(variantsOf(`temple:${slot.slot}`)[0] ?? slot.defaults[0] ?? '') }) }}</p>
            <div class="admin-inline">
              <RunicButton size="xs" rune-left="" rune-right=""
                :disabled="Boolean(busy) || !changed(`temple:${slot.slot}`, slot.variants) || variantsOf(`temple:${slot.slot}`).length > 8
                  || variantsOf(`temple:${slot.slot}`).some(line => !validTemplate(line, slot.tokens))"
                @click="save(`temple:${slot.slot}`, 'temple_lines', { slot: slot.slot, variants: variantsOf(`temple:${slot.slot}`) })">
                {{ t(busy === `temple:${slot.slot}` ? 'adminEvents.lines.saving' : 'adminEvents.lines.save') }}
              </RunicButton>
              <RunicButton v-if="slot.variants.length" size="xs" variant="secondary" rune-left="" rune-right="" :disabled="Boolean(busy)"
                @click="save(`temple:${slot.slot}`, 'temple_lines', { slot: slot.slot, variants: [] })">{{ t('adminEvents.lines.resetDefault') }}</RunicButton>
              <span v-if="slot.variants.length" class="admin-state">{{ t('adminEvents.lines.custom') }}</span>
            </div>
          </li>
        </ul>
      </RunicBox>

      <RunicBox v-for="item in data.ascendancy" :key="item.kind" padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading">
          <div>
            <h2>{{ kindTitle(item.kind) ?? item.kind }}</h2>
            <i18n-t keypath="adminEvents.lines.ascendancyHelp" scope="global" tag="p" class="admin-muted">
              <template #intro>{{ kindText(item.kind) }}</template>
              <template #token><code>{{ '{' + 'username' + '}' }}</code></template>
              <template #meaning>{{ tokenLabel('username') }}</template>
            </i18n-t>
          </div>
        </div>
        <textarea v-model="drafts[`ascendancy:${item.kind}`]" class="admin-groove" rows="7" :disabled="Boolean(busy)" :aria-label="kindTitle(item.kind)" />
        <p class="season-lines__preview">{{ t('adminEvents.lines.preview', { line: preview(variantsOf(`ascendancy:${item.kind}`)[0] ?? '') }) }}</p>
        <div class="admin-inline">
          <RunicButton size="xs" rune-left="" rune-right=""
            :disabled="Boolean(busy) || !changed(`ascendancy:${item.kind}`, item.lines) || !variantsOf(`ascendancy:${item.kind}`).length
              || variantsOf(`ascendancy:${item.kind}`).length > 12 || variantsOf(`ascendancy:${item.kind}`).some(line => !validTemplate(line, ['username']))"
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
.season-lines__preview { margin: 0; color: #c9baa1; font-style: italic; }
</style>
