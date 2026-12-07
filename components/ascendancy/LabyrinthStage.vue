<script setup lang="ts">
// The four doors of the Labyrinth in 3D (utils/labyrinth3d/labyrinth.ts): under the hand a door
// shudders and sheds dust, a click pushes it and tells the page which door was chosen. The states
// come from the page; the scene eases toward them (a door chosen opens on its light, crowned).
import LabStage, { type LabScene } from '~/components/labyrinth3d/LabStage.vue'
import type { LabyrinthDoor, Labyrinth } from '~/utils/labyrinth3d/labyrinth'

const props = defineProps<{ doors: LabyrinthDoor[], focus?: number | null }>()
const emit = defineEmits<{ select: [index: number] }>()

const stage = ref<InstanceType<typeof LabStage>>()
let labyrinth: Labyrinth | undefined
const failed = ref(false)
const load = async (canvas: HTMLCanvasElement) => {
  try {
    labyrinth = await (await import('~/utils/labyrinth3d/labyrinth')).createLabyrinth(canvas, { doors: props.doors.map(door => ({ ...door })) })
  } catch (error) {
    failed.value = true
    throw error
  }
  return labyrinth as unknown as LabScene
}
watch(() => props.doors, doors => labyrinth?.act('pose', doors.map(door => ({ ...door }))), { deep: true })
watch(() => props.focus, index => labyrinth?.act('focus', index ?? -1))

let hovered = -1, teaseTimer: ReturnType<typeof setInterval> | undefined
function doorAt(event: MouseEvent) {
  const box = stage.value?.canvas?.getBoundingClientRect()
  if (!box || !labyrinth) return -1
  const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height
  return props.doors.findIndex((_, index) => {
    const rect = labyrinth!.rect(index)
    return rect ? x > rect.left && x < rect.right && y > rect.top && y < rect.bottom : false
  })
}
function onMove(event: PointerEvent) {
  const index = doorAt(event)
  if (index !== hovered) {
    clearInterval(teaseTimer)
    if (index >= 0) { labyrinth?.act('tease', index); teaseTimer = setInterval(() => labyrinth?.act('tease', index), 1900) }
    hovered = index
  }
  if (stage.value?.canvas) stage.value.canvas.style.cursor = index >= 0 ? 'pointer' : ''
}
function onLeave() { clearInterval(teaseTimer); hovered = -1 }
function onClick(event: MouseEvent) {
  const index = doorAt(event)
  if (index < 0) return
  labyrinth?.act('push', index)
  emit('select', index)
}
onBeforeUnmount(() => clearInterval(teaseTimer))
</script>

<template>
  <div v-if="!failed" class="labyrinth-stage">
    <ClientOnly>
      <LabStage ref="stage" :create="load" @pointermove="onMove" @pointerleave="onLeave" @click="onClick" />
    </ClientOnly>
  </div>
</template>

<style scoped>
.labyrinth-stage {
  position: relative; height: clamp(380px, 56vh, 600px); overflow: hidden; border: 1px solid #3a2c20; border-radius: 4px;
  background: #07060a; box-shadow: inset 0 0 70px rgba(0, 0, 0, .85);
}
</style>
