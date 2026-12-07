<script setup lang="ts">
// A canvas for one scene of the Labyrinth lab. The scene module is loaded on demand, so
// Three.js never reaches a page that does not show it.
export type LabScene = { act(name: string, payload?: unknown): Promise<void> | void, pointer(x: number, y: number): void, dispose(): void }
const props = defineProps<{ create: (canvas: HTMLCanvasElement) => Promise<LabScene> }>()

const canvas = ref<HTMLCanvasElement>()
const failed = ref('')
const ready = ref(false)
let scene: LabScene | undefined
let alive = true

onMounted(async () => {
  try {
    const built = await props.create(canvas.value!)
    if (!alive) return built.dispose()
    scene = built
    // For inspection from the browser console of the lab.
    ;(window as { __lab?: LabScene }).__lab = built
    ready.value = true
  } catch (error) {
    failed.value = error instanceof Error ? error.message : String(error)
    console.error(error)
  }
})
onBeforeUnmount(() => { alive = false; scene?.dispose() })

function onPointer(event: PointerEvent) {
  const box = canvas.value!.getBoundingClientRect()
  scene?.pointer((event.clientX - box.left) / box.width * 2 - 1, (event.clientY - box.top) / box.height * 2 - 1)
}
defineExpose({ act: (name: string, payload?: unknown) => scene?.act(name, payload), canvas })
</script>

<template>
  <div class="lab-stage">
    <canvas ref="canvas" class="lab-stage__canvas" @pointermove="onPointer" @pointerleave="scene?.pointer(0, 0)" />
    <p v-if="!ready && !failed" class="lab-stage__state">Construction de la scène…</p>
    <p v-if="failed" class="lab-stage__state lab-stage__state--error">La scène n’a pas pu se construire : {{ failed }}</p>
  </div>
</template>

<style scoped>
.lab-stage { position: relative; width: 100%; height: 100%; min-height: 0; background: #07060a; }
.lab-stage__canvas { display: block; width: 100%; height: 100%; }
.lab-stage__state { position: absolute; inset: auto 0 16px; margin: 0; color: #8f8576; text-align: center; font-style: italic; }
.lab-stage__state--error { color: #e08a6c; }
</style>
