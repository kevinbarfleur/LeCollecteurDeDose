<script setup lang="ts">
// Vaal Priest: the daily orbs, and a card in reprieve that can still be bought back at the Altar.
const props = defineProps<{ bonus: number, reprieve: { uid: number, foil: boolean, expiresAt: string, cost: number } | null, cardName?: string, minutes: number }>()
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
      <NuxtLink to="/altar" class="priest__link">Racheter et revaaler à l’Autel · {{ reprieve.cost }} orbes ⟶</NuxtLink>
    </div>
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
.priest__link { color: #ffb59e; font: 700 .82rem/1 "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; text-decoration: none; }
@media (max-width: 760px) { .priest { grid-template-columns: 1fr; } }
</style>
