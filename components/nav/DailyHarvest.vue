<script setup lang="ts">
// The day's harvest, in the top bar beside the orbs and the cards: whether the chat still gives the
// player boosters or orbs today (!loot, or !boosters and !vaals). A round seal, an ember lit while
// something waits; a click tells what is left, the command, and when the next day begins (chosen
// on design/recolte-et-avatars.design, December 16, 2026). The counts are the database's
// (collector.daily_harvest, db/neon/040).
import type { DailyHarvest } from '~/types/nav'

const props = defineProps<{ daily: DailyHarvest, /** Opened at once (the atelier). */ open?: boolean
  /** In the bar: the harvest is read again, since it changes in the chat, not on the site. */ live?: boolean }>()
const { t } = useI18n()
const opened = ref(Boolean(props.open))
const root = ref<HTMLElement | null>(null)

const boosters = computed(() => props.daily.boostersOpen ? props.daily.boosters : 0)
const orbs = computed(() => props.daily.vaalsOpen ? props.daily.orbs : 0)
const closed = computed(() => !props.daily.boostersOpen && !props.daily.vaalsOpen)
const waiting = computed(() => boosters.value > 0 || orbs.value > 0)

// When the next day begins, as « dans 3 h 12 », kept current while the panel is open
const now = ref(Date.now())
let tick: ReturnType<typeof setInterval> | undefined
watch(opened, value => {
  clearInterval(tick)
  if (value && import.meta.client) { now.value = Date.now(); tick = setInterval(() => { now.value = Date.now() }, 30_000) }
}, { immediate: true })
onBeforeUnmount(() => clearInterval(tick))
const until = computed(() => {
  const minutes = Math.max(1, Math.ceil((Date.parse(props.daily.resetAt) - now.value) / 60_000))
  const hours = Math.floor(minutes / 60)
  return hours ? t('nav.harvest.inHours', { hours, minutes: String(minutes % 60).padStart(2, '0') }) : t('nav.harvest.inMinutes', { minutes }, minutes)
})
const summary = computed(() => closed.value ? t('nav.harvest.closed')
  : waiting.value ? t('nav.harvest.waiting') : t('nav.harvest.done', { until: until.value }))

// A claim happens in the chat: the bar reads the harvest again when the player comes back to the tab,
// every two minutes while they look at it, and when the next day begins.
const { refresh } = useNavState()
let poll: ReturnType<typeof setInterval> | undefined
let dawn: ReturnType<typeof setTimeout> | undefined
const onVisible = () => { if (!document.hidden) void refresh() }
watch(() => props.daily.resetAt, resetAt => {
  if (!import.meta.client) return
  clearTimeout(dawn)
  const wait = Date.parse(resetAt) - Date.now() + 5_000
  if (props.live && wait > 0 && wait < 2 ** 31 - 1) dawn = setTimeout(() => void refresh(), wait)
}, { immediate: true })
onMounted(() => {
  if (!props.live) return
  document.addEventListener('visibilitychange', onVisible)
  poll = setInterval(() => { if (!document.hidden) void refresh() }, 120_000)
})
onBeforeUnmount(() => {
  clearInterval(poll)
  clearTimeout(dawn)
  document.removeEventListener('visibilitychange', onVisible)
})

function onOutside(event: PointerEvent) {
  if (opened.value && !root.value?.contains(event.target as Node)) opened.value = false
}
onMounted(() => document.addEventListener('pointerdown', onOutside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside))
</script>

<template>
  <div ref="root" class="harvest" :class="{ 'is-waiting': waiting, 'is-closed': closed }" @keydown.esc="opened = false">
    <button type="button" class="harvest__toggle" :aria-expanded="opened" aria-controls="nav-harvest" :title="summary" @click="opened = !opened">
      <span class="harvest__seal" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M7 8.5c0-2 1.6-3.5 3.4-3.5h3.2C15.4 5 17 6.5 17 8.5M5.5 9h13l-1.3 9.4a2 2 0 0 1-2 1.6H8.8a2 2 0 0 1-2-1.6L5.5 9Z" /><path d="M9.5 13h5" /></svg>
        <i v-if="waiting" class="harvest__ember" />
      </span>
      <span class="sr-only">{{ summary }}</span>
    </button>
    <Transition name="harvest">
      <div v-if="opened" id="nav-harvest" class="harvest__panel" role="dialog" :aria-label="t('nav.harvest.title')">
        <p class="harvest__title">{{ t('nav.harvest.title') }}</p>
        <ul class="harvest__lines">
          <li :class="{ 'is-lit': boosters > 0 }">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.5h10l-1 2 1 2-1 2 1 2-1 2 1 2-1 2H5l1-2-1-2 1-2-1-2 1-2-1-2 1-2-1-2Z" /></svg>
            <span>{{ t('nav.harvest.boosters') }}</span>
            <b>{{ !daily.boostersOpen ? t('nav.harvest.off') : boosters ? t('nav.harvest.boostersLeft', { count: boosters }, boosters) : t('nav.harvest.boostersTaken') }}</b>
          </li>
          <li :class="{ 'is-lit': orbs > 0 }">
            <img src="/images/vaal-risitas.png" alt="" aria-hidden="true">
            <span>{{ t('nav.harvest.orbs') }}</span>
            <b>{{ !daily.vaalsOpen ? t('nav.harvest.off') : orbs ? t('nav.harvest.orbsLeft', { count: orbs }, orbs) : t('nav.harvest.orbsTaken') }}</b>
          </li>
        </ul>
        <p v-if="waiting" class="harvest__hint">
          <i18n-t scope="global" keypath="nav.harvest.hint"><template #command><code>{{ t('nav.harvest.command') }}</code></template></i18n-t>
        </p>
        <p v-else-if="!closed" class="harvest__hint">{{ t('nav.harvest.next', { until }) }}</p>
        <p v-else class="harvest__hint">{{ t('nav.harvest.closed') }}</p>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.harvest { position: relative; }
/* A round seal, an ember while something waits */
.harvest__toggle { display: flex; align-items: center; justify-content: center; width: 38px; height: 38px; padding: 0; border: 1px solid rgba(201, 122, 58, 0.3); border-radius: 50%; background: rgba(10, 8, 7, 0.55); cursor: pointer; }
.harvest__toggle:focus-visible { outline: 2px solid #c97a3a; outline-offset: 2px; }
.harvest__seal { position: relative; display: grid; place-items: center; }
.harvest__seal svg { width: 22px; fill: none; stroke: #8f8270; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.harvest.is-waiting .harvest__toggle { border-color: rgba(230, 130, 60, 0.6); }
.harvest.is-waiting .harvest__seal svg { stroke: #f0cf9a; filter: drop-shadow(0 0 5px rgba(230, 120, 60, 0.6)); }
.harvest__ember { position: absolute; top: -5px; right: -7px; width: 9px; height: 9px; border-radius: 50%; background: #ff8a3d; box-shadow: 0 0 8px 2px rgba(255, 120, 50, 0.75); animation: harvest-ember 2.4s ease-in-out infinite; }
@keyframes harvest-ember { 50% { box-shadow: 0 0 3px 1px rgba(255, 120, 50, 0.45); } }
@media (prefers-reduced-motion: reduce) { .harvest__ember { animation: none; } }

/* The panel: what is left, the command, the next day */
.harvest__panel {
  position: absolute; z-index: 5; top: calc(100% + 6px); right: 0; width: 280px; padding: 12px 14px;
  border: 1px solid rgba(120, 90, 60, 0.45); border-radius: 4px; background: linear-gradient(180deg, #1a1714, #0f0d0b);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.65); text-align: left;
}
.harvest__title { margin: 0 0 8px; color: #c9a26b; font: 700 0.72rem "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.harvest__lines { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.harvest__lines li { display: grid; grid-template-columns: 24px 1fr auto; align-items: center; gap: 8px; color: #8f8270; font: 600 0.98rem "Crimson Text", Georgia, serif; }
.harvest__lines li.is-lit { color: #e8dcc6; }
.harvest__lines svg { width: 18px; justify-self: center; fill: none; stroke: #8f8270; stroke-width: 1.4; stroke-linejoin: round; }
.harvest__lines li.is-lit svg { fill: rgba(230, 140, 70, 0.35); stroke: #f0cf9a; }
.harvest__lines img { width: 22px; height: 22px; object-fit: contain; filter: grayscale(1); opacity: .45; }
.harvest__lines li.is-lit img { filter: none; opacity: 1; }
.harvest__lines b { font: 700 0.82rem "Cinzel", serif; letter-spacing: .03em; }
.harvest__lines li.is-lit b { color: #f0cf9a; }
.harvest__hint { margin: 10px 0 0; padding-top: 9px; border-top: 1px solid rgba(120, 90, 60, 0.3); color: #b8a68e; font: italic 0.98rem/1.35 "Crimson Text", Georgia, serif; }
.harvest__hint code { color: #f0cf9a; font: 700 0.86rem "Cinzel", serif; font-style: normal; }
/* Phone and tablet: as high as the bar's values, the panel under the bar like the account's (AppNav.vue) */
@media (max-width: 1023px) {
  .harvest__toggle { width: 34px; height: 34px; }
  .harvest__panel { position: fixed; top: calc(var(--app-header-height) + 10px); right: 10px; width: min(290px, calc(100vw - 20px)); }
}
.harvest-enter-active, .harvest-leave-active { transition: opacity .18s ease, transform .18s ease; }
.harvest-enter-from, .harvest-leave-to { opacity: 0; transform: translateY(-4px); }
</style>
