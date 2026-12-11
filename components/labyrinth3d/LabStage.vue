<script setup lang="ts">
// A canvas for one scene of the Labyrinth lab. The scene module is loaded on demand, so
// Three.js never reaches a page that does not show it.
export type LabScene = { act(name: string, payload?: unknown): Promise<void> | void, pointer(x: number, y: number): void, dispose(): void }
const props = defineProps<{ create: (canvas: HTMLCanvasElement) => Promise<LabScene> }>()

const { t } = useI18n()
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
onBeforeUnmount(() => {
  alive = false
  scene?.dispose()
  // The console's handle would keep the whole scene (its geometry, its buffers) alive after the page left.
  const lab = window as { __lab?: LabScene }
  if (lab.__lab === scene) delete lab.__lab
})

function onPointer(event: PointerEvent) {
  const box = canvas.value!.getBoundingClientRect()
  scene?.pointer((event.clientX - box.left) / box.width * 2 - 1, (event.clientY - box.top) / box.height * 2 - 1)
}
// The Three.js stage of the scene, when the scene module returns it (every scene of the Labyrinth does).
type StageLike = { scene: import('three').Scene, camera: import('three').Camera, travel(to: number, seconds: number, curve?: (t: number) => number): Promise<void>, setReach(value: number): void }
const stageOf = () => (scene as { stage?: StageLike } | undefined)?.stage
let raycaster: import('three').Raycaster | undefined
/** What the pointer is over, at a client position: the `userData.action` of the nearest tagged object. */
async function pick(clientX: number, clientY: number): Promise<string | null> {
  const stage = stageOf()
  if (!stage || !canvas.value) return null
  const THREE = await import('three')
  raycaster ??= new THREE.Raycaster()
  const box = canvas.value.getBoundingClientRect()
  raycaster.setFromCamera(new THREE.Vector2((clientX - box.left) / box.width * 2 - 1, -((clientY - box.top) / box.height * 2 - 1)), stage.camera)
  for (const hit of raycaster.intersectObjects(stage.scene.children, true)) {
    for (let object: import('three').Object3D | null = hit.object; object; object = object.parent) {
      if (typeof object.userData.action === 'string') return object.userData.action
    }
  }
  return null
}
defineExpose({
  act: (name: string, payload?: unknown) => scene?.act(name, payload), canvas, ready, pick,
  /** The camera along its line of sight (1: its rest), for the travelling through a door. */
  travel: (to: number, seconds: number, curve?: (t: number) => number) => stageOf()?.travel(to, seconds, curve) ?? Promise.resolve(),
  setReach: (value: number) => stageOf()?.setReach(value),
})
</script>

<template>
  <div class="lab-stage">
    <canvas ref="canvas" class="lab-stage__canvas" @pointermove="onPointer" @pointerleave="scene?.pointer(0, 0)" />
    <p v-if="!ready && !failed" class="lab-stage__state">{{ t('ascendancy.stage.building') }}</p>
    <p v-if="failed" class="lab-stage__state lab-stage__state--error">{{ t('ascendancy.stage.failed', { error: failed }) }}</p>
  </div>
</template>

<style scoped>
.lab-stage { position: relative; width: 100%; height: 100%; min-height: 0; background: #07060a; }
.lab-stage__canvas { display: block; width: 100%; height: 100%; }
.lab-stage__state { position: absolute; inset: auto 0 16px; margin: 0; color: #8f8576; text-align: center; font-style: italic; }
.lab-stage__state--error { color: #e08a6c; }
</style>
