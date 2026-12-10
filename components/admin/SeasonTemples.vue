<script setup lang="ts">
// The Temple seen from the admin (db/neon/024): the live session first, then the last ones, with who
// placed which card and what became of it. A session stuck open or waiting for its sacrifice can be
// cancelled: every card placed goes back to its owner and the bot says the cancellation in the chat.
import { cardByUid } from '~/utils/staticCardCatalog'
import AdminEmblem from './AdminEmblem.vue'

type Entry = { login: string, uid: number, foil: boolean, status: 'placed' | 'resolved' | 'returned', outcome: string | null }
type Session = {
  id: string, status: 'open' | 'closed' | 'resolved' | 'cancelled', openedAt: string, closedAt: string | null, resolvedAt: string | null,
  hostLogin: string | null, hostUid: number | null, hostOutcome: string | null, entries: Entry[]
}

const props = defineProps<{ busy: boolean, submit: (action: string, values: Record<string, unknown>) => Promise<unknown> }>()
const { t } = useI18n()
const { data, error, refresh } = useFetch<{ sessions: Session[] }>('/api/sets/admin', { query: { view: 'temples' }, lazy: true, server: false, deep: false })

const confirming = ref('')
async function cancel(id: string) {
  if (props.busy) return
  if (confirming.value !== id) { confirming.value = id; return }
  confirming.value = ''
  if (await props.submit('temple_cancel', { temple: id })) await refresh()
}

const when = (value: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris' }).format(new Date(value))
const cardName = (uid: number | null, foil = false) => {
  const name = (uid && cardByUid.get(uid)?.name) || t('seasonAdmin.players.sheet.someCard')
  return foil ? t('seasonAdmin.players.sheet.foilName', { name }) : name
}
const outcome = (value: string | null) => value ? t(`seasonAdmin.players.sheet.outcomes.${value}`) : ''
const live = (session: Session) => session.status === 'open' || session.status === 'closed'
const cardOf = (uid: number | null) => (uid && cardByUid.get(uid)) || null
const art = (uid: number | null) => cardOf(uid)?.gameData?.img || ''
</script>

<template>
  <RunicBox v-if="error && !data" padding="md" :wear="false" class="admin-panel">
    <p role="alert">{{ t('seasonAdmin.temple.failed') }}</p>
    <RunicButton size="sm" @click="refresh()">{{ t('seasonAdmin.feedback.retry') }}</RunicButton>
  </RunicBox>
  <p v-else-if="!data" role="status" class="admin-muted">{{ t('seasonAdmin.temple.loading') }}</p>
  <RunicBox v-else-if="!data.sessions.length" padding="md" :wear="false" class="admin-panel">
    <div class="admin-empty-state"><AdminEmblem id="temple" :size="58" dim /><p>{{ t('seasonAdmin.temple.empty') }}</p></div>
  </RunicBox>
  <template v-else>
    <RunicBox v-for="session in data.sessions" :key="session.id" padding="md" :wear="false" class="admin-panel admin-temple"
      :data-live="live(session) || undefined">
      <div class="admin-temple__body" :class="{ 'admin-temple__body--bare': !session.hostUid && !live(session) }">
        <!-- The streamer's card, laid on the altar of the Temple. -->
        <div v-if="session.hostUid || live(session)" class="admin-temple__host">
          <GameCard v-if="cardOf(session.hostUid)" :card="cardOf(session.hostUid)!" :owned="true" :show-flavour="false" preview-only />
          <div v-else class="admin-temple__empty-card"><AdminEmblem id="temple" :size="44" :dim="!live(session)" /></div>
        </div>
        <div class="admin-temple__main">
          <div class="admin-panel__heading">
            <div>
              <h2>{{ t('seasonAdmin.temple.session', { date: when(session.openedAt) }) }}</h2>
              <p class="admin-temple__verdict">
                <template v-if="session.hostLogin">
                  {{ t('seasonAdmin.temple.host', { login: session.hostLogin, card: cardName(session.hostUid) }) }}
                  <span v-if="session.hostOutcome" class="admin-temple__outcome"><OutcomeSigil :outcome="session.hostOutcome" :size="22" /> {{ outcome(session.hostOutcome) }}</span>
                </template>
                <template v-else>{{ t(live(session) ? 'seasonAdmin.temple.noHost' : 'seasonAdmin.temple.noSacrifice') }}</template>
              </p>
            </div>
            <div class="admin-temple__actions">
              <span class="admin-state" :class="{ 'is-pending': live(session), 'is-positive': session.status === 'resolved' }">{{ t(`seasonAdmin.temple.status.${session.status}`) }}</span>
              <RunicButton size="sm" variant="ghost" :to="`/temple/${session.id}`">{{ t('seasonAdmin.temple.open') }}</RunicButton>
              <RunicButton v-if="live(session)" size="sm" :variant="confirming === session.id ? 'danger' : 'secondary'" :disabled="busy"
                @click="cancel(session.id)">{{ t(confirming === session.id ? 'seasonAdmin.temple.confirmCancel' : 'seasonAdmin.temple.cancel') }}</RunicButton>
            </div>
          </div>
          <p v-if="confirming === session.id" class="admin-feedback">{{ t('seasonAdmin.temple.cancelHelp') }}</p>
          <p v-if="!session.entries.length" class="admin-muted">{{ t('seasonAdmin.temple.noEntry') }}</p>
          <!-- The live session shows its cards; a past one keeps them folded. -->
          <details v-else class="admin-temple__details" :open="live(session)">
            <summary>{{ t('seasonAdmin.temple.entries', { count: session.entries.length }, session.entries.length) }}</summary>
            <ul class="admin-temple__entries">
              <li v-for="entry in session.entries" :key="entry.login">
                <span class="admin-temple__thumb"><img v-if="art(entry.uid)" :src="art(entry.uid)" alt="" loading="lazy"><AdminEmblem v-else id="cards" :size="22" dim /></span>
                <span class="admin-temple__who"><b>{{ entry.login }}</b><small>{{ cardName(entry.uid, entry.foil) }}</small></span>
                <span class="admin-temple__fate">
                  <OutcomeSigil v-if="entry.status === 'resolved' && entry.outcome" :outcome="entry.outcome" :size="20" />
                  {{ entry.status === 'resolved' ? outcome(entry.outcome) : t(`seasonAdmin.temple.entry.${entry.status}`) }}
                </span>
              </li>
            </ul>
          </details>
        </div>
      </div>
    </RunicBox>
  </template>
</template>

<style scoped>
.admin-temple[data-live] { box-shadow: 0 0 0 1px #c99a5c99, 0 0 26px -10px #e1a35c; }
.admin-temple__body { display: grid; grid-template-columns: 118px minmax(0, 1fr); gap: 20px; align-items: start; }
.admin-temple__host { width: 118px; --card-width: 118px; --card-height: 165px; }
.admin-temple__body--bare { grid-template-columns: minmax(0, 1fr); }
.admin-temple__empty-card { display: grid; place-items: center; aspect-ratio: 5 / 7; border: 1px dashed #5e452e; border-radius: 6px; background: #0b090866; }
.admin-temple__main { display: grid; gap: 10px; min-width: 0; }
.admin-temple__verdict { margin-top: 4px; color: var(--text-dim); font: italic 1rem/1.4 "Crimson Text", Georgia, serif; }
.admin-temple__outcome { display: inline-flex; align-items: center; gap: 5px; margin-left: 6px; color: var(--text-strong); font: 700 .74rem/1 "Cinzel", Georgia, serif; font-style: normal; vertical-align: middle; }
.admin-temple__actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
.admin-temple__details summary { cursor: pointer; color: #c9a06e; font: 700 .62rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .16em; text-transform: uppercase; }
.admin-temple__entries { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 8px 14px; margin: 10px 0 0; padding: 0; list-style: none; }
.admin-temple__entries li {
  display: grid; grid-template-columns: 34px minmax(0, 1fr); gap: 4px 10px; align-items: center;
  padding: 8px 10px; border: 1px solid rgba(144, 111, 73, .2); border-radius: 4px; background: #0b090866;
}
.admin-temple__thumb { grid-row: span 2; display: grid; place-items: center; width: 34px; height: 34px; border: 1px solid #5e452e; border-radius: 4px; background: var(--mat-groove); overflow: hidden; }
.admin-temple__thumb img { width: 92%; height: 92%; object-fit: contain; }
.admin-temple__who { min-width: 0; }
.admin-temple__who b { display: block; color: var(--text-strong); font: 700 .74rem/1.2 "Cinzel", Georgia, serif; }
.admin-temple__who small { display: block; overflow: hidden; color: var(--text-dim); font-style: italic; text-overflow: ellipsis; white-space: nowrap; }
.admin-temple__fate { display: inline-flex; align-items: center; gap: 5px; color: var(--text-body); font: 700 .6rem/1 "Cinzel", Georgia, serif; letter-spacing: .08em; text-transform: uppercase; }
@media (max-width: 760px) {
  .admin-temple__body { grid-template-columns: 84px minmax(0, 1fr); }
  .admin-temple__host { width: 84px; --card-width: 84px; --card-height: 118px; }
}
</style>
