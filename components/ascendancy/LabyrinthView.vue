<script setup lang="ts">
// The Labyrinth of the ascendancies, full screen between the header and the foot of the window, as
// the door of the Temple. Two places:
// - the hall: four carved doors, an inscription under each; the door under the hand tells its
//   story in the dock at the foot of the scene. A click on a door is the whole interface: on the
//   door worn, the camera goes back in; on another door known, the crown is offered (a change
//   asks to confirm); on a sealed door, it shudders and its riddle is read.
// - behind the door worn: the scene of its power (AscendancyPower), full screen too.
// Going in, as through the door of the Temple: the leaves swing, the camera walks through the door
// and down its passage, lit by the fire of the ascendancy, until the dark closes over it; the
// scene beyond rises out of that dark while its camera keeps walking forward to its place. Coming
// out is the same, backward. A player who wears an
// ascendancy lands directly behind its door.
import type { AscendancyId, AscendancyState } from '~/types/ascendancy'
import LabStage, { type LabScene } from '~/components/labyrinth3d/LabStage.vue'
import AscendancyPower from '~/components/ascendancy/AscendancyPower.vue'
import CrownDialog from '~/components/ascendancy/CrownDialog.vue'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import type { Labyrinth } from '~/utils/labyrinth3d/labyrinth'
import { ease } from '~/utils/labyrinth3d/stage'
import { ascendancies, ascendancyById } from '~/utils/ascendancies'

const props = defineProps<{
  state: AscendancyState
  /** Chooses (or changes to) an ascendancy; resolves true once the server agreed. */
  choose: (id: AscendancyId) => Promise<boolean>
  busy?: boolean
  error?: string
}>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()

// ---- The doors and what is known of them ----
const doors = computed(() => ascendancies.map(info => {
  const entry = props.state.ascendancies.find(item => item.id === info.id)
  const state: 'sealed' | 'open' | 'active' = !props.state.visible ? 'sealed' : props.state.current === info.id ? 'active' : entry?.unlockedAt ? 'open' : 'sealed'
  const feat = entry?.feat ?? { value: 0, target: 1 }
  const progress = Math.min(1, feat.target ? feat.value / feat.target : 0)
  return { info, state, feat, progress, trials: state !== 'sealed' ? 3 : Math.min(3, Math.floor(progress * 3 + 1e-9)) }
}))
const labyrinthDoors = computed(() => doors.value.map(door => ({ id: door.info.id, hue: door.info.hue, state: door.state, trials: door.trials })))
const price = computed(() => props.state.current ? props.state.changeCost : 0)
const blocked = computed(() => props.state.current && props.state.reprieve
  ? t('ascendancy.hall.blocked') : '')
const percent = (value: number) => `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`
const trialKeys = ['none', 'first', 'second', 'all']
const trialName = (count: number) => t(`ascendancy.trials.${trialKeys[count]}`)
const unit = (info: { unitKey: string }, count: number) => t(info.unitKey, { count }, count)
const current = computed(() => props.state.current ? ascendancyById[props.state.current] : null)

// ---- The two places, layered: the one on top fades to show the other ----
const startsInside = props.state.visible && Boolean(props.state.current)
const mode = ref<'hall' | 'power'>(startsInside ? 'power' : 'hall')
const travelling = ref(true)
const hallLayer = reactive({ mounted: !startsInside, shown: !startsInside, opacity: 0, top: true })
const powerLayer = reactive({ mounted: startsInside, shown: startsInside, opacity: 0 })
const hall = ref<InstanceType<typeof LabStage>>()
const power = ref<InstanceType<typeof AscendancyPower>>()
let labyrinth: Labyrinth | undefined
const hallFailed = ref(false)
const buildHall = async (canvas: HTMLCanvasElement) => {
  try {
    labyrinth = await (await import('~/utils/labyrinth3d/labyrinth')).createLabyrinth(canvas, { doors: labyrinthDoors.value.map(door => ({ ...door })) })
  } catch (error) {
    hallFailed.value = true
    throw error
  }
  return labyrinth as unknown as LabScene
}
watch(labyrinthDoors, list => { if (!travelling.value) labyrinth?.act('pose', list.map(door => ({ ...door }))) }, { deep: true })
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
async function until(test: () => boolean, ms = 30000) {
  for (const start = Date.now(); !test() && Date.now() - start < ms;) await sleep(60)
}
const hallReady = () => Boolean(hall.value?.ready) || hallFailed.value
const powerReady = () => Boolean(power.value?.ready)
const FADE = 1100

/** The hall is built in the background once the player stands behind a door, to be ready to leave. */
function prepareHall() {
  if (hallLayer.mounted) return
  setTimeout(() => { hallLayer.mounted = true }, 2500)
}

/** Through a door of the hall into its power. */
async function crossInto(index: number) {
  const door = doors.value[index]
  if (!door) return
  travelling.value = true
  focus.value = null
  hovered.value = -1
  // The door worn until now closes; the scene beyond starts building at once, unseen.
  labyrinth?.act('pose', labyrinthDoors.value.map(entry => ({ ...entry })))
  powerLayer.mounted = true
  powerLayer.shown = true
  powerLayer.opacity = 0
  hallLayer.shown = true
  hallLayer.opacity = 1
  hallLayer.top = true
  // The camera walks through the door and down its passage until the dark closes over it.
  const walk = labyrinth?.act('enter', index)
  await nextTick()
  await until(powerReady)
  power.value?.setReach(1.5)
  await walk
  // In the dark, the hall gives way; the scene beyond rises out of it, its camera still walking.
  hallLayer.shown = false
  powerLayer.opacity = 1
  await power.value?.travel(1, 2.6, ease.out)
  labyrinth?.act('rest')
  mode.value = 'power'
  travelling.value = false
}

/** Back out through the door, into the hall: the same crossing, backward. */
async function leave() {
  if (travelling.value || !props.state.current) return
  travelling.value = true
  const index = doors.value.findIndex(door => door.state === 'active')
  hallLayer.mounted = true
  hallLayer.shown = true
  hallLayer.opacity = 0
  hallLayer.top = true
  await nextTick()
  await until(hallReady)
  labyrinth?.act('pose', labyrinthDoors.value.map(door => ({ ...door })))
  labyrinth?.act('threshold', index)
  // The camera steps back from the scene, which sinks into the dark…
  const back = power.value?.travel(1.5, 2.2, ease.in)
  powerLayer.opacity = 0
  await Promise.all([back, sleep(FADE)])
  powerLayer.shown = false
  powerLayer.mounted = false
  mode.value = 'hall'
  // …and keeps backing out of the passage, over the threshold, into the hall.
  hallLayer.opacity = 1
  await labyrinth?.act('emerge', index)
  travelling.value = false
}

const top = ref(0)
onMounted(async () => {
  top.value = document.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0
  document.documentElement.style.overflow = 'hidden'
  window.scrollTo(0, 0)
  if (startsInside) {
    await nextTick()
    await until(powerReady)
    power.value?.setReach(1.35)
    powerLayer.opacity = 1
    void power.value?.travel(1, 3)
    await sleep(FADE)
    travelling.value = false
    prepareHall()
    return
  }
  await until(hallReady)
  // The arrival: the hall comes out of the dark while the camera draws near the four doors.
  hall.value?.setReach(1.3)
  hallLayer.opacity = 1
  await Promise.all([sleep(FADE), hall.value?.travel(1, 2.6, ease.out)])
  travelling.value = false
})
watch(mode, place => { if (place === 'power') prepareHall() })
onBeforeUnmount(() => { document.documentElement.style.overflow = ''; cancelAnimationFrame(frame) })
// Kept alive (pages/ascendances.vue): the scenes stay built while another page shows, and the
// return is immediate. KeepAlive puts the page aside, but not what it teleported to the body: the
// maze itself must hide, or it stays over the next page (live bug of December 10, 2026: the Coffre's
// address with the Labyrinth on screen). Hidden, its canvases are out of the layout and draw nothing.
let away = false
const aside = ref(false)
onDeactivated(() => { away = true; aside.value = true; document.documentElement.style.overflow = ''; cancelAnimationFrame(frame); clearInterval(teaseTimer) })
onActivated(() => {
  aside.value = false
  if (!away) return
  away = false
  document.documentElement.style.overflow = 'hidden'
  window.scrollTo(0, 0)
  frame = requestAnimationFrame(place)
})

// ---- The hall under the hand: a door shudders when hovered, tells its story when read ----
const focus = ref<number | null>(null)
const hovered = ref(-1)
let teaseTimer: ReturnType<typeof setInterval> | undefined
function doorAt(event: MouseEvent) {
  const box = hall.value?.canvas?.getBoundingClientRect()
  if (!box || !labyrinth || travelling.value) return -1
  const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height
  return doors.value.findIndex((_, index) => {
    const rect = labyrinth!.rect(index)
    return rect ? x > rect.left && x < rect.right && y > rect.top && y < rect.bottom : false
  })
}
function onMove(event: PointerEvent) {
  const index = doorAt(event)
  if (index !== hovered.value) {
    clearInterval(teaseTimer)
    if (index >= 0 && doors.value[index]?.state !== 'active') { labyrinth?.act('tease', index); teaseTimer = setInterval(() => labyrinth?.act('tease', index), 1900) }
    hovered.value = index
    // The camera leans toward the door under the hand only, and comes back to the middle after.
    labyrinth?.act('focus', index)
  }
  if (hall.value?.canvas) hall.value.canvas.style.cursor = index >= 0 ? 'pointer' : ''
}
function onLeave() { clearInterval(teaseTimer); hovered.value = -1; labyrinth?.act('focus', -1) }
function onClick(event: MouseEvent) {
  const index = doorAt(event)
  if (index < 0) { focus.value = null; return }
  void open(index)
}
onBeforeUnmount(() => clearInterval(teaseTimer))
// The door read in the dock: the one under the hand, else the one last clicked.
const reading = computed(() => {
  const index = hovered.value >= 0 ? hovered.value : focus.value
  return index === null ? null : { index, ...doors.value[index]! }
})
/** What a click on this door would do, said in the dock. */
const invitation = (door: { state: string }) => {
  if (door.state === 'active') return t('ascendancy.maze.invite.return')
  if (door.state !== 'open') return ''
  if (blocked.value) return blocked.value
  if (props.state.orbs < price.value) return t('ascendancy.maze.invite.missing', { cost: price.value, missing: price.value - props.state.orbs })
  return props.state.current ? t('ascendancy.maze.invite.change', { cost: props.state.changeCost }) : t('ascendancy.maze.invite.take')
}

// The inscriptions under the doors follow the doors on screen (the camera leans with the hand).
const plaques = ref<{ left: number, top: number, width: number }[]>([])
let frame = 0
function place() {
  frame = requestAnimationFrame(place)
  if (mode.value !== 'hall' || travelling.value || !labyrinth || !hall.value?.canvas) return
  const box = hall.value.canvas.getBoundingClientRect()
  const next = doors.value.map((_, index) => {
    const rect = labyrinth!.rect(index)
    return rect ? { left: (rect.left + rect.right) / 2 * box.width, top: rect.bottom * box.height, width: (rect.right - rect.left) * box.width } : { left: 0, top: 0, width: 0 }
  })
  // Only when a door moved on screen: a new list every frame re-rendered the whole view 60 times a
  // second, the camera still.
  const moved = next.length !== plaques.value.length || next.some((plaque, index) => {
    const before = plaques.value[index]!
    return Math.abs(plaque.left - before.left) > .25 || Math.abs(plaque.top - before.top) > .25 || Math.abs(plaque.width - before.width) > .25
  })
  if (moved) plaques.value = next
}
onMounted(() => { frame = requestAnimationFrame(place) })

// ---- A click on a door ----
/** The crown being offered, and the answer awaited. */
const asking = shallowRef<{ id: AscendancyId, resolve: (agreed: boolean) => void } | null>(null)
async function open(index: number) {
  const door = doors.value[index]
  if (!door || travelling.value || props.busy) return
  focus.value = index
  if (door.state === 'active') return crossInto(index)
  labyrinth?.act('push', index)
  if (door.state !== 'open' || blocked.value || props.state.orbs < price.value) return
  const agreed = await new Promise<boolean>(resolve => { asking.value = { id: door.info.id, resolve } })
  asking.value = null
  if (!agreed) { focus.value = null; labyrinth?.act('focus', -1); return }
  travelling.value = true
  if (!await props.choose(door.info.id)) { travelling.value = false; return }
  await crossInto(index)
}
</script>

<template>
  <Teleport to="body">
    <div v-show="!aside" class="maze" :style="{ top: `${top}px` }">
      <CrownDialog v-if="asking" :id="asking.id" :worn="state.current" :cost="state.changeCost" :orbs="state.orbs"
        :shield-lost="state.current === 'karui_guardian' && Boolean(state.shield)" @confirm="asking.resolve(true)" @cancel="asking.resolve(false)" />
      <!-- ===== Behind the door worn: its power ===== -->
      <div v-if="powerLayer.mounted && state.current" v-show="powerLayer.shown" class="maze__place maze__place--power" :style="{ opacity: powerLayer.opacity }">
        <AscendancyPower ref="power" :current="state.current" :state="state" :hud="mode === 'power' && !travelling" @changed="emit('changed')" />
        <div class="maze__crest" :class="{ 'maze__hud--hidden': travelling || mode !== 'power' }" :style="{ '--hue': current?.hue }">
          <div class="maze__crest-id">
            <AscendancyEmblem :id="state.current" :size="76" />
            <div>
              <p class="maze__eyebrow">{{ t('ascendancy.door.worn') }}</p>
              <h1>{{ current ? t(current.nameKey) : '' }}</h1>
              <p class="maze__epithet">{{ current ? t(current.epithetKey) : '' }}</p>
            </div>
          </div>
          <div class="maze__crest-actions">
            <span class="maze__orbs" :aria-label="t('ascendancy.common.orbs', { count: state.orbs })"><i class="maze__gem" aria-hidden="true" />{{ t('ascendancy.common.orbs', { count: state.orbs }) }}</span>
            <RunicButton variant="secondary" size="sm" :disabled="travelling" @click="leave">{{ t('ascendancy.crown.change') }}</RunicButton>
          </div>
        </div>
      </div>

      <!-- ===== The hall of the four doors ===== -->
      <div v-if="hallLayer.mounted" v-show="hallLayer.shown" class="maze__place maze__place--hall" :class="{ 'maze__place--top': hallLayer.top }" :style="{ opacity: hallLayer.opacity }">
        <ClientOnly>
          <LabStage ref="hall" class="maze__stage" :create="buildHall" @pointermove="onMove" @pointerleave="onLeave" @click="onClick" />
        </ClientOnly>
        <div class="maze__hud" :class="{ 'maze__hud--hidden': travelling }">
          <header class="maze__title">
            <p class="maze__eyebrow">{{ t('ascendancy.maze.eyebrow') }}</p>
            <h1>{{ t('ascendancy.hall.title') }}</h1>
            <p v-if="state.visible" class="maze__status">
              <i18n-t scope="global" keypath="ascendancy.status.orbs" tag="span"><template #value><b>{{ state.orbs }}</b></template></i18n-t>
              <i18n-t scope="global" v-if="current" keypath="ascendancy.status.wearing" tag="span" class="maze__worn">
                <template #name><AscendancyEmblem :id="current.id" :size="22" /><b>{{ t(current.nameKey) }}</b></template>
                <template #cost>{{ state.changeCost }}</template>
              </i18n-t>
              <i18n-t scope="global" v-else keypath="ascendancy.status.none" tag="span"><template #free><b>{{ t('ascendancy.status.free') }}</b></template></i18n-t>
            </p>
          </header>

          <!-- The inscription under each door: a click on it is a click on the door. -->
          <template v-if="plaques.length">
            <button v-for="(door, index) in doors" :key="door.info.id" type="button" class="maze__plaque"
              :class="[`maze__plaque--${door.state}`, { 'maze__plaque--read': reading?.index === index }]"
              :style="{ left: `${plaques[index]?.left}px`, top: `${plaques[index]?.top}px`, width: `${plaques[index]?.width}px`, '--hue': door.info.hue }"
              @mouseenter="hovered = index" @mouseleave="hovered = -1" @click="open(index)">
              <span class="maze__plaque-name">{{ door.state === 'sealed' ? t('ascendancy.door.sealed') : t(door.info.nameKey) }}</span>
              <span class="maze__pips" :aria-label="trialName(door.trials)">
                <i v-for="pip in 3" :key="pip" :class="{ 'is-lit': pip <= door.trials }" />
              </span>
              <span v-if="door.state === 'active'" class="maze__plaque-worn">{{ t('ascendancy.door.worn') }}</span>
            </button>
          </template>

          <!-- The dock: what the door being read says, and what a click on it does. -->
          <div class="maze__dock">
            <template v-if="!state.visible">
              <p class="maze__dock-eyebrow">{{ t('ascendancy.gate.title') }}</p>
              <i18n-t scope="global" keypath="ascendancy.gate.text" tag="p" class="maze__caption">
                <template #percent><b>{{ percent(state.registryNeeded) }}</b></template>
              </i18n-t>
              <div class="maze__registry" role="img" :aria-label="t('ascendancy.gate.registryLabel', { registry: percent(state.registry), needed: percent(state.registryNeeded) })">
                <span class="maze__bar"><span :style="{ width: Math.min(100, state.registry / state.registryNeeded * 100) + '%' }" /></span>
                <i18n-t scope="global" keypath="ascendancy.gate.registry" tag="span" class="maze__fine">
                  <template #registry><b>{{ percent(state.registry) }}</b></template>
                  <template #needed>{{ percent(state.registryNeeded) }}</template>
                </i18n-t>
              </div>
              <RunicButton to="/collection" :external="false" variant="secondary" size="sm">{{ t('ascendancy.maze.toCollection') }}</RunicButton>
            </template>
            <template v-else-if="reading">
              <p class="maze__dock-eyebrow" :style="{ '--hue': reading.info.hue }">{{ reading.state === 'sealed' ? t('ascendancy.door.sealedTrial') : t(reading.info.epithetKey) }}</p>
              <h2 class="maze__dock-name"><AscendancyEmblem :id="reading.info.id" :hidden="reading.state === 'sealed'" :size="36" />{{ reading.state === 'sealed' ? t('ascendancy.door.nameless') : t(reading.info.nameKey) }}</h2>
              <template v-if="reading.state === 'sealed'">
                <p class="maze__caption">{{ t('ascendancy.common.quote', { text: t(reading.info.hintKey) }) }}</p>
                <div class="maze__registry" role="img" :aria-label="t('ascendancy.maze.featLabel', { value: reading.feat.value, target: reading.feat.target, unit: unit(reading.info, reading.feat.target) })">
                  <span class="maze__bar maze__bar--trials" :style="{ '--hue': reading.info.hue }"><span :style="{ width: reading.progress * 100 + '%' }" /></span>
                  <i18n-t scope="global" keypath="ascendancy.maze.featCount" tag="span" class="maze__fine">
                    <template #value><b>{{ Math.min(reading.feat.value, reading.feat.target) }}</b></template>
                    <template #target>{{ reading.feat.target }}</template>
                    <template #unit>{{ unit(reading.info, reading.feat.target) }}</template>
                    <template #trials>{{ trialName(reading.trials) }}</template>
                  </i18n-t>
                </div>
              </template>
              <template v-else>
                <p class="maze__caption">{{ t(reading.info.powerKey) }}</p>
                <p class="maze__invite" :class="{ 'maze__invite--off': reading.state === 'open' && (blocked || state.orbs < price) }" :style="{ '--hue': reading.info.hue }">{{ invitation(reading) }}</p>
              </template>
            </template>
            <p v-else class="maze__caption">{{ t('ascendancy.maze.idle') }}</p>
            <p v-if="error" class="maze__failure" role="alert">{{ error }}</p>
          </div>
        </div>
        <p v-if="hallFailed" class="maze__failure maze__failure--center">{{ t('ascendancy.maze.failed') }}</p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.maze { position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; overflow: hidden; background: #050304; font-family: "Crimson Text", Georgia, serif; }
.maze__place { position: absolute; inset: 0; z-index: 1; transition: opacity 1.1s ease; }
.maze__place--top { z-index: 2; }
.maze__stage { position: absolute; inset: 0; }
.maze__hud { position: absolute; inset: 0; pointer-events: none; transition: opacity .6s ease; }
.maze__hud > * { pointer-events: auto; }
.maze__hud--hidden { opacity: 0; pointer-events: none !important; }
.maze__hud--hidden * { pointer-events: none !important; }
/* The title, carved over the frieze. */
.maze__title { position: absolute; top: 118px; left: 50%; transform: translateX(-50%); display: grid; justify-items: center; gap: 4px; width: min(900px, 100% - 32px); text-align: center; pointer-events: none; }
.maze__eyebrow { margin: 0; color: #c48a5a; font: 600 .72rem/1 "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; text-shadow: 0 1px 4px #000; }
.maze__title h1, .maze__crest h1 { margin: 0; color: #f1e2cc; font: 700 clamp(1.6rem, 3vw, 2.4rem)/1.1 "Cinzel", serif; letter-spacing: .06em; text-shadow: 0 0 24px rgba(0, 0, 0, .9), 0 2px 6px #000; }
.maze__status { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 24px; margin: 4px 0 0; color: #cdbca5; font-size: 1rem; text-shadow: 0 1px 4px #000; }
.maze__status b { color: #f1e2cc; }
/* The inscriptions under the doors. */
.maze__plaque {
  position: absolute; display: grid; justify-items: center; gap: 5px; padding: 8px 6px 6px; transform: translate(-50%, 10px);
  color: #b8a68e; background: none; border: 0; cursor: pointer; text-align: center;
}
.maze__plaque-name { color: #cdbca5; font: 700 .82rem/1.2 "Cinzel", serif; letter-spacing: .12em; text-transform: uppercase; text-shadow: 0 1px 4px #000, 0 0 10px #000; }
.maze__plaque--open .maze__plaque-name, .maze__plaque--active .maze__plaque-name { color: #f1e2cc; text-shadow: 0 0 14px color-mix(in srgb, var(--hue) 70%, transparent), 0 1px 4px #000; }
.maze__plaque--read .maze__plaque-name { color: #fff3dc; }
.maze__plaque-worn { color: #e0b77e; font: italic .9rem/1 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000; }
.maze__pips { display: flex; gap: 8px; }
.maze__pips i { width: 8px; height: 8px; transform: rotate(45deg); background: #1c1512; border: 1px solid #5c4630; }
.maze__pips i.is-lit { background: var(--hue); border-color: color-mix(in srgb, var(--hue) 60%, #fff); box-shadow: 0 0 8px var(--hue); }
/* The dock: what the door being read says. */
.maze__dock {
  position: absolute; left: 0; right: 0; bottom: 0; display: grid; justify-items: center; gap: 10px; padding: 80px max(24px, calc(50% - 380px)) 26px;
  text-align: center; background: linear-gradient(180deg, transparent, rgba(5, 3, 4, .74) 42%, rgba(5, 3, 4, .92)); pointer-events: none;
}
.maze__dock > * { pointer-events: auto; }
.maze__crest-id { display: flex; align-items: center; gap: 16px; }
.maze__crest-id > .emblem { filter: drop-shadow(0 0 18px color-mix(in srgb, var(--hue) 45%, transparent)); }
.maze__worn { display: inline-flex; align-items: center; gap: 6px; }
.maze__dock-name { display: inline-flex; align-items: center; gap: 12px; }
.maze__dock-eyebrow { margin: 0; color: color-mix(in srgb, var(--hue, #c48a5a) 70%, #f1e2cc); font: 600 .74rem/1 "Cinzel", serif; letter-spacing: .18em; text-transform: uppercase; text-shadow: 0 1px 4px #000; }
.maze__dock-name { margin: 0; color: #f6e3c4; font: 700 clamp(1.3rem, 2.4vw, 1.8rem)/1.15 "Cinzel", serif; text-shadow: 0 2px 6px #000; }
.maze__caption { margin: 0; color: #e8d6b8; font: italic 1.12rem/1.45 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000, 0 0 12px #000; }
.maze__caption b { color: #f6e3c4; font-style: normal; }
.maze__invite { margin: 2px 0 0; color: color-mix(in srgb, var(--hue) 45%, #f1e2cc); font: 700 .78rem/1.3 "Cinzel", serif; letter-spacing: .12em; text-transform: uppercase; text-shadow: 0 0 12px color-mix(in srgb, var(--hue) 50%, transparent), 0 1px 4px #000; }
.maze__invite--off { color: #a8977f; text-shadow: 0 1px 4px #000; }
.maze__registry { display: grid; gap: 6px; justify-items: center; width: min(420px, 100%); }
.maze__bar { display: block; width: 100%; height: 6px; border-radius: 3px; background: #2a201a; box-shadow: inset 0 0 0 1px #3a2b21; overflow: hidden; }
.maze__bar span { display: block; height: 100%; background: linear-gradient(90deg, #6b4a22, #e2b56f); }
.maze__bar--trials span { background: linear-gradient(90deg, color-mix(in srgb, var(--hue) 40%, #2a201a), var(--hue)); }
.maze__fine { margin: 0; color: #a8977f; font-size: .9rem; font-style: italic; text-shadow: 0 1px 3px #000; }
.maze__fine b { color: #f1e2cc; font-style: normal; }
.maze__failure { margin: 0; color: #f0b4a2; font: italic 1rem/1.3 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000; }
.maze__failure--center { position: absolute; top: 45%; left: 0; right: 0; text-align: center; }
/* Behind the door: the crest of the ascendancy worn, and the way back out. */
.maze__crest {
  position: absolute; z-index: 3; top: 0; left: 0; right: 0; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;
  padding: 44px 26px 60px; background: linear-gradient(180deg, rgba(5, 3, 4, .78), transparent); pointer-events: none; transition: opacity .6s ease;
}
.maze__crest > * { pointer-events: auto; }
.maze__crest .maze__eyebrow { color: color-mix(in srgb, var(--hue) 70%, #f1e2cc); }
.maze__crest h1 { font-size: clamp(1.4rem, 2.6vw, 2rem); text-shadow: 0 0 22px color-mix(in srgb, var(--hue) 55%, transparent), 0 2px 6px #000; }
.maze__epithet { margin: 2px 0 0; color: #cdbca5; font: italic 1.05rem/1.2 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000; }
.maze__crest-actions { display: flex; align-items: center; gap: 14px; }
.maze__gem { width: 10px; height: 10px; transform: rotate(45deg); background: radial-gradient(circle at 35% 35%, #ff8a6a, #a0141a 60%, #3a0608); box-shadow: 0 0 10px rgba(255, 60, 40, .6); }
.maze__orbs { display: inline-flex; align-items: center; gap: 6px; color: #f1e2cc; font: 700 .86rem/1 "Cinzel", serif; letter-spacing: .06em; text-shadow: 0 1px 4px #000; }
@media (max-width: 760px) {
  .maze__plaque-name { font-size: .64rem; letter-spacing: .06em; }
  .maze__crest { flex-direction: column; padding: 14px 16px 40px; }
}
@media (prefers-reduced-motion: reduce) { .maze__place { transition-duration: .2s; } }
</style>
