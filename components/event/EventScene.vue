<script setup lang="ts">
import type { EventFinish } from '~/types/card'
import { eventLayers } from '~/utils/cardFinish/eventScene'
import { finishRenderer, type FinishTarget } from '~/utils/cardFinish/renderer'

// The scene of an event card (utils/cardFinish/eventScene.ts): the niche and the relic, in one drawing by
// the renderer every finished card shares, so no WebGL context of its own. The card's own <img> stays
// under it, hidden once the scene is ready; without WebGL it is shown, over the still niche.
const props = defineProps<{ finish: EventFinish, art: string }>()
const emit = defineEmits<{ ready: [boolean] }>()
const root = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const shown = ref(false)
const target = { pointer: { x: 0, y: 0 }, visible: true, active: false, brand: 1, drawn: 0, seed: 0 } as FinishTarget
let stop: (() => void) | undefined
let observer: IntersectionObserver | undefined
let card: HTMLElement | null = null

// Where the relic stands, in card widths: before the niche, then in the window of the opened card. The
// opening (utils/cardOpening.js) moves the art's frame from 7 % to 14.5 % of the height: it is followed.
let frame: HTMLElement | null = null
function relic(): [number, number, number, number] {
  const top = Number.parseFloat(frame?.style.top ?? '')
  const open = Number.isFinite(top) ? Math.min(1, Math.max(0, (top - 7) / 7.5)) : 0
  // Awake, the relic is taller: it is shown a little larger, to weigh as much. In the window of the opened
  // card, what flies out of it needs room too.
  const [size, side, middle] = props.finish === 'sacrifice' ? [.90, .53, .508] : [.80, .60, .468]
  return [.5, .562 + (middle - .562) * open, size + (side - size) * open, open]
}

const live = () => Boolean(card?.closest('.floating-stage, [data-event-live]'))
function onMove(event: PointerEvent) {
  const box = card?.getBoundingClientRect()
  if (!box) return
  target.pointer.x = (event.clientX - box.left) / box.width * 2 - 1
  target.pointer.y = 1 - (event.clientY - box.top) / box.height * 2
  if (!target.active) {
    target.active = true
    finishRenderer()?.touch(target)
  }
}
function onLeave() {
  target.pointer.x = target.pointer.y = 0
  target.active = live()
}

async function start() {
  stop?.()
  const renderer = finishRenderer()
  if (!renderer || !canvas.value || !root.value) { emit('ready', false); return }
  const art = props.art, finish = props.finish
  const layers = eventLayers(art)
  const names = Object.keys(layers) as Array<keyof typeof layers>
  const known = [art, ...names.map(name => layers[name])].map(picture)
  // Already there (the same card, opened): drawn at once, without a blank image in between
  if (known.some(image => !image.complete || !image.naturalWidth)) {
    try { await Promise.all(known.map(image => image.decode())) } catch { emit('ready', false); return }
  }
  if (!canvas.value || !root.value || props.art !== art || props.finish !== finish) return
  Object.assign(target, {
    canvas: canvas.value, measure: root.value, image: known[0], finish, seed: 1 + Math.random() * 5, active: live(), size: [1200, 1680],
    layers: Object.fromEntries(names.map((name, i) => [name, known[i + 1]])),
    onDrawn: () => { shown.value = true; emit('ready', true) },
    scene: { relic, reach: live() ? reached.get(art) ?? 0 : 0, puppet: finish },
  })
  stop = renderer.add(target)
}

onMounted(() => {
  card = root.value?.closest('.game-card') ?? null
  frame = root.value?.closest('.card-view, .game-card')?.querySelector<HTMLElement>('.game-card__image-wrapper') ?? null
  card?.addEventListener('pointermove', onMove, { passive: true })
  card?.addEventListener('pointerleave', onLeave, { passive: true })
  observer = new IntersectionObserver(([entry]) => {
    target.visible = Boolean(entry?.isIntersecting)
    if (target.visible) finishRenderer()?.touch(target)
  })
  if (card) observer.observe(card)
  void start()
})
watch(() => [props.art, props.finish], () => void start())
onBeforeUnmount(() => {
  if (target.scene) reached.set(props.art, target.scene.reach)
  stop?.()
  observer?.disconnect()
  card?.removeEventListener('pointermove', onMove)
  card?.removeEventListener('pointerleave', onLeave)
})
</script>

<script lang="ts">
// Each picture is fetched once for the page, and kept: the renderer keeps its texture with it
const pictures = new Map<string, HTMLImageElement>()
function picture(src: string) {
  let image = pictures.get(src)
  if (!image) {
    image = new Image()
    image.decoding = 'async'
    image.src = src
    pictures.set(src, image)
  }
  return image
}
/** How far the metal of a card had run when its scene left the page: the opened card goes on from there. */
const reached = new Map<string, number>()
</script>

<template>
  <span ref="root" class="event-scene" :style="{ backgroundImage: `url(${eventLayers(art).uStone})` }" aria-hidden="true"><canvas ref="canvas" :class="{ 'is-shown': shown }" /></span>
</template>

<style scoped>
.event-scene { position: absolute; inset: 0; display: block; overflow: hidden; border-radius: inherit; background: #0b0a0a center / 100% 100%; pointer-events: none; }
.event-scene canvas { display: block; width: 100%; height: 100%; visibility: hidden; }
.event-scene canvas.is-shown { visibility: visible; }
</style>
