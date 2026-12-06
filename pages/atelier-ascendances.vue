<script setup lang="ts">
// Development workshop: the Labyrinth page with simulated data, one scene per state, for the
// Hideout mock-ups (design/ascendances.design). ?scene=sealed|doors|gambler|explorer|karui|priest|change
import type { AscendancyId, AscendancyState, EffectResult, ExplorerState, GamblerState } from '~/types/ascendancy'
import AscendancyHall from '~/components/ascendancy/AscendancyHall.vue'
import GamblerMachine from '~/components/ascendancy/GamblerMachine.vue'
import ExplorerBook from '~/components/ascendancy/ExplorerBook.vue'
import KaruiShield from '~/components/ascendancy/KaruiShield.vue'
import PriestSpiral from '~/components/ascendancy/PriestSpiral.vue'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Le Labyrinthe · atelier' })

const route = useRoute()
const scene = computed(() => String(route.query.scene ?? 'doors'))
const unlocked = '2026-12-05T20:00:00Z'
const current = computed<AscendancyId | null>(() => ({
  gambler: 'perandus_gambler', explorer: 'kalguuran_explorer', karui: 'karui_guardian', priest: 'vaal_priest', change: 'perandus_gambler',
} as Record<string, AscendancyId>)[scene.value] ?? null)

const state = computed<AscendancyState>(() => ({
  registry: scene.value === 'sealed' ? 12.4 : 27.6, registryNeeded: 20, visible: scene.value !== 'sealed',
  current: current.value, changeCost: 50,
  ascendancies: [
    { id: 'vaal_priest', feat: { value: scene.value === 'priest' ? 50 : 32, target: 50 }, unlockedAt: scene.value === 'priest' ? unlocked : null },
    { id: 'perandus_gambler', feat: { value: 5, target: 5 }, unlockedAt: unlocked },
    { id: 'karui_guardian', feat: { value: 50, target: 50 }, unlockedAt: unlocked },
    { id: 'kalguuran_explorer', feat: { value: scene.value === 'explorer' ? 3 : 1, target: 3 }, unlockedAt: scene.value === 'explorer' ? unlocked : null },
  ],
  shield: scene.value === 'karui' ? { boughtAt: '2026-12-06T18:00:00Z' } : null, shieldCost: 10,
  reprieve: scene.value === 'priest' ? { id: 'r', uid: 1, foil: true, expiresAt: new Date(Date.now() + 7 * 60_000 + 42_000).toISOString(), cost: 6 } : null,
  orbs: scene.value === 'change' ? 64 : 42,
}))

const odds = (rows: [string, string, number][]) => rows.map(([id, label, chance]) => ({ id, label, effect: 'orbs' as const, amount: 1, params: {}, chance }))
const gambler = reactive<GamblerState>({
  current: true, stake: 5, orbs: 42,
  prizes: [
    { id: 'nothing', label: 'Rien', effect: 'nothing', amount: 1, params: {}, chance: 20 },
    { id: 'orbs_2', label: '2 orbes', effect: 'orbs', amount: 2, params: {}, chance: 15 },
    { id: 'orbs_5', label: '5 orbes : mise rendue', effect: 'orbs', amount: 5, params: {}, chance: 25 },
    { id: 'orbs_10', label: '10 orbes', effect: 'orbs', amount: 10, params: {}, chance: 10 },
    { id: 'jackpot', label: 'Gros lot : 25 orbes', effect: 'orbs', amount: 25, params: {}, chance: 2 },
    { id: 'booster', label: 'Un booster', effect: 'booster', amount: 1, params: {}, chance: 8 },
    { id: 'card', label: 'Une carte au hasard', effect: 'card', amount: 1, params: {}, chance: 8 },
    { id: 'foil', label: 'Une de tes cartes devient foil', effect: 'foil_card', amount: 1, params: {}, chance: 5 },
    { id: 'lose_orbs', label: '3 orbes perdues en plus', effect: 'lose_orbs', amount: 3, params: {}, chance: 4 },
    { id: 'burn', label: 'Un doublon détruit', effect: 'destroy_duplicate', amount: 1, params: {}, chance: 3 },
  ],
  history: [
    { requestId: '1', createdAt: '', result: { stake: 5, orbs: 42, prize: { id: 'orbs_10', label: '10 orbes', line: '', effect: 'orbs', amount: 10, orbs: 10 } } },
    { requestId: '2', createdAt: '', result: { stake: 5, orbs: 37, prize: { id: 'nothing', label: 'Rien', line: 'La machine tousse, puis se tait.', effect: 'nothing', amount: 1 } } },
    { requestId: '3', createdAt: '', result: { stake: 5, orbs: 42, prize: { id: 'lose_orbs', label: '3 orbes perdues en plus', line: 'La maison gagne toujours.', effect: 'lose_orbs', amount: 3, orbs: -3 } } },
  ],
})
const gamblerResult = ref<EffectResult | null>({ id: 'jackpot', label: 'Gros lot : 25 orbes', line: 'Perandus paie. Pour une fois.', effect: 'orbs', amount: 25, orbs: 25 })
const spinning = ref(false)
async function spin() {
  spinning.value = true
  await new Promise(resolve => setTimeout(resolve, 900))
  const prize = gambler.prizes[Math.floor(Math.random() * gambler.prizes.length)]!
  gamblerResult.value = { ...prize, line: '', orbs: prize.effect === 'orbs' ? prize.amount : undefined }
  spinning.value = false
}

const explorer = reactive<ExplorerState>({
  current: true, packCost: 5, packSize: 3, orbs: 42,
  packOdds: odds([['ward', 'Rune de garde', 30], ['iron', 'Rune de fer', 30], ['mist', 'Rune de brume', 25], ['echo', 'Rune d’écho', 10], ['fate', 'Rune du destin', 5]]),
  runes: [
    { id: 'ward', name: 'Rune de garde', help: 'Protège.', enabled: true, quantity: 3 },
    { id: 'iron', name: 'Rune de fer', help: 'Commune, sert à tout.', enabled: true, quantity: 2 },
    { id: 'mist', name: 'Rune de brume', help: 'Appelle les événements.', enabled: true, quantity: 1 },
    { id: 'echo', name: 'Rune d’écho', help: 'Rare : sert à dupliquer.', enabled: true, quantity: 1 },
    { id: 'fate', name: 'Rune du destin', help: 'Très rare.', enabled: true, quantity: 0 },
  ],
  recipes: [
    { id: 'ward', name: 'Sceau de garde', help: 'La carte choisie survit à sa prochaine destruction.', effect: 'ward', amount: 1, params: {}, needsCard: true, odds: null, runes: [{ rune: 'iron', quantity: 1 }, { rune: 'ward', quantity: 2 }], craftable: true },
    { id: 'echo', name: 'Écho runique', help: 'Duplique la carte choisie, avec sa finition.', effect: 'duplicate', amount: 1, params: {}, needsCard: true, odds: null, runes: [{ rune: 'echo', quantity: 3 }, { rune: 'fate', quantity: 1 }], craftable: false },
    { id: 'blessing', name: 'Bénédiction de Kalguur', help: 'Un événement favorable garanti.', effect: 'pool', amount: 1, params: { pool: 'explorer_blessing' }, needsCard: false, odds: null, runes: [{ rune: 'fate', quantity: 1 }, { rune: 'mist', quantity: 2 }], craftable: false },
    { id: 'storm', name: 'Tempête runique', help: 'Un événement au hasard, le meilleur comme le pire.', effect: 'pool', amount: 1, params: { pool: 'explorer_chaos' }, needsCard: false, odds: null, runes: [{ rune: 'mist', quantity: 2 }], craftable: false },
  ],
  wards: [{ uid: 2, foil: false, createdAt: '' }],
  history: [],
})
const cards = [
  { uid: 1, foil: true, name: 'Headhunter' }, { uid: 2, foil: false, name: 'Mageblood' },
  { uid: 3, foil: false, name: 'Lightning Coil' }, { uid: 4, foil: false, name: 'Tidebreaker' },
]
const explorerResult = ref<EffectResult[] | null>([
  { id: 'ward', label: 'Rune de garde', line: '', effect: 'rune', amount: 1, rune: 'ward' },
  { id: 'iron', label: 'Rune de fer', line: '', effect: 'rune', amount: 1, rune: 'iron' },
  { id: 'echo', label: 'Rune d’écho', line: '', effect: 'rune', amount: 1, rune: 'echo' },
])
const cardName = (uid: number) => cards.find(card => card.uid === uid)?.name ?? 'Carte'
</script>

<template>
  <NuxtLayout>
    <div class="atelier-labyrinth">
      <nav class="atelier-labyrinth__scenes" aria-label="Scènes de l’atelier">
        <NuxtLink v-for="name in ['sealed', 'doors', 'gambler', 'explorer', 'karui', 'priest', 'change']" :key="name"
          :to="`/atelier-ascendances?scene=${name}`" :class="{ active: scene === name }">{{ name }}</NuxtLink>
      </nav>
      <AscendancyHall :key="scene" :state="state" :card-name="cardName">
        <template #power>
          <GamblerMachine v-if="current === 'perandus_gambler'" :state="gambler" :result="gamblerResult" :busy="spinning" @spin="spin" />
          <ExplorerBook v-else-if="current === 'kalguuran_explorer'" :state="explorer" :cards="cards" :result="explorerResult" />
          <KaruiShield v-else-if="current === 'karui_guardian'" :shield="state.shield" :cost="state.shieldCost" :orbs="state.orbs" />
          <PriestSpiral v-else-if="current === 'vaal_priest'" :bonus="5" :minutes="10" :reprieve="state.reprieve" card-name="Headhunter" />
        </template>
      </AscendancyHall>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.atelier-labyrinth { width: min(1376px, calc(100% - 32px)); margin: 0 auto 80px; }
.atelier-labyrinth__scenes { display: flex; gap: 6px; justify-content: center; margin: 0 0 12px; font: 500 .72rem/1 ui-monospace, monospace; }
.atelier-labyrinth__scenes a { padding: 5px 9px; color: #8f8576; border: 1px solid #2e261e; border-radius: 3px; text-decoration: none; }
.atelier-labyrinth__scenes a.active { color: #ffdab5; border-color: #745333; }
</style>
