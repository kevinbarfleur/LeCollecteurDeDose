<script setup lang="ts">
import type { CardFinish } from '~/types/card'
import { finishRenderer, type FinishTarget } from '~/utils/cardFinish/renderer'

// A card's art through its finish's shader (utils/cardFinish). The canvas takes the image's own
// proportions, so that it sits exactly where the <img> would; it follows the pointer over its card
// and draws only while on screen. Without WebGL, the plain image stays (the parent shows it).
const props = defineProps<{ src: string, finish: CardFinish }>()
const emit = defineEmits<{ ready: [boolean] }>()
const canvas = ref<HTMLCanvasElement>()
let stop: (() => void) | undefined
let observer: IntersectionObserver | undefined
let card: HTMLElement | null = null

const target = {} as FinishTarget
function onMove(event: PointerEvent) {
  const box = card?.getBoundingClientRect()
  if (!box) return
  target.pointer.x = ((event.clientX - box.left) / box.width) * 2 - 1
  target.pointer.y = -(((event.clientY - box.top) / box.height) * 2 - 1)
}
function onLeave() { target.pointer.x = 0; target.pointer.y = 0 }

async function start() {
  stop?.()
  const renderer = finishRenderer()
  if (!renderer || !canvas.value) { emit('ready', false); return }
  const image = new Image()
  image.decoding = 'async'
  image.src = props.src
  try { await image.decode() } catch { emit('ready', false); return }
  // Draw at the image's resolution, at most 640 px on its longer side
  const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight))
  canvas.value.width = Math.round(image.naturalWidth * scale)
  canvas.value.height = Math.round(image.naturalHeight * scale)
  Object.assign(target, { canvas: canvas.value, image, finish: props.finish, seed: Math.random() * 6, pointer: { x: 0, y: 0 }, visible: true })
  stop = renderer.add(target)
  emit('ready', true)
}

onMounted(() => {
  card = canvas.value?.closest('.game-card') ?? null
  card?.addEventListener('pointermove', onMove)
  card?.addEventListener('pointerleave', onLeave)
  observer = new IntersectionObserver(([entry]) => { target.visible = Boolean(entry?.isIntersecting) })
  if (canvas.value) observer.observe(canvas.value)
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
