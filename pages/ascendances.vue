<script setup lang="ts">
// The Labyrinth of the ascendancies (docs/ASCENDANCES.md), full screen like the door of the Temple:
// the hall of the four doors, and behind the door worn, the scene of its power
// (components/ascendancy/LabyrinthView.vue). The first choice is free, a change costs orbes.
import type { AscendancyId, AscendancyState } from '~/types/ascendancy'
import LabyrinthView from '~/components/ascendancy/LabyrinthView.vue'
import AscendancyHall from '~/components/ascendancy/AscendancyHall.vue'
import AscendancyPower from '~/components/ascendancy/AscendancyPower.vue'
// Played on a computer: on a phone or a tablet, a notice takes its place (app.vue).
definePageMeta({ desktopOnly: true })

const { t } = useI18n()
useHead({ title: t('ascendancy.page.title') })
// The Labyrinth stays alive between two visits (app.vue keeps it by this name): its 3D scenes are
// not built again (see LabyrinthView).
defineOptions({ name: 'LabyrinthPage' })
const { cardSets, setsTwitchLogin } = useRuntimeConfig().public
if (!cardSets || !setsTwitchLogin) throw createError({ statusCode: 404 })
const { loggedIn } = useUserSession()
const dev = import.meta.dev
const route = useRoute()
// Without WebGL (or with ?webgl=0), the hall of the four doors in 2D, and the power in the page.
const webgl = ref<boolean | null>(null)
onMounted(() => {
  if (route.query.webgl === '0') { webgl.value = false; return }
  try {
    const canvas = document.createElement('canvas')
    webgl.value = Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch { webgl.value = false }
})

const state = shallowRef<AscendancyState>()
// The top bar's orbs follow every action of the Labyrinth: a spin, a pack, a recipe, a shield, a new
// crown. It kept the count of the arrival until the page was reloaded (a player, December 15, 2026).
const playerOrbs = usePlayerOrbs()
watch(() => state.value?.orbs, orbs => { if (typeof orbs === 'number') playerOrbs.value = orbs })
const failure = ref('')
const busy = ref(false)
async function load(refill = false) {
  if (!loggedIn.value) return
  try {
    // In development, opening the page refills the orbs (see the route).
    state.value = await $fetch<AscendancyState>('/api/sets/ascendancies', { query: dev && refill ? { refill: 1 } : undefined })
    failure.value = ''
  } catch (cause) {
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? t('ascendancy.page.loadFailed')
  }
}
onMounted(() => load(true))
let returning = false
onDeactivated(() => { returning = true })
onActivated(() => { if (returning) void load() })
watch(loggedIn, () => load(true))

// A choice or a change: one request id until it succeeds, so a retried click is paid once.
let chooseRequest: { id: string, key: AscendancyId } | undefined
async function choose(id: AscendancyId) {
  if (busy.value) return false
  busy.value = true
  failure.value = ''
  if (chooseRequest?.key !== id) chooseRequest = { id: crypto.randomUUID(), key: id }
  try {
    state.value = await $fetch<AscendancyState>('/api/sets/ascendancies', { method: 'POST', body: { action: 'choose', ascendancy: id, requestId: chooseRequest.id } })
    chooseRequest = undefined
    await load()
    return true
  } catch (cause) {
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? t('ascendancy.page.chooseFailed')
    return false
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <NuxtLayout>
    <div class="labyrinth-page">
      <template v-if="!loggedIn">
        <RunicHeader :title="t('ascendancy.hall.title')" :subtitle="t('ascendancy.hall.subtitle')" />
        <RunicBox padding="lg" class="labyrinth-page__login">
          <p>{{ t('ascendancy.page.login') }}</p>
          <RunicButton href="/auth/twitch/start" :external="false" variant="twitch" icon="twitch">{{ t('ascendancy.page.signIn') }}</RunicButton>
          <RunicButton v-if="dev" href="/auth/dev?to=/ascendances" :external="false" variant="secondary" size="sm">{{ t('ascendancy.page.devSignIn') }}</RunicButton>
        </RunicBox>
      </template>
      <p v-else-if="!state && failure" class="labyrinth-page__error" role="alert">{{ failure }}</p>
      <p v-else-if="!state" class="labyrinth-page__loading" role="status">{{ t('ascendancy.page.loading') }}</p>
      <ClientOnly v-else>
        <LabyrinthView v-if="webgl" :state="state" :choose="choose" :busy="busy" :error="failure" @changed="load" />
        <AscendancyHall v-else-if="webgl === false" class="labyrinth-page__flat" :state="state" :busy="busy" :error="failure" @choose="choose">
          <template #power>
            <AscendancyPower v-if="state.current" :current="state.current" :state="state" :hud="true" flat @changed="load" />
          </template>
        </AscendancyHall>
      </ClientOnly>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.labyrinth-page { width: min(1360px, 100% - 32px); min-height: 60vh; margin: 0 auto; padding-bottom: 64px; font-family: "Crimson Text", Georgia, serif; }
.labyrinth-page__login :deep(.runic-box__content) { display: grid; gap: 14px; justify-items: center; text-align: center; }
.labyrinth-page__login p { margin: 0; color: #c9baa1; font-size: 1.1rem; }
.labyrinth-page__error { color: #e08a6c; font-style: italic; text-align: center; }
.labyrinth-page__flat { padding-top: 12px; }
.labyrinth-page__loading { padding: 80px 0; color: #a2937c; font-style: italic; text-align: center; }
</style>
