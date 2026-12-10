<script setup lang="ts">
// The Labyrinth: the registry gate, the four doors and the power of the ascendancy worn.
// Presentational: the page gives the state and runs the actions (see pages/ascendances.vue).
import type { AscendancyId, AscendancyState } from '~/types/ascendancy'
import AscendancyDoor from '~/components/ascendancy/AscendancyDoor.vue'
import LabyrinthStage from '~/components/ascendancy/LabyrinthStage.vue'
import { ascendancies, ascendancyById } from '~/utils/ascendancies'

const props = defineProps<{ state: AscendancyState, busy?: boolean, error?: string, cardName?: (uid: number) => string, relief?: boolean }>()
const emit = defineEmits<{ choose: [id: AscendancyId] }>()

const { t } = useI18n()
const asking = ref<AscendancyId | null>(null)
// The page is kept alive (pages/ascendances.vue): its dialog, teleported to the body, would stay
// over the next page. Leaving closes it.
onDeactivated(() => { asking.value = null })
const doors = computed(() => ascendancies.map(info => {
  const entry = props.state.ascendancies.find(item => item.id === info.id)
  const state: 'sealed' | 'open' | 'active' = props.state.current === info.id ? 'active' : entry?.unlockedAt ? 'open' : 'sealed'
  return { info, state, feat: entry?.feat ?? { value: 0, target: 1 } }
}))
const price = computed(() => props.state.current ? props.state.changeCost : 0)
// The doors of the 3D Labyrinth: sealed, known, or worn; three sigils for the feat's thirds.
const labyrinthDoors = computed(() => doors.value.map(door => ({
  id: door.info.id, hue: door.info.hue, state: props.state.visible ? door.state : 'sealed' as const,
  trials: door.state !== 'sealed' ? 3 : Math.min(3, Math.floor(Math.min(1, door.feat.value / Math.max(1, door.feat.target)) * 3 + 1e-9)),
})))
const called = ref<AscendancyId | null>(null)
const focus = ref<number | null>(null)
/** A door clicked in the Labyrinth: a known one asks for the crown, the others show their plaque. */
function selectDoor(index: number) {
  const door = doors.value[index]
  if (!door) return
  focus.value = index
  called.value = null
  nextTick(() => { called.value = door.info.id })
  if (props.state.visible && door.state === 'open' && !blocked.value && props.state.orbs >= price.value && !props.busy) asking.value = door.info.id
  else if (door.state === 'active') document.querySelector('.hall__power')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  else document.querySelector(`[data-door="${door.info.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}
const blocked = computed(() => props.state.current && props.state.reprieve
  ? t('ascendancy.hall.blocked') : '')
const percent = (value: number) => `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`
function confirm() {
  if (asking.value) emit('choose', asking.value)
  asking.value = null
}
</script>

<template>
  <div class="hall">
    <RunicHeader :title="t('ascendancy.hall.title')" :subtitle="t('ascendancy.hall.subtitle')" />

    <section v-if="!state.visible" class="hall__gate" :aria-label="t('ascendancy.gate.label')">
      <LabyrinthKeystone class="hall__gate-emblem" />
      <h2>{{ t('ascendancy.gate.title') }}</h2>
      <i18n-t scope="global" keypath="ascendancy.gate.text" tag="p">
        <template #percent><b>{{ percent(state.registryNeeded) }}</b></template>
      </i18n-t>
      <div class="hall__registry" role="img" :aria-label="t('ascendancy.gate.registryLabel', { registry: percent(state.registry), needed: percent(state.registryNeeded) })">
        <span class="hall__registry-bar"><span :style="{ width: Math.min(100, state.registry / state.registryNeeded * 100) + '%' }" /></span>
        <i18n-t scope="global" keypath="ascendancy.gate.registry" tag="span" class="hall__registry-label">
          <template #registry><b>{{ percent(state.registry) }}</b></template>
          <template #needed>{{ percent(state.registryNeeded) }}</template>
        </i18n-t>
      </div>
      <NuxtLink to="/collection" class="hall__link">{{ t('ascendancy.hall.toCollection') }}</NuxtLink>
    </section>

    <template v-else>
      <p class="hall__status">
        <i18n-t scope="global" keypath="ascendancy.status.registry" tag="span"><template #value><b>{{ percent(state.registry) }}</b></template></i18n-t>
        <i18n-t scope="global" keypath="ascendancy.status.orbs" tag="span"><template #value><b>{{ state.orbs }}</b></template></i18n-t>
        <i18n-t scope="global" v-if="state.current" keypath="ascendancy.status.wearing" tag="span">
          <template #name><b>{{ t(ascendancyById[state.current].nameKey) }}</b></template>
          <template #cost>{{ state.changeCost }}</template>
        </i18n-t>
        <i18n-t scope="global" v-else keypath="ascendancy.status.none" tag="span"><template #free><b>{{ t('ascendancy.status.free') }}</b></template></i18n-t>
      </p>
      <p v-if="error" class="hall__error" role="alert">{{ error }}</p>
    </template>

    <LabyrinthStage v-if="relief" :doors="labyrinthDoors" :focus="focus" @select="selectDoor" />

    <div class="hall__doors" :class="{ 'hall__doors--dormant': !state.visible }">
      <AscendancyDoor v-for="door in doors" :id="door.info.id" :key="door.info.id" :state="state.visible ? door.state : 'sealed'"
        :feat="door.feat" :dormant="!state.visible" :bare="relief" :called="called === door.info.id" :data-door="door.info.id"
        @mouseenter="relief && (focus = doors.indexOf(door))">
        <template v-if="state.visible && door.state === 'open'">
          <button type="button" class="hall__choose" :disabled="busy || Boolean(blocked) || state.orbs < price" @click="asking = door.info.id">
            {{ state.current ? t('ascendancy.hall.change', { cost: state.changeCost }) : t('ascendancy.hall.chooseFree') }}
          </button>
          <small v-if="blocked" class="hall__note">{{ blocked }}</small>
          <small v-else-if="state.orbs < price" class="hall__note">{{ t('ascendancy.hall.missing', { missing: price - state.orbs }) }}</small>
        </template>
        <small v-else-if="state.visible && door.state === 'active'" class="hall__note hall__note--active">{{ t('ascendancy.hall.powerBelow') }}</small>
      </AscendancyDoor>
    </div>

    <RunicBox v-if="state.visible && state.current" padding="lg" class="hall__power" role="region"
      :aria-label="t('ascendancy.hall.powerLabel', { name: t(ascendancyById[state.current].nameKey) })">
      <p class="hall__power-eyebrow">{{ t('ascendancy.hall.powerEyebrow') }}</p>
      <h2 class="hall__power-title">{{ t('ascendancy.hall.powerTitle', { name: t(ascendancyById[state.current].nameKey), epithet: t(ascendancyById[state.current].epithetKey) }) }}</h2>
      <slot name="power" />
    </RunicBox>

    <Teleport to="body">
      <div v-if="asking" class="hall__modal" role="dialog" aria-modal="true" aria-labelledby="hall-modal-title" @keydown.esc="asking = null">
        <div class="hall__veil" @click="asking = null" />
        <div class="hall__dialog">
          <p class="hall__power-eyebrow">{{ t('ascendancy.hall.altar') }}</p>
          <h2 id="hall-modal-title">{{ t(ascendancyById[asking].nameKey) }}</h2>
          <p>{{ t(ascendancyById[asking].powerKey) }}</p>
          <ul v-if="state.current" class="hall__terms">
            <i18n-t scope="global" keypath="ascendancy.hall.termsCost" tag="li">
              <template #cost><b>{{ t('ascendancy.common.orbs', { count: state.changeCost }) }}</b></template>
              <template #left>{{ state.orbs - state.changeCost }}</template>
            </i18n-t>
            <li>{{ state.current === 'karui_guardian' && state.shield
              ? t('ascendancy.hall.termsLossShield', { name: t(ascendancyById[state.current].nameKey) })
              : t('ascendancy.hall.termsLoss', { name: t(ascendancyById[state.current].nameKey) }) }}</li>
            <li>{{ t('ascendancy.hall.termsReturn') }}</li>
          </ul>
          <p v-else class="hall__terms">{{ t('ascendancy.hall.termsFirst', { cost: state.changeCost }) }}</p>
          <div class="hall__dialog-actions">
            <button type="button" class="hall__secondary" @click="asking = null">{{ t('ascendancy.hall.notYet') }}</button>
            <button type="button" class="hall__choose" @click="confirm">{{ state.current ? t('ascendancy.hall.change', { cost: state.changeCost }) : t('ascendancy.hall.take') }}</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.hall { display: grid; gap: 28px; }
.hall__gate { display: grid; justify-items: center; gap: 12px; padding: 10px 20px 0; text-align: center; }
.hall__gate-emblem { width: 160px; }
.hall__gate h2 { margin: 0; color: #f1e2cc; font: 700 1.6rem/1.2 "Cinzel", serif; }
.hall__gate p { margin: 0; max-width: 56ch; color: #c9b9a2; line-height: 1.55; }
.hall__gate b { color: #f1e2cc; }
.hall__registry { display: grid; gap: 6px; width: min(420px, 100%); }
.hall__registry-bar { display: block; height: 6px; border-radius: 3px; background: #2a201a; box-shadow: inset 0 0 0 1px #3a2b21; overflow: hidden; }
.hall__registry-bar span { display: block; height: 100%; background: linear-gradient(90deg, #6b4a22, #e2b56f); }
.hall__registry-label { color: #a8977f; font-size: .88rem; }
.hall__link { color: #e0a46c; font: 700 .82rem/1 "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; text-decoration: none; }
.hall__status { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 28px; margin: 0; color: #b8a68e; }
.hall__status b { color: #f1e2cc; }
.hall__error { margin: 0; color: #e08a6c; text-align: center; }
.hall__doors { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 22px; }
.hall__doors--dormant { opacity: .55; filter: saturate(.4); pointer-events: none; }
.hall__choose {
  padding: 10px 16px; cursor: pointer; color: #1a120c; background: linear-gradient(180deg, #f3d39a, #c38d4d);
  border: 1px solid #f6e0b0; border-radius: 2px; font: 700 .78rem/1 "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase;
}
.hall__choose:disabled { filter: grayscale(.8) brightness(.6); cursor: default; }
.hall__secondary {
  padding: 10px 16px; cursor: pointer; color: #e8dcc8; background: #17120e; border: 1px solid #5c4630; border-radius: 2px;
  font: 700 .78rem/1 "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase;
}
.hall__note { color: #a8977f; font-size: .8rem; line-height: 1.4; }
.hall__note--active { color: #e0b77e; font-style: italic; }
.hall__power-eyebrow { margin: 0; color: #c48a5a; font: 600 .7rem/1 "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.hall__power-title { margin: 6px 0 22px; color: #f1e2cc; font: 700 1.4rem/1.2 "Cinzel", serif; }
.hall__modal { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px; }
.hall__veil { position: absolute; inset: 0; background: rgba(6, 4, 3, .78); backdrop-filter: blur(2px); }
.hall__dialog {
  position: relative; display: grid; gap: 12px; width: min(480px, 100%); padding: 26px 28px;
  background: linear-gradient(180deg, #221a15, #17120f); border: 1px solid #8a6a44; border-radius: 4px; box-shadow: 0 24px 60px rgba(0, 0, 0, .7);
}
.hall__dialog h2 { margin: 0; color: #f1e2cc; font: 700 1.5rem/1.2 "Cinzel", serif; }
.hall__dialog p, .hall__terms { margin: 0; color: #c9b9a2; line-height: 1.5; }
.hall__terms { padding-left: 1.1rem; display: grid; gap: 4px; }
.hall__terms b { color: #f1e2cc; }
.hall__dialog-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 6px; }
@media (max-width: 1000px) { .hall__doors { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 560px) { .hall__doors { grid-template-columns: 1fr; } .hall__doors :deep(.door__arch) { aspect-ratio: 4 / 3; } }
</style>
