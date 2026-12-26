<script setup lang="ts">
import { eventLayers } from '~/utils/cardFinish/eventScene'
import { finishRenderer, type FinishTarget } from '~/utils/cardFinish/renderer'

// The Vaal orb of the engraved event cards, alone (utils/cardFinish/eventPuppet.ts): three heads
// grown into one, that laugh and beat. `art`: the picture of the card it goes with. Without WebGL, the site's orb.
const props = defineProps<{ art: string }>()
const root = ref<HTMLElement>(), canvas = ref<HTMLCanvasElement>(), shown = ref(false)
let stop: (() => void) | undefined, gone = false
onMounted(async () => {
  const renderer = finishRenderer(), { uSheet, uRelief, uLight } = eventLayers(props.art)
  if (!renderer) return
  const load = async (src: string) => { const image = new Image(); image.src = src; await image.decode(); return image }
  try {
    const [image, relief, light] = await Promise.all([uSheet, uRelief, uLight].map(load))
    if (gone || !image || !relief || !light || !canvas.value || !root.value) return
    stop = renderer.add({
      canvas: canvas.value, measure: root.value, image, finish: 'orb', seed: .4, pointer: { x: 0, y: 0 }, visible: true, active: false, brand: 1, drawn: 0, size: [512, 512],
      layers: { uSheet: image, uRelief: relief, uLight: light }, onDrawn: () => { shown.value = true },
      scene: { relic: () => [0, 0, 1, 0], reach: 0, puppet: 'orb' },
    } satisfies FinishTarget)
  } catch (error) { console.error('[orb]', error) }
})
onBeforeUnmount(() => { gone = true; stop?.() })
</script>

<template>
  <span ref="root" class="vaal-orb" aria-hidden="true"><img v-if="!shown" src="/images/vaal-risitas.png" alt=""><canvas ref="canvas" :class="{ 'is-shown': shown }" /></span>
</template>

<style scoped>
/* (its picture leaves room around the heads, for them to laugh in) */
.vaal-orb { position: absolute; inset: -25%; display: block; }
.vaal-orb :is(img, canvas) { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.vaal-orb canvas:not(.is-shown) { visibility: hidden; }
</style>
