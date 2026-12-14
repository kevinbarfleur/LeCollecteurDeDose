<script setup lang="ts">
// The engraved sign of an event of the chat (validated December 13, 2026, design/evenements-du-chat.design):
// what the event did (an orb won or lost, a card given, a foil, a foil lost, a card destroyed, a copy, a
// trade, a replacement, the Atlas), in the colour of its tone. The site engraves its signs: no emoji.
import type { ChatEventEffect, ChatEventTone } from '~/types/chatEvent'

withDefaults(defineProps<{ effect: ChatEventEffect, tone: ChatEventTone, size?: number }>(), { size: 40 })
</script>

<template>
  <span class="event-sigil" :class="`event-sigil--${tone}`" :style="{ '--sigil-size': `${size}px` }" aria-hidden="true">
    <svg viewBox="0 0 32 32" focusable="false">
      <template v-if="effect === 'gain_orb'"><circle cx="16" cy="16" r="7.5" /><path d="M16 12.5v7M12.5 16h7" /></template>
      <template v-else-if="effect === 'lose_orb'"><circle cx="16" cy="16" r="7.5" /><path d="M12.5 16h7M19 9.5l-2.5 4.5 2 2-2 4" /></template>
      <template v-else-if="effect === 'gift'"><rect x="10.5" y="8" width="11" height="15" rx="1.5" /><path d="M16 11.5v7M13 15.5l3 3 3-3" /></template>
      <template v-else-if="effect === 'foil'"><rect x="10.5" y="8" width="11" height="15" rx="1.5" /><path d="M16 11c.4 2.3 1.5 3.6 3.6 4-2.1.4-3.2 1.7-3.6 4-.4-2.3-1.5-3.6-3.6-4 2.1-.4 3.2-1.7 3.6-4z" /></template>
      <template v-else-if="effect === 'dull'"><rect x="10.5" y="8" width="11" height="15" rx="1.5" /><path d="M16 11c.4 2.3 1.5 3.6 3.6 4-2.1.4-3.2 1.7-3.6 4-.4-2.3-1.5-3.6-3.6-4 2.1-.4 3.2-1.7 3.6-4zM9 24 23 7" /></template>
      <template v-else-if="effect === 'remove'"><path d="M16 7c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2.2-4.8.2 1.6 1 2.6 2 3 .1-3.2-.5-5.6.8-8.2z" /></template>
      <template v-else-if="effect === 'copy'"><rect x="8.5" y="10" width="10" height="13.5" rx="1.5" /><rect x="13.5" y="7.5" width="10" height="13.5" rx="1.5" /></template>
      <template v-else-if="effect === 'transfer'"><rect x="7.5" y="9" width="9" height="13" rx="1.5" /><path d="M19 15.5h6.5M22.5 12.5l3 3-3 3" /></template>
      <template v-else-if="effect === 'swap'"><path d="M10 12.5h11l-3-3M22 19.5H11l3 3" /></template>
      <template v-else><circle cx="16" cy="16" r="8" /><path d="M8 16h16M16 8c-3 3.2-3 12.8 0 16M16 8c3 3.2 3 12.8 0 16" /></template>
    </svg>
  </span>
</template>

<style scoped>
.event-sigil { --tone: #c9925a; --tone-bg: rgba(201, 146, 90, .14);
  display: grid; flex: none; width: var(--sigil-size); height: var(--sigil-size); place-items: center;
  border: 1px solid var(--tone); border-radius: 50%; background: radial-gradient(circle, var(--tone-bg), rgba(0, 0, 0, .5)); box-shadow: 0 0 12px var(--tone-bg); }
.event-sigil--bonus { --tone: #d8bf66; --tone-bg: rgba(160, 130, 40, .18); }
.event-sigil--malus { --tone: #e06a48; --tone-bg: rgba(150, 40, 20, .2); }
.event-sigil--mixed { --tone: #ad94dc; --tone-bg: rgba(100, 70, 160, .2); }
.event-sigil svg { width: 65%; height: 65%; fill: none; stroke: var(--tone); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
</style>
