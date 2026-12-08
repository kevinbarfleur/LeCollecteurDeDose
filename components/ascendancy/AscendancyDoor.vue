<script setup lang="ts">
// One door of the Labyrinth. Sealed: stone leaves, a hidden name, the feat and its three trials
// (thirds, like Izaro's three Aspirant's Trials). Open: the light of the ascendancy, its emblem,
// its power. Crowned: the ascendancy the player wears.
import type { AscendancyId } from '~/types/ascendancy'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import { ascendancyById } from '~/utils/ascendancies'

const props = defineProps<{
  id: AscendancyId
  state: 'sealed' | 'open' | 'active'
  feat: { value: number, target: number }
  /** Hidden until the page itself is unlocked (registry gate): every door stays dark. */
  dormant?: boolean
  /** Only the plaque: the door itself stands in the 3D Labyrinth above. */
  bare?: boolean
  /** Drawn to the eye (the door was clicked in the Labyrinth). */
  called?: boolean
}>()

const { t } = useI18n()
const info = computed(() => ascendancyById[props.id])
const progress = computed(() => Math.min(1, props.feat.target ? props.feat.value / props.feat.target : 0))
const trials = computed(() => Math.min(3, Math.floor(progress.value * 3 + 1e-9)))
const trialKeys = ['none', 'first', 'second', 'all']
const trialName = (count: number) => t(`ascendancy.trials.${trialKeys[count]}`)
const unit = (count: number) => t(info.value.unitKey, { count }, count)
</script>

<template>
  <article class="door" :class="[`door--${state}`, { 'door--dormant': dormant, 'door--bare': bare, 'door--called': called }]" :style="{ '--hue': info.hue }"
    :aria-label="state === 'sealed' ? t('ascendancy.door.sealed') : t(info.nameKey)">
    <div v-if="!bare" class="door__arch">
      <div class="door__light" aria-hidden="true" />
      <div class="door__sigil">
        <AscendancyEmblem :id="id" :hidden="state === 'sealed'" :size="120" fluid />
      </div>
      <div class="door__leaf door__leaf--left" aria-hidden="true" />
      <div class="door__leaf door__leaf--right" aria-hidden="true" />
      <LabyrinthKeystone class="door__keystone" />
      <span v-if="state === 'active'" class="door__crown">{{ t('ascendancy.door.worn') }}</span>
    </div>

    <div class="door__plaque">
      <p class="door__eyebrow">{{ state === 'sealed' ? t('ascendancy.door.sealedTrial') : t(info.epithetKey) }}</p>
      <h3 class="door__name">{{ state === 'sealed' ? t('ascendancy.door.nameless') : t(info.nameKey) }}</h3>
      <template v-if="state === 'sealed'">
        <!-- Before its feat is done, the door only whispers it. -->
        <p class="door__hint">{{ t('ascendancy.common.quote', { text: t(info.hintKey) }) }}</p>
        <div class="door__trials" role="img"
          :aria-label="t('ascendancy.door.trialsLabel', { value: feat.value, target: feat.target, unit: unit(feat.target), trials: trialName(trials) })">
          <span class="door__bar"><span :style="{ width: progress * 100 + '%' }" /></span>
          <span v-for="mark in [1, 2]" :key="mark" class="door__notch" :style="{ left: mark * 100 / 3 + '%' }" />
        </div>
        <i18n-t scope="global" keypath="ascendancy.door.count" tag="p" class="door__count">
          <template #value><b>{{ Math.min(feat.value, feat.target) }}</b></template>
          <template #target>{{ feat.target }}</template>
          <template #unit>{{ unit(feat.target) }}</template>
          <template #trials><span>{{ t('ascendancy.door.countTrials', { trials: trialName(trials) }) }}</span></template>
        </i18n-t>
      </template>
      <p v-else class="door__text">{{ t(info.powerKey) }}</p>
      <div class="door__actions"><slot /></div>
    </div>
  </article>
</template>

<style scoped>
.door--bare { grid-template-rows: 1fr; }
.door--bare .door__plaque { border-top: 2px solid color-mix(in srgb, var(--hue) 60%, #3a2c20); }
.door__hint { margin: 0; color: #d8c6aa; font: italic 1rem/1.45 "Crimson Text", Georgia, serif; text-align: center; }
.door--called .door__plaque { animation: door-called 1.6s ease; }
@keyframes door-called { 0%, 100% { box-shadow: none; } 30% { box-shadow: 0 0 0 2px var(--hue), 0 0 30px color-mix(in srgb, var(--hue) 55%, transparent); } }
.door { --gold: #c99a5b; display: grid; grid-template-rows: auto 1fr; gap: 0; min-width: 0; }

.door__arch {
  position: relative; aspect-ratio: 5 / 7; overflow: hidden; isolation: isolate;
  border-radius: 50% 50% 4px 4px / 32% 32% 4px 4px;
  background: #0d0a08;
  box-shadow: inset 0 0 0 2px #6e5134, inset 0 0 0 5px #1a130e, inset 0 0 0 6px #4a3726, 0 18px 40px rgba(0, 0, 0, .55);
}
.door__light {
  position: absolute; inset: 0; z-index: -1;
  background:
    radial-gradient(60% 45% at 50% 46%, color-mix(in srgb, var(--hue) 55%, transparent), transparent 70%),
    radial-gradient(90% 60% at 50% 100%, color-mix(in srgb, var(--hue) 22%, #0d0a08), #0d0a08 70%);
  opacity: .9; transition: opacity .6s ease;
}
.door__sigil {
  position: absolute; left: 50%; top: 46%; width: 54%; aspect-ratio: 1; transform: translate(-50%, -50%);
  filter: drop-shadow(0 0 14px color-mix(in srgb, var(--hue) 70%, transparent));
}
.door__leaf {
  position: absolute; top: 0; bottom: 0; width: 50%; z-index: 2;
  background:
    repeating-linear-gradient(180deg, transparent 0 46px, rgba(0, 0, 0, .35) 46px 48px),
    linear-gradient(90deg, #2a221b, #3a2f25 45%, #2a221b);
  box-shadow: inset 0 0 22px rgba(0, 0, 0, .7);
  transition: transform 1s cubic-bezier(.6, 0, .2, 1);
}
.door__leaf--left { left: 0; border-right: 1px solid #120d0a; transform-origin: left center; }
.door__leaf--right { right: 0; border-left: 1px solid #4a3a2c; transform-origin: right center; }
.door--open .door__leaf--left, .door--active .door__leaf--left { transform: perspective(600px) rotateY(78deg); }
.door--open .door__leaf--right, .door--active .door__leaf--right { transform: perspective(600px) rotateY(-78deg); }
.door--sealed .door__sigil { z-index: 3; width: 34%; top: 50%; filter: none; }
.door--sealed .door__light { opacity: .25; }
.door--dormant .door__light { opacity: 0; }
.door--dormant .door__sigil { opacity: .4; }

.door__keystone { position: absolute; z-index: 4; left: 50%; top: -6px; width: 34%; transform: translateX(-50%); }
.door--active .door__keystone { filter: drop-shadow(0 0 10px color-mix(in srgb, var(--hue) 80%, #ffcf8a)); }
.door__crown {
  position: absolute; z-index: 4; left: 50%; bottom: 16px; transform: translateX(-50%); padding: 6px 14px;
  color: #1a120c; background: linear-gradient(180deg, #f3d39a, #c99a5b); border-radius: 2px;
  font: 700 .7rem/1 "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; white-space: nowrap;
  box-shadow: 0 0 18px color-mix(in srgb, var(--hue) 60%, transparent);
}
.door--active .door__arch {
  box-shadow: inset 0 0 0 2px #e2b56f, inset 0 0 0 5px #1a130e, inset 0 0 0 6px #8a6a44,
    0 0 40px color-mix(in srgb, var(--hue) 35%, transparent), 0 18px 40px rgba(0, 0, 0, .55);
}

.door__plaque {
  display: grid; align-content: start; gap: 6px; margin: -2px 6px 0; padding: 16px 16px 18px;
  background: linear-gradient(180deg, #1c1612, #131010); border: 1px solid #4a3726; border-top: 0;
  text-align: center;
}
.door__eyebrow { margin: 0; color: color-mix(in srgb, var(--hue) 55%, #e0b77e); font: 600 .68rem/1 "Cinzel", serif; letter-spacing: .18em; text-transform: uppercase; }
.door__name { margin: 0; color: #f1e2cc; font: 700 1.12rem/1.2 "Cinzel", serif; }
.door--sealed .door__name { color: #9d8b74; font-style: italic; }
.door__text { margin: 2px 0 0; color: #c9b9a2; font-size: .9rem; line-height: 1.45; }
.door__trials { position: relative; margin: 8px 4px 0; padding: 4px 0; }
.door__bar { display: block; height: 5px; border-radius: 3px; background: #2a201a; box-shadow: inset 0 0 0 1px #3a2b21; overflow: hidden; }
.door__bar span { display: block; height: 100%; background: linear-gradient(90deg, #6b4a22, color-mix(in srgb, var(--hue) 60%, #e2b56f)); }
.door__notch { position: absolute; top: 0; width: 2px; height: 13px; background: #8a7056; transform: translateX(-1px); }
.door__count { margin: 0; color: #a8977f; font-size: .82rem; }
.door__count b { color: #f1e2cc; }
.door__count span { font-style: italic; }
.door__actions { display: grid; justify-items: center; gap: 6px; margin-top: 8px; }
.door__actions:empty { display: none; }

@media (prefers-reduced-motion: reduce) { .door__leaf, .door__light { transition: none; } }
</style>
