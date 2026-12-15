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
import { describeOutcome, outcomeCards, type OutcomeCard } from '~/utils/ascendancyEffects'
import GameCard from '~/components/card/GameCard.vue'
import { prizeIconUrl, prizeKind, type PrizeKind } from '~/utils/prizeIcons'
import { cardByUid, resolveSeasonCard } from '~/utils/staticCardCatalog'

const props = defineProps<{ current: AscendancyId, state: AscendancyState, /** The words over the scene, once the camera has arrived. */ hud?: boolean
  /** Without WebGL: no scene, the registers and the dock laid out in the page (pages/ascendances.vue). */ flat?: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const info = computed(() => ascendancyById[props.current])
const stage = ref<InstanceType<typeof LabStage>>()
const busy = ref(false)
const failure = ref('')
const reason = (cause: unknown, fallback: string) => (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? fallback
// One request id per intent, kept until it succeeds: a retried click is recorded once.
const pending = new Map<string, string>()
const requestId = (intent: string) => pending.get(intent) ?? (pending.set(intent, crypto.randomUUID()), pending.get(intent)!)
async function post<T>(intent: string, url: string, body: Record<string, unknown>) {
  // A request that hangs ends as a failure; the same id then replays it once, never twice.
  const result = await $fetch<T>(url, { method: 'POST', body: { ...body, requestId: requestId(intent) }, timeout: 20_000 })
  pending.delete(intent)
  return result
}
/**
 * What follows an action the server has recorded: a scene, a reload. It can fail without the
 * action having failed, so it never reaches the player as a failure (live audit of December 10, 2026).
 */
async function after(work: () => unknown) {
  try { await work() } catch (error) { console.warn('[Ascendancy] after an action:', error) }
}
const runeCount = (count: number) => t('ascendancy.power.runeCount', { count }, count)

// ---- The cards of the season, by name: the Explorer's recipes, and every result that names a card ----
type CatalogRow = { uid: number, tier: CardTier, normal: number, foil: number, reservedNormal?: number, reservedFoil?: number, descriptor: Card | null }
const owned = shallowRef<{ uid: number, foil: boolean, name: string }[]>([])
/** Every card of the season as the Coffre shows it (with the admin's edits), owned or not. */
const known = shallowRef(new Map<number, Card>())
async function loadCards() {
  try {
    const catalog = await $fetch<{ cards: CatalogRow[] }>('/api/sets/catalog')
    const cards = new Map<number, Card>()
    owned.value = catalog.cards.flatMap(row => {
      const card = resolveSeasonCard(row)
      if (!card) return []
      cards.set(row.uid, card)
      return [
        ...(row.normal - (row.reservedNormal ?? 0) > 0 ? [{ uid: row.uid, foil: false, name: card.name }] : []),
        ...(row.foil - (row.reservedFoil ?? 0) > 0 ? [{ uid: row.uid, foil: true, name: t('ascendancy.common.foilName', { name: card.name }) }] : []),
      ]
    }).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    known.value = cards
  } catch { owned.value = [] }
}
const cardOf = (uid: number) => known.value.get(uid) ?? cardByUid.get(uid)
const cardName = (uid: number) => cardOf(uid)?.name ?? t('ascendancy.common.aCard')

// ---- Perandus Gambler ----
const gambler = shallowRef<GamblerState>()
const gamblerResult = ref<EffectResult | null>(null)
const spins = ref(0)
async function loadGambler() { gambler.value = await $fetch<GamblerState>('/api/sets/gambler') }
const canSpin = computed(() => Boolean(gambler.value && gambler.value.orbs >= gambler.value.stake && !busy.value))
// The icon of each prize, the same as on the wheel: drawn once on a canvas, kept as a picture.
const prizeIcons = reactive<Partial<Record<PrizeKind, string>>>({})
const kindOf = (prize: { effect: string, amount: number }) => prizeKind(prize.effect, prize.amount,
  Math.max(0, ...(gambler.value?.prizes ?? []).filter(entry => entry.effect === 'orbs').map(entry => entry.amount)))
watch(gambler, state => {
  for (const prize of [...(state?.prizes ?? []), ...(state?.history ?? []).map(entry => entry.result.prize)]) {
    const kind = kindOf(prize)
    if (!prizeIcons[kind]) void prizeIconUrl(kind).then(url => { prizeIcons[kind] = url })
  }
}, { immediate: true })
/** A loss, nothing, or a win; a drawn pool is what it drew. */
const tone = (prize: { effect: string, then?: EffectResult }): 'loss' | 'nothing' | 'win' => prize.then ? tone(prize.then)
  : ['lose_orbs', 'destroy_duplicate', 'destroy_card', 'dull_card'].includes(prize.effect) ? 'loss' : prize.effect === 'nothing' ? 'nothing' : 'win'
/** What a result did, naming its cards (utils/ascendancyEffects.ts). */
const gain = (result: EffectResult) => describeOutcome(t, result, { card: cardName, rune: id => runeName.value[id] })
/** The cards a result gave or touched, best first, as the site's cards. */
function shownCards(results: EffectResult[]) {
  return results.flatMap(outcomeCards).flatMap((entry: OutcomeCard) => {
    const card = cardOf(entry.uid)
    return card ? [{ ...entry, card: { ...card, foil: entry.foil } }] : []
  }).sort((a, b) => a.card.tier.localeCompare(b.card.tier) || Number(b.foil) - Number(a.foil))
}
const gamblerCards = computed(() => gamblerResult.value ? shownCards([gamblerResult.value]) : [])
async function spin() {
  if (!canSpin.value) return
  busy.value = true
  failure.value = ''
  gamblerResult.value = null
  try {
    let result: { prize: EffectResult, orbs: number }
    try {
      result = await post<{ prize: EffectResult, orbs: number }>('spin', '/api/sets/gambler', {})
    } catch (cause) {
      failure.value = reason(cause, t('ascendancy.power.failed.spin'))
      return
    }
    await after(() => stage.value?.act('spin', result.prize.id))
    gamblerResult.value = result.prize
    spins.value++
    await after(loadGambler)
    emit('changed')
  } finally { busy.value = false }
}

// ---- Kalguuran Explorer ----
const explorer = shallowRef<ExplorerState>()
const explorerResult = ref<EffectResult[] | null>(null)
/** What the book says after a pack or a recipe, shown as a seal over the scene. */
const engraving = ref(false)
const explorerReveal = ref<{ eyebrow: string, title: string, gain?: string, tone: 'loss' | 'nothing' | 'win', cards: ReturnType<typeof shownCards> } | null>(null)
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
    let result: { items: EffectResult[] }
    try {
      result = await post<{ items: EffectResult[] }>('pack', '/api/sets/explorer', { action: 'pack' })
    } catch (cause) {
      void stage.value?.act('calm')
      failure.value = reason(cause, t('ascendancy.power.failed.pack'))
      return
    }
    await after(() => stage.value?.act('pack', gainedGlyphs(result.items)))
    explorerResult.value = result.items
    explorerReveal.value = { eyebrow: t('ascendancy.book.result'), title: result.items.map(gain).join(' · '), tone: 'win', cards: shownCards(result.items) }
    spins.value++
    await after(loadExplorer)
    emit('changed')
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
    let result: { effect: EffectResult }
    try {
      result = await post<{ effect: EffectResult }>(`craft:${recipe.id}:${card?.uid ?? ''}:${card?.foil ?? ''}`, '/api/sets/explorer', { action: 'craft', recipe: recipe.id, ...(card ?? {}) })
    } catch (cause) {
      await after(() => drawn)
      void stage.value?.act('calm')
      failure.value = reason(cause, t('ascendancy.power.failed.craft'))
      return
    }
    await after(() => drawn)
    // Let the book stir a moment once the runes are in, before it settles and the seal says what was written.
    await new Promise(resolve => setTimeout(resolve, Math.max(0, 1700 - (Date.now() - (roused || Date.now())))))
    await after(() => stage.value?.act('engraved'))
    explorerResult.value = [result.effect]
    explorerReveal.value = { eyebrow: t('ascendancy.power.engraved'), title: recipe.name, gain: gain(result.effect), tone: tone(result.effect), cards: shownCards([result.effect]) }
    spins.value++
    delete chosen[recipe.id]
    await after(() => Promise.all([loadExplorer(), loadCards()]))
    emit('changed')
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
    try {
      await post('shield', '/api/sets/ascendancies', { action: 'shield' })
    } catch (cause) {
      failure.value = reason(cause, t('ascendancy.power.failed.shield'))
      return
    }
    await after(() => stage.value?.act('raise'))
    emit('changed')
  } finally { busy.value = false }
}

// A shield that broke while the player was away (at the Altar or in the chat) shatters before their
// eyes once, when the camera has arrived. Remembered in the browser, by the moment it broke.
const BREAK_SEEN = 'collecteur:karui-break-seen'
watch(() => [props.hud, props.flat, props.current, props.state.shield, props.state.shieldBroken?.at, stage.value?.ready] as const,
  async ([hud, flat, current, shield, brokeAt, ready]) => {
    if (!hud || flat || !ready || current !== 'karui_guardian' || shield || !brokeAt) return
    if (localStorage.getItem(BREAK_SEEN) === brokeAt) return
    localStorage.setItem(BREAK_SEEN, brokeAt)
    busy.value = true
    try { await stage.value?.act('shatter') } finally { busy.value = false }
  }, { immediate: true })

// ---- Vaal Priest: no power to use here; its spiral acts at the Altar ----
const now = ref(Date.now())

// ---- The scene ----
const scene = computed<null | ((canvas: HTMLCanvasElement) => Promise<LabScene>)>(() => {
  if (props.current === 'perandus_gambler') {
    if (!gambler.value) return null
    const odds = gambler.value.prizes
    return async canvas => {
      const module = await import('~/utils/labyrinth3d/gambler')
      return module.createGambler(canvas, { prizes: module.prizesFromOdds(odds, t) }) as unknown as LabScene
    }
  }
  // The orbit shows the runes held: the scene waits for them.
  if (props.current === 'kalguuran_explorer') return !explorer.value ? null : async canvas => {
    return await (await import('~/utils/labyrinth3d/explorer')).createExplorer(canvas, { runes: heldRunes() }) as unknown as LabScene
  }
  if (props.current === 'karui_guardian') return async canvas => {
    const built = await (await import('~/utils/labyrinth3d/karui')).createKarui(canvas)
    // An active shield is already up when the page opens: the raising plays only when it is bought.
    if (props.state.shield) void built.act('raised')
    return built as unknown as LabScene
  }
  // The altar of the Vaal Priest: one orb worshipped in a red beam, nothing to do but look.
  return async canvas => await (await import('~/utils/labyrinth3d/veneration')).createVeneration(canvas) as unknown as LabScene
})

// ---- The hand on the scene: what it points at, what a click does ----
const hint = reactive({ text: '', x: 0, y: 0, ready: false })
const actions: Record<string, () => void> = {
  spin: () => void spin(), raise: () => void raise(),
}
function hintFor(action: string | null) {
  if (action === 'spin' && gambler.value) {
    const cost = gambler.value.stake
    return { text: canSpin.value ? t('ascendancy.power.hint.spin', { cost }) : busy.value ? t('ascendancy.power.spinning') : t('ascendancy.power.hint.need', { cost }), ready: canSpin.value }
  }
  if (action === 'raise') {
    const cost = props.state.shieldCost
    return { text: props.state.shield ? t('ascendancy.karui.raised') : canRaise.value ? t('ascendancy.power.hint.raise', { cost }) : t('ascendancy.power.hint.need', { cost }), ready: canRaise.value }
  }
  return null
}
// The Gambler's prize pointed at, on the wheel or in the table: both light it up.
const pointedPrize = ref<string | null>(null)
function pointPrize(id: string | null, from: 'wheel' | 'table' = 'table') {
  if (id === pointedPrize.value) return
  pointedPrize.value = id
  void stage.value?.act('point', id)
  if (id && from === 'wheel') nextTick(() => document.querySelector(`[data-prize="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
}
let picking = false
async function onMove(event: PointerEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  hint.x = event.clientX - box.left
  hint.y = event.clientY - box.top
  // Over the registers and the dock, the hand reads them, not the scene behind.
  if ((event.target as HTMLElement).closest('.power__side, .power__dock')) { hint.text = ''; return }
  if (picking) return
  picking = true
  const pointed = await stage.value?.pick(event.clientX, event.clientY) ?? null
  picking = false
  if (props.current === 'perandus_gambler') {
    if (pointed?.startsWith('prize:')) pointPrize(pointed.slice(6), 'wheel')
    else { pointPrize(null); void stage.value?.act('point', pointed === 'spin' ? 'spin' : null) }
  }
  const shown = hintFor(pointed)
  hint.text = shown?.text ?? ''
  hint.ready = Boolean(shown?.ready)
  if (stage.value?.canvas) stage.value.canvas.style.cursor = shown ? 'pointer' : ''
}
function onLeave() { hint.text = ''; if (props.current === 'perandus_gambler') { pointPrize(null); void stage.value?.act('point', null) } }
async function onClick(event: MouseEvent) {
  const action = await stage.value?.pick(event.clientX, event.clientY)
  // The inscription goes while the scene answers; the next movement of the hand brings it back.
  if (action && hintFor(action)) { hint.text = ''; actions[action]?.() }
}

async function load() {
  failure.value = ''
  try {
    // The cards' names: a prize or a recipe names the card it gave or touched
    if (props.current === 'perandus_gambler') await Promise.all([loadGambler(), loadCards()])
    if (props.current === 'kalguuran_explorer') await Promise.all([loadExplorer(), loadCards()])
  } catch (cause) {
    failure.value = reason(cause, t('ascendancy.power.failed.load'))
  }
}
watch(() => props.current, load, { immediate: true })
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => { tick = setInterval(() => { now.value = Date.now() }, 1000) })
onBeforeUnmount(() => clearInterval(tick))

defineExpose({
  /** The scene is built and drawing. */
  ready: computed(() => Boolean(stage.value?.ready)),
  travel: (to: number, seconds: number, curve?: (t: number) => number) => stage.value?.travel(to, seconds, curve) ?? Promise.resolve(),
  setReach: (value: number) => stage.value?.setReach(value),
})
</script>

<template>
  <div class="power" :class="{ 'power--quiet': hud === false, 'power--flat': flat }" :style="{ '--hue': info.hue }" @pointermove="!flat && onMove($event)" @pointerleave="!flat && onLeave()" @click="!flat && onClick($event)">
    <ClientOnly>
      <LabStage v-if="scene && !flat" :key="current" ref="stage" class="power__stage" :create="scene" />
    </ClientOnly>
    <p v-if="hint.text" class="power__hint" :class="{ 'power__hint--ready': hint.ready }" :style="{ left: `${hint.x}px`, top: `${hint.y}px` }" aria-hidden="true">{{ hint.text }}</p>

    <!-- ===== Perandus Gambler: the house's ledger, and the window of the machine ===== -->
    <template v-if="current === 'perandus_gambler' && gambler">
      <aside class="power__side power__side--right" @click.stop>
          <RunicBox padding="sm">
            <h2 class="power__heading">{{ t('ascendancy.power.table') }}</h2>
            <ul class="power__table power__table--odds">
              <li v-for="prize in gambler.prizes" :key="prize.id" :data-prize="prize.id" :class="[`is-${tone(prize)}`, { 'is-pointed': pointedPrize === prize.id }]"
                @mouseenter="pointPrize(prize.id)" @mouseleave="pointPrize(null)"><span class="power__entry"><img v-if="prizeIcons[kindOf(prize)]" :src="prizeIcons[kindOf(prize)]" alt="" width="24" height="24"><span>{{ prize.label }}</span></span><b>{{ prize.chance.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) }} %</b></li>
            </ul>
            <p class="power__fine">{{ t('ascendancy.power.tableFine') }}</p>
            <template v-if="gambler.history.length">
              <h2 class="power__heading">{{ t('ascendancy.gambler.history') }}</h2>
              <ul class="power__table power__table--odds">
                <li v-for="entry in gambler.history.slice(0, 5)" :key="entry.requestId" :class="`is-${tone(entry.result.prize)}`">
                  <span class="power__entry"><img v-if="prizeIcons[kindOf(entry.result.prize)]" :src="prizeIcons[kindOf(entry.result.prize)]" alt="" width="24" height="24"><span>{{ entry.result.prize.label }}</span></span><small>{{ gain(entry.result.prize) }}</small>
                </li>
              </ul>
            </template>
          </RunicBox>
        </aside>
      <div class="power__dock" @click.stop>
        <div class="power__verdict" role="status" aria-live="polite">
          <template v-if="busy"><p class="power__caption">{{ t('ascendancy.power.spinning') }}</p></template>
          <div v-else-if="gamblerResult" :key="spins" class="power__reveal" :class="`is-${tone(gamblerResult)}`">
            <p class="power__reveal-eyebrow">{{ t('ascendancy.power.spoken') }}</p>
            <strong class="power__reveal-title">{{ gamblerResult.label }}</strong>
            <p class="power__reveal-gain">{{ gain(gamblerResult) }}</p>
            <ul v-if="gamblerCards.length" class="power__cards" :class="{ 'power__cards--many': gamblerCards.length > 3 }" :aria-label="t('ascendancy.outcome.cards')">
              <li v-for="(shown, index) in gamblerCards" :key="index" :class="{ 'is-lost': shown.lost }"><div class="power__card"><GameCard :card="shown.card" owned :preview-only="shown.lost" :view-only="shown.lost" :show-flavour="false" /></div></li>
            </ul>
            <p v-if="gamblerResult.line" class="power__reveal-line">{{ t('ascendancy.common.quote', { text: gamblerResult.line }) }}</p>
          </div>
          <p v-else class="power__caption">{{ t('ascendancy.power.gamblerIdle', { cost: gambler.stake }) }}</p>
        </div>
        <div class="power__actions">
          <RunicButton :disabled="!canSpin" @click="spin">{{ t('ascendancy.power.lever', { cost: gambler.stake }) }}</RunicButton>
        </div>
        <p v-if="failure" class="power__failure" role="alert">{{ failure }}</p>
        <i18n-t scope="global" v-else-if="gambler.orbs < gambler.stake" keypath="ascendancy.common.needOrbs" tag="p" class="power__fine">
          <template #cost>{{ gambler.stake }}</template>
          <template #command><code>{{ t('ascendancy.common.claimCommand') }}</code></template>
        </i18n-t>
      </div>
    </template>

    <!-- ===== Kalguuran Explorer: the runes on the left, the open book of recipes on the right ===== -->
    <template v-else-if="current === 'kalguuran_explorer' && explorer">
      <aside class="power__side power__side--left" @click.stop>
        <RunicBox padding="sm">
          <h2 class="power__heading">{{ t('ascendancy.book.runes') }}</h2>
          <ul class="power__runes">
            <li v-for="rune in explorer.runes" :key="rune.id" :class="{ 'is-empty': !rune.quantity }" :title="rune.help">
              <RuneGlyph :index="runeIndex(rune.id)" :size="30" :dim="!rune.quantity" />
              <span>{{ rune.name }}</span><b>× {{ rune.quantity }}</b>
            </li>
          </ul>
          <template v-if="explorer.wards.length">
            <h2 class="power__heading">{{ t('ascendancy.book.wards') }}</h2>
            <p class="power__fine">{{ explorer.wards.map(ward => ward.foil ? t('ascendancy.common.foilName', { name: cardName(ward.uid) }) : cardName(ward.uid)).join(' · ') }}</p>
          </template>
        </RunicBox>
        <!-- Without WebGL there is no book to drop an orb on: the pack is bought with a button. -->
        <RunicBox v-if="flat" padding="sm" class="power__buy">
          <p class="power__fine">{{ t('ascendancy.book.packPrice', { cost: explorer.packCost, size: explorer.packSize }) }}</p>
          <RunicButton size="sm" :disabled="busy || explorer.orbs < explorer.packCost" @click="pack">{{ t('ascendancy.book.buyPack') }}</RunicButton>
        </RunicBox>
        <VaalOrbReservoir v-else :count="explorer.orbs" :target="bookTarget" :disabled="busy || explorer.orbs < explorer.packCost"
          :subtitle="t('ascendancy.power.reservoir', { runes: runeCount(explorer.packSize), cost: explorer.packCost })" @approach="approach" @use="pack" />
      </aside>
      <Transition name="power-side">
        <aside class="power__side power__side--right" @click.stop>
          <RunicBox padding="sm">
            <h2 class="power__heading">{{ t('ascendancy.book.recipes') }}</h2>
            <article v-for="recipe in explorer.recipes" :key="recipe.id" class="power__recipe" :class="{ 'is-ready': recipe.craftable }">
              <h3>{{ recipe.name }}</h3>
              <p>{{ recipe.help }}</p>
              <ul class="power__cost">
                <li v-for="cost in recipe.runes" :key="cost.rune" :class="{ 'is-missing': (held[cost.rune] ?? 0) < cost.quantity }">
                  <RuneGlyph :index="runeIndex(cost.rune)" :size="20" :dim="(held[cost.rune] ?? 0) < cost.quantity" />{{ cost.quantity }} × {{ runeName[cost.rune] ?? cost.rune }}
                </li>
              </ul>
              <RunicSelect v-if="recipe.needsCard && recipe.craftable" :model-value="chosen[recipe.id] ?? ''" :options="cardOptions" size="sm" searchable
                :placeholder="t('ascendancy.book.chooseCard')" :aria-label="t('ascendancy.book.cardFor', { name: recipe.name })" @update:model-value="value => chosen[recipe.id] = String(value)" />
              <RunicButton size="sm" variant="secondary" :disabled="busy || !recipe.craftable || (recipe.needsCard && !chosen[recipe.id])" @click="craft(recipe)">{{ t('ascendancy.book.engrave') }}</RunicButton>
            </article>
          </RunicBox>
        </aside>
      </Transition>
      <div class="power__dock" @click.stop>
        <div class="power__verdict" role="status" aria-live="polite">
          <template v-if="busy"><p class="power__caption">{{ engraving ? t('ascendancy.power.engraving') : t('ascendancy.power.waking') }}</p></template>
          <div v-else-if="explorerReveal" :key="spins" class="power__reveal power__reveal--list" :class="`is-${explorerReveal.tone}`">
            <p class="power__reveal-eyebrow">{{ explorerReveal.eyebrow }}</p>
            <strong class="power__reveal-title">{{ explorerReveal.title }}</strong>
            <p v-if="explorerReveal.gain" class="power__reveal-gain">{{ explorerReveal.gain }}</p>
            <ul v-if="explorerReveal.cards.length" class="power__cards" :class="{ 'power__cards--many': explorerReveal.cards.length > 3 }" :aria-label="t('ascendancy.outcome.cards')">
              <li v-for="(shown, index) in explorerReveal.cards" :key="index" :class="{ 'is-lost': shown.lost }"><div class="power__card"><GameCard :card="shown.card" owned :preview-only="shown.lost" :view-only="shown.lost" :show-flavour="false" /></div></li>
            </ul>
          </div>
          <i18n-t scope="global" v-else-if="explorer.orbs < explorer.packCost" keypath="ascendancy.power.needPack" tag="p" class="power__caption">
            <template #cost>{{ explorer.packCost }}</template>
            <template #command><code>{{ t('ascendancy.common.claimCommand') }}</code></template>
          </i18n-t>
          <p v-else class="power__caption">{{ t('ascendancy.power.explorerIdle', { runes: runeCount(explorer.packSize) }) }}</p>
        </div>
        <p v-if="failure" class="power__failure" role="alert">{{ failure }}</p>
      </div>
    </template>

    <!-- ===== Karui Guardian: the guardians stand or sleep ===== -->
    <div v-else-if="current === 'karui_guardian'" class="power__dock" @click.stop>
      <div class="power__verdict" role="status" aria-live="polite">
        <strong class="power__prize" :class="state.shield ? 'is-win' : 'is-nothing'">{{ state.shield ? t('ascendancy.karui.raised') : t('ascendancy.power.karuiAsleep') }}</strong>
        <p v-if="state.shield" class="power__caption">{{ t('ascendancy.power.karuiRaised', { since }) }}</p>
        <p v-else class="power__caption">{{ t('ascendancy.power.karuiOffer', { cost: state.shieldCost }) }}</p>
      </div>
      <div v-if="!state.shield" class="power__actions">
        <RunicButton :disabled="!canRaise" @click="raise">{{ t('ascendancy.power.hint.raise', { cost: state.shieldCost }) }}</RunicButton>
      </div>
      <p v-if="failure" class="power__failure" role="alert">{{ failure }}</p>
    </div>

    <!-- ===== Vaal Priest: the altar, and what the spiral does at the Altar ===== -->
    <div v-else-if="current === 'vaal_priest'" class="power__dock" @click.stop>
      <div class="power__verdict">
        <strong class="power__prize is-loss">{{ t('ascendancy.power.spiral') }}</strong>
        <p class="power__caption">{{ t('ascendancy.power.spiralText', { minutes: state.reprieveMinutes ?? 10, cost: state.saveCost ?? 5 }) }}</p>
        <i18n-t scope="global" keypath="ascendancy.power.priestBonus" tag="p" class="power__fine">
          <template #bonus>{{ state.priestBonus ?? 5 }}</template>
          <template #command><code>{{ t('ascendancy.common.claimCommand') }}</code></template>
        </i18n-t>
      </div>
      <div v-if="state.reprieve || state.held" class="power__actions">
        <p class="power__fine">{{ state.held ? t('ascendancy.power.held', { name: cardName(state.held.uid) }) : t('ascendancy.power.inSpiral', { name: cardName(state.reprieve!.uid) }) }}</p>
        <RunicButton to="/altar" :external="false" size="sm">{{ t('ascendancy.power.toAltar') }}</RunicButton>
      </div>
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
/* The cards a result gave or touched: the player sees which T0 came out, which card turned foil. A
   card can be opened like in the Coffre; a destroyed one is shown greyed, out of reach. */
/* The site's card is laid out at one size (its words in pixels): it is drawn at that size, then scaled
   down as a whole, as the openings do. Five cards a row at most. */
.power__cards { --scale: .74; grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin: 6px 0 2px; padding: 0; list-style: none; }
.power__cards--many { --scale: .5; gap: 6px; max-width: calc(5 * 70px + 4 * 6px); margin-inline: auto; }
.power__cards li { width: calc(140px * var(--scale)); height: calc(196px * var(--scale)); }
.power__card { --card-width: 140px; --card-height: 196px; width: 140px; height: 196px; transform: scale(var(--scale)); transform-origin: 0 0; }
.power__cards li.is-lost { filter: grayscale(.85) brightness(.6); opacity: .8; }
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
.power__side :deep(.runic-box) { display: flex; flex-direction: column; max-height: 100%; min-height: 0; overflow: hidden; }
/* Only the inside scrolls, downward: the frame and its corner ornaments stay put, and the lines
   fade under the lower edge rather than being cut. */
.power__side :deep(.runic-box__content) {
  display: grid; align-content: start; gap: 12px; min-height: 0; min-width: 0; overflow: hidden auto; overscroll-behavior: contain;
  margin-right: -6px; padding-right: 6px; padding-bottom: 18px; scrollbar-gutter: stable;
  mask-image: linear-gradient(to bottom, #000 calc(100% - 22px), transparent);
}
.power__side :deep(.runic-box__content) > * { min-width: 0; }
.power__heading { margin: 0; color: #daa158; font: 700 .78rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; }
.power__table { display: grid; margin: 0; padding: 0; list-style: none; }
.power__table li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px solid #2a221b; color: #d9c9b2; font-size: .95rem; }
.power__table li:last-child { border-bottom: 0; }
.power__entry { display: flex; align-items: center; gap: 10px; min-width: 0; }
.power__table--odds li { padding: 3px 6px; margin: 0 -6px; font-size: .9rem; border-radius: 3px; transition: background-color .25s ease, box-shadow .25s ease; }
/* The line of the prize pointed at on the wheel (or under the hand): lit in the hue, a bar of gold. */
.power__table--odds li.is-pointed { background: linear-gradient(90deg, color-mix(in srgb, var(--hue) 26%, transparent), color-mix(in srgb, var(--hue) 8%, transparent)); box-shadow: inset 3px 0 0 #e8c07a; }
.power__table--odds li.is-pointed .power__entry span, .power__table--odds li.is-pointed b { color: #fff1d6; }
.power__entry img { flex: none; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .6)); }
.power__table li { align-items: center; }
.power__table b { color: #f1e2cc; font: 600 .88rem/1.4 "Cinzel", serif; white-space: nowrap; }
.power__table small { flex: 0 1 46%; min-width: 0; color: #a8977f; text-align: right; overflow-wrap: anywhere; }
.power__table li > span, .power__entry span { min-width: 0; overflow-wrap: anywhere; }
.power__table .is-win .power__entry span { color: #f0d8a8; }
.power__table .is-loss .power__entry span { color: #e9a08a; }
.power__table .is-nothing .power__entry span { color: #a8977f; }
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
.power__buy :deep(.runic-box__content), .power__buy { display: grid; gap: 8px; justify-items: start; }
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
/* Without WebGL: the same registers and dock, in the flow of the page. */
.power--flat { position: relative; inset: auto; display: flex; flex-wrap: wrap; gap: 16px; overflow: visible; }
.power--flat .power__side, .power--flat .power__dock { position: static; inset: auto; width: auto; max-height: none; padding: 0; background: none; transform: none; }
.power--flat .power__side { flex: 1 1 300px; }
.power--flat .power__dock { flex: 1 1 100%; order: 2; }
.power--flat .power__side :deep(.runic-box) { max-height: 460px; }
@media (max-width: 900px) {
  .power__side { top: auto; bottom: 200px; max-height: 42vh; width: auto; left: 12px; right: 12px; }
  .power__side--left { display: none; }
}
</style>
