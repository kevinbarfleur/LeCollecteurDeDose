<script setup lang="ts">
// Vaal Priest: the daily orbs, and a card in reprieve that can still be bought back at the Altar.
const props = defineProps<{
  bonus: number, reprieve: { uid: number, foil: boolean, expiresAt: string, cost: number } | null, cardName?: string, minutes: number
  orbs?: number, busy?: boolean, error?: string, result?: string
}>()
const emit = defineEmits<{ redeem: [] }>()
const now = ref(Date.now())
onMounted(() => { const timer = setInterval(() => (now.value = Date.now()), 1000); onBeforeUnmount(() => clearInterval(timer)) })
const left = computed(() => {
  if (!props.reprieve) return ''
  const seconds = Math.max(0, Math.round((Date.parse(props.reprieve.expiresAt) - now.value) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
})
</script>

<template>
  <div class="priest">
    <div class="priest__fact">
      <strong>+{{ bonus }} orbes</strong>
      <p>chaque jour, ajoutées à ta première réclamation (<code>!vaals</code>).</p>
    </div>
    <div class="priest__fact">
      <strong>{{ minutes }} min de sursis</strong>
      <p>Quand l’Autel détruit une de tes cartes, elle n’est pas perdue tout de suite. Rachète-la : elle retourne aussitôt sous la Vaal, avec ses vraies chances.</p>
    </div>
    <div v-if="reprieve" class="priest__reprieve" role="status">
      <p><b>{{ cardName ?? 'Une carte' }}{{ reprieve.foil ? ' (foil)' : '' }}</b> attend ton jugement · <span class="priest__clock">{{ left }}</span></p>
      <button type="button" class="priest__redeem" :disabled="busy || (orbs ?? 0) < reprieve.cost || left === '0:00'" @click="emit('redeem')">
        Racheter et revaaler <small>{{ reprieve.cost }} orbes · il t’en reste {{ orbs ?? 0 }}</small>
      </button>
    </div>
    <p v-else-if="!result" class="priest__calm">Aucune carte n’attend : l’Autel n’a rien pris récemment.</p>
    <p v-if="result" class="priest__result" role="status">{{ result }}</p>
    <p v-if="error" class="priest__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.priest { display: grid; grid-template-columns: 1fr 1fr; gap: 18px 28px; }
.priest__fact { display: grid; gap: 4px; padding: 16px 18px; background: #15110e; border: 1px solid #3a2e23; border-radius: 4px; }
.priest__fact strong { color: #f0a090; font: 700 1.15rem/1.2 "Cinzel", serif; }
.priest__fact p { margin: 0; color: #c9b9a2; line-height: 1.45; }
.priest__reprieve { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; align-items: center;
  padding: 14px 18px; background: linear-gradient(90deg, #2a1210, #160d0b); border: 1px solid #8a3a2c; border-radius: 4px; }
.priest__reprieve p { margin: 0; color: #f0d6cc; }
.priest__clock { color: #ff9a80; font: 700 1rem/1 ui-monospace, monospace; }
.priest__redeem {
  display: grid; gap: 3px; justify-items: center; padding: 11px 16px; cursor: pointer; color: #fff0ea;
  background: linear-gradient(180deg, #8a2a20, #4a1410); border: 1px solid #d0604a; border-radius: 3px;
  font: 700 .8rem/1 "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase;
}
.priest__redeem small { color: #f0c2b4; font: 500 .74rem/1 Georgia, serif; letter-spacing: 0; text-transform: none; }
.priest__redeem:disabled { filter: grayscale(.8) brightness(.6); cursor: default; }
.priest__calm, .priest__result, .priest__error { grid-column: 1 / -1; margin: 0; font-style: italic; }
.priest__calm { color: #a2937c; }
.priest__result { color: #f0d6cc; font-size: 1.05rem; }
.priest__error { color: #e08a6c; }
.priest__link { color: #ffb59e; font: 700 .82rem/1 "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; text-decoration: none; }
@media (max-width: 760px) { .priest { grid-template-columns: 1fr; } }
</style>
