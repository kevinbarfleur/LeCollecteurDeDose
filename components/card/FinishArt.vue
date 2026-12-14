<script setup lang="ts">
import type { CardFinish } from '~/types/card'
import { finishRenderer, type FinishTarget } from '~/utils/cardFinish/renderer'

// A card's art through its finish's shader (utils/cardFinish). The canvas takes the place of the
// card's <img>, laid out like it (same rules, same proportions), drawn at the size the art is shown. It is drawn
// more often under the pointer, and not at all off screen. Without WebGL, the plain image stays
// (the parent shows it).
//
// `brand` (0 to 1) is how far the finish has taken the art: the Altar raises it from 0 when it
// corrupts a card (utils/altar3d), at rest it is 1.
const props = withDefaults(defineProps<{ src: string, finish: CardFinish, brand?: number }>(), { brand: 1 })
const emit = defineEmits<{ ready: [boolean] }>()
const canvas = ref<HTMLCanvasElement>()
let stop: (() => void) | undefined
let observer: IntersectionObserver | undefined
let card: HTMLElement | null = null
const renderer = import.meta.client ? finishRenderer() : null

const target = { pointer: { x: 0, y: 0 }, visible: true, active: false, brand: 1, drawn: 0, seed: 0 } as FinishTarget
function onMove(event: PointerEvent) {
  const box = card?.getBoundingClientRect()
  if (!box) return
  target.pointer.x = ((event.clientX - box.left) / box.width) * 2 - 1
  target.pointer.y = -(((event.clientY - box.top) / box.height) * 2 - 1)
  // Entering the card: drawn now, then at the pace of a card in motion
  if (!target.active) {
    target.active = true
    renderer?.touch(target)
  }
}
function onLeave() {
  target.pointer.x = 0
  target.pointer.y = 0
  target.active = Boolean(card?.closest('.floating-stage'))
}

async function start() {
  stop?.()
  if (!renderer || !canvas.value) { emit('ready', false); return }
  const image = new Image()
  image.decoding = 'async'
  image.src = props.src
  try { await image.decode() } catch { emit('ready', false); return }
  if (!canvas.value) return
  // The card's own <img>, next to the canvas, measures the art's box (the canvas itself would not:
  // its box follows its size)
  const measure = canvas.value.parentElement?.querySelector<HTMLElement>('img.game-card__image') ?? canvas.value
  Object.assign(target, { canvas: canvas.value, measure, image, finish: props.finish, seed: Math.random() * 6, brand: props.brand })
  stop = renderer.add(target)
  emit('ready', true)
}

watch(() => props.brand, brand => {
  target.brand = brand
  renderer?.touch(target)
})

onMounted(() => {
  card = canvas.value?.closest('.game-card') ?? null
  // The card opened in the detailed view is always in motion
  target.active = Boolean(card?.closest('.floating-stage'))
  card?.addEventListener('pointermove', onMove, { passive: true })
  card?.addEventListener('pointerleave', onLeave, { passive: true })
  observer = new IntersectionObserver(([entry]) => {
    target.visible = Boolean(entry?.isIntersecting)
    if (target.visible) renderer?.touch(target)
  })
  // Whether the card is on screen is asked of the card, never of the canvas: the canvas is hidden
  // (display: none) until its image is ready, and the browser did not always say when it appeared, so
  // every finished card of a page could stay "off screen", never drawn, its art blank until opened
  // (December 14, 2026, two arrivals on the Coffre in eight).
  const watched = card ?? canvas.value?.parentElement
  if (watched) observer.observe(watched)
  void start()
})
watch(() => [props.src, props.finish], () => void start())
onBeforeUnmount(() => {
  stop?.()
  observer?.disconnect()
  card?.removeEventListener('pointermove', onMove)
  card?.removeEventListener('pointerleave', onLeave)
})
</script>

<template>
  <canvas ref="canvas" class="finish-art" aria-hidden="true" />
</template>
