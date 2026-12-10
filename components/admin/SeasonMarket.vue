<script setup lang="ts">
// The Marché seen from the admin (db/neon/024): every offer on the stall, shown as the players see it,
// which an admin can withdraw (the card goes back to its owner, audited like any power of the player
// sheet), and the last trades, card against card.
import { cardByUid } from '~/utils/staticCardCatalog'
import AdminEmblem from './AdminEmblem.vue'

type Offer = { id: string, playerId: string, login: string, uid: number, tier: string, createdAt: string, expiresAt: string }
type Trade = { id: string, login: string, uid: number, partner: string | null, partnerUid: number | null, tier: string, closedAt: string }

const props = defineProps<{ busy: boolean, submit: (action: string, values: Record<string, unknown>) => Promise<unknown> }>()
const { t } = useI18n()
const { data, error, refresh } = useFetch<{ offers: Offer[], trades: Trade[] }>('/api/sets/admin', { query: { view: 'market' }, lazy: true, server: false, deep: false })

async function withdraw(offer: Offer) {
  if (props.busy) return
  if (await props.submit('player_power', { playerId: offer.playerId, power: 'offer_withdraw', details: { offer: offer.id } })) await refresh()
}

const when = (value: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris' }).format(new Date(value))
const cardOf = (uid: number | null) => (uid && cardByUid.get(uid)) || null
const cardName = (uid: number | null) => cardOf(uid)?.name || t('seasonAdmin.players.sheet.someCard')
const art = (uid: number | null) => cardOf(uid)?.gameData?.img || ''
</script>

<template>
  <RunicBox v-if="error && !data" padding="md" :wear="false" class="admin-panel">
    <p role="alert">{{ t('seasonAdmin.market.failed') }}</p>
    <RunicButton size="sm" @click="refresh()">{{ t('seasonAdmin.feedback.retry') }}</RunicButton>
  </RunicBox>
  <p v-else-if="!data" role="status" class="admin-muted">{{ t('seasonAdmin.market.loading') }}</p>
  <template v-else>
    <RunicBox padding="md" :wear="false" class="admin-panel">
      <div class="admin-panel__heading">
        <div class="admin-panel__heading admin-panel__heading--emblem">
          <AdminEmblem id="market" :size="48" />
          <div><h2>{{ t('seasonAdmin.market.offers.title') }}</h2><p class="admin-muted">{{ t('seasonAdmin.market.offers.help') }}</p></div>
        </div>
        <span class="admin-state">{{ t('seasonAdmin.market.offers.count', { count: data.offers.length }, data.offers.length) }}</span>
      </div>
      <div v-if="!data.offers.length" class="admin-empty-state">
        <AdminEmblem id="market" :size="58" dim />
        <p>{{ t('seasonAdmin.market.offers.empty') }}</p>
      </div>
      <ul v-else class="admin-market__stall">
        <li v-for="offer in data.offers" :key="offer.id" class="admin-market__offer">
          <GameCard v-if="cardOf(offer.uid)" :card="cardOf(offer.uid)!" :owned="true" :show-flavour="false" preview-only />
          <div v-else class="admin-market__missing">{{ cardName(offer.uid) }}</div>
          <div class="admin-market__plate">
            <p class="admin-market__who">{{ offer.login }}</p>
            <p class="admin-market__muted">{{ offer.tier }} · {{ t('seasonAdmin.players.sheet.market.until', { date: when(offer.expiresAt) }) }}</p>
            <RunicButton size="sm" variant="secondary" :disabled="busy" @click="withdraw(offer)">{{ t('seasonAdmin.players.sheet.market.withdraw') }}</RunicButton>
          </div>
        </li>
      </ul>
    </RunicBox>

    <RunicBox padding="md" :wear="false" class="admin-panel">
      <h2>{{ t('seasonAdmin.market.trades.title') }}</h2>
      <p v-if="!data.trades.length" class="admin-muted">{{ t('seasonAdmin.market.trades.empty') }}</p>
      <ul v-else class="admin-market__trades">
        <li v-for="trade in data.trades" :key="trade.id">
          <span class="admin-market__side">
            <span class="admin-market__thumb"><img v-if="art(trade.uid)" :src="art(trade.uid)" alt="" loading="lazy"><AdminEmblem v-else id="cards" :size="24" dim /></span>
            <span><b>{{ trade.login }}</b><small>{{ cardName(trade.uid) }}</small></span>
          </span>
          <svg class="admin-market__swap" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" /></svg>
          <span class="admin-market__side">
            <span class="admin-market__thumb"><img v-if="art(trade.partnerUid)" :src="art(trade.partnerUid)" alt="" loading="lazy"><AdminEmblem v-else id="cards" :size="24" dim /></span>
            <span><b>{{ trade.partner ?? '?' }}</b><small>{{ cardName(trade.partnerUid) }}</small></span>
          </span>
          <time :datetime="trade.closedAt">{{ trade.tier }} · {{ when(trade.closedAt) }}</time>
        </li>
      </ul>
    </RunicBox>
  </template>
</template>

<style scoped>
/* The stall: the cards as the players see them, each with its plate. */
.admin-market__stall { display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 1.4rem 1.1rem; margin: 8px 0 0; padding: 0; list-style: none; }
.admin-market__offer { display: grid; justify-items: center; gap: .6rem; }
.admin-market__offer > :first-child { width: 100%; max-width: 200px; }
.admin-market__missing { display: grid; place-items: center; aspect-ratio: 5 / 7; border: 1px dashed #5e452e; border-radius: 6px; color: var(--text-dim); font-style: italic; }
.admin-market__plate { display: grid; justify-items: center; gap: .3rem; text-align: center; }
.admin-market__who { margin: 0; color: var(--text-strong); font: 700 .88rem "Cinzel", Georgia, serif; letter-spacing: .04em; }
.admin-market__muted { margin: 0 0 .3rem; color: var(--text-dim); font: italic .98rem/1.3 "Crimson Text", Georgia, serif; }

/* The trades: card against card. */
.admin-market__trades { display: grid; margin: 4px 0 0; padding: 0; list-style: none; }
.admin-market__trades li {
  display: grid; grid-template-columns: minmax(0, 1fr) 28px minmax(0, 1fr) auto; align-items: center; gap: 14px;
  padding: 10px 0; border-bottom: 1px solid rgba(144, 111, 73, .16);
}
.admin-market__trades li:last-child { border-bottom: 0; }
.admin-market__side { display: flex; align-items: center; gap: 10px; min-width: 0; }
.admin-market__side b { display: block; color: var(--text-strong); font: 700 .8rem/1.2 "Cinzel", Georgia, serif; }
.admin-market__side small { display: block; color: var(--text-dim); font-style: italic; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.admin-market__thumb { display: grid; place-items: center; flex: none; width: 40px; height: 40px; border: 1px solid #5e452e; border-radius: 4px; background: var(--mat-groove); overflow: hidden; }
.admin-market__thumb img { width: 92%; height: 92%; object-fit: contain; }
.admin-market__swap { width: 24px; height: 24px; fill: none; stroke: #c9a06e; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.admin-market__trades time { color: var(--text-mute); font: 700 .68rem/1 "Cinzel", Georgia, serif; letter-spacing: .06em; white-space: nowrap; }
@media (max-width: 760px) {
  .admin-market__trades li { grid-template-columns: minmax(0, 1fr) 24px minmax(0, 1fr); }
  .admin-market__trades time { grid-column: 1 / -1; }
}
</style>
