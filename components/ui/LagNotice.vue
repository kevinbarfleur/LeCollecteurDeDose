<script setup lang="ts">
// A small note in the bottom left corner, on every page of the site: some pages may lag on some
// machines, and it is being worked on. Closed once, it
// stays closed in this browser. Shown after the page is mounted only (the choice lives in the
// browser), with no motion of its own, so as to cost nothing.
const { t } = useI18n()
const route = useRoute()
const STORAGE_KEY = 'collector.lag-notice.closed'
const open = ref(false)
// Pages where it has no place: the waiting room and the maintenance page
const hidden = computed(() => route.path.startsWith('/bientot') || route.path.startsWith('/maintenance'))

onMounted(() => {
  try { open.value = localStorage.getItem(STORAGE_KEY) !== '1' } catch { open.value = true }
})
function close() {
  open.value = false
  try { localStorage.setItem(STORAGE_KEY, '1') } catch { /* private browsing: closed for this visit */ }
}
</script>

<template>
  <aside v-if="open && !hidden" class="lag-notice" role="note" :aria-label="t('common.lagNotice.title')">
    <button type="button" class="lag-notice__close" :aria-label="t('common.close')" @click="close">✕</button>
    <p class="lag-notice__title">{{ t('common.lagNotice.title') }}</p>
    <p class="lag-notice__text">{{ t('common.lagNotice.text') }}</p>
  </aside>
</template>

<style scoped>
.lag-notice {
  position: fixed;
  z-index: 900;
  left: 16px;
  bottom: 16px;
  width: min(320px, calc(100vw - 32px));
  padding: 12px 34px 12px 14px;
  border: 1px solid rgba(200, 149, 90, 0.45);
  border-radius: 4px;
  background: linear-gradient(180deg, rgba(26, 22, 18, 0.97), rgba(14, 12, 10, 0.97));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.6), inset 0 0 0 1px rgba(0, 0, 0, 0.8);
  color: var(--text-strong, #ece3d3);
  font-family: "Crimson Text", Georgia, serif;
}

.lag-notice__title {
  margin: 0;
  color: #daa158;
  font: 700 0.74rem/1.3 Cinzel, Georgia, serif;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.lag-notice__text {
  margin: 6px 0 0;
  color: #cdbb9c;
  font-size: 0.98rem;
  line-height: 1.4;
}

.lag-notice__close {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 50%;
  background: none;
  color: #9c8268;
  font-size: 0.85rem;
  cursor: pointer;
}

.lag-notice__close:hover,
.lag-notice__close:focus-visible {
  background: rgba(200, 149, 90, 0.15);
  color: #f0d9b5;
  outline: none;
}
</style>
