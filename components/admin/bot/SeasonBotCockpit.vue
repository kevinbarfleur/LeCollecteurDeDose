<script setup lang="ts">
// The bot's box, at the top of the admin's sidebar. The whole administration rests on the bot: from
// every page, the box says whether it runs and where, and starts or stops the bot of this PC. Its
// colour is its state (utils/botView.ts); its head opens the bot's tab.
import AdminEmblem from '~/components/admin/AdminEmblem.vue'
import BotPowerButton from './BotPowerButton.vue'
import { seasonAdminLink } from '~/utils/seasonAdminNavigation'
import type { BotView } from '~/utils/botView'

const props = defineProps<{ view: BotView, now: number, mode: 'app' | 'legacy' | 'web', busy: boolean }>()
const emit = defineEmits<{ act: [action: 'start' | 'stop' | 'configure'], select: [] }>()
const { t } = useI18n()
const { badge, where, actionLabel, noteShort } = useBotWording(toRef(props, 'view'), toRef(props, 'now'), toRef(props, 'mode'))

function press() {
  const action = props.view.action
  if (action && action !== 'wait' && !props.busy) emit('act', action)
}
</script>

<template>
  <section class="bot-cockpit" :data-tone="view.tone" :aria-label="t('seasonAdmin.botCockpit.label', { state: badge })">
    <NuxtLink class="bot-cockpit__head" :to="seasonAdminLink('bot')" @click="$emit('select')">
      <span class="bot-cockpit__emblem"><AdminEmblem id="bot" :size="30" :dim="view.tone === 'off' || view.tone === 'alarm'" /></span>
      <span class="bot-cockpit__name">
        <span class="bot-cockpit__title">{{ t('seasonAdmin.botCockpit.title') }}</span>
        <span class="bot-cockpit__badge" role="status"><i aria-hidden="true" />{{ badge }}</span>
      </span>
    </NuxtLink>
    <p class="bot-cockpit__where">{{ where }}</p>
    <BotPowerButton v-if="view.action" shape="bar" :kind="view.action === 'configure' ? 'start' : view.action === 'wait' || busy ? 'wait' : view.action"
      :label="actionLabel" @press="press" />
    <p v-else class="bot-cockpit__note">{{ noteShort }}</p>
  </section>
</template>

<style scoped>
.bot-cockpit {
  --tone: #7fcf8e;
  position: relative;
  display: grid;
  gap: 9px;
  padding: 11px 11px 12px;
  border: 1px solid color-mix(in srgb, var(--tone) 38%, #4a3725);
  border-radius: 5px;
  background:
    radial-gradient(ellipse 90% 70% at 0% 0%, color-mix(in srgb, var(--tone) 13%, transparent), transparent 70%),
    linear-gradient(160deg, #241b14, #15110e 75%);
  box-shadow: inset 2px 0 var(--tone), inset 0 1px #eed1a614, 0 8px 22px rgba(0, 0, 0, .35);
  transition: border-color .3s ease, box-shadow .3s ease;
}
.bot-cockpit[data-tone="busy"] { --tone: #e3b062; }
.bot-cockpit[data-tone="off"] { --tone: #8d8478; }
.bot-cockpit[data-tone="alarm"] { --tone: #ef7a62; }
.bot-cockpit[data-tone="away"] { --tone: #8fb6dc; }

.bot-cockpit__head {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  color: inherit;
  text-decoration: none;
}
.bot-cockpit__emblem {
  display: grid;
  place-items: center;
  width: 38px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle, #2a2019, #120e0b 72%);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--tone) 55%, #3a2a1c), 0 0 16px color-mix(in srgb, var(--tone) 35%, transparent);
}
.bot-cockpit[data-tone="ok"] .bot-cockpit__emblem { animation: bot-cockpit-breathe 3.2s ease-in-out infinite; }
@keyframes bot-cockpit-breathe { 50% { box-shadow: 0 0 0 1px color-mix(in srgb, var(--tone) 70%, #3a2a1c), 0 0 24px color-mix(in srgb, var(--tone) 50%, transparent); } }
.bot-cockpit__name { display: grid; justify-items: start; gap: 6px; min-width: 0; }
.bot-cockpit__title {
  color: var(--admin-text);
  font: 700 .92rem/1 var(--admin-display);
  letter-spacing: .06em;
  text-transform: uppercase;
  text-box: trim-both cap alphabetic;
  white-space: nowrap;
}
.bot-cockpit__head:hover .bot-cockpit__title { color: #ffdbb0; }
.bot-cockpit__badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 7px;
  border: 1px solid color-mix(in srgb, var(--tone) 45%, #3a2a1c);
  border-radius: 3px;
  background: color-mix(in srgb, var(--tone) 12%, #120e0b);
  color: color-mix(in srgb, var(--tone) 75%, #fff);
  font: 700 .56rem/1 var(--admin-display);
  letter-spacing: .1em;
  text-transform: uppercase;
  white-space: nowrap;
}
.bot-cockpit__badge i { width: 6px; aspect-ratio: 1; border-radius: 50%; background: var(--tone); box-shadow: 0 0 6px var(--tone); }
.bot-cockpit[data-tone="busy"] .bot-cockpit__badge i { animation: bot-cockpit-blink 1s ease-in-out infinite; }
@keyframes bot-cockpit-blink { 50% { opacity: .25; } }
.bot-cockpit__where { margin: 0; overflow: hidden; color: var(--admin-muted); font: italic .86rem/1.25 var(--admin-body); text-overflow: ellipsis; white-space: nowrap; }
.bot-cockpit__note {
  margin: 0;
  padding: 8px 10px;
  border: 1px dashed color-mix(in srgb, var(--tone) 35%, #3a2a1c);
  border-radius: 4px;
  color: var(--admin-muted);
  font: italic .84rem/1.25 var(--admin-body);
}
@media (prefers-reduced-motion: reduce) { .bot-cockpit__emblem, .bot-cockpit__badge i { animation: none !important; } }
</style>
