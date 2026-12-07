<script setup lang="ts">
// The Labyrinth of the ascendancies (docs/ASCENDANCES.md), full screen like the door of the Temple:
// the hall of the four doors, and behind the door worn, the scene of its power
// (components/ascendancy/LabyrinthView.vue). The first choice is free, a change costs orbes.
import type { AscendancyId, AscendancyState } from '~/types/ascendancy'
import LabyrinthView from '~/components/ascendancy/LabyrinthView.vue'

useHead({ title: 'Le Labyrinthe · ascendances' })
const { cardSets, setsTwitchLogin } = useRuntimeConfig().public
if (!cardSets || !setsTwitchLogin) throw createError({ statusCode: 404 })
const { loggedIn } = useUserSession()
const dev = import.meta.dev

const state = shallowRef<AscendancyState>()
const failure = ref('')
const busy = ref(false)
async function load(refill = false) {
  if (!loggedIn.value) return
  try {
    // In development, opening the page refills the orbs (see the route).
    state.value = await $fetch<AscendancyState>('/api/sets/ascendancies', { query: dev && refill ? { refill: 1 } : undefined })
    failure.value = ''
  } catch (cause) {
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'Le Labyrinthe est inaccessible pour le moment. Recharge la page.'
  }
}
onMounted(() => load(true))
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
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'Le Labyrinthe n’a pas répondu. Réessaie.'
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
        <RunicHeader title="Le Labyrinthe" subtitle="Quatre portes attendent les aspirants. Une seule couronne t’est permise." />
        <RunicBox padding="lg" class="labyrinth-page__login">
          <p>Le Labyrinthe ne reçoit que les exilés qu’il connaît. Connecte-toi avec Twitch pour voir tes portes.</p>
          <RunicButton href="/auth/twitch/start" :external="false" variant="twitch" icon="twitch">Se connecter avec Twitch</RunicButton>
          <RunicButton v-if="dev" href="/auth/dev?to=/ascendances" :external="false" variant="secondary" size="sm">Connexion de développement</RunicButton>
        </RunicBox>
      </template>
      <p v-else-if="!state && failure" class="labyrinth-page__error" role="alert">{{ failure }}</p>
      <p v-else-if="!state" class="labyrinth-page__loading" role="status">Le Labyrinthe s’éveille…</p>
      <ClientOnly v-else>
        <LabyrinthView :state="state" :choose="choose" :busy="busy" :error="failure" @changed="load" />
      </ClientOnly>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.labyrinth-page { width: min(1360px, 100% - 32px); min-height: 60vh; margin: 0 auto; padding-bottom: 64px; font-family: "Crimson Text", Georgia, serif; }
.labyrinth-page__login :deep(.runic-box__content) { display: grid; gap: 14px; justify-items: center; text-align: center; }
.labyrinth-page__login p { margin: 0; color: #c9baa1; font-size: 1.1rem; }
.labyrinth-page__error { color: #e08a6c; font-style: italic; text-align: center; }
.labyrinth-page__loading { padding: 80px 0; color: #a2937c; font-style: italic; text-align: center; }
</style>
