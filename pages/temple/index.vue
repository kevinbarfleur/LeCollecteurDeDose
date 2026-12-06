<script setup lang="ts">
import { templeOutcomeLabels, templeStatusLabels, templeTime } from '~/utils/templeOutcomes'

type Session = { id: string, status: string, openedAt: string, resolvedAt: string | null, hostOutcome: string | null, hostLogin: string | null, entries: number }
const { data, error, refresh } = await useFetch<{ sessions: Session[], canHost: boolean, live: Session | null }>('/api/sets/temple', { deep: false })
useHead({ title: 'Le Temple' })
const archives = computed(() => (data.value?.sessions ?? []).filter(session => session.status === 'resolved' || session.status === 'cancelled'))

const opening = ref(false)
const failure = ref('')
let openRequest: string | undefined
async function open() {
  if (opening.value) return
  opening.value = true
  failure.value = ''
  openRequest ??= crypto.randomUUID()
  try {
    const { id } = await $fetch<{ id: string }>('/api/sets/temple', { method: 'POST', body: { requestId: openRequest } })
    openRequest = undefined
    await navigateTo(`/temple/${id}`)
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode
    if (status && status < 500) openRequest = undefined
    failure.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'Le Temple n’a pas pu ouvrir. Réessaie.'
    await refresh()
  } finally {
    opening.value = false
  }
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { if (!document.hidden) void refresh() }, 5000) })
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <NuxtLayout>
  <div class="temples">
    <RunicHeader title="Le Temple" subtitle="Le streamer ouvre son Temple. Chacun pose une carte, et tous subissent le sort de la sienne." />
    <p v-if="error && !data" class="temples__muted" role="alert">Le Temple est inaccessible pour le moment. Recharge la page.</p>
    <template v-else-if="data">
      <RunicBox padding="md" class="temples__live">
        <template v-if="data.live">
          <span class="temples__chip" :class="`temples__chip--${data.live.status}`">{{ templeStatusLabels[data.live.status] }}</span>
          <p>
            Session en cours · ouverte à {{ templeTime(data.live.openedAt) }} ·
            {{ data.live.entries }} carte{{ data.live.entries > 1 ? 's' : '' }} posée{{ data.live.entries > 1 ? 's' : '' }}
          </p>
          <RunicButton :to="`/temple/${data.live.id}`" :external="false">Entrer dans le Temple</RunicButton>
        </template>
        <template v-else>
          <p class="temples__muted">Aucune session n’est ouverte. Le lien apparaîtra dans le chat quand le streamer ouvrira son Temple.</p>
          <RunicButton v-if="data.canHost" :disabled="opening" @click="open">{{ opening ? 'Ouverture…' : 'Ouvrir une session' }}</RunicButton>
        </template>
        <p v-if="failure" class="temples__error" role="alert">{{ failure }}</p>
      </RunicBox>

      <RunicBox padding="md" class="temples__archives">
        <h2>Archives</h2>
        <table v-if="archives.length">
          <thead><tr><th>Date</th><th>Streamer</th><th>Issue</th><th>Cartes posées</th><th><span class="sr-only">Lien</span></th></tr></thead>
          <tbody>
            <tr v-for="session in archives" :key="session.id">
              <td>{{ templeTime(session.resolvedAt ?? session.openedAt, true) }}</td>
              <td>{{ session.hostLogin ? '@' + session.hostLogin : '—' }}</td>
              <td :class="`temples__outcome temples__outcome--${session.status === 'cancelled' ? 'cancelled' : session.hostOutcome}`">
                {{ session.status === 'cancelled' ? 'Annulée' : templeOutcomeLabels[session.hostOutcome ?? ''] ?? '—' }}
              </td>
              <td>{{ session.entries }}</td>
              <td><NuxtLink :to="`/temple/${session.id}`">Revoir →</NuxtLink></td>
            </tr>
          </tbody>
        </table>
        <p v-else class="temples__muted">Aucune session n’a encore eu lieu.</p>
      </RunicBox>
    </template>
  </div>
  </NuxtLayout>
</template>

<style scoped>
.temples { display: grid; gap: 24px; width: min(1360px, 100% - 32px); margin: 0 auto; padding-bottom: 64px; font-family: "Crimson Text", Georgia, serif; }
.temples__live :deep(.runic-box__content) { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 20px; }
.temples__live p { flex: 1; min-width: 240px; margin: 0; color: #ede0c4; font-size: 1.1rem; }
.temples__muted { color: #a2937c !important; font-style: italic; }
.temples__error { flex-basis: 100%; color: #f0b4a2 !important; }
.temples__chip {
  display: inline-flex; align-items: center; gap: 8px; padding: 4px 14px; border: 1px solid; border-radius: 999px;
  font: 700 .74rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .1em; text-transform: uppercase;
}
.temples__chip::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.temples__chip--open { color: #c7e09a; background: #16200f; border-color: #6f8f3f; }
.temples__chip--closed { color: #f2b98f; background: #241510; border-color: #9a5a35; }
.temples__archives h2 { margin: 0 0 12px; color: #daa158; font: 700 .86rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; }
table { width: 100%; border-collapse: separate; border-spacing: 0 6px; }
th { padding: 0 14px; color: #af926b; font: 700 .68rem/1.4 "Cinzel", Georgia, serif; letter-spacing: .1em; text-align: left; text-transform: uppercase; }
td { padding: 14px; color: #c9baa1; background: #17130f; border-block: 1px solid #2c241b; font-size: 1.05rem; }
td:first-child { color: #ede0c4; border-left: 1px solid #2c241b; }
td:last-child { border-right: 1px solid #2c241b; text-align: right; }
td a { color: #daa158; font-style: italic; }
.temples__outcome { font: 700 .8rem/1.3 "Cinzel", Georgia, serif; letter-spacing: .08em; text-transform: uppercase; }
.temples__outcome--foil { color: #f0cf9a; }
.temples__outcome--synthesised { color: #9fd3e6; }
.temples__outcome--destroyed { color: #e08a6c; }
.temples__outcome--duplicate { color: #a9d1a0; }
.temples__outcome--cancelled, .temples__outcome--nothing { color: #8f8576; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
@media (max-width: 700px) { th:nth-child(2), td:nth-child(2) { display: none; } }
</style>
