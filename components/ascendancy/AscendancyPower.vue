<script setup lang="ts">
// The power of the ascendancy worn, under the doors of the Labyrinth: its 3D scene (carved like the
// Altar) above, its readable panel below, both driven by the server. The scene only plays what the
// server decided: the Gambler's stone lands on the prize drawn, the Explorer's pack bursts once
// the runes are bought, the Karui totems rise once the shield is paid, the Priest's hourglass
// breaks once the card is bought back.
import type { AscendancyId, AscendancyState, EffectResult, ExplorerState, GamblerState } from '~/types/ascendancy'
import type { Card, CardTier } from '~/types/card'
import LabStage, { type LabScene } from '~/components/labyrinth3d/LabStage.vue'
import GamblerMachine from '~/components/ascendancy/GamblerMachine.vue'
import ExplorerBook from '~/components/ascendancy/ExplorerBook.vue'
import KaruiShield from '~/components/ascendancy/KaruiShield.vue'
import PriestSpiral from '~/components/ascendancy/PriestSpiral.vue'
import { cardByUid, resolveSeasonCard } from '~/utils/staticCardCatalog'
import { templeOutcomeLabels } from '~/utils/templeOutcomes'

const props = defineProps<{ current: AscendancyId, state: AscendancyState }>()
const emit = defineEmits<{ changed: [] }>()

const stage = ref<InstanceType<typeof LabStage>>()
const busy = ref(false)
const failure = ref('')
const reason = (cause: unknown, fallback: string) => (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? fallback
// One request id per intent, kept until it succeeds: a retried click is recorded once.
const pending = new Map<string, string>()
const requestId = (intent: string) => pending.get(intent) ?? (pending.set(intent, crypto.randomUUID()), pending.get(intent)!)
async function post<T>(intent: string, url: string, body: Record<string, unknown>) {
  const result = await $fetch<T>(url, { method: 'POST', body: { ...body, requestId: requestId(intent) } })
  pending.delete(intent)
  return result
}

// ---- The cards of the player, by name (for the Explorer's recipes and the Priest's card) ----
type CatalogRow = { uid: number, tier: CardTier, normal: number, foil: number, reservedNormal?: number, reservedFoil?: number, descriptor: Card | null }
const owned = shallowRef<{ uid: number, foil: boolean, name: string }[]>([])
async function loadCards() {
  try {
    const catalog = await $fetch<{ cards: CatalogRow[] }>('/api/sets/catalog')
    owned.value = catalog.cards.flatMap(row => {
      const card = resolveSeasonCard(row)
      if (!card) return []
      return [
        ...(row.normal - (row.reservedNormal ?? 0) > 0 ? [{ uid: row.uid, foil: false, name: card.name }] : []),
        ...(row.foil - (row.reservedFoil ?? 0) > 0 ? [{ uid: row.uid, foil: true, name: `${card.name} (foil)` }] : []),
      ]
    }).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  } catch { owned.value = [] }
}
const cardName = (uid: number) => cardByUid.get(uid)?.name ?? 'Une carte'

// ---- Perandus Gambler ----
const gambler = shallowRef<GamblerState>()
const gamblerResult = ref<EffectResult | null>(null)
async function loadGambler() { gambler.value = await $fetch<GamblerState>('/api/sets/gambler') }
async function spin() {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  gamblerResult.value = null
  try {
    const result = await post<{ prize: EffectResult, orbs: number }>('spin', '/api/sets/gambler', {})
    await stage.value?.act('spin', result.prize.id)
    gamblerResult.value = result.prize
    await loadGambler()
    emit('changed')
  } catch (cause) {
    failure.value = reason(cause, 'La machine s’est grippée. Réessaie : la mise ne sera prise qu’une fois.')
  } finally { busy.value = false }
}

// ---- Kalguuran Explorer ----
const explorer = shallowRef<ExplorerState>()
const explorerResult = ref<EffectResult[] | null>(null)
async function loadExplorer() { explorer.value = await $fetch<ExplorerState>('/api/sets/explorer') }
async function pack() {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  try {
    const result = await post<{ items: EffectResult[] }>('pack', '/api/sets/explorer', { action: 'pack' })
    await stage.value?.act('pack')
    explorerResult.value = result.items
    await loadExplorer()
    emit('changed')
  } catch (cause) {
    failure.value = reason(cause, 'Le paquet n’a pas pu s’ouvrir. Réessaie : il ne sera payé qu’une fois.')
  } finally { busy.value = false }
}
async function craft(recipe: string, card?: { uid: number, foil: boolean }) {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  try {
    const result = await post<{ effect: EffectResult }>(`craft:${recipe}:${card?.uid ?? ''}:${card?.foil ?? ''}`, '/api/sets/explorer', { action: 'craft', recipe, ...(card ?? {}) })
    await stage.value?.act('craft')
    explorerResult.value = [result.effect]
    await Promise.all([loadExplorer(), loadCards()])
    emit('changed')
  } catch (cause) {
    failure.value = reason(cause, 'La recette n’a pas pris. Réessaie : les runes ne seront dépensées qu’une fois.')
  } finally { busy.value = false }
}

// ---- Karui Guardian ----
async function raise() {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  try {
    await post('shield', '/api/sets/ascendancies', { action: 'shield' })
    await stage.value?.act('raise')
    emit('changed')
  } catch (cause) {
    failure.value = reason(cause, 'Les ancêtres n’ont pas répondu. Réessaie : le bouclier ne sera payé qu’une fois.')
  } finally { busy.value = false }
}

// ---- Vaal Priest ----
const priestResult = ref('')
async function redeem() {
  const reprieve = props.state.reprieve
  if (busy.value || !reprieve) return
  busy.value = true
  failure.value = ''
  priestResult.value = ''
  try {
    const result = await post<{ outcome: string, resultUid: number | null, reprieveId: string | null }>(`redeem:${reprieve.id}`, '/api/sets/ascendancies', { action: 'redeem', reprieveId: reprieve.id })
    await stage.value?.act('redeem')
    const name = cardName(reprieve.uid)
    priestResult.value = result.outcome === 'destroyed'
      ? `${name} est revenue… et la Vaal l’a reprise. Elle repart en sursis.`
      : `${name} est revenue de la spirale. La nouvelle Vaal a parlé : ${(templeOutcomeLabels[result.outcome] ?? result.outcome).toLowerCase()}${result.resultUid ? ` (${cardName(result.resultUid)})` : ''}.`
    emit('changed')
  } catch (cause) {
    failure.value = reason(cause, 'Le rachat n’a pas abouti. Réessaie : il ne sera payé qu’une fois.')
  } finally { busy.value = false }
}
// What is left of the reprieve, from 1 to 0, for the sand of the hourglass.
function reprieveLeft() {
  const held = props.state.reprieve
  if (!held) return 0
  const total = (props.state.reprieveMinutes ?? 10) * 60000
  return Math.max(0, Math.min(1, (new Date(held.expiresAt).getTime() - Date.now()) / total))
}
// The reprieve runs out while the page is open: the card falls to ash, and the page reloads.
let expiry: ReturnType<typeof setTimeout> | undefined
watch(() => props.state.reprieve, held => {
  clearTimeout(expiry)
  if (!held || props.current !== 'vaal_priest') return
  expiry = setTimeout(async () => {
    await stage.value?.act('expire')
    emit('changed')
  }, Math.max(0, new Date(held.expiresAt).getTime() - Date.now()) + 300)
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(expiry))
// The hourglass is built again for each new card in reprieve (it holds that card), not when the
// card leaves it: the buy-back has already played on the scene.
const priestKey = ref(props.state.reprieve?.id ?? '')
watch(() => props.state.reprieve?.id, id => { if (id) priestKey.value = id })

// ---- The scene ----
const scene = computed<null | ((canvas: HTMLCanvasElement) => Promise<LabScene>)>(() => {
  if (props.current === 'perandus_gambler') {
    if (!gambler.value) return null
    const odds = gambler.value.prizes
    return async canvas => {
      const module = await import('~/utils/labyrinth3d/gambler')
      return module.createGambler(canvas, { prizes: module.prizesFromOdds(odds) }) as unknown as LabScene
    }
  }
  if (props.current === 'kalguuran_explorer') return async canvas => {
    const built = await (await import('~/utils/labyrinth3d/explorer')).createExplorer(canvas)
    return built as unknown as LabScene
  }
  if (props.current === 'karui_guardian') return async canvas => {
    const built = await (await import('~/utils/labyrinth3d/karui')).createKarui(canvas)
    // An active shield stands raised when the page opens.
    if (props.state.shield) void built.act('raise')
    return built as unknown as LabScene
  }
  return async canvas => {
    // The hourglass rests, its sand run out; a card in reprieve is drawn into it, and the sand
    // follows the real time left.
    const held = props.state.reprieve
    const built = await (await import('~/utils/labyrinth3d/priest')).createPriest(canvas, {
      variant: 'hourglass', idle: true, card: held ? cardName(held.uid) : undefined, countdown: reprieveLeft,
    })
    if (held) void built.act('destroy')
    return built as unknown as LabScene
  }
})

async function load() {
  failure.value = ''
  try {
    if (props.current === 'perandus_gambler') await loadGambler()
    if (props.current === 'kalguuran_explorer') await Promise.all([loadExplorer(), loadCards()])
  } catch (cause) {
    failure.value = reason(cause, 'Le pouvoir de ton ascendance est indisponible pour le moment. Recharge la page.')
  }
}
watch(() => props.current, load, { immediate: true })
</script>

<template>
  <div class="power">
    <div class="power__stage">
      <ClientOnly>
        <LabStage v-if="scene" :key="current === 'vaal_priest' ? current + priestKey : current" ref="stage" :create="scene" />
      </ClientOnly>
    </div>
    <div class="power__panel">
      <GamblerMachine v-if="current === 'perandus_gambler' && gambler" :state="gambler" :result="gamblerResult" :busy="busy" :error="failure" @spin="spin" />
      <ExplorerBook v-else-if="current === 'kalguuran_explorer' && explorer" :state="explorer" :cards="owned" :result="explorerResult"
        :busy="busy" :error="failure" @pack="pack" @craft="craft" />
      <KaruiShield v-else-if="current === 'karui_guardian'" :shield="state.shield" :cost="state.shieldCost" :orbs="state.orbs"
        :busy="busy" :error="failure" @raise="raise" />
      <PriestSpiral v-else-if="current === 'vaal_priest'" :bonus="state.priestBonus ?? 5" :minutes="state.reprieveMinutes ?? 10"
        :reprieve="state.reprieve" :card-name="state.reprieve ? cardName(state.reprieve.uid) : undefined" :orbs="state.orbs"
        :busy="busy" :error="failure" :result="priestResult" @redeem="redeem" />
      <p v-else-if="failure" class="power__error" role="alert">{{ failure }}</p>
      <p v-else class="power__loading" role="status">Le pouvoir s’éveille…</p>
    </div>
  </div>
</template>

<style scoped>
.power { display: grid; gap: 22px; }
.power__stage {
  position: relative; height: clamp(360px, 52vh, 560px); overflow: hidden; border: 1px solid #3a2c20; border-radius: 4px;
  background: #07060a; box-shadow: inset 0 0 60px rgba(0, 0, 0, .8);
}
.power__error { color: #e08a6c; font-style: italic; }
.power__loading { color: #a2937c; font-style: italic; }
</style>
