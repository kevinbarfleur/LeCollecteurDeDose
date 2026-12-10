<script setup lang="ts">
type Placement = {
  left: number
  top: number
  width: number
  height: number
  toolbarBottom: number
  ratio: number
}
type DesktopWindow = Window & {
  __COLLECTEUR_BOT_PANEL__?: boolean
  __TAURI__?: { core: { invoke: (command: string, args: { placement: Placement | null }) => Promise<unknown> } }
}

const { t } = useI18n()
const available = ref(false)
const slot = ref<HTMLElement>()
const failed = ref(false)
const minimumHeight = 370
const maximumHeight = 780
const height = ref(490)
const storageKey = 'collecteur.desktop.bot-panel-height'
let drag: { pointer: number; y: number; height: number } | undefined
let frame = 0
let alive = false
let resize: ResizeObserver | undefined
let dialogs: MutationObserver | undefined
let invoke: DesktopWindow['__TAURI__']
let last = ''

function changeHeight(value: number) {
  height.value = Math.max(minimumHeight, Math.min(maximumHeight, Math.round(value)))
}

function saveHeight() {
  try { localStorage.setItem(storageKey, String(height.value)) } catch {}
}

function beginResize(event: PointerEvent) {
  if (event.button !== 0) return
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  drag = { pointer: event.pointerId, y: event.clientY, height: height.value }
  event.preventDefault()
}

function resizeWithPointer(event: PointerEvent) {
  if (!drag || drag.pointer !== event.pointerId) return
  changeHeight(drag.height + event.clientY - drag.y)
}

function finishResize(event: PointerEvent) {
  if (drag?.pointer !== event.pointerId) return
  drag = undefined
  saveHeight()
}

function resizeWithKeyboard(event: KeyboardEvent) {
  const steps: Record<string, number> = {
    ArrowUp: height.value - 24, ArrowDown: height.value + 24, Home: minimumHeight, End: maximumHeight,
  }
  if (!Object.hasOwn(steps, event.key)) return
  event.preventDefault()
  changeHeight(steps[event.key]!)
  saveHeight()
}

function send(placement: Placement | null) {
  const key = JSON.stringify(placement)
  if (key === last) return
  last = key
  void invoke?.core.invoke('place_desktop_bot', { placement }).then(() => {
    if (alive) failed.value = false
  }).catch(() => {
    if (alive) failed.value = true
  })
}

function place() {
  frame = 0
  if (!alive || !slot.value || document.hidden || document.querySelector('.season-admin dialog[open]')) {
    send(null)
    return
  }
  const { top, left, width, height } = slot.value.getBoundingClientRect()
  const toolbar = document.querySelector('.admin-shell__bar')
  const toolbarBottom = toolbar ? toolbar.getBoundingClientRect().bottom + 10 : 0
  send({ top, left, width, height, toolbarBottom, ratio: window.devicePixelRatio })
}

function schedule() {
  if (alive && !frame) frame = requestAnimationFrame(place)
}

onMounted(async () => {
  const desktop = window as DesktopWindow
  if (!desktop.__COLLECTEUR_BOT_PANEL__ || !desktop.__TAURI__?.core) return
  try {
    const saved = Number(localStorage.getItem(storageKey))
    if (Number.isFinite(saved) && saved > 0) changeHeight(saved)
  } catch {}
  invoke = desktop.__TAURI__
  alive = true
  available.value = true
  await nextTick()
  if (!alive || !slot.value) return
  resize = new ResizeObserver(schedule)
  resize.observe(slot.value)
  if (slot.value.parentElement) resize.observe(slot.value.parentElement)
  const admin = slot.value.closest('.season-admin')
  if (admin) {
    resize.observe(admin)
    dialogs = new MutationObserver(schedule)
    dialogs.observe(admin, { attributes: true, subtree: true, attributeFilter: ['open'] })
  }
  window.addEventListener('scroll', schedule, { capture: true, passive: true })
  window.addEventListener('resize', schedule)
  document.addEventListener('visibilitychange', schedule)
  schedule()
})

onBeforeUnmount(() => {
  if (!alive) return
  alive = false
  cancelAnimationFrame(frame)
  resize?.disconnect()
  dialogs?.disconnect()
  window.removeEventListener('scroll', schedule, true)
  window.removeEventListener('resize', schedule)
  document.removeEventListener('visibilitychange', schedule)
  send(null)
})
</script>

<template>
  <p v-if="!available" class="admin-muted desktop-bot-elsewhere">{{ t('adminEvents.desktop.elsewhere') }}</p>
  <RunicBox v-else padding="sm" :wear="false" class="admin-panel">
    <div ref="slot" class="desktop-bot-slot" :style="{ height: height + 'px' }">
      <p v-if="failed" class="admin-muted" role="status">{{ t('adminEvents.desktop.unavailable') }}</p>
    </div>
    <div class="desktop-bot-resize" role="separator" aria-orientation="horizontal" tabindex="0"
      :aria-label="t('adminEvents.desktop.resize')" :aria-valuemin="minimumHeight"
      :aria-valuemax="maximumHeight" :aria-valuenow="height"
      @pointerdown="beginResize" @pointermove="resizeWithPointer" @lostpointercapture="finishResize"
      @keydown="resizeWithKeyboard" />
  </RunicBox>
</template>

<style scoped>
.desktop-bot-slot { min-width: 0; }
.desktop-bot-resize {
  display: grid;
  justify-items: center;
  align-items: center;
  min-height: 21px;
  margin-top: -6px;
  border-top: 1px solid #85634566;
  cursor: ns-resize;
  touch-action: none;
}
.desktop-bot-resize::after {
  content: '';
  width: 38px;
  height: 5px;
  border-block: 1px solid #a87b53;
}
.desktop-bot-resize:is(:hover, :focus-visible) { background: #d7a77312; }
</style>
