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

const available = ref(false)
const slot = ref<HTMLElement>()
const failed = ref(false)
let frame = 0
let alive = false
let resize: ResizeObserver | undefined
let dialogs: MutationObserver | undefined
let invoke: DesktopWindow['__TAURI__']
let last = ''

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
  <RunicBox v-if="available" padding="sm" :wear="false" class="admin-panel">
    <div ref="slot" class="desktop-bot-slot">
      <p v-if="failed" class="admin-muted" role="status">Les commandes locales sont indisponibles.</p>
    </div>
  </RunicBox>
</template>

<style scoped>
.desktop-bot-slot { min-width: 0; height: 314px; }
</style>
