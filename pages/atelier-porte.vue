<script setup lang="ts">
// Development preview of the trial door as the entrance of the Altar page. The real Altar page is
// there from the start, hidden but for its Altar; the door is drawn over it, transparent wherever
// it shows nothing. Frame by frame the scene tells where the Altar would stand in 3D, and the
// page's own Altar is moved and scaled there: far away in the doorway, then closer and closer,
// until the crossing ends exactly on its normal place. The door, out of sight, is removed and the
// rest of the page fades in. There is no swap: it is the real Altar all along.
import LabStage from '~/components/labyrinth3d/LabStage.vue'
import SeasonAltar from '~/components/altar/SeasonAltar.vue'
import type { AltarProjection } from '~/utils/labyrinth3d/door'

if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'La porte d’épreuve · atelier' })

const stage = ref<InstanceType<typeof LabStage>>()
const overlay = ref(true)
const ready = ref(false)
const busy = ref('')
const top = ref(0)
let altarPlatform: HTMLElement | null = null
let final: DOMRect | null = null
let stopFollowing: (() => void) | undefined

/**
 * The page's Altar. Vue may render it again after the first look (once its data is there), so it
 * is looked up anew each time; a new one is measured at rest, then hidden until the door moves it.
 */
function platform() {
  const current = document.querySelector<HTMLElement>('.altar-page .altar-platform')
  const seal = current?.querySelector('svg.vaal-seal__stone')
  if (!current || !seal) return null
  if (current !== altarPlatform) {
    altarPlatform = current
    current.style.transform = ''
    final = seal.getBoundingClientRect()
    const box = current.getBoundingClientRect()
    current.style.transformOrigin = `${final.left + final.width / 2 - box.left}px ${final.top + final.height / 2 - box.top}px`
    current.style.opacity = '0'
  }
  return current
}

/** Waits for the Altar of the page, then hides the page around it. */
async function prepare() {
  for (let tries = 0; tries < 120 && !document.querySelector('.altar-page svg.vaal-seal__stone'); tries++) await new Promise(r => setTimeout(r, 100))
  window.scrollTo(0, 0)
  document.documentElement.classList.add('door-entering')
  document.documentElement.style.overflow = 'hidden'
  top.value = document.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0
  platform()
  ready.value = true
}
onMounted(prepare)
onBeforeUnmount(() => {
  stopFollowing?.()
  document.documentElement.classList.remove('door-entering', 'door-revealed')
  document.documentElement.style.overflow = ''
})

/** The page's own Altar goes where the scene says it stands. */
function follow(projection: AltarProjection) {
  const element = platform()
  if (!element || !final) return
  const canvas = stage.value?.canvas?.getBoundingClientRect()
  if (!canvas) return
  const scale = projection.height / final.height
  const dx = canvas.left + projection.x - (final.left + final.width / 2)
  const dy = canvas.top + projection.y - (final.top + final.height / 2)
  element.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`
  element.style.opacity = String(projection.presence)
}

const load = async (canvas: HTMLCanvasElement) => {
  const door = await (await import('~/utils/labyrinth3d/door')).createDoor(canvas, { overlay: true })
  stopFollowing = door.onAltar(follow)
  return door
}

async function play(id: string) {
  busy.value = id
  try { await stage.value?.act(id) } finally { busy.value = '' }
}
async function traverse() {
  busy.value = 'traverse'
  platform()
  const canvas = stage.value?.canvas?.getBoundingClientRect()
  const target = final && canvas ? { x: final.left - canvas.left, y: final.top - canvas.top, width: final.width, height: final.height } : undefined
  await stage.value?.act('traverse', target)
  // The door is behind the camera now: remove it, give the Altar back its place, show the page.
  stopFollowing?.()
  overlay.value = false
  const element = platform()
  if (element) { element.style.transform = ''; element.style.opacity = ''; element.style.transformOrigin = '' }
  document.documentElement.classList.replace('door-entering', 'door-revealed')
  document.documentElement.style.overflow = ''
  busy.value = ''
}
</script>

<template>
  <div>
    <SeasonAltar />
    <Teleport to="body">
      <div v-if="overlay && ready" class="door-overlay" :style="{ top: `${top}px` }">
        <LabStage ref="stage" class="door-overlay__stage" :create="load" />
        <div class="door-overlay__actions" :class="{ 'door-overlay__actions--hidden': busy === 'traverse' }">
          <button type="button" :disabled="Boolean(busy)" @click="play('trial')">Épreuve franchie</button>
          <button type="button" :disabled="Boolean(busy)" @click="play('open')">Ouvrir la porte</button>
          <button type="button" :disabled="Boolean(busy)" @click="traverse">Traverser</button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style>
/* While the door stands, the Altar page shows only its Altar (moved by the door). */
.door-entering .altar-page { visibility: hidden; }
.door-entering .altar-page .altar-platform { visibility: visible; will-change: transform, opacity; }
/* Once crossed, the rest of the page comes in around it. */
.door-revealed .altar-page > :not(.altar-workbench),
.door-revealed .altar-page .altar-workbench > :not(.altar-area) { animation: door-reveal 1.1s ease both; }
@keyframes door-reveal { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }

.door-overlay { position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; }
.door-overlay .door-overlay__stage { position: absolute; inset: 0; background: transparent !important; }
.door-overlay__actions { position: absolute; left: 0; right: 0; bottom: 26px; display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; transition: opacity .4s ease; }
.door-overlay__actions--hidden { opacity: 0; pointer-events: none; }
.door-overlay__actions button {
  padding: 10px 16px; cursor: pointer; color: #1a120c; background: linear-gradient(180deg, #f3d39a, #c38d4d);
  border: 1px solid #f6e0b0; border-radius: 2px; font: 700 .76rem/1 "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase;
}
.door-overlay__actions button:disabled { filter: grayscale(.8) brightness(.6); cursor: default; }
</style>
