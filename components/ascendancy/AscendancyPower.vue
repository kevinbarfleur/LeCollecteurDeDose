<script setup lang="ts">
// The power of the ascendancy worn, full screen behind its door (docs/ASCENDANCES.md). The 3D scene
// is the interface: its object answers the hand (the wheel of the Gambler, the book of the Explorer,
// the guardians of the Karui, the hourglass of the Priest) and plays what the server decided. The
// page only adds, over the scene, what words must say: a dock at the foot of the scene with the
// state and the main action, and for the Gambler and the Explorer their ledgers on the sides.
import type { AscendancyId, AscendancyState, EffectResult, ExplorerState, GamblerState } from '~/types/ascendancy'
import type { Card, CardTier } from '~/types/card'
import LabStage, { type LabScene } from '~/components/labyrinth3d/LabStage.vue'
import VaalOrbReservoir from '~/components/altar/VaalOrbReservoir.vue'
import RuneGlyph from '~/components/ascendancy/RuneGlyph.vue'
import { ascendancyById } from '~/utils/ascendancies'
import { describeEffect } from '~/utils/ascendancyEffects'
import { cardByUid, resolveSeasonCard } from '~/utils/staticCardCatalog'
import { templeOutcomeLabels } from '~/utils/templeOutcomes'

const props = defineProps<{ current: AscendancyId, state: AscendancyState, /** The words over the scene, once the camera has arrived. */ hud?: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const info = computed(() => ascendancyById[props.current])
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
const plural = (value: number, word: string) => `${value} ${word}${Math.abs(value) > 1 ? 's' : ''}`

// ---- The cards of the player, by name (for the Explorer's recipes) ----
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
        ...(row.foil - (row.reservedFoil ?? 0) > 0 ? [{ uid: row.uid, foil: true, name: `${card.name} · foil` }] : []),
      ]
    }).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  } catch { owned.value = [] }
}
const cardName = (uid: number) => cardByUid.get(uid)?.name ?? 'Une carte'

// ---- Perandus Gambler ----
const gambler = shallowRef<GamblerState>()
const gamblerResult = ref<EffectResult | null>(null)
const ledger = ref(false)
const spins = ref(0)
async function loadGambler() { gambler.value = await $fetch<GamblerState>('/api/sets/gambler') }
const canSpin = computed(() => Boolean(gambler.value && gambler.value.orbs >= gambler.value.stake && !busy.value))
const tone = (prize: { effect: string }) => ['lose_orbs', 'destroy_duplicate'].includes(prize.effect) ? 'loss' : prize.effect === 'nothing' ? 'nothing' : 'win'
const gain = (prize: EffectResult) => {
  if (prize.missed) return 'Rien à prendre, pour cette fois.'
  if (prize.cards?.length) return `${plural(prize.cards.length, 'carte')} dans ton Coffre`
  if (prize.orbs) return `${prize.orbs > 0 ? '+' : '−'}${plural(Math.abs(prize.orbs), 'orbe')}`
  if (prize.outcome === 'foil') return 'Une carte devient foil'
  if (prize.outcome === 'destroyed') return 'Un doublon part en fumée'
  return describeEffect(prize.effect, prize.amount)
}
async function spin() {
  if (!canSpin.value) return
  busy.value = true
  failure.value = ''
  gamblerResult.value = null
  try {
    const result = await post<{ prize: EffectResult, orbs: number }>('spin', '/api/sets/gambler', {})
    await stage.value?.act('spin', result.prize.id)
    gamblerResult.value = result.prize
    spins.value++
    await loadGambler()
    emit('changed')
  } catch (cause) {
    failure.value = reason(cause, 'La machine s’est grippée. Réessaie : la mise ne sera prise qu’une fois.')
  } finally { busy.value = false }
}

// ---- Kalguuran Explorer ----
const explorer = shallowRef<ExplorerState>()
const explorerResult = ref<EffectResult[] | null>(null)
/** What the book says after a pack or a recipe, shown as a seal over the scene. */
const engraving = ref(false)
const explorerReveal = ref<{ eyebrow: string, title: string, gain?: string } | null>(null)
const chosen = reactive<Record<string, string>>({})
async function loadExplorer() { explorer.value = await $fetch<ExplorerState>('/api/sets/explorer') }
const runeName = computed(() => Object.fromEntries((explorer.value?.runes ?? []).map(rune => [rune.id, rune.name])))
const held = computed(() => Object.fromEntries((explorer.value?.runes ?? []).map(rune => [rune.id, rune.quantity])))
// Each rune keeps one glyph everywhere: its place in the book (the order the server gives).
const runeIndex = (id: string) => Math.max(0, (explorer.value?.runes ?? []).findIndex(rune => rune.id === id))
const heldRunes = () => (explorer.value?.runes ?? []).map((rune, glyph) => ({ glyph, quantity: rune.quantity }))
/** The glyphs of the runes a pack gave, in order. */
const gainedGlyphs = (items: EffectResult[]) => items.flatMap(function runes(item: EffectResult): number[] {
  if (item.then) return runes(item.then)
  return item.effect === 'rune' && item.rune ? Array.from({ length: Math.min(6, Math.max(1, item.amount || 1)) }, () => runeIndex(item.rune!)) : []
})
watch(() => explorer.value?.runes, () => { if (props.current === 'kalguuran_explorer') void stage.value?.act('runes', heldRunes()) })
const cardOptions = computed(() => owned.value.map(card => ({ value: `${card.uid}:${card.foil}`, label: card.name })))
const said = (item: EffectResult): string => item.then ? said(item.then)
  : item.effect === 'rune' ? (runeName.value[item.rune ?? ''] ?? 'Une rune')
  : item.ward ? `${cardName(item.uid!)} est gardée`
  : item.outcome === 'duplicate' ? `${cardName(item.uid!)} est dupliquée`
  : item.outcome === 'foil' ? `${cardName(item.uid!)} devient foil`
  : item.missed ? 'Le destin n’a rien trouvé à prendre'
  : describeEffect(item.effect, item.amount, item.params)
/** Where the book stands on screen: a Vaal Orb let go over it opens a pack. */
function bookTarget() {
  const canvas = stage.value?.canvas
  const rect = stage.value?.act('rect') as unknown as { left: number, right: number, top: number, bottom: number } | undefined
  if (!canvas || !rect) return null
  const box = canvas.getBoundingClientRect()
  return new DOMRect(box.left + rect.left * box.width, box.top + rect.top * box.height, (rect.right - rect.left) * box.width, (rect.bottom - rect.top) * box.height)
}
const approach = (level: number) => { void stage.value?.act('tremble', level) }
async function pack() {
  if (busy.value || !explorer.value || explorer.value.orbs < explorer.value.packCost) return
  busy.value = true
  failure.value = ''
  // The book drinks the orb at once, and riffles while the server draws the runes.
  void stage.value?.act('absorb')
  try {
    const result = await post<{ items: EffectResult[] }>('pack', '/api/sets/explorer', { action: 'pack' })
    await stage.value?.act('pack', gainedGlyphs(result.items))
    explorerResult.value = result.items
    explorerReveal.value = { eyebrow: 'Les runes ont parlé', title: result.items.map(said).join(' · ') }
    spins.value++
    await loadExplorer()
    emit('changed')
  } catch (cause) {
    void stage.value?.act('calm')
    failure.value = reason(cause, 'Le paquet n’a pas pu s’ouvrir. Réessaie : il ne sera payé qu’une fois.')
  } finally { busy.value = false }
}
async function craft(recipe: ExplorerState['recipes'][number]) {
  if (busy.value) return
  let card: { uid: number, foil: boolean } | undefined
  if (recipe.needsCard) {
    const [uid, foil] = (chosen[recipe.id] ?? '').split(':')
    if (!uid) return
    card = { uid: Number(uid), foil: foil === 'true' }
  }
  busy.value = true
  failure.value = ''
  explorerReveal.value = null
  engraving.value = true
  // The runes of the recipe go down into the book at once; the server writes meanwhile.
  const glyphs = recipe.runes.flatMap(cost => Array.from({ length: Math.min(4, cost.quantity) }, () => runeIndex(cost.rune))).slice(0, 4)
  const drawn = Promise.resolve(stage.value?.act('craft', glyphs))
  let roused = 0
  void drawn.then(() => { roused = Date.now() })
  try {
    const result = await post<{ effect: EffectResult }>(`craft:${recipe.id}:${card?.uid ?? ''}:${card?.foil ?? ''}`, '/api/sets/explorer', { action: 'craft', recipe: recipe.id, ...(card ?? {}) })
    await drawn
    // Let the book stir a moment once the runes are in, before it settles and the seal says what was written.
    await new Promise(resolve => setTimeout(resolve, Math.max(0, 1700 - (Date.now() - (roused || Date.now())))))
    await stage.value?.act('engraved')
    explorerResult.value = [result.effect]
    explorerReveal.value = { eyebrow: 'Gravé dans le livre', title: recipe.name, gain: said(result.effect) }
    spins.value++
    delete chosen[recipe.id]
    await Promise.all([loadExplorer(), loadCards()])
    emit('changed')
  } catch (cause) {
    await drawn
    void stage.value?.act('calm')
    failure.value = reason(cause, 'La recette n’a pas pris. Réessaie : les runes ne seront dépensées qu’une fois.')
  } finally { busy.value = false; engraving.value = false }
}

// ---- Karui Guardian ----
const since = computed(() => props.state.shield
  ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' }).format(new Date(props.state.shield.boughtAt)) : '')
const canRaise = computed(() => !props.state.shield && props.state.orbs >= props.state.shieldCost && !busy.value)
async function raise() {
  if (!canRaise.value) return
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
const now = ref(Date.now())
const clock = computed(() => {
  const held = props.state.reprieve
  if (!held) return ''
  const seconds = Math.max(0, Math.round((Date.parse(held.expiresAt) - now.value) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
})
const canRedeem = computed(() => Boolean(props.state.reprieve && props.state.orbs >= props.state.reprieve.cost && clock.value !== '0:00' && !busy.value))
async function redeem() {
  const reprieve = props.state.reprieve
  if (!canRedeem.value || !reprieve) return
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
  // The orbit shows the runes held: the scene waits for them.
  if (props.current === 'kalguuran_explorer') return !explorer.value ? null : async canvas => {
    return await (await import('~/utils/labyrinth3d/explorer')).createExplorer(canvas, { runes: heldRunes() }) as unknown as LabScene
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

// ---- The hand on the scene: what it points at, what a click does ----
const hint = reactive({ text: '', x: 0, y: 0, ready: false })
const actions: Record<string, () => void> = {
  spin: () => void spin(), raise: () => void raise(), redeem: () => void redeem(),
}
function hintFor(action: string | null) {
  if (action === 'spin' && gambler.value) return { text: canSpin.value ? `Tirer le levier · ${gambler.value.stake} orbes` : busy.value ? 'La roue tourne…' : `Il te faut ${gambler.value.stake} orbes`, ready: canSpin.value }
  if (action === 'raise') return { text: props.state.shield ? 'Le bouclier est levé' : canRaise.value ? `Lever le bouclier · ${props.state.shieldCost} orbes` : `Il te faut ${props.state.shieldCost} orbes`, ready: canRaise.value }
  if (action === 'redeem' && props.state.reprieve) return { text: busy.value ? 'La spirale tourne…' : canRedeem.value ? `Racheter · ${props.state.reprieve.cost} orbes` : `Il te faut ${props.state.reprieve.cost} orbes`, ready: canRedeem.value }
  return null
}
let picking = false
async function onMove(event: PointerEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  hint.x = event.clientX - box.left
  hint.y = event.clientY - box.top
  if (picking) return
  picking = true
  const pointed = await stage.value?.pick(event.clientX, event.clientY) ?? null
  picking = false
  const shown = hintFor(pointed)
  hint.text = shown?.text ?? ''
  hint.ready = Boolean(shown?.ready)
  if (stage.value?.canvas) stage.value.canvas.style.cursor = shown ? 'pointer' : ''
}
function onLeave() { hint.text = '' }
async function onClick(event: MouseEvent) {
  const action = await stage.value?.pick(event.clientX, event.clientY)
  // The inscription goes while the scene answers; the next movement of the hand brings it back.
  if (action && hintFor(action)) { hint.text = ''; actions[action]?.() }
}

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
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => { tick = setInterval(() => { now.value = Date.now() }, 1000) })
onBeforeUnmount(() => { clearInterval(tick); clearTimeout(expiry) })

defineExpose({
  /** The scene is built and drawing. */
  ready: computed(() => Boolean(stage.value?.ready)),
  travel: (to: number, seconds: number) => stage.value?.travel(to, seconds) ?? Promise.resolve(),
  setReach: (value: number) => stage.value?.setReach(value),
})
</script>

<template>
  <div class="power" :class="{ 'power--quiet': hud === false }" :style="{ '--hue': info.hue }" @pointermove="onMove" @pointerleave="onLeave" @click="onClick">
    <ClientOnly>
      <LabStage v-if="scene" :key="current === 'vaal_priest' ? current + priestKey : current" ref="stage" class="power__stage" :create="scene" />
    </ClientOnly>
    <p v-if="hint.text" class="power__hint" :class="{ 'power__hint--ready': hint.ready }" :style="{ left: `${hint.x}px`, top: `${hint.y}px` }" aria-hidden="true">{{ hint.text }}</p>

    <!-- ===== Perandus Gambler: the house's ledger, and the window of the machine ===== -->
    <template v-if="current === 'perandus_gambler' && gambler">
      <Transition name="power-side">
        <aside v-if="ledger" class="power__side power__side--right" @click.stop>
          <RunicBox padding="sm">
            <h2 class="power__heading">La table de la maison</h2>
            <ul class="power__table">
              <li v-for="prize in gambler.prizes" :key="prize.id" :class="`is-${tone(prize)}`"><span>{{ prize.label }}</span><b>{{ prize.chance.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) }} %</b></li>
            </ul>
            <p class="power__fine">Les chances du moment. La maison peut changer sa table, jamais pour rendre plus que la mise en moyenne.</p>
            <template v-if="gambler.history.length">
              <h2 class="power__heading">Tes dernières parties</h2>
              <ul class="power__table">
                <li v-for="entry in gambler.history.slice(0, 5)" :key="entry.requestId" :class="`is-${tone(entry.result.prize)}`">
                  <span>{{ entry.result.prize.label }}</span><small>{{ gain(entry.result.prize) }}</small>
                </li>
              </ul>
            </template>
          </RunicBox>
        </aside>
      </Transition>
      <div class="power__dock" @click.stop>
        <div class="power__verdict" role="status" aria-live="polite">
          <template v-if="busy"><p class="power__caption">La roue tourne…</p></template>
          <div v-else-if="gamblerResult" :key="spins" class="power__reveal" :class="`is-${tone(gamblerResult)}`">
            <p class="power__reveal-eyebrow">La roue a parlé</p>
            <strong class="power__reveal-title">{{ gamblerResult.label }}</strong>
            <p class="power__reveal-gain">{{ gain(gamblerResult) }}</p>
            <p v-if="gamblerResult.line" class="power__reveal-line">« {{ gamblerResult.line }} »</p>
          </div>
          <p v-else class="power__caption">Approche, exilé. Une partie coûte {{ gambler.stake }} orbes : clique la roue ou tire le levier.</p>
        </div>
        <div class="power__actions">
          <RunicButton :disabled="!canSpin" @click="spin">Tirer le levier · {{ gambler.stake }} orbes</RunicButton>
          <RunicButton variant="secondary" size="sm" @click="ledger = !ledger">{{ ledger ? 'Fermer la table' : 'La table des gains' }}</RunicButton>
        </div>
        <p v-if="failure" class="power__failure" role="alert">{{ failure }}</p>
        <p v-else-if="gambler.orbs < gambler.stake" class="power__fine">Il te faut {{ gambler.stake }} orbes : tape <code>!vaals</code> dans le chat.</p>
      </div>
    </template>

    <!-- ===== Kalguuran Explorer: the runes on the left, the open book of recipes on the right ===== -->
    <template v-else-if="current === 'kalguuran_explorer' && explorer">
      <aside class="power__side power__side--left" @click.stop>
        <RunicBox padding="sm">
          <h2 class="power__heading">Tes runes</h2>
          <ul class="power__runes">
            <li v-for="rune in explorer.runes" :key="rune.id" :class="{ 'is-empty': !rune.quantity }" :title="rune.help">
              <RuneGlyph :index="runeIndex(rune.id)" :size="30" :dim="!rune.quantity" />
              <span>{{ rune.name }}</span><b>× {{ rune.quantity }}</b>
            </li>
          </ul>
          <template v-if="explorer.wards.length">
            <h2 class="power__heading">Cartes gardées</h2>
            <p class="power__fine">{{ explorer.wards.map(ward => cardName(ward.uid) + (ward.foil ? ' · foil' : '')).join(' · ') }}</p>
          </template>
        </RunicBox>
        <VaalOrbReservoir :count="explorer.orbs" :target="bookTarget" :disabled="busy || explorer.orbs < explorer.packCost"
          :subtitle="`Une orbe sur le livre : ${plural(explorer.packSize, 'rune')} · ${explorer.packCost} orbes`" @approach="approach" @use="pack" />
      </aside>
      <Transition name="power-side">
        <aside class="power__side power__side--right" @click.stop>
          <RunicBox padding="sm">
            <h2 class="power__heading">Livre de recettes</h2>
            <article v-for="recipe in explorer.recipes" :key="recipe.id" class="power__recipe" :class="{ 'is-ready': recipe.craftable }">
              <h3>{{ recipe.name }}</h3>
              <p>{{ recipe.help }}</p>
              <ul class="power__cost">
                <li v-for="cost in recipe.runes" :key="cost.rune" :class="{ 'is-missing': (held[cost.rune] ?? 0) < cost.quantity }">
                  <RuneGlyph :index="runeIndex(cost.rune)" :size="20" :dim="(held[cost.rune] ?? 0) < cost.quantity" />{{ cost.quantity }} × {{ runeName[cost.rune] ?? cost.rune }}
                </li>
              </ul>
              <RunicSelect v-if="recipe.needsCard && recipe.craftable" :model-value="chosen[recipe.id] ?? ''" :options="cardOptions" size="sm" searchable
                placeholder="Choisir la carte…" :aria-label="`Carte pour ${recipe.name}`" @update:model-value="value => chosen[recipe.id] = String(value)" />
              <RunicButton size="sm" variant="secondary" :disabled="busy || !recipe.craftable || (recipe.needsCard && !chosen[recipe.id])" @click="craft(recipe)">Graver</RunicButton>
            </article>
          </RunicBox>
        </aside>
      </Transition>
      <div class="power__dock" @click.stop>
        <div class="power__verdict" role="status" aria-live="polite">
          <template v-if="busy"><p class="power__caption">{{ engraving ? 'Le livre grave la recette…' : 'Les runes s’éveillent…' }}</p></template>
          <div v-else-if="explorerReveal" :key="spins" class="power__reveal power__reveal--list is-win">
            <p class="power__reveal-eyebrow">{{ explorerReveal.eyebrow }}</p>
            <strong class="power__reveal-title">{{ explorerReveal.title }}</strong>
            <p v-if="explorerReveal.gain" class="power__reveal-gain">{{ explorerReveal.gain }}</p>
          </div>
          <p v-else-if="explorer.orbs < explorer.packCost" class="power__caption">Il te faut {{ explorer.packCost }} orbes pour un paquet de runes : tape <code>!vaals</code> dans le chat.</p>
          <p v-else class="power__caption">Glisse une Vaal Orb sur le livre : il s’ouvre sur {{ plural(explorer.packSize, 'rune') }}. Grave-les ensuite pour garder une carte, la dupliquer, ou provoquer le destin.</p>
        </div>
        <p v-if="failure" class="power__failure" role="alert">{{ failure }}</p>
      </div>
    </template>

    <!-- ===== Karui Guardian: the guardians stand or sleep ===== -->
    <div v-else-if="current === 'karui_guardian'" class="power__dock" @click.stop>
      <div class="power__verdict" role="status" aria-live="polite">
        <strong class="power__prize" :class="state.shield ? 'is-win' : 'is-nothing'">{{ state.shield ? 'Le bouclier est levé' : 'Les ancêtres dorment' }}</strong>
        <p v-if="state.shield" class="power__caption">Depuis le {{ since }}. La prochaine destruction, ou la prochaine perte de brillance, deviendra « rien », à l’Autel comme dans le chat.</p>
        <p v-else class="power__caption">Pour {{ state.shieldCost }} orbes, les gardiens se lèvent devant tes cartes jusqu’à la première menace, sans limite de temps.</p>
      </div>
      <div v-if="!state.shield" class="power__actions">
        <RunicButton :disabled="!canRaise" @click="raise">Lever le bouclier · {{ state.shieldCost }} orbes</RunicButton>
      </div>
      <p v-if="failure" class="power__failure" role="alert">{{ failure }}</p>
    </div>

    <!-- ===== Vaal Priest: the hourglass and the card it holds ===== -->
    <div v-else-if="current === 'vaal_priest'" class="power__dock" @click.stop>
      <div class="power__verdict" role="status" aria-live="polite">
        <template v-if="state.reprieve">
          <strong class="power__prize is-loss">{{ cardName(state.reprieve.uid) }}{{ state.reprieve.foil ? ' · foil' : '' }}</strong>
          <p class="power__caption">attend ton jugement · <span class="power__clock">{{ clock }}</span></p>
        </template>
        <p v-else-if="priestResult" class="power__caption">{{ priestResult }}</p>
        <p v-else class="power__caption">Le sablier est vide : l’Autel n’a rien pris récemment. Une carte qu’il détruira y restera {{ state.reprieveMinutes ?? 10 }} minutes.</p>
        <p class="power__fine">+{{ state.priestBonus ?? 5 }} orbes chaque jour, à ta première réclamation (<code>!vaals</code>).</p>
      </div>
      <div v-if="state.reprieve" class="power__actions">
        <RunicButton :disabled="!canRedeem" @click="redeem">Racheter et revaaler · {{ state.reprieve.cost }} orbes</RunicButton>
      </div>
      <p v-if="failure" class="power__failure" role="alert">{{ failure }}</p>
    </div>

    <p v-else-if="failure" class="power__dock power__failure" role="alert">{{ failure }}</p>
  </div>
</template>

<style scoped>
.power { position: absolute; inset: 0; overflow: hidden; font-family: "Crimson Text", Georgia, serif; }
.power__stage { position: absolute; inset: 0; }
.power__dock, .power__side { transition: opacity .8s ease, transform .8s ease; }
.power--quiet .power__dock, .power--quiet .power__side, .power--quiet .power__hint { opacity: 0; pointer-events: none !important; }
.power--quiet .power__dock { transform: translateY(12px); }
/* The hand on the scene: a small inscription under the pointer. */
.power__hint {
  position: absolute; z-index: 3; margin: 0; padding: 6px 12px; transform: translate(14px, 14px); pointer-events: none; white-space: nowrap;
  color: #cdbca5; background: rgba(10, 7, 6, .88); border: 1px solid #4a3828; border-radius: 2px;
  font: 700 .7rem/1.2 "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase; box-shadow: 0 6px 18px rgba(0, 0, 0, .6);
}
.power__hint--ready { color: #f3e0c0; border-color: color-mix(in srgb, var(--hue) 60%, #8a6a44); box-shadow: 0 0 14px color-mix(in srgb, var(--hue) 35%, transparent), 0 6px 18px rgba(0, 0, 0, .6); }
/* The dock: at the foot of the scene, over a band of shadow, the state and the main action. */
.power__dock {
  position: absolute; z-index: 2; left: 0; right: 0; bottom: 0; display: grid; justify-items: center; gap: 12px; padding: 90px 24px 26px;
  text-align: center; background: linear-gradient(180deg, transparent, rgba(5, 3, 4, .72) 45%, rgba(5, 3, 4, .9));
  pointer-events: none;
}
.power__dock > * { pointer-events: auto; }
.power__verdict { display: grid; gap: 4px; justify-items: center; max-width: 720px; }
.power__prize {
  color: #f6e3c4; font: 700 clamp(1.3rem, 2.4vw, 1.9rem)/1.15 "Cinzel", serif; letter-spacing: .04em;
  text-shadow: 0 0 22px color-mix(in srgb, var(--hue) 70%, transparent), 0 2px 6px #000;
}
.power__prize.is-loss { color: #f2b4a2; text-shadow: 0 0 22px rgba(196, 71, 58, .7), 0 2px 6px #000; }
.power__prize.is-nothing { color: #d9cbb6; text-shadow: 0 2px 6px #000; }
.power__caption { margin: 0; color: #e8d6b8; font: italic 1.12rem/1.4 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000, 0 0 12px #000; }
/* The reveal of what was won: a seal between two gilded rules, as the verdicts of the Altar. */
.power__reveal { --ink: #e0b77e; --metal: linear-gradient(180deg, #fff6df 0%, #f3d39a 38%, #c48a4a 72%, #8a5a2a 100%);
  display: grid; grid-template-columns: minmax(40px, 1fr) auto minmax(40px, 1fr); align-items: center; column-gap: 14px; row-gap: 4px;
  width: min(640px, 100%); animation: power-reveal .9s cubic-bezier(.2, .8, .2, 1) both; }
.power__reveal.is-loss { --ink: #d0705a; --metal: linear-gradient(180deg, #ffe2d6 0%, #f2a088 40%, #b0442e 75%, #5a1a10 100%); }
.power__reveal.is-nothing { --ink: #9a8b78; --metal: linear-gradient(180deg, #f1e6d6 0%, #c9baa4 50%, #7d6f60 100%); }
.power__reveal::before, .power__reveal::after {
  content: ""; grid-row: 1; height: 3px; border-block: 1px solid var(--ink); border-image: linear-gradient(90deg, transparent, var(--ink)) 1; opacity: .7;
}
.power__reveal::after { grid-column: 3; transform: scaleX(-1); }
.power__reveal-eyebrow { grid-area: 1 / 2; margin: 0; color: var(--ink); font: 700 .72rem/1 "Cinzel", serif; letter-spacing: .24em; text-transform: uppercase; text-shadow: 0 1px 4px #000; }
.power__reveal-title {
  grid-column: 1 / -1; margin-top: 4px; font: 700 clamp(1.5rem, 3vw, 2.3rem)/1.1 "Cinzel", serif; letter-spacing: .05em;
  background: var(--metal); -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, .9)) drop-shadow(0 0 18px color-mix(in srgb, var(--ink) 45%, transparent));
}
.power__reveal--list .power__reveal-title { font-size: clamp(1.05rem, 1.8vw, 1.4rem); }
.power__reveal-gain { grid-column: 1 / -1; margin: 0; color: #efe0c6; font: 600 1.08rem/1.3 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000; }
.power__reveal-line { grid-column: 1 / -1; margin: 0; color: #b8a68e; font: italic 1rem/1.35 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000; }
@keyframes power-reveal {
  from { opacity: 0; transform: translateY(10px) scale(.96); filter: blur(6px); }
  60% { opacity: 1; filter: blur(0); }
  to { opacity: 1; transform: none; filter: none; }
}
@media (prefers-reduced-motion: reduce) { .power__reveal { animation-duration: .2s; } }
.power__clock { color: #ff9a80; font: 700 1.25rem/1 "Cinzel", serif; font-style: normal; font-variant-numeric: tabular-nums; }
.power__fine { margin: 0; color: #a8977f; font-size: .88rem; font-style: italic; text-shadow: 0 1px 3px #000; }
.power__fine code { color: #f1e2cc; font-style: normal; }
.power__failure { margin: 0; color: #f0b4a2; font: italic 1rem/1.3 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000; }
.power__actions { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 12px; }
/* The ledgers on the sides of the scene. */
.power__side { position: absolute; z-index: 2; top: 150px; bottom: 170px; width: min(330px, 30vw); display: flex; flex-direction: column; overflow: hidden; }
.power__side--left { left: 24px; gap: 14px; overflow: visible; }
.power__side--left > :deep(.runic-box) { flex: none; }
.power__side--right { right: 24px; }
.power__side :deep(.runic-box) { max-height: 100%; overflow: auto; scrollbar-width: thin; scrollbar-color: #5c4630 transparent; }
.power__side :deep(.runic-box__content) { display: grid; gap: 12px; }
.power__heading { margin: 0; color: #daa158; font: 700 .78rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; }
.power__table { display: grid; margin: 0; padding: 0; list-style: none; }
.power__table li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px solid #2a221b; color: #d9c9b2; font-size: .95rem; }
.power__table li:last-child { border-bottom: 0; }
.power__table b { color: #f1e2cc; font: 600 .88rem/1.4 "Cinzel", serif; white-space: nowrap; }
.power__table small { color: #a8977f; text-align: right; }
.power__table .is-win span:first-child { color: #f0d8a8; }
.power__table .is-loss span:first-child { color: #e9a08a; }
.power__table .is-nothing span:first-child { color: #a8977f; }
.power__runes { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.power__runes li { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; color: #e2d3bc; font-size: 1rem; }
.power__runes li.is-empty { opacity: .45; }
.power__runes b { color: #f1e2cc; font: 600 .86rem/1 "Cinzel", serif; }
.power__glyph {
  display: inline-grid; place-items: center; width: 28px; height: 28px; color: #bfe0ff; background: radial-gradient(circle, #1d2a3a, #0e131b);
  border: 1px solid #4f78a8; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
  font: 700 .9rem/1 "Cinzel", serif; text-shadow: 0 0 8px #5b8fd0;
}
.power__glyph--small { width: 20px; height: 20px; margin-right: 6px; font-size: .66rem; vertical-align: middle; }
.power__details summary { cursor: pointer; color: #b8a68e; font-style: italic; }
.power__details .power__table { margin-top: 6px; }
.power__recipe { display: grid; gap: 7px; padding: 12px 0; border-top: 1px solid #2a221b; }
.power__recipe:first-of-type { border-top: 0; padding-top: 2px; }
.power__recipe h3 { margin: 0; color: #f1e2cc; font: 700 .95rem/1.2 "Cinzel", serif; }
.power__recipe.is-ready h3 { color: #bfe0ff; text-shadow: 0 0 10px rgba(91, 143, 208, .6); }
.power__recipe p { margin: 0; color: #c9b9a2; font-size: .95rem; line-height: 1.35; }
.power__cost li { display: inline-flex; align-items: center; gap: 6px; }
.power__cost { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0; padding: 0; list-style: none; color: #d9c9b2; font-size: .9rem; }
.power__cost .is-missing { color: #8f8576; }
.power__recipe :deep(.runic-button) { justify-self: start; }
.power-side-enter-active, .power-side-leave-active { transition: opacity .35s ease, transform .35s ease; }
.power-side-enter-from, .power-side-leave-to { opacity: 0; transform: translateX(16px); }
@media (max-width: 900px) {
  .power__side { top: auto; bottom: 200px; max-height: 42vh; width: auto; left: 12px; right: 12px; }
  .power__side--left { display: none; }
}
</style>
