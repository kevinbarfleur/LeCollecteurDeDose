<script setup lang="ts">
// The marketplace of duplicates (task-014): the offers of the others, my duplicates to put up, and
// my offers. Same frame as the Coffre: the sheet of the player on the side (registry, limits of the
// day), the tabs and the chest on the right. The server decides everything (server/api/sets/trades).
import type { Card, CardTier } from '~/types/card'
import { resolveSeasonCard } from '~/utils/staticCardCatalog'
// Played on a computer: on a phone or a tablet, a notice takes its place (app.vue).
definePageMeta({ desktopOnly: true })

const { t } = useI18n()
const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig().public
if (!cardSets || !setsTwitchLogin || !setsLiveAltar) throw createError({ statusCode: 404 })
useHead({ title: t('trades.title') })

interface Offer { id: string, login: string, uid: number, tier: CardTier, createdAt: string, expiresAt: string, matches: number[] }
interface MyOffer { id: string, uid: number, tier: CardTier, status: 'open' | 'accepted' | 'withdrawn' | 'expired', createdAt: string, expiresAt: string, partner: string | null, partnerUid: number | null, closedAt: string | null }
interface Market {
  registry: number, registryNeeded: number, tradesToday: number, dailyLimit: number, maxOpenOffers: number
  offers: Offer[], mine: MyOffer[], duplicates: Array<{ uid: number, tier: CardTier, quantity: number }>
  cards: Array<{ uid: number, tier: CardTier, descriptor: Card | null }>
}

const { loggedIn } = useUserSession()
const market = ref<Market | null>(null)
const failed = ref(false)
const busy = ref(false)
const notice = ref<{ tone: 'ok' | 'error', text: string } | null>(null)

async function load() {
  failed.value = false
  try { market.value = await $fetch<Market>('/api/sets/trades') } catch { failed.value = true }
}
onMounted(() => { if (loggedIn.value) void load() })
watch(loggedIn, value => { if (value) void load() })

const cardOf = computed(() => {
  const map = new Map<number, Card>()
  for (const row of market.value?.cards ?? []) {
    const card = resolveSeasonCard(row)
    if (card) map.set(row.uid, { ...card, foil: false })
  }
  return (uid: number | null) => (uid ? map.get(uid) : undefined)
})

const open = computed(() => market.value?.mine.filter(offer => offer.status === 'open') ?? [])
const unlocked = computed(() => !market.value || market.value.registry >= market.value.registryNeeded)
const dayFull = computed(() => !!market.value && market.value.tradesToday >= market.value.dailyLimit)
const offersFull = computed(() => !!market.value && open.value.length >= market.value.maxOpenOffers)

const sheet = ref<HTMLElement | null>(null)
useStickySheet(sheet)

const tab = ref<'market' | 'offer' | 'mine'>('market')
const tabs = computed(() => [
  { value: 'market', label: t('trades.tabs.market'), count: market.value?.offers.length ?? '' },
  { value: 'offer', label: t('trades.tabs.offer'), count: market.value?.duplicates.length ?? '' },
  { value: 'mine', label: t('trades.tabs.mine'), count: open.value.length || '' },
])
const onlyFitting = ref(false)
const tierOrder: Record<string, number> = { T0: 0, T1: 1, T2: 2, T3: 3 }
const offers = computed(() => (market.value?.offers ?? [])
  .filter(offer => !onlyFitting.value || offer.matches.length)
  .slice().sort((a, b) => (tierOrder[a.tier] ?? 9) - (tierOrder[b.tier] ?? 9)))

// My duplicates, rarest first, and by tier when the player narrows them: 28 cards in a row is a lot.
const offerTier = ref<'all' | CardTier>('all')
const duplicates = computed(() => (market.value?.duplicates ?? [])
  .filter(duplicate => offerTier.value === 'all' || duplicate.tier === offerTier.value)
  .slice().sort((a, b) => (tierOrder[a.tier] ?? 9) - (tierOrder[b.tier] ?? 9)
    || (cardOf.value(a.uid)?.name ?? '').localeCompare(cardOf.value(b.uid)?.name ?? '', 'fr')))
const offerTiers = computed(() => {
  const counts = new Map<string, number>()
  for (const duplicate of market.value?.duplicates ?? []) counts.set(duplicate.tier, (counts.get(duplicate.tier) ?? 0) + 1)
  return [
    { value: 'all', label: t('trades.offer.allTiers') },
    ...(['T0', 'T1', 'T2', 'T3'] as const).filter(tier => counts.has(tier)).map(tier => ({ value: tier, label: `${tier} (${counts.get(tier)})` })),
  ]
})

function remaining(date: string) {
  const ms = new Date(date).getTime() - Date.now()
  if (ms <= 0) return t('trades.time.soon')
  const days = Math.floor(ms / 86_400_000)
  return days >= 1 ? t('trades.time.days', { count: days }, days) : t('trades.time.hours', { count: Math.max(1, Math.round(ms / 3_600_000)) }, Math.max(1, Math.round(ms / 3_600_000)))
}

// Each gesture keeps its request id until it succeeds, so a retry is never counted twice.
const pending = new Map<string, string>()
const requestId = (intent: string) => pending.get(intent) ?? (pending.set(intent, crypto.randomUUID()), pending.get(intent)!)
async function act(intent: string, body: Record<string, unknown>, done: string) {
  busy.value = true
  notice.value = null
  try {
    await $fetch('/api/sets/trades', { method: 'POST', body: { ...body, requestId: requestId(intent) }, timeout: 20_000 })
    pending.delete(intent)
    notice.value = { tone: 'ok', text: done }
    await load()
    return true
  } catch (error) {
    const failure = error as { statusCode?: number, data?: { statusMessage?: string } }
    const refused = typeof failure.statusCode === 'number' && failure.statusCode >= 400 && failure.statusCode < 500
    // A refusal of the server says why, in French. Anything else (5xx, timeout, network) may have
    // happened after the trade was recorded: the market is read again, and the same gesture keeps
    // its id, so trying again never counts twice.
    notice.value = { tone: 'error', text: refused && failure.data?.statusMessage ? failure.data.statusMessage : t('trades.errors.lost') }
    // A refusal is final: the next attempt is a new gesture.
    if (failure.statusCode === 409) pending.delete(intent)
    await load()
    return false
  } finally {
    busy.value = false
  }
}

// Put up a duplicate
const offering = ref<number | null>(null)
async function confirmOffer() {
  if (!offering.value) return
  const uid = offering.value
  if (await act(`offer-${uid}`, { action: 'offer', uid }, t('trades.done.offered'))) tab.value = 'mine'
  offering.value = null
}
// Take an offer with one of my duplicates
const taking = ref<Offer | null>(null)
const givenUid = ref<number | null>(null)
function take(offer: Offer) { taking.value = offer; givenUid.value = offer.matches.length === 1 ? offer.matches[0]! : null }
async function confirmTake() {
  if (!taking.value || !givenUid.value) return
  const offer = taking.value
  // One gesture per offer and card given: taking it with another card after a lost answer is a new gesture.
  await act(`accept-${offer.id}-${givenUid.value}`, { action: 'accept', offerId: offer.id, uid: givenUid.value }, t('trades.done.accepted', { card: cardOf.value(offer.uid)?.name ?? '' }))
  taking.value = null
}
// Withdraw one of mine
const withdrawing = ref<MyOffer | null>(null)
async function confirmWithdraw() {
  if (!withdrawing.value) return
  await act(`withdraw-${withdrawing.value.id}`, { action: 'withdraw', offerId: withdrawing.value.id }, t('trades.done.withdrawn'))
  withdrawing.value = null
}
const takeOpen = computed({ get: () => !!taking.value, set: value => { if (!value) taking.value = null } })
const offerOpen = computed({ get: () => !!offering.value, set: value => { if (!value) offering.value = null } })
const withdrawOpen = computed({ get: () => !!withdrawing.value, set: value => { if (!value) withdrawing.value = null } })
</script>

<template>
  <NuxtLayout>
    <div class="page-container page-container--wide">
      <div v-if="!loggedIn" class="trades__signin">
        <RunicBox padding="lg" max-width="420px" centered>
          <h1 class="trades__signin-title">{{ t('trades.title') }}</h1>
          <p class="trades__muted">{{ t('trades.signIn') }}</p>
          <RunicButton href="/auth/twitch/start" :external="false" variant="twitch" icon="twitch" rune-left="✦" rune-right="✦">{{ t('collection.auth.button') }}</RunicButton>
        </RunicBox>
      </div>

      <div v-else class="vault trades">
        <RunicHeader :title="t('trades.title')" :subtitle="t('trades.subtitle')" class="vault__header" />

        <div class="vault__layout">
          <aside ref="sheet" class="vault__sidebar">
            <RunicBox padding="md" class="vault-sheet">
              <p class="vault-kicker">{{ t('trades.sheet.title') }}</p>
              <dl v-if="market" class="vault-ledger">
                <div class="vault-ledger__cell"><dt>{{ t('trades.sheet.today') }}</dt><dd>{{ market.tradesToday }}/{{ market.dailyLimit }}</dd></div>
                <div class="vault-ledger__cell"><dt>{{ t('trades.sheet.open') }}</dt><dd>{{ open.length }}/{{ market.maxOpenOffers }}</dd></div>
                <div class="vault-ledger__cell"><dt>{{ t('trades.sheet.registry') }}</dt><dd>{{ Math.floor(market.registry) }} %</dd></div>
              </dl>
              <p v-if="market && !unlocked" class="trades__lock" role="status">
                {{ t('trades.sheet.locked', { needed: market.registryNeeded, have: Math.floor(market.registry) }) }}
              </p>
              <p v-else-if="dayFull" class="trades__lock" role="status">{{ t('trades.sheet.dayFull') }}</p>
              <div class="vault-sheet__section trades__rules">
                <p class="vault-kicker">{{ t('trades.rules.title') }}</p>
                <ul>
                  <li>{{ t('trades.rules.duplicate') }}</li>
                  <li>{{ t('trades.rules.tier') }}</li>
                  <li>{{ t('trades.rules.escrow') }}</li>
                  <li>{{ t('trades.rules.limits') }}</li>
                </ul>
              </div>
              <RunicButton to="/collection" variant="secondary" size="sm" class="trades__back">{{ t('trades.back') }}</RunicButton>
            </RunicBox>
          </aside>

          <section class="vault__main">
            <div class="vault__head">
              <RunicTabs v-model="tab" :tabs="tabs" :label="t('trades.title')" />
              <div v-if="tab === 'offer' && market?.duplicates.length" class="vault-toolbar">
                <div class="vault-toolbar__row vault-toolbar__row--meta">
                  <RunicRadio v-model="offerTier" :options="offerTiers" size="sm" :aria-label="t('trades.offer.tierLabel')" />
                </div>
              </div>
              <div v-if="tab === 'market'" class="vault-toolbar">
                <div class="vault-toolbar__row vault-toolbar__row--meta">
                  <span class="vault-toolbar__count">{{ t('trades.market.count', { count: offers.length }, offers.length) }}</span>
                  <div class="vault-toolbar__toggles">
                    <label class="vault-toolbar__toggle">
                      <RunicRadio v-model="onlyFitting" :toggle="true" toggle-color="default" size="sm" />
                      <span>{{ t('trades.market.onlyFitting') }}</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <RunicBox padding="md" attached class="vault__body">
              <p v-if="notice" class="trades__notice" :class="`is-${notice.tone}`" role="status">{{ notice.text }}</p>

              <div v-if="failed" role="alert" class="trades__empty">
                <p>{{ t('trades.loadError') }}</p>
                <RunicButton variant="secondary" size="sm" @click="load">{{ t('collection.vault.retry') }}</RunicButton>
              </div>
              <p v-else-if="!market" class="trades__empty trades__muted">{{ t('trades.loading') }}</p>

              <!-- the offers of the others -->
              <template v-else-if="tab === 'market'">
                <div v-if="!offers.length" class="trades__empty">
                  <p class="trades__muted">{{ t(onlyFitting ? 'trades.market.noneFitting' : 'trades.market.none') }}</p>
                  <!-- An empty market invites the first offer, when the player has a duplicate to put up. -->
                  <RunicButton v-if="!onlyFitting && market.duplicates.length" size="sm" variant="primary" @click="tab = 'offer'">{{ t('trades.market.putFirst') }}</RunicButton>
                </div>
                <ul v-else class="trades__grid">
                  <li v-for="offer in offers" :key="offer.id" class="trades__item">
                    <GameCard v-if="cardOf(offer.uid)" :card="cardOf(offer.uid)!" :owned="true" :show-flavour="false" />
                    <div class="trades__plate">
                      <p class="trades__who">{{ t('trades.market.by', { login: offer.login }) }}</p>
                      <p class="trades__muted">{{ t('trades.market.expires', { time: remaining(offer.expiresAt) }) }}</p>
                      <RunicButton size="sm" :variant="offer.matches.length ? 'primary' : 'secondary'" :disabled="busy || !offer.matches.length || !unlocked || dayFull" @click="take(offer)">
                        {{ offer.matches.length ? t('trades.market.take') : t('trades.market.noMatch', { tier: offer.tier }) }}
                      </RunicButton>
                    </div>
                  </li>
                </ul>
              </template>

              <!-- my duplicates, to put up -->
              <template v-else-if="tab === 'offer'">
                <p v-if="!market.duplicates.length" class="trades__empty trades__muted">{{ t('trades.offer.none') }}</p>
                <template v-else>
                  <p class="trades__hint">{{ t('trades.offer.hint') }}</p>
                  <ul class="trades__grid">
                    <li v-for="duplicate in duplicates" :key="duplicate.uid" class="trades__item">
                      <GameCard v-if="cardOf(duplicate.uid)" :card="cardOf(duplicate.uid)!" :owned="true" :show-flavour="false" />
                      <div class="trades__plate">
                        <p class="trades__muted">{{ t('trades.offer.copies', { count: duplicate.quantity }, duplicate.quantity) }}</p>
                        <RunicButton size="sm" variant="primary" :disabled="busy || !unlocked || offersFull" @click="offering = duplicate.uid">{{ t('trades.offer.put') }}</RunicButton>
                      </div>
                    </li>
                  </ul>
                </template>
              </template>

              <!-- my offers and what became of them -->
              <template v-else>
                <p v-if="!market.mine.length" class="trades__empty trades__muted">{{ t('trades.mine.none') }}</p>
                <!-- the same grid as the market: the card, then what became of it (once traded, the card received) -->
                <ul v-else class="trades__grid">
                  <li v-for="offer in market.mine" :key="offer.id" class="trades__item" :class="`is-${offer.status}`">
                    <GameCard v-if="cardOf(offer.status === 'accepted' ? offer.partnerUid : offer.uid)" :card="cardOf(offer.status === 'accepted' ? offer.partnerUid : offer.uid)!" :owned="true" :show-flavour="false" />
                    <div class="trades__plate">
                      <p class="trades__status">{{ t(`trades.mine.status.${offer.status}`) }}</p>
                      <p v-if="offer.status === 'accepted'" class="trades__muted">{{ t('trades.mine.gave', { login: offer.partner ?? '?', card: cardOf(offer.uid)?.name ?? '?' }) }}</p>
                      <p v-else-if="offer.status === 'open'" class="trades__muted">{{ t('trades.market.expires', { time: remaining(offer.expiresAt) }) }}</p>
                      <RunicButton v-if="offer.status === 'open'" size="sm" variant="secondary" :disabled="busy" @click="withdrawing = offer">{{ t('trades.mine.withdraw') }}</RunicButton>
                    </div>
                  </li>
                </ul>
              </template>
            </RunicBox>
          </section>
        </div>
      </div>

      <!-- put up a duplicate -->
      <RunicModal v-model="offerOpen" :title="t('trades.offer.confirmTitle')" max-width="sm">
        <div class="trades__confirm">
          <div class="trades__thumb"><GameCard v-if="cardOf(offering)" :card="cardOf(offering)!" :owned="true" :show-flavour="false" preview-only /></div>
          <p>{{ t('trades.offer.confirmText', { card: cardOf(offering)?.name ?? '' }) }}</p>
        </div>
        <template #footer>
          <RunicButton variant="secondary" size="sm" @click="offering = null">{{ t('trades.cancel') }}</RunicButton>
          <RunicButton variant="primary" size="sm" :disabled="busy" @click="confirmOffer">{{ t('trades.offer.put') }}</RunicButton>
        </template>
      </RunicModal>

      <!-- take an offer: choose the card to give -->
      <RunicModal v-model="takeOpen" :title="t('trades.take.title')" max-width="lg">
        <template v-if="taking">
          <p class="trades__hint">{{ t('trades.take.text', { login: taking.login, card: cardOf(taking.uid)?.name ?? '' }) }}</p>
          <ul class="trades__choices">
            <li v-for="uid in taking.matches" :key="uid">
              <button type="button" class="trades__choice" :class="{ 'is-chosen': givenUid === uid }" :aria-pressed="givenUid === uid" @click="givenUid = uid">
                <GameCard v-if="cardOf(uid)" :card="cardOf(uid)!" :owned="true" :show-flavour="false" preview-only />
              </button>
            </li>
          </ul>
        </template>
        <template #footer>
          <RunicButton variant="secondary" size="sm" @click="taking = null">{{ t('trades.cancel') }}</RunicButton>
          <RunicButton variant="primary" size="sm" :disabled="busy || !givenUid" @click="confirmTake">{{ t('trades.take.confirm') }}</RunicButton>
        </template>
      </RunicModal>

      <!-- withdraw an offer -->
      <RunicModal v-model="withdrawOpen" :title="t('trades.mine.withdrawTitle')" max-width="sm">
        <p>{{ t('trades.mine.withdrawText', { card: cardOf(withdrawing?.uid ?? null)?.name ?? '' }) }}</p>
        <template #footer>
          <RunicButton variant="secondary" size="sm" @click="withdrawing = null">{{ t('trades.cancel') }}</RunicButton>
          <RunicButton variant="primary" size="sm" :disabled="busy" @click="confirmWithdraw">{{ t('trades.mine.withdraw') }}</RunicButton>
        </template>
      </RunicModal>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.trades__signin { display: flex; min-height: 60vh; align-items: center; justify-content: center; text-align: center; }
.trades__signin-title { margin: 0 0 .6rem; color: var(--text-strong); font: 700 1.5rem "Cinzel", serif; }
.trades__muted { margin: 0; color: var(--text-dim); font: italic 1rem/1.3 "Crimson Text", serif; }
.trades__lock { margin: 1rem 0 0; padding: .6rem .8rem; color: #f0cf9a; background: rgba(0, 0, 0, .35); border: 1px solid rgba(201, 146, 90, .35); border-radius: 3px; font: 1rem/1.3 "Crimson Text", serif; }
.trades__rules { margin-top: 1.2rem; }
.trades__rules ul { display: grid; gap: .45rem; margin: 0; padding: 0 0 0 1rem; color: var(--text-dim); font: 1rem/1.3 "Crimson Text", serif; }
.trades__back { margin-top: 1.2rem; }
.trades__notice { margin: 0 0 1rem; padding: .6rem .9rem; border-radius: 3px; font: 1.05rem "Crimson Text", serif; text-align: center; }
.trades__notice.is-ok { color: #e8f0c8; background: rgba(60, 90, 40, .3); border: 1px solid rgba(150, 190, 100, .35); }
.trades__notice.is-error { color: #f3c2b0; background: rgba(110, 30, 20, .35); border: 1px solid rgba(220, 90, 60, .4); }
.trades__empty { display: grid; justify-items: center; gap: 1rem; padding: 3rem 1rem; text-align: center; }
.trades__hint { margin: 0 0 1rem; color: var(--text-dim); font: 1.05rem/1.35 "Crimson Text", serif; text-align: center; }
.trades__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 1.6rem 1.2rem; margin: 0; padding: 0; list-style: none; }
.trades__item { display: grid; gap: .7rem; justify-items: center; }
.trades__item > :first-child { width: 100%; max-width: 220px; }
.trades__plate { position: relative; z-index: 2; display: grid; justify-items: center; gap: .35rem; margin-top: 1rem; text-align: center; }
.trades__who { margin: 0; color: var(--text-strong); font: 700 .9rem "Cinzel", serif; letter-spacing: .04em; }
.trades__status { margin: 0; color: #d39a5f; font: 700 .7rem "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.trades__item.is-withdrawn, .trades__item.is-expired { opacity: .6; }
.trades__thumb { width: 160px; }
.trades__confirm { display: grid; justify-items: center; gap: 1rem; text-align: center; color: var(--text-dim); font: 1.05rem "Crimson Text", serif; }
.trades__choices { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); justify-items: center; gap: 1rem; margin: 0; padding: 0; list-style: none; }
.trades__choice { display: block; width: 210px; max-width: 100%; padding: 6px; background: none; border: 1px solid transparent; border-radius: 4px; cursor: pointer; transition: border-color .2s ease, box-shadow .2s ease; }
.trades__choice:hover { border-color: rgba(201, 146, 90, .45); }
.trades__choice.is-chosen { border-color: #f0b06a; box-shadow: 0 0 0 1px #f0b06a, 0 0 18px rgba(240, 176, 106, .3); }
.trades__choice :deep(*) { pointer-events: none; }
@media (max-width: 640px) {
  .trades__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }

}
</style>
