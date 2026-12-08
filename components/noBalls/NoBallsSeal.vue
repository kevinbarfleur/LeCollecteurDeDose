<script setup lang="ts">
// The seal of the Coffre: level and points at a glance; its detail opens on hover (desktop) or
// on touch (a sheet over a veil on mobile). Hidden entirely while the admin keeps the gauge off.
import NoBallsDetail from '~/components/noBalls/NoBallsDetail.vue'
import NoBallsGauge from '~/components/noBalls/NoBallsGauge.vue'
import { levelName, shownPoints } from '~/utils/noBalls'

const { status, lastRitual, visible, refresh } = useNoBalls()
const { t } = useI18n()
const open = ref(false)
const root = ref<HTMLElement>()
let closing: ReturnType<typeof setTimeout> | undefined
// The ritual of this visit is told once, the first time the player reads the seal after it.
const ritual = ref(lastRitual.value && Date.now() - lastRitual.value.at < 30 * 60_000 ? { ...lastRitual.value } : null)

onMounted(() => {
  void refresh()
  const timer = setInterval(refresh, 5 * 60_000)
  onBeforeUnmount(() => clearInterval(timer))
})

const hover = () => import.meta.client && window.matchMedia('(hover: hover) and (min-width: 761px)').matches
// The detail lives on the body, so no column of the page can clip it; it is placed beside the seal.
const place = ref({ left: 0, top: 0 })
function measure() {
  const box = root.value?.getBoundingClientRect()
  if (box) place.value = { left: box.right + window.scrollX - 28, top: box.top + window.scrollY - 64 }
}
function show() { measure(); open.value = true }
function enter() { if (!hover()) return; clearTimeout(closing); show() }
function leave() { if (!hover()) return; closing = setTimeout(close, 180) }
function close() {
  open.value = false
  if (ritual.value) { ritual.value = null; lastRitual.value = null }
}
function onKey(event: KeyboardEvent) { if (event.key === 'Escape') close() }
</script>

<template>
  <div v-if="visible && status" ref="root" class="nb-seal" @mouseenter="enter" @mouseleave="leave" @keydown="onKey">
    <button type="button" class="nb-seal__button" :aria-expanded="open" aria-haspopup="dialog"
      :aria-label="t('noBalls.seal.label', { level: status.started ? levelName(t, status.level) : t('noBalls.seal.waiting'), points: shownPoints(status.points) })"
      @click="open ? close() : show()">
      <span class="nb-seal__row">
        <strong>{{ status.started ? levelName(t, status.level) : t('noBalls.short') }}</strong>
        <span v-if="status.started"><b>{{ shownPoints(status.points) }}</b> / 100</span>
        <span v-else class="nb-seal__wait">{{ t('noBalls.seal.waiting') }}</span>
      </span>
      <NoBallsGauge :points="status.points" :thresholds="status.thresholds" :paused="!status.open || !status.started" />
      <span v-if="status.started && !status.open" class="nb-seal__pause">{{ t('noBalls.seal.paused') }}</span>
    </button>

    <Teleport to="body">
      <Transition name="nb-pop">
        <div v-if="open" class="nb-seal__layer" :style="{ left: place.left + 'px', top: place.top + 'px' }"
          @mouseenter="enter" @mouseleave="leave" @keydown="onKey">
          <div class="nb-seal__veil" aria-hidden="true" @click="close" />
          <div class="nb-seal__popover">
            <NoBallsDetail :status="status" :ritual="ritual" @close="close" />
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.nb-seal { position: relative; width: 100%; max-width: 200px; margin-top: .35rem; }
.nb-seal__button {
  display: grid; gap: 2px; width: 100%; padding: 0; color: inherit; background: none; border: 0; text-align: left; cursor: pointer;
}
.nb-seal__row { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.nb-seal__row strong { color: #e4a57c; font: 700 .78rem/1 "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; }
.nb-seal__row span { color: #a8977f; font-size: .78rem; white-space: nowrap; }
.nb-seal__row b { color: #f1e2cc; font-size: .95rem; }
.nb-seal__wait { font-style: italic; }
.nb-seal__pause { color: #a8977f; font-size: .72rem; font-style: italic; }
.nb-seal__button:hover strong, .nb-seal__button:focus-visible strong { color: #ffc690; }
.nb-seal__button:focus-visible { outline: 1px solid #c48a5a; outline-offset: 4px; }

.nb-seal__layer { position: absolute; z-index: 60; }
.nb-seal__veil { display: none; }
.nb-seal__popover { position: relative; width: 392px; }
.nb-seal__popover::before {
  content: ""; position: absolute; left: -7px; top: 78px; width: 12px; height: 12px;
  background: #211914; border-left: 1px solid #6e5134; border-bottom: 1px solid #6e5134; transform: rotate(45deg);
}

.nb-pop-enter-active, .nb-pop-leave-active { transition: opacity .16s ease, transform .16s ease; }
.nb-pop-enter-from, .nb-pop-leave-to { opacity: 0; transform: translateX(-4px); }

@media (max-width: 760px) {
  .nb-seal { max-width: none; }
  .nb-seal__layer { position: fixed; inset: 0 !important; display: grid; place-items: center; padding: 16px; z-index: 1000; }
  .nb-seal__veil { display: block; position: absolute; inset: 0; background: rgba(6, 4, 3, .72); backdrop-filter: blur(2px); }
  .nb-seal__popover { width: min(392px, 100%); }
  .nb-seal__popover::before { display: none; }
  .nb-pop-enter-from, .nb-pop-leave-to { transform: translateY(8px); }
}
@media (prefers-reduced-motion: reduce) { .nb-pop-enter-active, .nb-pop-leave-active { transition: none; } }
</style>
