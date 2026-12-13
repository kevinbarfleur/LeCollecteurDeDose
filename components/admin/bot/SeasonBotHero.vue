<script setup lang="ts">
// The banner of the bot's tab: its state in plain words and its colour, its three checks, where it runs,
// and the one button that matters. It replaces the panel the desktop app laid over the page and the
// « Connexion Twitch » card. The console of this PC stays, folded: the journal below tells what the bot
// did; the console is needed when the bot does not even start (a missing setting, a refused start).
import AdminEmblem from '~/components/admin/AdminEmblem.vue'
import BotPowerButton from './BotPowerButton.vue'
import type { DesktopBotLine } from '~/composables/useDesktopBot'
import type { BotView } from '~/utils/botView'

const props = defineProps<{
  view: BotView
  now: number
  mode: 'app' | 'legacy' | 'web'
  busy: boolean
  failure: string
  lines: readonly DesktopBotLine[]
  channel: string | null
  version: string | null
  thisHost: string | null
}>()
const emit = defineEmits<{ act: [action: 'start' | 'stop' | 'configure'] }>()
const { t } = useI18n()
const { headline, detail, actionLabel, note } = useBotWording(toRef(props, 'view'), toRef(props, 'now'), toRef(props, 'mode'))
const consoleOpen = ref(false)
const consoleBox = ref<HTMLElement>()
const time = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'medium' })
const errors = computed(() => props.lines.filter(line => line.level === 'error').length)
const onThisPc = computed(() => Boolean(props.thisHost && props.view.host && props.thisHost.toLowerCase() === props.view.host.toLowerCase()))

function press() {
  const action = props.view.action
  if (action && action !== 'wait' && !props.busy) emit('act', action)
}
// The console follows its last line while it is read at the bottom
watch(() => props.lines.length, async () => {
  const box = consoleBox.value
  if (!box) return
  const atBottom = box.scrollHeight - box.clientHeight - box.scrollTop < 40
  await nextTick()
  if (atBottom) box.scrollTop = box.scrollHeight
})
watch(consoleOpen, async open => { if (open) { await nextTick(); consoleBox.value?.scrollTo({ top: consoleBox.value.scrollHeight }) } })

const checkValue = (check: BotView['checks'][number]) => {
  if (check.ok === null) return t('seasonAdmin.botCockpit.checkValue.off')
  if (check.key === 'base' && check.value) return t('seasonAdmin.botCockpit.checkValue.listening', { value: check.value })
  if (check.key === 'chat') return t(`seasonAdmin.botCockpit.checkValue.${check.ok ? 'connected' : 'missing'}`)
  return t(`seasonAdmin.botCockpit.checkValue.${check.ok ? 'ready' : 'partial'}`)
}
</script>

<template>
  <RunicBox padding="md" :wear="false" class="admin-panel bot-hero" :data-tone="view.tone">
    <div class="bot-hero__main">
      <div class="bot-hero__seal" aria-hidden="true">
        <span class="bot-hero__ring" />
        <AdminEmblem id="bot" :size="58" :dim="view.tone === 'off' || view.tone === 'alarm'" />
      </div>

      <div class="bot-hero__state" role="status">
        <h2>{{ headline }}</h2>
        <p v-if="detail" class="bot-hero__detail">{{ detail }}</p>
        <ul class="bot-hero__checks">
          <li v-for="check in view.checks" :key="check.key" :data-ok="check.ok === null ? 'none' : check.ok">
            <i aria-hidden="true" />
            <span>{{ t(`seasonAdmin.botCockpit.checks.${check.key}`) }}</span>
            <small>{{ checkValue(check) }}</small>
          </li>
        </ul>
      </div>

      <div class="bot-hero__action">
        <BotPowerButton v-if="view.action" :kind="view.action === 'configure' ? 'start' : view.action === 'wait' || busy ? 'wait' : view.action"
          :label="actionLabel" @press="press" />
        <p v-else class="bot-hero__note">{{ note }}</p>
      </div>
    </div>

    <p v-if="view.problem || failure" class="bot-hero__problem" role="alert">
      <strong>{{ failure ? t('seasonAdmin.botCockpit.failure', { reason: failure }) : view.problem }}</strong>
      <button v-if="mode === 'app'" type="button" class="bot-hero__link" @click="emit('act', 'configure')">{{ t('seasonAdmin.botCockpit.tools.openConfig') }}</button>
    </p>

    <footer class="bot-hero__foot">
      <dl class="bot-hero__facts">
        <div v-if="channel"><dt>{{ t('seasonAdmin.botCockpit.facts.channel') }}</dt><dd>#{{ channel }}</dd></div>
        <div v-if="version"><dt>{{ t('seasonAdmin.botCockpit.facts.app') }}</dt><dd>{{ version }}</dd></div>
        <div v-if="view.host"><dt>{{ t('seasonAdmin.botCockpit.facts.pc') }}</dt><dd>{{ view.host }}<small v-if="onThisPc">&nbsp;{{ t('seasonAdmin.botCockpit.facts.thisPc') }}</small></dd></div>
      </dl>
      <div v-if="mode === 'app'" class="bot-hero__tools">
        <button type="button" class="bot-hero__tool" :aria-expanded="consoleOpen" aria-controls="bot-hero-console" @click="consoleOpen = !consoleOpen">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4l4 4-4 4M8.5 12H13" /></svg>
          {{ t('seasonAdmin.botCockpit.tools.console') }}
          <small v-if="errors">{{ t('seasonAdmin.botCockpit.tools.errors', { count: errors }, errors) }}</small>
        </button>
        <button type="button" class="bot-hero__tool" :disabled="busy" @click="emit('act', 'configure')">
          <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.2" /><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M3.6 12.4 5 11M11 5l1.4-1.4" /></svg>
          {{ t('seasonAdmin.botCockpit.tools.configure') }}
        </button>
      </div>
    </footer>

    <div v-if="mode === 'app' && consoleOpen" id="bot-hero-console" ref="consoleBox" class="bot-hero__console" role="log"
      :aria-label="t('seasonAdmin.botCockpit.tools.console')" tabindex="0">
      <p v-for="line in lines" :key="line.id" :data-level="line.level">
        <time :datetime="new Date(line.at).toISOString()">{{ time.format(line.at) }}</time><span>{{ line.message }}</span>
      </p>
      <p v-if="!lines.length" class="bot-hero__empty">{{ t('seasonAdmin.botCockpit.console.empty') }}</p>
    </div>
  </RunicBox>
</template>

<style scoped>
.bot-hero { --tone: #7fcf8e; position: relative; overflow: hidden; }
.bot-hero[data-tone="busy"] { --tone: #e3b062; }
.bot-hero[data-tone="off"] { --tone: #8d8478; }
.bot-hero[data-tone="alarm"] { --tone: #ef7a62; }
.bot-hero[data-tone="away"] { --tone: #8fb6dc; }
.bot-hero::before {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 50% 120% at 6% 40%, color-mix(in srgb, var(--tone) 12%, transparent), transparent 70%);
  pointer-events: none;
}
.bot-hero__main { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: clamp(16px, 2.4vw, 34px); }

.bot-hero__seal { position: relative; display: grid; place-items: center; width: 104px; aspect-ratio: 1; }
.bot-hero__ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: radial-gradient(circle, #2a2019, #110d0a 70%);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--tone) 55%, #3a2a1c), 0 0 0 7px #0f0c0a, 0 0 0 8px #5d4229, 0 0 40px color-mix(in srgb, var(--tone) 35%, transparent);
}
.bot-hero[data-tone="ok"] .bot-hero__ring,
.bot-hero[data-tone="away"] .bot-hero__ring { animation: bot-hero-breathe 3.4s ease-in-out infinite; }
.bot-hero[data-tone="busy"] .bot-hero__ring { animation: bot-hero-breathe 1.2s ease-in-out infinite; }
@keyframes bot-hero-breathe { 50% { box-shadow: 0 0 0 2px color-mix(in srgb, var(--tone) 80%, #3a2a1c), 0 0 0 7px #0f0c0a, 0 0 0 8px #5d4229, 0 0 60px color-mix(in srgb, var(--tone) 55%, transparent); } }
.bot-hero__seal > :not(.bot-hero__ring) { position: relative; }

.bot-hero__state { display: grid; gap: 6px; min-width: 0; }
.bot-hero__state h2 { font: 700 clamp(1.3rem, 2vw, 1.7rem)/1.15 var(--admin-display); letter-spacing: .03em; overflow-wrap: anywhere; }
.bot-hero__detail { color: var(--admin-muted); font: italic 1rem/1.35 var(--admin-body); }
.bot-hero__checks { display: flex; flex-wrap: wrap; gap: 6px 8px; margin: 6px 0 0; padding: 0; list-style: none; }
.bot-hero__checks li {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  padding: 5px 10px 5px 8px;
  border: 1px solid #4a3725;
  border-radius: 4px;
  background: #120e0bcc;
  font: 600 .74rem/1 var(--admin-display);
  letter-spacing: .03em;
}
.bot-hero__checks li small { color: var(--admin-muted); font: italic .86rem/1 var(--admin-body); letter-spacing: 0; }
.bot-hero__checks li i { width: 7px; aspect-ratio: 1; border-radius: 50%; align-self: center; background: #6f675d; }
.bot-hero__checks li[data-ok="true"] i { background: #7fcf8e; box-shadow: 0 0 6px #7fcf8e; }
.bot-hero__checks li[data-ok="false"] i { background: #e3b062; box-shadow: 0 0 6px #e3b062; }

.bot-hero__action { display: grid; justify-items: center; min-width: 150px; }
.bot-hero__note {
  max-width: 230px;
  padding: 10px 12px;
  border: 1px dashed color-mix(in srgb, var(--tone) 40%, #3a2a1c);
  border-radius: 4px;
  color: var(--admin-muted);
  font: italic .95rem/1.3 var(--admin-body);
  text-align: center;
}

.bot-hero__problem {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-top: 16px;
  padding: 10px 14px;
  border: 1px solid #8a4636;
  border-left: 3px solid #ef7a62;
  border-radius: 4px;
  background: #2a1512cc;
}
.bot-hero__problem strong { color: #f7c2b2; font: 600 1rem/1.3 var(--admin-body); overflow-wrap: anywhere; }
.bot-hero__link {
  padding: 0;
  border: 0;
  background: none;
  color: #f2b49e;
  font: 700 .7rem/1 var(--admin-display);
  letter-spacing: .1em;
  text-decoration: underline;
  text-transform: uppercase;
  cursor: pointer;
}

.bot-hero__foot {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 20px;
  margin-top: 18px;
  padding-top: 12px;
  border-top: 1px solid var(--admin-border);
}
.bot-hero__facts { display: flex; flex-wrap: wrap; gap: 6px 26px; }
.bot-hero__facts div { display: grid; gap: 3px; }
.bot-hero__facts dt { color: var(--admin-gold-dim); font: 700 .56rem/1 var(--admin-display); letter-spacing: .2em; text-transform: uppercase; }
.bot-hero__facts dd { margin: 0; color: var(--admin-text); font: 1rem/1.1 var(--admin-body); }
.bot-hero__facts dd small { color: var(--admin-muted); font-style: italic; }
.bot-hero__tools { display: flex; gap: 8px; margin-left: auto; }
.bot-hero__tool {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 32px;
  padding: 0 11px;
  border: 1px solid #5a4029;
  border-radius: 4px;
  background: #17120ecc;
  color: var(--admin-text);
  font: 600 .7rem/1 var(--admin-display);
  letter-spacing: .06em;
  cursor: pointer;
}
.bot-hero__tool:hover:enabled { border-color: #8a643f; background: #241b14; }
.bot-hero__tool:disabled { opacity: .5; cursor: default; }
.bot-hero__tool svg { width: 14px; fill: none; stroke: var(--admin-gold); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.bot-hero__tool small { padding: 2px 5px; border-radius: 3px; background: #6b2a1f; color: #ffd1c2; font: 700 .58rem/1 var(--admin-display); }
.bot-hero__tool[aria-expanded="true"] { border-color: #8a643f; background: #2a1f16; }

.bot-hero__console {
  position: relative;
  display: grid;
  max-height: 260px;
  margin-top: 12px;
  overflow: auto;
  padding: 8px 0;
  border: 1px solid #3a2a1c;
  border-radius: 4px;
  background: #0c0a09;
  font: .8rem/1.5 ui-monospace, "Cascadia Mono", Consolas, monospace;
}
.bot-hero__console p { display: grid; grid-template-columns: 76px 1fr; gap: 10px; padding: 1px 14px; color: #cfc4b2; }
.bot-hero__console p > span { overflow-wrap: anywhere; }
.bot-hero__console time { color: #7d7264; }
.bot-hero__console [data-level="warning"] span { color: #e3b062; }
.bot-hero__console [data-level="error"] { background: #2a1512; }
.bot-hero__console [data-level="error"] span { color: #f29a82; }
.bot-hero__console .bot-hero__empty { display: block; color: var(--admin-muted); font-family: var(--admin-body); font-style: italic; }

@media (max-width: 980px) {
  .bot-hero__main { grid-template-columns: auto minmax(0, 1fr); }
  .bot-hero__action { grid-column: 1 / -1; justify-items: start; }
}
@media (prefers-reduced-motion: reduce) { .bot-hero__ring { animation: none !important; } }
</style>
