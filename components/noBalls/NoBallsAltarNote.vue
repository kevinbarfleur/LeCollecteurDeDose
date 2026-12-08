<script setup lang="ts">
// Under the Altar: before the orb, what the Vaal will take from the gauge; after it, what it took.
// Lisible without colour or motion; nothing at all while the gauge is off or not started.
import type { NoBallsDrop } from '~/types/noBalls'
import { levelName, levelOf, levelShort, projectedDrop, shownPoints } from '~/utils/noBalls'

const props = defineProps<{ selected: boolean, demo?: boolean, verdict: boolean, drop?: NoBallsDrop | null, orbs: number }>()
const { status, visible } = useNoBalls()
const { t } = useI18n()

const projection = computed(() => status.value ? projectedDrop(status.value) : undefined)
const result = computed(() => {
  if (!props.drop || !status.value) return undefined
  const before = shownPoints(props.drop.before), after = shownPoints(props.drop.after)
  return { after, drop: before - after, level: levelOf(after, status.value.thresholds) }
})
const transition = (from: number, to: number) => from === to ? levelName(t, from) : t('noBalls.note.transition', { from: levelName(t, from), to: levelShort(t, to) })
</script>

<template>
  <div v-if="visible && status" class="nb-note" role="status" aria-live="polite">
    <p v-if="demo" v-show="selected" class="nb-note__hint">{{ t('noBalls.note.demo') }}</p>
    <p v-else-if="verdict && result" class="nb-note__verdict">
      <template v-if="result.drop > 0">{{ t('noBalls.note.verdict', { level: levelName(t, result.level), points: result.after, count: result.drop }, result.drop) }}</template>
      <template v-else>{{ t('noBalls.note.verdictEmpty', { level: levelName(t, result.level), points: result.after }) }}</template>
    </p>
    <template v-else-if="selected && !verdict && status.started && status.open">
      <i18n-t scope="global" v-if="orbs < 1" keypath="noBalls.note.needOrb" tag="p" class="nb-note__hint">
        <template #command><code>{{ t('altar.season.vaalsCommand') }}</code></template>
      </i18n-t>
      <div v-else-if="projection" class="nb-note__projection">
        <p class="nb-note__levels">{{ transition(projection.levelBefore, projection.levelAfter) }}</p>
        <i18n-t scope="global" keypath="noBalls.note.points" tag="p" class="nb-note__points">
          <template #before><span>{{ projection.before }}</span></template>
          <template #after><strong>{{ projection.after }}</strong></template>
          <template #unit><em>{{ t('noBalls.note.unit') }}</em></template>
        </i18n-t>
        <p v-if="projection.drop > 0" class="nb-note__debit">{{ t('noBalls.note.debit', { count: projection.drop }, projection.drop) }}</p>
        <p v-else class="nb-note__debit">{{ t('noBalls.note.debitNone') }}</p>
      </div>
    </template>
  </div>
</template>

<style scoped>
.nb-note { display: grid; justify-items: center; min-height: 0; margin-top: 10px; text-align: center; }
.nb-note p { margin: 0; }
.nb-note__projection { display: grid; gap: 4px; justify-items: center; width: min(300px, 100%); }
.nb-note__levels {
  display: flex; align-items: center; gap: 10px; width: 100%; color: #e4a57c;
  font: 700 .78rem/1 "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase; white-space: nowrap;
}
.nb-note__levels::before, .nb-note__levels::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, transparent, #7a5638); }
.nb-note__levels::after { background: linear-gradient(90deg, #7a5638, transparent); }
.nb-note__points { color: #b8a68e; font: 600 1.2rem/1.2 "Cinzel", serif; }
.nb-note__points strong { color: #f1e2cc; }
.nb-note__points em { font: italic 400 .9rem/1 Georgia, serif; }
.nb-note__debit, .nb-note__hint { color: #cdbca5; font-size: .9rem; }
.nb-note__hint code { color: #f1e2cc; }
.nb-note__verdict {
  display: flex; align-items: center; gap: 10px; width: min(320px, 100%); color: #cdbca5; font-size: .9rem; white-space: nowrap;
}
.nb-note__verdict::before, .nb-note__verdict::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, transparent, #7a5638); }
.nb-note__verdict::after { background: linear-gradient(90deg, #7a5638, transparent); }
</style>
