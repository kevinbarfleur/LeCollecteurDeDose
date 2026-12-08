<script setup lang="ts">
// Perandus Gambler: the machine (a 2D stand-in until its 3D scene, task-024). A spin draws one
// line of the table; the table and its chances are public.
import type { EffectResult, GamblerState } from '~/types/ascendancy'
import { describeEffect } from '~/utils/ascendancyEffects'

const props = defineProps<{ state: GamblerState, result?: EffectResult | null, busy?: boolean, error?: string }>()
const emit = defineEmits<{ spin: [] }>()

const { t } = useI18n()
const format = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
const tone = (prize: EffectResult | { effect: string }) =>
  ['lose_orbs', 'destroy_duplicate'].includes(prize.effect) ? 'loss' : prize.effect === 'nothing' ? 'nothing' : 'win'
const gain = (prize: EffectResult) => {
  if (prize.missed) return t('ascendancy.gambler.gain.missed')
  if (prize.cards?.length) return t('ascendancy.gambler.gain.cards', { count: prize.cards.length }, prize.cards.length)
  if (prize.orbs) {
    const count = Math.abs(prize.orbs)
    return t(prize.orbs > 0 ? 'ascendancy.effects.describe.orbs' : 'ascendancy.effects.describe.loseOrbs', { count }, count)
  }
  if (prize.outcome === 'foil') return t('ascendancy.gambler.gain.foil')
  if (prize.outcome === 'destroyed') return t('ascendancy.gambler.gain.destroyed')
  return describeEffect(t, prize.effect, prize.amount)
}
const canSpin = computed(() => props.state.current && props.state.orbs >= props.state.stake && !props.busy)
</script>

<template>
  <div class="machine">
    <div class="machine__cabinet" :class="result ? `machine__cabinet--${tone(result)}` : ''">
      <p class="machine__brand">{{ t('ascendancy.gambler.brand') }}</p>
      <div class="machine__window" role="status" aria-live="polite">
        <template v-if="busy"><span class="machine__rolling">{{ t('ascendancy.gambler.rolling') }}</span></template>
        <template v-else-if="result">
          <strong>{{ result.label }}</strong>
          <span>{{ gain(result) }}</span>
          <em v-if="result.line">{{ t('ascendancy.common.quote', { text: result.line }) }}</em>
        </template>
        <template v-else>
          <strong>{{ t('ascendancy.gambler.welcome') }}</strong>
          <span>{{ t('ascendancy.gambler.stake', { cost: state.stake }) }}</span>
        </template>
      </div>
      <button type="button" class="machine__lever" :disabled="!canSpin" @click="emit('spin')">
        <span>{{ t('ascendancy.gambler.lever') }}</span><small>{{ t('ascendancy.common.costLeft', { cost: state.stake, left: state.orbs }) }}</small>
      </button>
      <p v-if="error" class="machine__error" role="alert">{{ error }}</p>
      <i18n-t scope="global" v-else-if="state.orbs < state.stake" keypath="ascendancy.common.needOrbs" tag="p" class="machine__hint">
        <template #cost>{{ state.stake }}</template>
        <template #command><code>{{ t('ascendancy.common.claimCommand') }}</code></template>
      </i18n-t>
    </div>

    <div class="machine__side">
      <section>
        <h3 class="machine__title">{{ t('ascendancy.gambler.odds') }}</h3>
        <ul class="machine__odds">
          <li v-for="prize in state.prizes" :key="prize.id" :class="`machine__odd--${tone(prize)}`">
            <span>{{ prize.label }}</span><b>{{ format(prize.chance) }} %</b>
          </li>
        </ul>
        <p class="machine__fine">{{ t('ascendancy.gambler.fine') }}</p>
      </section>
      <section v-if="state.history.length">
        <h3 class="machine__title">{{ t('ascendancy.gambler.history') }}</h3>
        <ul class="machine__history">
          <li v-for="spin in state.history.slice(0, 5)" :key="spin.requestId" :class="`machine__odd--${tone(spin.result.prize)}`">
            <span>{{ spin.result.prize.label }}</span><small>{{ gain(spin.result.prize) }}</small>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.machine { display: grid; grid-template-columns: minmax(280px, 1fr) minmax(260px, .9fr); gap: 28px; align-items: start; }
.machine__cabinet {
  --glow: #d6a548; display: grid; gap: 16px; justify-items: center; padding: 26px 24px 24px; text-align: center;
  background: radial-gradient(120% 80% at 50% 0%, #3a2a16, #17110c 70%); border: 1px solid #8a6a44; border-radius: 120px 120px 6px 6px;
  box-shadow: inset 0 0 0 4px #1a130e, inset 0 0 0 5px #5c4630, 0 0 40px rgba(214, 165, 72, .12);
}
.machine__cabinet--loss { --glow: #c4473a; }
.machine__cabinet--nothing { --glow: #8d8170; }
.machine__brand { margin: 18px 0 0; color: #e0b77e; font: 600 .7rem/1 "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.machine__window {
  display: grid; gap: 6px; align-content: center; width: 100%; min-height: 150px; padding: 18px;
  background: linear-gradient(180deg, #0b0907, #18120d); border: 2px solid #6e5134; border-radius: 6px;
  box-shadow: inset 0 0 30px rgba(0, 0, 0, .8), 0 0 24px color-mix(in srgb, var(--glow) 25%, transparent);
}
.machine__window strong { color: #f6e3c4; font: 700 1.5rem/1.15 "Cinzel", serif; text-shadow: 0 0 18px color-mix(in srgb, var(--glow) 70%, transparent); }
.machine__window span { color: #d9c9b2; }
.machine__window em { color: #b8a68e; font-size: .9rem; }
.machine__rolling { color: #e0b77e !important; font: italic 600 1.1rem/1.2 Georgia, serif; }
.machine__lever {
  display: grid; gap: 4px; width: min(280px, 100%); padding: 14px 18px; cursor: pointer;
  color: #1a120c; background: linear-gradient(180deg, #f3d39a, #c38d4d); border: 1px solid #f6e0b0; border-radius: 3px;
  box-shadow: 0 6px 0 #6b4a22, 0 10px 24px rgba(0, 0, 0, .5); font: 700 .95rem/1 "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase;
}
.machine__lever small { font: 500 .78rem/1 Georgia, serif; letter-spacing: 0; text-transform: none; }
.machine__lever:active:not(:disabled) { transform: translateY(4px); box-shadow: 0 2px 0 #6b4a22, 0 6px 18px rgba(0, 0, 0, .5); }
.machine__lever:disabled { filter: grayscale(.8) brightness(.6); cursor: default; }
.machine__error { color: #e08a6c; margin: 0; }
.machine__hint { color: #b8a68e; margin: 0; font-size: .88rem; }
.machine__side { display: grid; gap: 22px; }
.machine__title { margin: 0 0 10px; color: #e0b77e; font: 600 .74rem/1 "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.machine__odds, .machine__history { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; }
.machine__odds li, .machine__history li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px solid #2a221b; color: #d9c9b2; font-size: .92rem; }
.machine__odds b { color: #f1e2cc; font: 600 .88rem/1.4 ui-monospace, monospace; }
.machine__odd--win span:first-child { color: #f0d8a8; }
.machine__odd--loss span:first-child { color: #e9a08a; }
.machine__odd--nothing span:first-child { color: #a8977f; }
.machine__history small { color: #a8977f; }
.machine__fine { margin: 10px 0 0; color: #8f8576; font-size: .8rem; font-style: italic; }
@media (max-width: 760px) { .machine { grid-template-columns: 1fr; } }
</style>
