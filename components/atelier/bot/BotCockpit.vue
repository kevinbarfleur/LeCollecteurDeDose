<script setup lang="ts">
// Atelier (development only): the bot's box, at the top of the admin's sidebar. The bot is what the
// whole administration rests on: it is no longer one entry among the others but a box that says, from
// every page, whether it runs, where, and that starts or stops it. Its colour is its state.
import AdminEmblem from '~/components/admin/AdminEmblem.vue'
import BotPowerButton from './BotPowerButton.vue'
import type { BotView } from './botStates'

defineProps<{ view: BotView, current: boolean }>()
defineEmits<{ press: [], open: [] }>()
</script>

<template>
  <section class="cockpit" :data-tone="view.tone" :class="{ 'cockpit--current': current }" aria-label="Le bot">
    <button type="button" class="cockpit__head" @click="$emit('open')">
      <span class="cockpit__emblem"><AdminEmblem id="bot" :size="30" :dim="view.tone === 'off' || view.tone === 'alarm'" /></span>
      <span class="cockpit__name">
        <span class="cockpit__title">Le bot</span>
        <span class="cockpit__badge"><i aria-hidden="true" />{{ view.badge }}</span>
      </span>
    </button>
    <p class="cockpit__where">
      {{ view.state === 'here' || view.state === 'reconnecting' ? 'Sur ce PC · depuis 2 h 14'
        : view.state === 'elsewhere' ? 'Sur BUREAU-MAXIME · 38 min'
        : view.state === 'web' ? 'Sur Purifying-desktop · 2 h 14'
        : view.state === 'failed' ? 'Démarrage impossible' : view.state === 'stopped' ? 'Arrêté à 02:15' : '#les_doseurs' }}
    </p>
    <BotPowerButton v-if="view.action" shape="bar" :kind="view.action.kind" :label="view.action.label" @press="$emit('press')" />
    <p v-else class="cockpit__note">{{ view.state === 'web' ? 'Commandes dans l’application' : 'Tourne sur un autre PC' }}</p>
  </section>
</template>

<style scoped>
.cockpit {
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
}
.cockpit[data-tone="busy"] { --tone: #e3b062; }
.cockpit[data-tone="off"] { --tone: #8d8478; }
.cockpit[data-tone="alarm"] { --tone: #ef7a62; }
.cockpit[data-tone="away"] { --tone: #8fb6dc; }
.cockpit--current { border-color: color-mix(in srgb, var(--tone) 60%, #6b4b30); }

.cockpit__head {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.cockpit__emblem {
  display: grid;
  place-items: center;
  width: 38px;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle, #2a2019, #120e0b 72%);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--tone) 55%, #3a2a1c), 0 0 16px color-mix(in srgb, var(--tone) 35%, transparent);
}
.cockpit[data-tone="ok"] .cockpit__emblem { animation: cockpit-breathe 3.2s ease-in-out infinite; }
@keyframes cockpit-breathe { 50% { box-shadow: 0 0 0 1px color-mix(in srgb, var(--tone) 70%, #3a2a1c), 0 0 24px color-mix(in srgb, var(--tone) 50%, transparent); } }
.cockpit__name { display: grid; justify-items: start; gap: 6px; min-width: 0; }
.cockpit__title {
  color: var(--admin-text);
  font: 700 .92rem/1 var(--admin-display);
  letter-spacing: .06em;
  text-transform: uppercase;
  text-box: trim-both cap alphabetic;
  white-space: nowrap;
}
.cockpit__badge {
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
.cockpit__badge i { width: 6px; aspect-ratio: 1; border-radius: 50%; background: var(--tone); box-shadow: 0 0 6px var(--tone); }
.cockpit[data-tone="busy"] .cockpit__badge i { animation: cockpit-blink 1s ease-in-out infinite; }
@keyframes cockpit-blink { 50% { opacity: .25; } }
.cockpit__where { margin: 0; color: var(--admin-muted); font: italic .86rem/1.25 var(--admin-body); }
.cockpit__note {
  margin: 0;
  padding: 8px 10px;
  border: 1px dashed color-mix(in srgb, var(--tone) 35%, #3a2a1c);
  border-radius: 4px;
  color: var(--admin-muted);
  font: italic .84rem/1.25 var(--admin-body);
}
@media (prefers-reduced-motion: reduce) { .cockpit__emblem, .cockpit__badge i { animation: none !important; } }
</style>
