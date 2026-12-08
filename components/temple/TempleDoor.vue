<script setup lang="ts">
import LabStage, { type LabScene } from '~/components/labyrinth3d/LabStage.vue'
import type { AltarProjection } from '~/utils/labyrinth3d/door'
import { onSeal, sealIsReady } from '~/utils/altar3d/signals'

// The door of the Temple, full screen between the header and the footer, over the page of the
// room. Under the hand it shudders and sheds a little dust; each push shakes it harder and lights
// one of its three sigils; at the third it opens. Behind it there is nothing but darkness, until
// the visitor crosses: the Altar of the room appears far in the doorway, comes closer, and lands
// exactly where the room shows it. The door, out of sight, is removed and the room fades in
// around the Altar. There is no swap: it is the room's own Altar all along.
//
// - sealed: no session. The streamer pushes the door to open his Temple (`open-temple`); the
//   page then mounts the room behind and calls `enter()`. Anyone else reads that it is sealed.
// - open / closed: a session is live. Pushing the door three times opens it and crosses it.

const props = defineProps<{
  mode: 'sealed' | 'open' | 'closed'
  /** The visitor may open a session (the streamer). */
  canOpen?: boolean
  /** The visitor is signed in (only then can they enter a live session). */
  signedIn: boolean
  /** A room is mounted behind the door. */
  room: boolean
  /** An error to show under the door. */
  failure?: string
  /** Nothing behind the door: it stands on darkness. */
  opaque?: boolean
}>()
const emit = defineEmits<{ 'open-temple': [], entered: [], archives: [] }>()
const dev = import.meta.dev
const { t } = useI18n()

const stage = ref<InstanceType<typeof LabStage>>()
const top = ref(0)
const ready = ref(false)
const phase = ref<'idle' | 'pushing' | 'waiting' | 'crossing'>('idle')
type Door = Awaited<ReturnType<typeof import('~/utils/labyrinth3d/door')['createDoor']>>
let door: Door | undefined

// Without WebGL (or if the scene cannot be built), the door gives way to a plain panel: the same
// buttons open the Temple or enter the room, without the crossing.
const degraded = ref(false)
const load = async (canvas: HTMLCanvasElement) => {
  let built: Door
  try {
    built = await (await import('~/utils/labyrinth3d/door')).createDoor(canvas, { overlay: true })
  } catch (error) {
    degraded.value = true
    throw error
  }
  door = built
  ready.value = true
  return built as unknown as LabScene
}

const caption = computed(() => {
  if (phase.value === 'waiting') return t('temple.opening')
  if (props.mode === 'sealed') return props.canOpen ? t('temple.door.sealedHost') : t('temple.door.sealed')
  if (!props.signedIn) return t('temple.door.signIn')
  if (props.mode === 'closed') return t('temple.door.closed')
  return t('temple.door.open')
})
// The arrival: the scene comes out of the dark while the camera draws near the door (as in the
// Labyrinth). The door answers once the camera has stopped.
const arrived = ref(false)
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
watch(ready, async built => {
  if (!built) return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { arrived.value = true; return }
  stage.value?.setReach(1.32)
  await stage.value?.travel(1, 2.4, easeOut)
  arrived.value = true
})
const canPush = computed(() => ((ready.value && arrived.value) || degraded.value) && phase.value === 'idle' && (props.mode === 'sealed' ? Boolean(props.canOpen) : props.signedIn))

// ---- The door under the hand ----
let hovering = false, teaseTimer: ReturnType<typeof setInterval> | undefined
function overDoor(event: PointerEvent) {
  const box = stage.value?.canvas?.getBoundingClientRect(), rect = door?.rect()
  if (!box || !rect) return false
  const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height
  return x > rect.left && x < rect.right && y > rect.top && y < rect.bottom
}
function onMove(event: PointerEvent) {
  const over = canPush.value && overDoor(event)
  if (over && !hovering) { door?.act('tease'); clearInterval(teaseTimer); teaseTimer = setInterval(() => door?.act('tease'), 1800) }
  if (!over && hovering) clearInterval(teaseTimer)
  hovering = over
  if (stage.value?.canvas) stage.value.canvas.style.cursor = over ? 'pointer' : ''
}
function onLeave() { hovering = false; clearInterval(teaseTimer) }

async function push() {
  if (!canPush.value) return
  if (degraded.value || !door) {
    if (props.mode === 'sealed') { phase.value = 'waiting'; emit('open-temple') } else await enter()
    return
  }
  phase.value = 'pushing'
  const lit = await door.act('push') as unknown as number
  phase.value = 'idle'
  if (lit < 3) return
  if (props.mode === 'sealed') { phase.value = 'waiting'; emit('open-temple'); return }
  await enter()
}
function onClick(event: MouseEvent) {
  if (overDoor(event as PointerEvent)) void push()
}

// ---- Crossing: the room's own Altar follows where the scene says it stands ----
let platform: HTMLElement | null = null
let final: DOMRect | null = null
function altarPlatform() {
  const current = document.querySelector<HTMLElement>('.altar-page .altar-platform')
  const seal = current?.querySelector('svg.vaal-seal__stone')
  if (!current || !seal) return null
  if (current !== platform) {
    platform = current
    current.style.transform = ''
    final = seal.getBoundingClientRect()
    const box = current.getBoundingClientRect()
    current.style.transformOrigin = `${final.left + final.width / 2 - box.left}px ${final.top + final.height / 2 - box.top}px`
    current.style.opacity = '0'
  }
  return current
}
function follow(projection: AltarProjection) {
  const element = altarPlatform()
  const canvas = stage.value?.canvas?.getBoundingClientRect()
  if (!element || !final || !canvas) return
  const scale = projection.height / final.height
  const dx = canvas.left + projection.x - (final.left + final.width / 2)
  const dy = canvas.top + projection.y - (final.top + final.height / 2)
  element.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`
  element.style.opacity = String(projection.presence)
}

/** Waits for the room behind: its Altar drawn, and the 3D stone built if there is one. */
async function roomReady() {
  for (let tries = 0; tries < 300 && !document.querySelector('.altar-page svg.vaal-seal__stone'); tries++) await new Promise(r => setTimeout(r, 100))
  if (!document.querySelector('.altar-page .vaal-seal-3d') || sealIsReady()) return
  await new Promise<void>(resolve => {
    const stop = onSeal(signal => { if (signal.kind === 'ready') { stop(); resolve() } })
    setTimeout(() => { stop(); resolve() }, 10000)
  })
}

/** Opens the door if needed and crosses it into the room. */
async function enter() {
  if (phase.value === 'crossing') return
  phase.value = 'waiting'
  await roomReady()
  if (degraded.value || !door) {
    document.documentElement.classList.replace('door-entering', 'door-revealed')
    document.documentElement.style.overflow = ''
    emit('entered')
    return
  }
  window.scrollTo(0, 0)
  platform = null
  altarPlatform()
  phase.value = 'crossing'
  if (!door.state.open) await door.act('open')
  const stopFollowing = door.onAltar(follow)
  const canvas = stage.value?.canvas?.getBoundingClientRect()
  const target = final && canvas ? { x: final.left - canvas.left, y: final.top - canvas.top, width: final.width, height: final.height } : undefined
  await door.act('traverse', target)
  stopFollowing()
  const landed = altarPlatform()
  if (landed) { landed.style.transform = ''; landed.style.opacity = ''; landed.style.transformOrigin = '' }
  document.documentElement.classList.replace('door-entering', 'door-revealed')
  document.documentElement.style.overflow = ''
  emit('entered')
}
/** Back to the closed door (the session could not open). */
function reset() { phase.value = 'idle' }
defineExpose({ enter, reset, ready })

// While the door stands, the room behind shows nothing but its Altar (hidden until crossing).
function hideRoom(hidden: boolean) {
  document.documentElement.classList.toggle('door-entering', hidden)
  document.documentElement.style.overflow = hidden ? 'hidden' : ''
}
watch(() => props.room, room => hideRoom(room), { immediate: true })
watch(() => props.mode, mode => { if (mode !== 'sealed' && ready.value && phase.value === 'idle') door?.act('pose', 'lit') })
watch(ready, built => { if (built && props.mode !== 'sealed') door?.act('pose', 'lit') })

onMounted(() => {
  window.scrollTo(0, 0)
  top.value = document.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0
  hideRoom(props.room)
})
onBeforeUnmount(() => {
  clearInterval(teaseTimer)
  const element = platform as HTMLElement | null
  if (element) { element.style.transform = ''; element.style.opacity = ''; element.style.transformOrigin = '' }
  document.documentElement.classList.remove('door-entering')
  document.documentElement.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <div class="temple-door" :class="{ 'temple-door--opaque': opaque || degraded }" :style="{ top: `${top}px` }">
      <LabStage v-show="!degraded" ref="stage" class="temple-door__stage" :class="{ 'is-ready': ready }" :create="load" @pointermove="onMove" @pointerleave="onLeave" @click="onClick" />
      <div class="temple-door__panel" :class="{ 'temple-door__panel--hidden': phase === 'crossing', 'temple-door__panel--waiting': !ready && !degraded }">
        <p class="temple-door__caption" role="status">{{ caption }}</p>
        <p v-if="failure" class="temple-door__failure" role="alert">{{ failure }}</p>
        <div class="temple-door__actions">
          <RunicButton v-if="canPush" size="sm" @click="push">{{ degraded ? (mode === 'sealed' ? t('temple.door.openTemple') : t('temple.door.enter')) : t('temple.door.push') }}</RunicButton>
          <template v-if="mode !== 'sealed' && !signedIn">
            <RunicButton href="/auth/twitch/start" :external="false" variant="twitch" icon="twitch" size="sm">{{ t('temple.signInTwitch') }}</RunicButton>
            <RunicButton v-if="dev" href="/auth/dev" :external="false" variant="secondary" size="sm">{{ t('temple.devSignIn') }}</RunicButton>
          </template>
          <RunicButton variant="secondary" size="sm" @click="emit('archives')">{{ t('temple.door.pastSessions') }}</RunicButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.temple-door { position: fixed; left: 0; right: 0; bottom: 0; z-index: 40; }
.temple-door--opaque { background: #0a0a0c; }
.temple-door__stage { position: absolute; inset: 0; background: transparent !important; opacity: 0; transition: opacity 1.1s ease; }
.temple-door__stage.is-ready { opacity: 1; }
.temple-door__panel {
  position: absolute; left: 50%; bottom: 22px; display: grid; gap: 10px; justify-items: center; width: min(640px, 100% - 32px);
  transform: translateX(-50%); text-align: center; transition: opacity .5s ease;
}
.temple-door__panel--hidden { opacity: 0; pointer-events: none; }
.temple-door__panel--waiting { opacity: 0; }
.temple-door__caption {
  margin: 0; color: #e8d6b8; font: italic 1.15rem/1.35 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000, 0 0 12px #000;
}
.temple-door__failure { margin: 0; color: #f0b4a2; font: italic 1rem/1.3 "Crimson Text", Georgia, serif; text-shadow: 0 1px 4px #000; }
.temple-door__actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
</style>

<style>
/* While the door stands, the room behind shows only its Altar (moved by the door). */
.door-entering .altar-page { visibility: hidden; }
.door-entering .altar-page .altar-platform { visibility: visible; will-change: transform, opacity; }
.door-entering .temple-opening { visibility: hidden; }
/* Once crossed, the rest of the room comes in around it. */
.door-revealed .altar-page > :not(.altar-workbench),
.door-revealed .altar-page .altar-workbench > :not(.altar-area) { animation: door-reveal 1.1s ease both; }
@keyframes door-reveal { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
</style>
