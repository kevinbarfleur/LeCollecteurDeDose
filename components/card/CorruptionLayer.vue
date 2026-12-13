<script setup lang="ts">
import { startCorruption, type CorruptionLayer } from '~/utils/cardFinish/corruption'

// The living corruption over a corrupted card opened in the detailed view (utils/cardFinish/corruption.ts).
// It follows the card's size while the card grows open. Without WebGL, the card keeps its still
// engraving (assets/css/card-finishes.css): `ready` says which one shows.
const emit = defineEmits<{ ready: [boolean] }>()
const canvas = ref<HTMLCanvasElement>()
let layer: CorruptionLayer | null = null
let observer: ResizeObserver | undefined
let pending = 0
let gone = false

onMounted(async () => {
  if (!canvas.value) return
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try { layer = await startCorruption(canvas.value, { still }) } catch { layer = null }
  if (gone) { layer?.destroy(); return }
  emit('ready', Boolean(layer))
  if (!layer) return
  observer = new ResizeObserver(() => {
    cancelAnimationFrame(pending)
    pending = requestAnimationFrame(() => layer?.resize())
  })
  observer.observe(canvas.value)
})
onBeforeUnmount(() => {
  gone = true
  cancelAnimationFrame(pending)
  observer?.disconnect()
  layer?.destroy()
})
</script>

<template>
  <canvas ref="canvas" class="corruption-layer" aria-hidden="true" />
</template>
