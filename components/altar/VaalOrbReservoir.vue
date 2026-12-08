<script setup lang="ts">
// The reservoir of Vaal Orbs, as on the Altar (components/altar/LegacyAltar.vue): a carved header
// with the count, a box where the orbs fall and roll under Matter.js physics, and the orb that
// follows the hand when one is picked up. Here it serves any target: the page tells where the
// target stands (`target`), hears how close the orb is (`approach`, 0 far to 1 over it), and
// receives `use` when an orb is let go over it. The orb is then consumed; when the count drops,
// the box follows. Let go elsewhere, the orb falls back into the box.
import gsap from 'gsap'
import { useResizeObserver } from '@vueuse/core'
import { useVaalOrbsPhysics } from '~/composables/useVaalOrbsPhysics'

const props = defineProps<{
  count: number
  /** Where the orb must be let go, on screen (null: nowhere yet). */
  target: () => DOMRect | null
  disabled?: boolean
  title?: string
  subtitle?: string
}>()
const emit = defineEmits<{ approach: [level: number], use: [] }>()

const { t } = useI18n()
const orbImage = '/images/vaal-risitas.png'
const container = ref<HTMLElement | null>(null)
const floating = ref<HTMLElement | null>(null)
const count = computed(() => props.count)
const {
  positions, initPhysics, updateContainerSize, startDrag, dropOrbAt, respawnFromTop, removeOrb, syncOrbCount, getContainerBounds,
} = useVaalOrbsPhysics({ containerRef: container, orbCount: count, orbSize: 44, maxVisibleOrbs: 20 })
const ready = computed(() => positions.value.length > 0)
watch([container, () => props.count > 0], ([element, any]) => { if (element && any) void initPhysics() }, { flush: 'post' })
useResizeObserver(container, () => {
  updateContainerSize()
  if (props.count > 0 && !ready.value) void initPhysics()
})
watch(() => props.count, value => { if (ready.value) syncOrbCount(value) })

// ---- The orb in the hand ----
const dragging = ref(false)
const over = ref(false)
let dragIndex: number | null = null
let offsetX = 0, offsetY = 0, centreX = 0, centreY = 0
function point(event: MouseEvent | TouchEvent) {
  const source = 'touches' in event ? event.touches[0] ?? event.changedTouches[0]! : event
  return { x: source.clientX, y: source.clientY }
}
function pick(event: MouseEvent | TouchEvent, index: number) {
  if (props.disabled || dragging.value) return
  event.preventDefault()
  const { x, y } = point(event)
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  offsetX = x - (box.left + box.width / 2)
  offsetY = y - (box.top + box.height / 2)
  startDrag(index)
  dragIndex = index
  dragging.value = true
  centreX = x - offsetX
  centreY = y - offsetY
  nextTick(() => { if (floating.value) gsap.set(floating.value, { left: centreX, top: centreY, xPercent: -50, yPercent: -50, scale: 1, opacity: 1 }) })
  document.addEventListener('mousemove', move)
  document.addEventListener('mouseup', release)
  document.addEventListener('touchmove', move, { passive: false })
  document.addEventListener('touchend', release)
}
function move(event: MouseEvent | TouchEvent) {
  if (!dragging.value) return
  if ('touches' in event) event.preventDefault()
  const { x, y } = point(event)
  centreX = x - offsetX
  centreY = y - offsetY
  if (floating.value) gsap.set(floating.value, { left: centreX, top: centreY })
  const rect = props.target()
  if (!rect) { over.value = false; emit('approach', 0); return }
  over.value = centreX >= rect.left && centreX <= rect.right && centreY >= rect.top && centreY <= rect.bottom
  // Closeness: 1 over the target, falling to 0 at a screen's half away from its centre.
  const dx = centreX - (rect.left + rect.width / 2), dy = centreY - (rect.top + rect.height / 2)
  const reach = Math.max(rect.width, rect.height) / 2 + window.innerWidth * .35
  emit('approach', over.value ? 1 : Math.max(0, 1 - Math.hypot(dx, dy) / reach))
}
function detach() {
  document.removeEventListener('mousemove', move)
  document.removeEventListener('mouseup', release)
  document.removeEventListener('touchmove', move)
  document.removeEventListener('touchend', release)
}
async function release() {
  if (!dragging.value) return
  detach()
  const index = dragIndex
  emit('approach', 0)
  if (over.value && props.count > 0) {
    // The target answers at once; the orb sinks into it meanwhile and is gone.
    emit('use')
    if (index !== null) removeOrb(index, false)
    if (floating.value) await new Promise<void>(resolve => gsap.to(floating.value, { scale: 0, opacity: 0, duration: .3, ease: 'power3.in', onComplete: resolve }))
    dragging.value = false
    over.value = false
    dragIndex = null
    return
  }
  // Back into the box: where it was let go if inside, else from the top.
  const bounds = getContainerBounds()
  const rx = bounds ? centreX - bounds.left - 22 : 0, ry = bounds ? centreY - bounds.top - 22 : 0
  const inside = Boolean(bounds && rx >= -22 && rx <= bounds.width && ry >= -22 && ry <= bounds.height)
  if (floating.value) await new Promise<void>(resolve => gsap.to(floating.value, { opacity: 0, scale: .6, duration: .2, ease: 'power2.in', onComplete: resolve }))
  if (index !== null) inside ? dropOrbAt(index, rx, ry) : respawnFromTop(index)
  dragging.value = false
  over.value = false
  dragIndex = null
}
onBeforeUnmount(detach)
</script>

<template>
  <div class="reservoir">
    <div class="reservoir__header">
      <span class="reservoir__accent reservoir__accent--left" />
      <span class="reservoir__accent reservoir__accent--right" />
      <div class="reservoir__head">
        <div>
          <h3 class="reservoir__title"><span>◆</span>{{ title ?? t('altar.vaalOrbs.title') }}<span>◆</span></h3>
          <p v-if="subtitle" class="reservoir__subtitle">{{ subtitle }}</p>
        </div>
        <RunicNumber :value="count" color="vaal" size="sm" :icon-src="orbImage" />
      </div>
      <span class="reservoir__edge" />
    </div>
    <RunicBox padding="sm" attached class="reservoir__box">
      <div ref="container" class="reservoir__orbs">
        <template v-if="ready">
          <div v-for="(orb, index) in positions" :key="orb.id" class="vaal-orb vaal-orb--physics"
            :class="{ 'vaal-orb--disabled': disabled, 'vaal-orb--dragging': orb.isBeingDragged }"
            :style="{ transform: `translate(${orb.x}px, ${orb.y}px) rotate(${orb.angle}rad)` }"
            @mousedown="event => pick(event, index)" @touchstart="event => pick(event, index)">
            <img :src="orbImage" :alt="t('altar.images.vaalOrb')" class="vaal-orb__image" draggable="false">
          </div>
        </template>
        <div v-if="count === 0" class="reservoir__empty">
          <span>◇</span>
          <i18n-t scope="global" keypath="altar.season.noOrbs" tag="p">
            <template #command><code>{{ t('altar.season.vaalsCommand') }}</code></template>
          </i18n-t>
        </div>
      </div>
    </RunicBox>
    <Teleport to="body">
      <div v-if="dragging" ref="floating" class="vaal-orb vaal-orb--floating" :class="{ 'vaal-orb--over-card': over }">
        <img :src="orbImage" alt="" class="vaal-orb__image">
      </div>
      <div class="reservoir__darkness" :class="{ 'reservoir__darkness--active': over }" />
    </Teleport>
  </div>
</template>

<style scoped>
.reservoir { position: relative; }
.reservoir__header {
  position: relative; margin: 0 12px -1px; padding: .85rem 1.1rem;
  background: linear-gradient(180deg, rgba(16, 16, 18, .98) 0%, rgba(12, 12, 14, .95) 60%, rgba(10, 10, 12, .98) 100%);
  border: 1px solid rgba(40, 38, 35, .6); border-bottom: none; border-radius: 6px 6px 0 0;
  box-shadow: inset 0 3px 10px rgba(0, 0, 0, .6), inset 0 1px 3px rgba(0, 0, 0, .7), 0 2px 8px rgba(0, 0, 0, .4);
}
.reservoir__accent { position: absolute; top: 10px; width: 25px; height: 1px; pointer-events: none; }
.reservoir__accent--left { left: 10px; background: linear-gradient(to right, rgba(175, 96, 37, .5), rgba(80, 70, 55, .2), transparent); }
.reservoir__accent--right { right: 10px; background: linear-gradient(to left, rgba(175, 96, 37, .5), rgba(80, 70, 55, .2), transparent); }
.reservoir__head { position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.reservoir__title {
  margin: 0; color: #d4c4a8; font: 600 1rem/1.2 "Cinzel", serif; letter-spacing: .05em; text-transform: uppercase;
  text-shadow: 0 2px 4px rgba(0, 0, 0, .8), 0 0 15px rgba(175, 96, 37, .15);
}
.reservoir__title span { display: inline-block; margin: 0 .5rem; color: rgba(175, 96, 37, .6); font-size: .4rem; vertical-align: middle; text-shadow: 0 0 8px rgba(175, 96, 37, .4); }
.reservoir__subtitle { margin: .2rem 0 0; color: rgba(140, 130, 120, .8); font: italic .95rem/1.3 "Crimson Text", serif; }
.reservoir__edge { position: absolute; bottom: 0; left: 0; right: 0; height: 1px; background: linear-gradient(to right, transparent, rgba(60, 55, 48, .4) 15%, rgba(80, 70, 55, .5) 50%, rgba(60, 55, 48, .4) 85%, transparent); }
.reservoir__orbs {
  position: relative; width: 100%; height: 140px; overflow: hidden; border-radius: 6px; border: 1px solid rgba(60, 50, 40, .3);
  background: linear-gradient(180deg, rgba(0, 0, 0, .15) 0%, rgba(0, 0, 0, .25) 100%);
  box-shadow: inset 0 2px 8px rgba(0, 0, 0, .3), inset 0 -1px 0 rgba(80, 70, 60, .1);
}
.reservoir__empty { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 4px; color: rgba(140, 125, 108, .8); text-align: center; }
.reservoir__empty span { font-size: 1.5rem; opacity: .5; }
.reservoir__empty p { margin: 0; font: italic 1rem/1.3 "Crimson Text", serif; }
.reservoir__empty code { color: #f1e2cc; font-style: normal; }
.vaal-orb { position: relative; width: 44px; height: 44px; padding: 0; background: transparent; border: none; cursor: grab; transition: filter .3s ease, opacity .3s ease; }
.vaal-orb--physics { position: absolute; top: 0; left: 0; will-change: transform; }
.vaal-orb:active { cursor: grabbing; }
.vaal-orb--disabled { opacity: .35; cursor: not-allowed; filter: grayscale(.6) brightness(.7); }
.vaal-orb--dragging { opacity: .3; }
.vaal-orb:not(.vaal-orb--disabled):hover { filter: drop-shadow(0 0 12px rgba(180, 50, 50, .7)) drop-shadow(0 4px 8px rgba(0, 0, 0, .6)); }
.vaal-orb__image { width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 2px 4px rgba(0, 0, 0, .5)); transition: transform .3s cubic-bezier(.4, 0, .2, 1); user-select: none; }
.vaal-orb--floating {
  position: fixed; width: 64px; height: 64px; z-index: 10000; pointer-events: none; will-change: transform, left, top;
  filter: drop-shadow(0 0 15px rgba(180, 50, 50, .6)) drop-shadow(0 8px 16px rgba(0, 0, 0, .6));
}
.vaal-orb--floating .vaal-orb__image { transform: scale(1.1); }
.vaal-orb--over-card { filter: drop-shadow(0 0 25px rgba(200, 50, 50, .8)) drop-shadow(0 0 50px rgba(180, 40, 40, .5)) drop-shadow(0 12px 24px rgba(0, 0, 0, .7)); }
.vaal-orb--over-card .vaal-orb__image { animation: reservoir-pulse .4s ease-in-out infinite; }
@keyframes reservoir-pulse { 0%, 100% { transform: scale(1.3); } 50% { transform: scale(1.4); } }
/* The world darkens a little while the orb hangs over its target, as on the Altar. */
.reservoir__darkness { position: fixed; inset: 0; z-index: 45; pointer-events: none; opacity: 0; transition: opacity .4s ease; background: radial-gradient(ellipse at center, transparent 30%, rgba(0, 0, 0, .55) 100%); }
.reservoir__darkness--active { opacity: 1; }
</style>
