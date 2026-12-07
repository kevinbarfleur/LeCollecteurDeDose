<script setup lang="ts">
// What the bot says in the chat, editable without touching the code: the announcements of the
// Temple (opening, verdict by outcome, cancellation) and the lines of the ascendancies (the Karui
// ancestors when a shield holds, the Explorer's runes when a ward holds). A Temple line left
// without variant goes back to its defaults; an ascendancy always keeps at least one line.
type TempleSlot = { slot: string, label: string, tokens: string[], defaults: string[], variants: string[] }
type Lines = { temple: TempleSlot[], ascendancy: { kind: string, lines: string[] }[] }

const props = withDefaults(defineProps<{ endpoint?: string }>(), { endpoint: '/api/sets/admin' })
const { data, error, refresh } = useFetch<Lines>(() => props.endpoint, { query: { view: 'lines' }, lazy: true, server: false, deep: false })

const tokenLabels: Record<string, string> = {
  host: 'le pseudo du streamer', count: 'le nombre de cartes posées', url: 'le lien de la session (ajouté à la fin s’il n’est pas placé)',
  username: 'le pseudo du joueur protégé',
}
const kindLabels: Record<string, { title: string, text: string }> = {
  karui_shield: { title: 'Karui Guardian · les ancêtres', text: 'Dites quand le bouclier d’un Karui sauve une carte.' },
  explorer_ward: { title: 'Kalguuran Explorer · les runes de garde', text: 'Dites quand une rune de garde sauve une carte.' },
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
    feedback.value = 'Répliques enregistrées. Le bot les utilise dès sa prochaine annonce.'
    await refresh()
  } catch (cause) {
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'L’enregistrement n’a pas abouti. Réessaie.'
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
    <p v-if="error && !data" class="admin-feedback admin-feedback--error" role="alert">Les répliques sont indisponibles. Recharge la page.</p>
    <p v-else-if="!data" role="status">Chargement des répliques…</p>
    <template v-else>
      <RunicBox padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading">
          <div>
            <h2>Le Temple</h2>
            <p class="admin-muted">Une variante par ligne ; le bot en choisit une au hasard. Sans variante, il reprend les répliques par défaut.</p>
          </div>
        </div>
        <ul class="season-lines__list">
          <li v-for="slot in data.temple" :key="slot.slot" class="season-lines__item">
            <h3>{{ slot.label }}</h3>
            <p class="admin-muted">
              Variables : <span v-for="token in slot.tokens" :key="token"><code>{{ '{' + token + '}' }}</code> {{ tokenLabels[token] }} · </span>
            </p>
            <textarea v-model="drafts[`temple:${slot.slot}`]" class="admin-groove" rows="3" :disabled="Boolean(busy)"
              :placeholder="slot.defaults.join('\n')" :aria-label="slot.label" />
            <p v-if="variantsOf(`temple:${slot.slot}`).some(line => !validTemplate(line, slot.tokens))" class="admin-feedback admin-feedback--error">
              Une variante dépasse 260 caractères ou utilise une variable inconnue.
            </p>
            <p class="season-lines__preview">« {{ preview(variantsOf(`temple:${slot.slot}`)[0] ?? slot.defaults[0] ?? '') }} »</p>
            <div class="admin-inline">
              <RunicButton size="xs" rune-left="" rune-right=""
                :disabled="Boolean(busy) || !changed(`temple:${slot.slot}`, slot.variants) || variantsOf(`temple:${slot.slot}`).length > 8
                  || variantsOf(`temple:${slot.slot}`).some(line => !validTemplate(line, slot.tokens))"
                @click="save(`temple:${slot.slot}`, 'temple_lines', { slot: slot.slot, variants: variantsOf(`temple:${slot.slot}`) })">
                {{ busy === `temple:${slot.slot}` ? 'Enregistrement…' : 'Enregistrer' }}
              </RunicButton>
              <RunicButton v-if="slot.variants.length" size="xs" variant="secondary" rune-left="" rune-right="" :disabled="Boolean(busy)"
                @click="save(`temple:${slot.slot}`, 'temple_lines', { slot: slot.slot, variants: [] })">Revenir au défaut</RunicButton>
              <span v-if="slot.variants.length" class="admin-state">Personnalisé</span>
            </div>
          </li>
        </ul>
      </RunicBox>

      <RunicBox v-for="item in data.ascendancy" :key="item.kind" padding="sm" :wear="false" class="admin-panel">
        <div class="admin-panel__heading">
          <div>
            <h2>{{ kindLabels[item.kind]?.title ?? item.kind }}</h2>
            <p class="admin-muted">{{ kindLabels[item.kind]?.text }} Une réplique par ligne (12 au plus) ; variable : <code>{username}</code> {{ tokenLabels.username }}.</p>
          </div>
        </div>
        <textarea v-model="drafts[`ascendancy:${item.kind}`]" class="admin-groove" rows="7" :disabled="Boolean(busy)" :aria-label="kindLabels[item.kind]?.title" />
        <p class="season-lines__preview">« {{ preview(variantsOf(`ascendancy:${item.kind}`)[0] ?? '') }} »</p>
        <div class="admin-inline">
          <RunicButton size="xs" rune-left="" rune-right=""
            :disabled="Boolean(busy) || !changed(`ascendancy:${item.kind}`, item.lines) || !variantsOf(`ascendancy:${item.kind}`).length
              || variantsOf(`ascendancy:${item.kind}`).length > 12 || variantsOf(`ascendancy:${item.kind}`).some(line => !validTemplate(line, ['username']))"
            @click="save(`ascendancy:${item.kind}`, 'ascendancy_lines', { kind: item.kind, lines: variantsOf(`ascendancy:${item.kind}`) })">
            {{ busy === `ascendancy:${item.kind}` ? 'Enregistrement…' : 'Enregistrer' }}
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
