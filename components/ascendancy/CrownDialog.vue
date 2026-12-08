<script setup lang="ts">
// Taking a crown in the Labyrinth: the seal of the ascendancy lit in its colour, its name and
// what it gives, then a short ledger of what the choice costs (the price, what is left, the power
// given up) and two clear answers. Escape or the veil says "not yet".
import type { AscendancyId } from '~/types/ascendancy'
import { ascendancyById } from '~/utils/ascendancies'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'

const props = defineProps<{
  id: AscendancyId
  /** The ascendancy worn, given up by the change (none: the first choice, free). */
  worn: AscendancyId | null
  cost: number
  orbs: number
  /** A Karui shield standing, lost with the change. */
  shieldLost?: boolean
}>()
const emit = defineEmits<{ confirm: [], cancel: [] }>()

const { t } = useI18n()
const info = computed(() => ascendancyById[props.id])
const previous = computed(() => props.worn ? ascendancyById[props.worn] : null)
const accept = ref<HTMLElement>()
function onKey(event: KeyboardEvent) { if (event.key === 'Escape') emit('cancel') }
onMounted(() => {
  document.addEventListener('keydown', onKey)
  nextTick(() => accept.value?.querySelector<HTMLElement>('button, a')?.focus())
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="crown" role="dialog" aria-modal="true" aria-labelledby="crown-title" :style="{ '--hue': info.hue }">
      <div class="crown__veil" @click="emit('cancel')" />
      <RunicBox padding="lg" class="crown__card">
        <header class="crown__head">
          <AscendancyEmblem :id="id" :size="92" class="crown__emblem" />
          <p class="crown__eyebrow">{{ previous ? t('ascendancy.crown.change') : t('ascendancy.crown.take') }}</p>
          <h2 id="crown-title" class="crown__name">{{ t(info.nameKey) }}</h2>
          <p class="crown__epithet">{{ t(info.epithetKey) }}</p>
        </header>
        <RunicDivider variant="accent" />
        <p class="crown__power">{{ t(info.powerKey) }}</p>

        <dl class="crown__ledger">
          <div class="crown__entry">
            <dt>{{ t('ascendancy.crown.price') }}</dt>
            <dd v-if="previous"><i class="crown__gem" aria-hidden="true" /><b>{{ t('ascendancy.crown.cost', { cost }) }}</b><small>{{ t('ascendancy.crown.left', { left: orbs - cost }) }}</small></dd>
            <dd v-else><b>{{ t('ascendancy.crown.free') }}</b><small>{{ t('ascendancy.crown.freeNote', { cost }) }}</small></dd>
          </div>
          <div v-if="previous" class="crown__entry">
            <dt>{{ t('ascendancy.crown.leaving') }}</dt>
            <dd><b class="crown__worn"><AscendancyEmblem :id="previous.id" :size="22" />{{ t(previous.nameKey) }}</b><small>{{ shieldLost ? t('ascendancy.crown.leavingPowerAndShield') : t('ascendancy.crown.leavingPower') }}</small></dd>
          </div>
          <div v-if="previous" class="crown__entry">
            <dt>{{ t('ascendancy.crown.comeBack') }}</dt>
            <dd><small>{{ t('ascendancy.crown.comeBackNote') }}</small></dd>
          </div>
        </dl>

        <div ref="accept" class="crown__actions">
          <RunicButton variant="secondary" @click="emit('cancel')">{{ t('ascendancy.crown.notYet') }}</RunicButton>
          <RunicButton @click="emit('confirm')">{{ previous ? t('ascendancy.crown.confirmChange', { cost }) : t('ascendancy.crown.confirmTake') }}</RunicButton>
        </div>
      </RunicBox>
    </div>
  </Teleport>
</template>

<style scoped>
.crown { position: fixed; inset: 0; z-index: 1200; display: grid; place-items: center; padding: 20px; font-family: "Crimson Text", Georgia, serif; }
.crown__veil { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 40%, rgba(10, 6, 5, .62), rgba(4, 3, 3, .9)); backdrop-filter: blur(3px); animation: crown-fade .35s ease both; }
.crown__card { width: min(560px, 100%) !important; animation: crown-rise .5s cubic-bezier(.2, .8, .2, 1) both; }
.crown__card :deep(.runic-box__content) { display: grid; justify-items: center; text-align: center; }
.crown__head { display: grid; justify-items: center; gap: 2px; }
.crown__emblem { margin-bottom: 10px; filter: drop-shadow(0 0 22px color-mix(in srgb, var(--hue) 45%, transparent)); }
.crown__worn { display: inline-flex; align-items: center; gap: 7px; }
.crown__eyebrow { margin: 0; color: color-mix(in srgb, var(--hue) 55%, #e0b77e); font: 700 .72rem/1 "Cinzel", serif; letter-spacing: .24em; text-transform: uppercase; }
.crown__name { margin: 10px 0 0; color: #f6e8d2; font: 700 clamp(1.6rem, 4vw, 2.1rem)/1.1 "Cinzel", serif; letter-spacing: .04em;
  text-shadow: 0 0 22px color-mix(in srgb, var(--hue) 40%, transparent), 0 2px 4px #000; }
.crown__epithet { margin: 4px 0 0; color: #b8a68e; font: italic 1.1rem/1.2 "Crimson Text", Georgia, serif; }
.crown__card :deep(.runic-divider) { width: 72%; margin: 18px auto 16px; }
.crown__power { margin: 0; max-width: 42ch; color: #e6d6bf; font: italic 1.12rem/1.5 "Crimson Text", Georgia, serif; }
.crown__ledger { display: grid; width: 100%; margin: 22px 0 26px; padding: 0; border-top: 1px solid rgba(120, 90, 60, .25); }
.crown__entry { display: grid; grid-template-columns: 104px 1fr; align-items: baseline; gap: 16px; padding: 12px 4px; border-bottom: 1px solid rgba(120, 90, 60, .25); text-align: left; }
.crown__entry dt { color: #9a8670; font: 700 .68rem/1.6 "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.crown__entry dd { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 0; }
.crown__entry b { color: #f1e2cc; font: 700 1rem/1.3 "Cinzel", serif; letter-spacing: .03em; }
.crown__entry small { color: #a8977f; font: italic .98rem/1.3 "Crimson Text", Georgia, serif; }
.crown__gem { width: 10px; height: 10px; transform: rotate(45deg); background: radial-gradient(circle at 35% 35%, #ff8a6a, #a0141a 60%, #3a0608); box-shadow: 0 0 10px rgba(255, 60, 40, .6); }
/* The two answers side by side, of equal width. */
.crown__actions { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; width: 100%; }
.crown__actions :deep(.runic-button) { width: 100%; justify-content: center; }
@keyframes crown-fade { from { opacity: 0; } }
@keyframes crown-rise { from { opacity: 0; transform: translateY(14px) scale(.97); } }
@media (max-width: 480px) { .crown__entry { grid-template-columns: 1fr; gap: 2px; } .crown__actions { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .crown__card, .crown__veil { animation: none; } }
</style>
