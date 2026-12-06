<script setup lang="ts">
// Under the Altar: before the orb, what the Vaal will take from the gauge; after it, what it took.
// Lisible without colour or motion; nothing at all while the gauge is off or not started.
import type { NoBallsDrop } from '~/types/noBalls'
import { levelName, levelOf, projectedDrop, shownPoints } from '~/utils/noBalls'

const props = defineProps<{ selected: boolean, demo?: boolean, verdict: boolean, drop?: NoBallsDrop | null, orbs: number }>()
const { status, visible } = useNoBalls()

const projection = computed(() => status.value ? projectedDrop(status.value) : undefined)
const result = computed(() => {
  if (!props.drop || !status.value) return undefined
  const before = shownPoints(props.drop.before), after = shownPoints(props.drop.after)
  return { after, drop: before - after, level: levelOf(after, status.value.thresholds) }
})
const transition = (from: number, to: number) => from === to ? levelName(from) : `${levelName(from)} → ${levelName(to).replace('No Balls ', '')}`
</script>

<template>
  <div v-if="visible && status" class="nb-note" role="status" aria-live="polite">
    <p v-if="demo" v-show="selected" class="nb-note__hint">Essai · ta jauge No Balls ne change pas.</p>
    <p v-else-if="verdict && result" class="nb-note__verdict">
      {{ levelName(result.level) }} · {{ result.after }} / 100 ·
      <template v-if="result.drop > 0">−{{ result.drop }} point{{ result.drop > 1 ? 's' : '' }}</template>
      <template v-else>la jauge était déjà à zéro</template>
    </p>
    <template v-else-if="selected && !verdict && status.started && status.open">
      <p v-if="orbs < 1" class="nb-note__hint">Il te faut une orbe : tape <code>!vaals</code> dans le chat.</p>
      <div v-else-if="projection" class="nb-note__projection">
        <p class="nb-note__levels">{{ transition(projection.levelBefore, projection.levelAfter) }}</p>
        <p class="nb-note__points"><span>{{ projection.before }}</span> → <strong>{{ projection.after }}</strong> <em>points</em></p>
        <p v-if="projection.drop > 0" class="nb-note__debit">−{{ projection.drop }} point{{ projection.drop > 1 ? 's' : '' }}, même en cas de destruction.</p>
        <p v-else class="nb-note__debit">Ta jauge est déjà à zéro : la Vaal ne retire rien.</p>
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
