<script setup lang="ts">
// The Labyrinth of the ascendancies, full screen between the header and the foot of the window, as
// the door of the Temple. Two places, one camera:
// - the hall: four carved doors. Under each, its inscription; the door the hand reads (hovered or
//   clicked) tells more in the dock at the foot of the scene, and offers its crown.
// - behind the door worn: the scene of its power (AscendancyPower), full screen too.
// Choosing a door sends the camera through it, into its light, and out into the scene of the
// power; "Changer d'ascendance" takes the camera back out through the door, into the hall. A
// player who wears an ascendancy lands directly behind its door.
import type { AscendancyId, AscendancyState } from '~/types/ascendancy'
import LabStage, { type LabScene } from '~/components/labyrinth3d/LabStage.vue'
import AscendancyPower from '~/components/ascendancy/AscendancyPower.vue'
import type { Labyrinth } from '~/utils/labyrinth3d/labyrinth'
import { ascendancies, ascendancyById } from '~/utils/ascendancies'

const props = defineProps<{
  state: AscendancyState
  /** Chooses (or changes to) an ascendancy; resolves true once the server agreed. */
  choose: (id: AscendancyId) => Promise<boolean>
  busy?: boolean
  error?: string
}>()
const emit = defineEmits<{ changed: [] }>()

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
  ? 'Une carte est en sursis : rachète-la ou laisse passer le sursis avant de changer.' : '')
const percent = (value: number) => `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`
const trialNames = ['Aucune épreuve franchie', 'Première épreuve franchie', 'Deuxième épreuve franchie', 'Épreuves franchies']

// ---- The two places, the veil of light between them ----
const mode = ref<'hall' | 'power'>(props.state.visible && props.state.current ? 'power' : 'hall')
const hallMounted = ref(mode.value === 'hall')
const travelling = ref(false)
const veil = reactive({ shown: true, hue: props.state.current ? ascendancyById[props.state.current].hue : '#000000', slow: false })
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
async function until(test: () => boolean, ms = 20000) {
  for (const start = Date.now(); !test() && Date.now() - start < ms;) await sleep(80)
}

/** Arrives in the scene of the power: from close to the door, the camera draws back to its place. */
async function arrive() {
  await nextTick()
  await until(() => Boolean(power.value?.ready))
  power.value?.setReach(.32)
  veil.slow = true
  veil.shown = false
  await power.value?.travel(1, 2.6)
  travelling.value = false
}
/** Through a door of the hall into its power. */
async function crossInto(index: number) {
  const door = doors.value[index]
  if (!door) return
  travelling.value = true
  focus.value = null
  veil.hue = door.info.hue
  const crossing = labyrinth?.act('enter', index)
  setTimeout(() => { veil.slow = false; veil.shown = true }, 1500)
  await crossing
  await sleep(700)
  mode.value = 'power'
  await arrive()
}
/** Back out through the door, into the hall. */
async function leave() {
  if (travelling.value || !props.state.current) return
  travelling.value = true
  veil.hue = ascendancyById[props.state.current].hue
  const back = power.value?.travel(.3, 1.4)
  setTimeout(() => { veil.slow = false; veil.shown = true }, 500)
  await back
  await sleep(500)
  hallMounted.value = true
  mode.value = 'hall'
  await nextTick()
  await until(() => Boolean(hall.value?.ready) || hallFailed.value)
  labyrinth?.act('pose', labyrinthDoors.value.map(door => ({ ...door })))
  const index = doors.value.findIndex(door => door.state === 'active')
  const out = labyrinth?.act('emerge', index)
  veil.slow = true
  veil.shown = false
  await out
  travelling.value = false
}

onMounted(async () => {
  top.value = document.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0
  document.documentElement.style.overflow = 'hidden'
  window.scrollTo(0, 0)
  if (mode.value === 'power') { travelling.value = true; await arrive(); return }
  await until(() => Boolean(hall.value?.ready) || hallFailed.value)
  veil.slow = true
  veil.shown = false
})
onBeforeUnmount(() => { document.documentElement.style.overflow = ''; cancelAnimationFrame(frame) })
const top = ref(0)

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
    if (index >= 0) { labyrinth?.act('tease', index); teaseTimer = setInterval(() => labyrinth?.act('tease', index), 1900) }
    hovered.value = index
    labyrinth?.act('focus', index >= 0 ? index : focus.value ?? -1)
  }
  if (hall.value?.canvas) hall.value.canvas.style.cursor = index >= 0 ? 'pointer' : ''
}
function onLeave() { clearInterval(teaseTimer); hovered.value = -1; labyrinth?.act('focus', focus.value ?? -1) }
function onClick(event: MouseEvent) {
  const index = doorAt(event)
  if (index < 0) { focus.value = null; return }
  labyrinth?.act('push', index)
  focus.value = index
}
onBeforeUnmount(() => clearInterval(teaseTimer))
// The door read in the dock: the one clicked, else the one under the hand.
const reading = computed(() => {
  const index = focus.value ?? (hovered.value >= 0 ? hovered.value : null)
  return index === null ? null : { index, ...doors.value[index]! }
})

// The inscriptions under the doors follow the doors on screen (the camera leans with the hand).
const plaques = ref<{ left: number, top: number, width: number }[]>([])
let frame = 0
function place() {
  frame = requestAnimationFrame(place)
  if (mode.value !== 'hall' || !labyrinth || !hall.value?.canvas) return
  const box = hall.value.canvas.getBoundingClientRect()
  plaques.value = doors.value.map((_, index) => {
    const rect = labyrinth!.rect(index)
    return rect ? { left: (rect.left + rect.right) / 2 * box.width, top: rect.bottom * box.height, width: (rect.right - rect.left) * box.width } : { left: 0, top: 0, width: 0 }
  })
}
onMounted(() => { frame = requestAnimationFrame(place) })

// ---- Taking a crown ----
const { confirm } = useConfirmModal()
async function take(index: number) {
  const door = doors.value[index]
  if (!door || travelling.value || props.busy) return
  if (door.state === 'active') return crossInto(index)
  if (door.state !== 'open' || blocked.value || props.state.orbs < price.value) return
  const current = props.state.current ? ascendancyById[props.state.current] : null
  const agreed = await confirm({
    title: current ? `Changer pour ${door.info.name}` : `Prendre la couronne de ${door.info.name}`,
    message: current
      ? `Ce changement coûte ${props.state.changeCost} orbes (il t’en restera ${props.state.orbs - props.state.changeCost}). Tu perds le pouvoir de ${current.name}${props.state.current === 'karui_guardian' && props.state.shield ? ' et ton bouclier levé, sans remboursement' : ''}. Tu pourras revenir plus tard, au même prix.`
      : `${door.info.power} Ton premier choix est gratuit ; changer ensuite coûtera ${props.state.changeCost} orbes.`,
    confirmText: current ? `Changer · ${props.state.changeCost} orbes` : 'Prendre la couronne',
    cancelText: 'Pas encore',
  })
  if (!agreed) return
  travelling.value = true
  if (!await props.choose(door.info.id)) { travelling.value = false; return }
  await crossInto(index)
}
const current = computed(() => props.state.current ? ascendancyById[props.state.current] : null)
</script>

<template>
  <Teleport to="body">
    <div class="maze" :style="{ top: `${top}px` }">
      <!-- ===== The hall of the four doors ===== -->
      <div v-if="hallMounted" v-show="mode === 'hall'" class="maze__place">
        <ClientOnly>
          <LabStage ref="hall" class="maze__stage" :create="buildHall" @pointermove="onMove" @pointerleave="onLeave" @click="onClick" />
        </ClientOnly>
        <div class="maze__hud" :class="{ 'maze__hud--hidden': travelling }">
          <header class="maze__title">
            <p class="maze__eyebrow">Les épreuves d’Izaro</p>
            <h1>Le Labyrinthe</h1>
            <p v-if="state.visible" class="maze__status">
              <span>Orbes <b>{{ state.orbs }}</b></span>
              <span v-if="current">Tu portes <b>{{ current.name }}</b> · changer coûte {{ state.changeCost }} orbes</span>
              <span v-else>Aucune couronne · <b>le premier choix est gratuit</b></span>
            </p>
          </header>

          <!-- The inscription under each door. -->
          <template v-if="plaques.length">
            <button v-for="(door, index) in doors" :key="door.info.id" type="button" class="maze__plaque"
              :class="[`maze__plaque--${door.state}`, { 'maze__plaque--read': reading?.index === index }]"
              :style="{ left: `${plaques[index]?.left}px`, top: `${plaques[index]?.top}px`, width: `${plaques[index]?.width}px`, '--hue': door.info.hue }"
              @click="focus = index; labyrinth?.act('push', index)">
              <span class="maze__plaque-name">{{ door.state === 'sealed' ? 'Porte scellée' : door.info.name }}</span>
              <span class="maze__pips" :aria-label="trialNames[door.trials]">
                <i v-for="pip in 3" :key="pip" :class="{ 'is-lit': pip <= door.trials }" />
              </span>
              <span v-if="door.state === 'active'" class="maze__plaque-crown">Ta couronne</span>
            </button>
          </template>

          <!-- The dock: the door being read, or the gate. -->
          <div class="maze__dock">
            <template v-if="!state.visible">
              <p class="maze__dock-eyebrow">Les portes sont scellées</p>
              <p class="maze__caption">Izaro ne reçoit que les aspirants qui ont arraché <b>{{ percent(state.registryNeeded) }}</b> du registre de la saison. Reviens avec des reliques : les portes te reconnaîtront.</p>
              <div class="maze__registry" role="img" :aria-label="`Registre : ${percent(state.registry)} sur ${percent(state.registryNeeded)}`">
                <span class="maze__bar"><span :style="{ width: Math.min(100, state.registry / state.registryNeeded * 100) + '%' }" /></span>
                <span class="maze__fine"><b>{{ percent(state.registry) }}</b> / {{ percent(state.registryNeeded) }} du registre</span>
              </div>
              <RunicButton to="/collection" :external="false" variant="secondary" size="sm">Voir mon Coffre</RunicButton>
            </template>
            <template v-else-if="reading">
              <p class="maze__dock-eyebrow" :style="{ '--hue': reading.info.hue }">{{ reading.state === 'sealed' ? 'Épreuve scellée' : reading.info.epithet }}</p>
              <h2 class="maze__dock-name">{{ reading.state === 'sealed' ? 'Porte sans nom' : reading.info.name }}</h2>
              <template v-if="reading.state === 'sealed'">
                <p class="maze__caption">« {{ reading.info.hint }} »</p>
                <div class="maze__registry" role="img" :aria-label="`${reading.feat.value} sur ${reading.feat.target} ${reading.info.unit(reading.feat.target)}`">
                  <span class="maze__bar maze__bar--trials" :style="{ '--hue': reading.info.hue }"><span :style="{ width: reading.progress * 100 + '%' }" /></span>
                  <span class="maze__fine"><b>{{ Math.min(reading.feat.value, reading.feat.target) }}</b> / {{ reading.feat.target }} {{ reading.info.unit(reading.feat.target) }} · {{ trialNames[reading.trials] }}</span>
                </div>
              </template>
              <template v-else>
                <p class="maze__caption">{{ reading.info.power }}</p>
                <div class="maze__actions">
                  <RunicButton v-if="reading.state === 'active'" @click="take(reading.index)">Retourner derrière ma porte</RunicButton>
                  <RunicButton v-else :disabled="busy || Boolean(blocked) || state.orbs < price" @click="take(reading.index)">
                    {{ state.current ? `Changer · ${state.changeCost} orbes` : 'Prendre la couronne · gratuit' }}
                  </RunicButton>
                </div>
                <p v-if="reading.state === 'open' && blocked" class="maze__fine">{{ blocked }}</p>
                <p v-else-if="reading.state === 'open' && state.orbs < price" class="maze__fine">Il te manque {{ price - state.orbs }} orbes.</p>
              </template>
            </template>
            <template v-else>
              <p class="maze__caption">Quatre portes attendent les aspirants : chacune s’ouvre à qui a accompli son exploit. Approche une porte pour lire son inscription.</p>
              <RunicButton v-if="current" variant="secondary" size="sm" @click="take(doors.findIndex(door => door.state === 'active'))">Retourner derrière ma porte</RunicButton>
            </template>
            <p v-if="error" class="maze__failure" role="alert">{{ error }}</p>
          </div>
        </div>
        <p v-if="hallFailed" class="maze__failure maze__failure--center">Le Labyrinthe n’a pas pu se dresser sur cet appareil.</p>
      </div>

      <!-- ===== Behind the door worn: its power ===== -->
      <div v-if="mode === 'power' && state.current" class="maze__place">
        <AscendancyPower ref="power" :current="state.current" :state="state" @changed="emit('changed')" />
        <div class="maze__crest" :class="{ 'maze__hud--hidden': travelling }" :style="{ '--hue': current?.hue }">
          <div>
            <p class="maze__eyebrow">Ton ascendance</p>
            <h1>{{ current?.name }}</h1>
            <p class="maze__epithet">{{ current?.epithet }}</p>
          </div>
          <div class="maze__crest-actions">
            <span class="maze__orbs" :aria-label="`${state.orbs} orbes`"><i class="maze__gem" aria-hidden="true" />{{ state.orbs }} orbes</span>
            <RunicButton variant="secondary" size="sm" :disabled="travelling" @click="leave">Changer d’ascendance</RunicButton>
          </div>
        </div>
      </div>

      <div class="maze__veil" :class="{ 'maze__veil--shown': veil.shown, 'maze__veil--slow': veil.slow }" :style="{ '--hue': veil.hue }" aria-hidden="true" />
    </div>
  </Teleport>
</template>

<style scoped>
.maze { position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; overflow: hidden; background: #050304; font-family: "Crimson Text", Georgia, serif; }
.maze__place { position: absolute; inset: 0; }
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
.maze__plaque-crown { color: #e0b77e; font: italic .9rem/1 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000; }
.maze__pips { display: flex; gap: 8px; }
.maze__pips i { width: 8px; height: 8px; transform: rotate(45deg); background: #1c1512; border: 1px solid #5c4630; }
.maze__pips i.is-lit { background: var(--hue); border-color: color-mix(in srgb, var(--hue) 60%, #fff); box-shadow: 0 0 8px var(--hue); }
/* The dock: what the door being read says. */
.maze__dock {
  position: absolute; left: 0; right: 0; bottom: 0; display: grid; justify-items: center; gap: 10px; padding: 80px max(24px, calc(50% - 380px)) 26px;
  text-align: center; background: linear-gradient(180deg, transparent, rgba(5, 3, 4, .74) 42%, rgba(5, 3, 4, .92)); pointer-events: none;
}
.maze__dock > * { pointer-events: auto; }
.maze__dock-eyebrow { margin: 0; color: color-mix(in srgb, var(--hue, #c48a5a) 70%, #f1e2cc); font: 600 .74rem/1 "Cinzel", serif; letter-spacing: .18em; text-transform: uppercase; text-shadow: 0 1px 4px #000; }
.maze__dock-name { margin: 0; color: #f6e3c4; font: 700 clamp(1.3rem, 2.4vw, 1.8rem)/1.15 "Cinzel", serif; text-shadow: 0 2px 6px #000; }
.maze__caption { margin: 0; color: #e8d6b8; font: italic 1.12rem/1.45 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000, 0 0 12px #000; }
.maze__caption b { color: #f6e3c4; font-style: normal; }
.maze__actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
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
/* The veil of light: the inside of a door. */
.maze__veil {
  position: absolute; inset: 0; z-index: 10; pointer-events: none; opacity: 0; transition: opacity .8s ease-in;
  background: radial-gradient(ellipse at 50% 55%, color-mix(in srgb, var(--hue) 75%, #fff4e0) 0%, var(--hue) 28%, color-mix(in srgb, var(--hue) 30%, #050304) 62%, #050304 100%);
}
.maze__veil--shown { opacity: 1; }
.maze__veil--slow { transition: opacity 1.6s ease-out; }
@media (max-width: 760px) {
  .maze__plaque-name { font-size: .64rem; letter-spacing: .06em; }
  .maze__crest { flex-direction: column; padding: 14px 16px 40px; }
}
@media (prefers-reduced-motion: reduce) { .maze__veil, .maze__veil--slow { transition-duration: .2s; } }
</style>
