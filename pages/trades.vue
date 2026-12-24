<script setup lang="ts">
// The Marché (task-014, redesigned for sprint-001 from design/marche-v2.design): every offer is a trade
// ticket, the card you receive facing the duplicates you can give, picked right there; « Échanger »
// opens the balance, both cards face to face, before the trade is done. Your stall is a column of slots
// beside the market. The server decides everything (server/api/sets/trades).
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
// The numerals of the three gestures
const STEPS = ['I', 'II', 'III']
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
  return (uid: number | null | undefined) => (uid ? map.get(uid) : undefined)
})
const artOf = (uid: number | null | undefined) => cardOf.value(uid)?.gameData?.img ?? ''

const open = computed(() => market.value?.mine.filter(offer => offer.status === 'open') ?? [])
const concluded = computed(() => (market.value?.mine ?? []).filter(offer => offer.status === 'accepted').slice(0, 3))
const unlocked = computed(() => !market.value || market.value.registry >= market.value.registryNeeded)
const dayFull = computed(() => !!market.value && market.value.tradesToday >= market.value.dailyLimit)
const offersFull = computed(() => !!market.value && open.value.length >= market.value.maxOpenOffers)
const emptySlots = computed(() => Math.max(0, (market.value?.maxOpenOffers ?? 0) - open.value.length))
const copiesOf = computed(() => new Map((market.value?.duplicates ?? []).map(duplicate => [duplicate.uid, duplicate.quantity])))

// The stall of the others: what you can take first, then by tier
const tierOrder: Record<string, number> = { T0: 0, T1: 1, T2: 2, T3: 3 }
const tierFilter = ref<'all' | CardTier>('all')
const onlyFitting = ref(false)
const tierOptions = computed(() => [
  { value: 'all', label: t('trades.ticket.allTiers') },
  ...(['T0', 'T1', 'T2', 'T3'] as const).filter(tier => market.value?.offers.some(offer => offer.tier === tier)).map(tier => ({ value: tier, label: tier, color: tier.toLowerCase() })),
])
const tickets = computed(() => (market.value?.offers ?? [])
  .filter(offer => (tierFilter.value === 'all' || offer.tier === tierFilter.value) && (!onlyFitting.value || offer.matches.length))
  .slice().sort((a, b) => Number(!a.matches.length) - Number(!b.matches.length) || (tierOrder[a.tier] ?? 9) - (tierOrder[b.tier] ?? 9)))
const canTrade = computed(() => unlocked.value && !dayFull.value)
// The duplicate picked for each offer
const chosen = reactive<Record<string, number>>({})
// The duplicates you have the most of first: three at a glance, the others on demand
const SHOWN_CHOICES = 3
const unfolded = reactive<Record<string, boolean>>({})
const sortedChoices = (offer: Offer) => offer.matches.slice().sort((a, b) => (copiesOf.value.get(b) ?? 0) - (copiesOf.value.get(a) ?? 0)
  || (cardOf.value(a)?.name ?? '').localeCompare(cardOf.value(b)?.name ?? '', 'fr'))
const choicesOf = (offer: Offer) => {
  const sorted = sortedChoices(offer)
  if (unfolded[offer.id] || sorted.length <= SHOWN_CHOICES + 1) return sorted
  const picked = chosen[offer.id]
  const first = sorted.slice(0, SHOWN_CHOICES)
  return picked !== undefined && !first.includes(picked) ? [...first, picked] : first
}
// The one you have the most of is picked already: one click changes it
const pickedFor = (offer: Offer) => chosen[offer.id] ?? sortedChoices(offer)[0]
const whyNot = (offer: Offer) => (market.value?.duplicates.some(duplicate => duplicate.tier === offer.tier)
  ? t('trades.ticket.whyOwned', { login: offer.login, tier: offer.tier })
  : t('trades.ticket.whyNone', { login: offer.login, tier: offer.tier }))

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

// Take an offer: the balance, then the trade
const taking = ref<Offer | null>(null)
const givenUid = ref<number | null>(null)
function take(offer: Offer) {
  const given = pickedFor(offer)
  if (given === undefined) return
  taking.value = offer
  givenUid.value = given
}
async function confirmTake() {
  if (!taking.value || !givenUid.value) return
  const offer = taking.value
  // One gesture per offer and card given: taking it with another card after a lost answer is a new gesture.
  await act(`accept-${offer.id}-${givenUid.value}`, { action: 'accept', offerId: offer.id, uid: givenUid.value }, t('trades.done.accepted', { card: cardOf.value(offer.uid)?.name ?? '' }))
  taking.value = null
}

// Put a duplicate up, from an empty slot of the stall
const posing = ref(false)
const posingTier = ref<'all' | CardTier>('all')
const offering = ref<number | null>(null)
const poseTiers = computed(() => {
  const counts = new Map<string, number>()
  for (const duplicate of market.value?.duplicates ?? []) counts.set(duplicate.tier, (counts.get(duplicate.tier) ?? 0) + 1)
  return [
    { value: 'all', label: t('trades.pose.all', { count: market.value?.duplicates.length ?? 0 }) },
    ...(['T0', 'T1', 'T2', 'T3'] as const).filter(tier => counts.has(tier)).map(tier => ({ value: tier, label: `${tier} (${counts.get(tier)})`, color: tier.toLowerCase() })),
  ]
})
const duplicates = computed(() => (market.value?.duplicates ?? [])
  .filter(duplicate => posingTier.value === 'all' || duplicate.tier === posingTier.value)
  .slice().sort((a, b) => (tierOrder[a.tier] ?? 9) - (tierOrder[b.tier] ?? 9)
    || (cardOf.value(a.uid)?.name ?? '').localeCompare(cardOf.value(b.uid)?.name ?? '', 'fr')))
function openPose() { offering.value = null; posing.value = true }
async function confirmOffer() {
  if (!offering.value) return
  const uid = offering.value
  if (await act(`offer-${uid}`, { action: 'offer', uid }, t('trades.done.offered'))) posing.value = false
  offering.value = null
}

// Withdraw one of mine
const withdrawing = ref<MyOffer | null>(null)
async function confirmWithdraw() {
  if (!withdrawing.value) return
  await act(`withdraw-${withdrawing.value.id}`, { action: 'withdraw', offerId: withdrawing.value.id }, t('trades.done.withdrawn'))
  withdrawing.value = null
}
const takeOpen = computed({ get: () => !!taking.value, set: value => { if (!value) taking.value = null } })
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

      <div v-else class="market">
        <RunicHeader :title="t('trades.title')" :subtitle="t('trades.subtitle')" class="market__header" />

        <!-- The Marché in three gestures, and where the player stands today -->
        <RunicBox padding="md" class="market__how">
          <div class="market__how-row">
            <ol class="market__steps" :aria-label="t('trades.how.label')">
              <li><span class="market__step-mark">{{ STEPS[0] }}</span><div><b>{{ t('trades.how.putTitle') }}</b><span>{{ t('trades.how.put') }}</span></div></li>
              <li><span class="market__step-mark">{{ STEPS[1] }}</span><div><b>{{ t('trades.how.takenTitle') }}</b><span>{{ t('trades.how.taken') }}</span></div></li>
              <li><span class="market__step-mark">{{ STEPS[2] }}</span><div><b>{{ t('trades.how.bothTitle') }}</b><span>{{ t('trades.how.both') }}</span></div></li>
            </ol>
            <dl v-if="market" class="market__ledger">
              <div :class="{ 'is-short': dayFull }"><dt>{{ t('trades.ledger.today') }}</dt><dd>{{ market.tradesToday }}<small>/{{ market.dailyLimit }}</small></dd></div>
              <div><dt>{{ t('trades.ledger.stall') }}</dt><dd>{{ open.length }}<small>/{{ market.maxOpenOffers }}</small></dd></div>
              <div :class="{ 'is-short': !unlocked }"><dt>{{ t('trades.ledger.registry') }}</dt><dd>{{ Math.floor(market.registry) }}<small> %</small></dd></div>
            </dl>
          </div>
        </RunicBox>

        <div v-if="market && (!unlocked || dayFull)" class="market__closed" role="status">
          <span class="market__closed-seal" aria-hidden="true">✦</span>
          <div v-if="!unlocked">
            <b>{{ t('trades.closed.lockedTitle', { needed: market.registryNeeded }) }}</b>
            <span>{{ t('trades.closed.locked', { have: Math.floor(market.registry) }) }}</span>
          </div>
          <div v-else>
            <b>{{ t('trades.closed.dayFullTitle') }}</b>
            <span>{{ t('trades.closed.dayFull') }}</span>
          </div>
        </div>

        <p v-if="notice" class="trades__notice" :class="`is-${notice.tone}`" role="status">{{ notice.text }}</p>

        <div v-if="failed" role="alert" class="trades__empty">
          <p>{{ t('trades.loadError') }}</p>
          <RunicButton variant="secondary" size="sm" @click="load">{{ t('collection.vault.retry') }}</RunicButton>
        </div>
        <p v-else-if="!market" class="trades__empty trades__muted">{{ t('trades.loading') }}</p>

        <div v-else class="market__layout">
          <!-- The stall of the others -->
          <section class="market__main" :aria-label="t('trades.ticket.title')">
            <header class="market__bar">
              <h2 class="market__title">{{ t('trades.ticket.title') }} <small>{{ t('trades.market.count', { count: tickets.length }, tickets.length) }}</small></h2>
              <RunicRadio v-if="tierOptions.length > 2" v-model="tierFilter" size="sm" :options="tierOptions" :aria-label="t('trades.ticket.tierLabel')" />
              <label class="market__toggle"><RunicRadio v-model="onlyFitting" :toggle="true" toggle-color="default" size="sm" /><span>{{ t('trades.market.onlyFitting') }}</span></label>
            </header>

            <div v-if="!tickets.length" class="trades__empty">
              <p class="trades__muted">{{ t(onlyFitting ? 'trades.market.noneFitting' : 'trades.market.none') }}</p>
              <RunicButton v-if="!onlyFitting && market.duplicates.length && !offersFull" size="sm" variant="primary" :disabled="!unlocked" @click="openPose">{{ t('trades.market.putFirst') }}</RunicButton>
            </div>
            <ul v-else class="market__tickets">
              <li v-for="offer in tickets" :key="offer.id" class="trades__item ticket" :class="{ 'is-closed': !offer.matches.length || !canTrade }">
                <!-- What you receive -->
                <div class="ticket__get">
                  <div class="ticket__card"><GameCard v-if="cardOf(offer.uid)" :card="cardOf(offer.uid)!" :owned="true" :show-flavour="false" /></div>
                  <div class="ticket__about">
                    <span class="ticket__kicker">{{ t('trades.ticket.get') }}</span>
                    <b class="ticket__name">{{ cardOf(offer.uid)?.name }}</b>
                    <span class="ticket__tier" :class="`is-${offer.tier.toLowerCase()}`">{{ offer.tier }}</span>
                    <span class="ticket__who">{{ t('trades.ticket.from', { login: offer.login, time: remaining(offer.expiresAt) }) }}</span>
                    <span v-if="offer.matches.length" class="ticket__gain">{{ t('trades.ticket.gain') }}</span>
                  </div>
                </div>

                <div class="ticket__hinge" aria-hidden="true">
                  <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" /><path d="M14 19 H32 M28 14 L33 19 L28 24 M34 29 H16 M20 24 L15 29 L20 34" /></svg>
                </div>

                <!-- What you give: your fitting duplicates, picked here -->
                <div class="ticket__give">
                  <span class="ticket__kicker">{{ t('trades.ticket.give') }}</span>
                  <div v-if="offer.matches.length" class="ticket__choices" role="radiogroup" :aria-label="t('trades.ticket.choices', { card: cardOf(offer.uid)?.name ?? '' })">
                    <button v-for="uid in choicesOf(offer)" :key="uid" type="button" role="radio" class="trades__choice choice"
                      :aria-checked="pickedFor(offer) === uid" :class="{ 'is-chosen': pickedFor(offer) === uid }" @click="chosen[offer.id] = uid">
                      <img :src="artOf(uid)" alt="" class="choice__art" loading="lazy" />
                      <span class="choice__name">{{ cardOf(uid)?.name }}</span>
                      <span class="choice__keep">{{ t('trades.ticket.keep', { from: copiesOf.get(uid) ?? 2, to: (copiesOf.get(uid) ?? 2) - 1 }) }}</span>
                    </button>
                    <button v-if="!unfolded[offer.id] && offer.matches.length > choicesOf(offer).length" type="button" class="choice choice--more" @click="unfolded[offer.id] = true">
                      {{ t('trades.ticket.more', { count: offer.matches.length - choicesOf(offer).length }, offer.matches.length - choicesOf(offer).length) }}
                    </button>
                  </div>
                  <p v-else class="ticket__why">{{ whyNot(offer) }}</p>
                </div>

                <div class="ticket__act">
                  <RunicButton size="sm" :variant="offer.matches.length && canTrade ? 'primary' : 'secondary'"
                    :disabled="busy || !offer.matches.length || !canTrade || pickedFor(offer) === undefined" @click="take(offer)">{{ t('trades.market.take') }}</RunicButton>
                  <span v-if="offer.matches.length && canTrade && pickedFor(offer) === undefined" class="ticket__pick">{{ t('trades.ticket.pick') }}</span>
                </div>
              </li>
            </ul>
          </section>

          <!-- Your stall -->
          <aside class="market__side">
            <RunicBox padding="md" class="stall">
              <h2 class="market__title">{{ t('trades.stall.title') }} <small>{{ open.length }}/{{ market.maxOpenOffers }}</small></h2>
              <ul class="stall__slots">
                <li v-for="offer in open" :key="offer.id" class="slot slot--full">
                  <img :src="artOf(offer.uid)" alt="" class="slot__art" />
                  <div class="slot__text"><b>{{ cardOf(offer.uid)?.name }}</b><span>{{ t('trades.stall.left', { tier: offer.tier, time: remaining(offer.expiresAt) }) }}</span></div>
                  <button type="button" class="slot__withdraw" :disabled="busy" @click="withdrawing = offer">{{ t('trades.mine.withdraw') }}</button>
                </li>
                <li v-for="n in emptySlots" :key="`empty-${n}`" class="slot slot--empty">
                  <button type="button" :disabled="!unlocked || !market.duplicates.length || busy" @click="openPose"><span aria-hidden="true">+</span> {{ t('trades.stall.empty') }}</button>
                </li>
              </ul>
              <p class="stall__note">{{ market.duplicates.length ? t('trades.stall.note') : t('trades.stall.noDuplicate') }}</p>
              <div v-if="concluded.length" class="stall__history">
                <p class="stall__kicker">{{ t('trades.stall.history') }}</p>
                <p v-for="offer in concluded" :key="offer.id">
                  {{ t('trades.stall.historyLine', { gave: cardOf(offer.uid)?.name ?? '?', got: cardOf(offer.partnerUid)?.name ?? '?', login: offer.partner ?? '?' }) }}
                </p>
              </div>
              <details class="stall__rules">
                <summary>{{ t('trades.stall.rules') }}</summary>
                <ul>
                  <li>{{ t('trades.rules.duplicate') }}</li>
                  <li>{{ t('trades.rules.tier') }}</li>
                  <li>{{ t('trades.rules.escrow') }}</li>
                  <li>{{ t('trades.rules.limits') }}</li>
                </ul>
              </details>
              <RunicButton to="/collection" variant="secondary" size="sm" class="stall__back">{{ t('trades.back') }}</RunicButton>
            </RunicBox>
          </aside>
        </div>
      </div>

      <!-- The balance: both cards face to face, before the trade is done -->
      <RunicModal v-model="takeOpen" :title="t('trades.balance.title')" max-width="lg">
        <div v-if="taking && givenUid" class="balance">
          <figure class="balance__side">
            <figcaption><span class="ticket__kicker">{{ t('trades.balance.give') }}</span><span class="balance__note">{{ t('trades.balance.keep', { count: (copiesOf.get(givenUid) ?? 2) - 1 }) }}</span></figcaption>
            <div class="balance__card"><GameCard v-if="cardOf(givenUid)" :card="cardOf(givenUid)!" :owned="true" :show-flavour="false" preview-only /></div>
          </figure>
          <div class="balance__beam" aria-hidden="true">
            <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="44" /><circle cx="60" cy="60" r="34" class="balance__inner" /><path d="M36 50 H80 M72 42 L82 50 L72 58 M84 70 H40 M48 62 L38 70 L48 78" /></svg>
            <span>{{ t('trades.balance.tiers', { get: taking.tier, give: taking.tier }) }}</span>
          </div>
          <figure class="balance__side">
            <figcaption><span class="ticket__kicker">{{ t('trades.balance.get', { login: taking.login }) }}</span><span class="balance__note balance__note--gain">{{ t('trades.balance.gain') }}</span></figcaption>
            <div class="balance__card"><GameCard v-if="cardOf(taking.uid)" :card="cardOf(taking.uid)!" :owned="true" :show-flavour="false" preview-only /></div>
          </figure>
        </div>
        <p v-if="market" class="balance__fine">{{ t('trades.balance.fine', { count: Math.max(0, market.dailyLimit - market.tradesToday - 1) }, Math.max(0, market.dailyLimit - market.tradesToday - 1)) }}</p>
        <template #footer>
          <RunicButton variant="secondary" size="sm" @click="taking = null">{{ t('trades.cancel') }}</RunicButton>
          <RunicButton variant="primary" size="sm" :disabled="busy || !givenUid" @click="confirmTake">{{ t('trades.take.confirm') }}</RunicButton>
        </template>
      </RunicModal>

      <!-- Putting a duplicate up: the duplicates by tier, one click, one sentence of what follows -->
      <RunicModal v-model="posing" :title="t('trades.pose.title')" max-width="lg" fill>
        <div class="pose">
          <RunicRadio v-if="poseTiers.length > 2" v-model="posingTier" size="sm" :options="poseTiers" :aria-label="t('trades.offer.tierLabel')" />
          <ul class="pose__grid">
            <li v-for="duplicate in duplicates" :key="duplicate.uid">
              <button type="button" class="pose__item" :class="{ 'is-chosen': offering === duplicate.uid }" :aria-pressed="offering === duplicate.uid" @click="offering = duplicate.uid">
                <div class="pose__card"><GameCard v-if="cardOf(duplicate.uid)" :card="cardOf(duplicate.uid)!" :owned="true" :show-flavour="false" preview-only /></div>
                <span class="pose__count">{{ t('trades.pose.copies', { count: duplicate.quantity, keep: duplicate.quantity - 1 }) }}</span>
              </button>
            </li>
          </ul>
          <p class="pose__summary">
            <template v-if="offering">{{ t('trades.pose.summary', { card: cardOf(offering)?.name ?? '', tier: cardOf(offering)?.tier ?? '' }) }}</template>
            <template v-else>{{ t('trades.pose.choose') }}</template>
          </p>
        </div>
        <template #footer>
          <RunicButton variant="secondary" size="sm" @click="posing = false">{{ t('trades.cancel') }}</RunicButton>
          <RunicButton variant="primary" size="sm" :disabled="busy || !offering || offersFull || !unlocked" @click="confirmOffer">{{ t('trades.pose.put') }}</RunicButton>
        </template>
      </RunicModal>

      <!-- Withdraw an offer -->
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
.trades__notice { margin: 0 0 1rem; padding: .6rem .9rem; border-radius: 3px; font: 1.05rem "Crimson Text", serif; text-align: center; }
.trades__notice.is-ok { color: #e8f0c8; background: rgba(60, 90, 40, .3); border: 1px solid rgba(150, 190, 100, .35); }
.trades__notice.is-error { color: #f3c2b0; background: rgba(110, 30, 20, .35); border: 1px solid rgba(220, 90, 60, .4); }
.trades__empty { display: grid; justify-items: center; gap: 1rem; padding: 3rem 1rem; text-align: center; }

.market { padding-bottom: 4rem; }
.market__header { margin-bottom: 1.2rem; }
.ticket__kicker, .stall__kicker { display: block; color: #c9925a; font: 700 .66rem "Cinzel", serif; letter-spacing: .18em; text-transform: uppercase; }

.market__how { margin-bottom: 1.2rem; }
.market__how-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2rem; align-items: center; }
.market__steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.6rem; margin: 0; padding: 0; list-style: none; }
.market__steps li { display: grid; grid-template-columns: auto 1fr; gap: .8rem; align-items: start; }
.market__step-mark { display: grid; width: 2.4rem; height: 2.4rem; place-items: center; color: #f0cf9a; border: 1px solid rgba(201, 146, 90, .55); border-radius: 50%; background: radial-gradient(circle, rgba(175, 96, 37, .25), transparent 70%); font: 700 .9rem "Cinzel", serif; }
.market__steps b { display: block; color: var(--text-strong); font: 700 .95rem "Cinzel", serif; letter-spacing: .03em; }
.market__steps span { color: var(--text-dim); font: 1rem/1.3 "Crimson Text", serif; }
.market__ledger { display: flex; gap: .4rem; margin: 0; }
.market__ledger div { min-width: 6.4rem; padding: .5rem .8rem; text-align: center; background: rgba(0, 0, 0, .35); border: 1px solid rgba(201, 146, 90, .25); border-radius: 3px; }
.market__ledger div.is-short { border-color: rgba(220, 90, 60, .55); }
.market__ledger dt { color: var(--text-dim); font: 700 .58rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.market__ledger dd { margin: .15rem 0 0; color: var(--text-strong); font: 700 1.5rem "Cinzel", serif; }
.market__ledger small { color: var(--text-dim); font-size: .8rem; }

.market__closed { display: flex; gap: 1rem; align-items: center; margin-bottom: 1.2rem; padding: .9rem 1.2rem; color: #f0cf9a; background: linear-gradient(90deg, rgba(110, 30, 20, .45), rgba(20, 14, 12, .6)); border: 1px solid rgba(220, 90, 60, .45); border-radius: 3px; }
.market__closed-seal { color: #ff8a5c; font-size: 1.4rem; }
.market__closed b { display: block; font: 700 1rem "Cinzel", serif; }
.market__closed span { color: #e8d6c0; font: 1.02rem/1.3 "Crimson Text", serif; }

.market__layout { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 1.4rem; align-items: start; }
.market__bar { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; margin-bottom: .8rem; }
.market__title { margin: 0; color: var(--text-strong); font: 700 1.15rem "Cinzel", serif; letter-spacing: .06em; }
.market__title small { margin-left: .4rem; color: var(--text-dim); font: italic 400 .95rem "Crimson Text", serif; letter-spacing: 0; }
.market__toggle { display: flex; gap: .5rem; align-items: center; margin-left: auto; color: var(--text-dim); font: 1rem "Crimson Text", serif; }

.market__tickets { display: grid; gap: .7rem; margin: 0; padding: 0; list-style: none; }
.ticket { display: grid; grid-template-columns: 330px 56px minmax(0, 1fr) auto; gap: 1rem; align-items: center; padding: .8rem 1.2rem .8rem .8rem;
  background: linear-gradient(180deg, rgba(30, 24, 20, .92), rgba(16, 13, 11, .95)); border: 1px solid rgba(201, 146, 90, .22); border-radius: 4px; }
.ticket.is-closed { opacity: .62; }
.ticket__get { display: grid; grid-template-columns: 112px 1fr; gap: 1rem; align-items: center; }
.ticket__card { width: 215px; zoom: .52; }
.ticket__about { display: grid; gap: .22rem; justify-items: start; }
.ticket__name { color: var(--text-strong); font: 700 1.02rem/1.2 "Cinzel", serif; }
.ticket__tier { padding: 0 .45rem; color: #111; border-radius: 2px; font: 700 .7rem/1.5 "Cinzel", serif; }
.ticket__tier.is-t0 { background: var(--color-tier-t0); } .ticket__tier.is-t1 { background: #a493b8; } .ticket__tier.is-t2 { background: #84a2b5; } .ticket__tier.is-t3 { background: #8a8a8e; }
.ticket__who { color: var(--text-dim); font: .98rem "Crimson Text", serif; }
.ticket__gain { color: #9fd08a; font: italic .95rem "Crimson Text", serif; }
.ticket__hinge svg { width: 48px; height: 48px; fill: none; stroke: #c9925a; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.ticket__hinge circle { stroke: rgba(201, 146, 90, .45); fill: rgba(175, 96, 37, .12); }
.ticket__give { display: grid; gap: .45rem; }
.ticket__choices { display: flex; flex-wrap: wrap; gap: .55rem; }
.ticket__why { margin: 0; max-width: 30rem; color: #cbb89b; font: italic 1.02rem/1.3 "Crimson Text", serif; }
.ticket__act { display: grid; justify-items: center; gap: .35rem; }
.ticket__pick { color: #c9925a; font: italic .95rem "Crimson Text", serif; }
.choice { display: grid; grid-template-columns: 44px auto; grid-template-rows: auto auto; column-gap: .55rem; align-items: center; padding: .35rem .7rem .35rem .35rem; color: inherit; text-align: left;
  background: rgba(0, 0, 0, .35); border: 1px solid rgba(201, 146, 90, .25); border-radius: 3px; cursor: pointer; transition: border-color .2s, box-shadow .2s; }
.choice:hover { border-color: rgba(240, 176, 106, .6); }
.choice:focus-visible { outline: 1px solid #f0b06a; outline-offset: 2px; }
.choice.is-chosen { border-color: #f0b06a; box-shadow: 0 0 0 1px #f0b06a, 0 0 14px rgba(240, 176, 106, .25); }
.choice--more { display: flex; align-items: center; padding: .35rem .9rem; color: #d39a5f; font: italic 1rem "Crimson Text", serif; }
.choice__art { grid-row: 1 / 3; width: 44px; height: 44px; object-fit: contain; background: radial-gradient(circle, rgba(255, 255, 255, .06), transparent 70%); }
.choice__name { color: var(--text-strong); font: 700 .8rem "Cinzel", serif; }
.choice__keep { color: var(--text-dim); font: .9rem "Crimson Text", serif; }

.stall { position: sticky; top: 1rem; }
.stall__slots { display: grid; gap: .5rem; margin: .8rem 0; padding: 0; list-style: none; }
.slot { min-height: 64px; border-radius: 3px; }
.slot--full { display: grid; grid-template-columns: 52px 1fr auto; gap: .7rem; align-items: center; padding: .4rem .6rem; background: rgba(0, 0, 0, .35); border: 1px solid rgba(201, 146, 90, .35); }
.slot__art { width: 52px; height: 52px; object-fit: contain; }
.slot__text b { display: block; color: var(--text-strong); font: 700 .82rem "Cinzel", serif; }
.slot__text span { color: var(--text-dim); font: .92rem "Crimson Text", serif; }
.slot__withdraw { color: #d39a5f; background: none; border: 0; font: 700 .62rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; cursor: pointer; }
.slot__withdraw:hover { color: #f0cf9a; }
.slot--empty button { display: flex; width: 100%; height: 64px; gap: .5rem; align-items: center; justify-content: center; color: #c9925a; background: rgba(0, 0, 0, .18);
  border: 1px dashed rgba(201, 146, 90, .4); border-radius: 3px; font: 700 .72rem "Cinzel", serif; letter-spacing: .12em; text-transform: uppercase; cursor: pointer; }
.slot--empty button:hover:not(:disabled) { border-color: #f0b06a; color: #f0cf9a; }
.slot--empty button span { font-size: 1.1rem; }
.slot--empty button:disabled { opacity: .4; cursor: not-allowed; }
.stall__note { margin: 0 0 1rem; color: var(--text-dim); font: italic .98rem "Crimson Text", serif; }
.stall__history { display: grid; gap: .4rem; padding-top: .9rem; border-top: 1px solid rgba(201, 146, 90, .18); }
.stall__history p { margin: 0; color: var(--text-dim); font: .98rem/1.3 "Crimson Text", serif; }
.stall__rules { margin-top: 1rem; color: var(--text-dim); font: 1rem/1.3 "Crimson Text", serif; }
.stall__rules summary { color: #d39a5f; font-style: italic; cursor: pointer; }
.stall__rules ul { display: grid; gap: .45rem; margin: .6rem 0 0; padding: 0 0 0 1rem; }
.stall__back { margin-top: 1.2rem; }

.balance { display: grid; grid-template-columns: 1fr auto 1fr; gap: 1.6rem; align-items: center; padding: .4rem 1rem 0; }
.balance__side { display: grid; justify-items: center; gap: .7rem; margin: 0; }
.balance__side figcaption { display: grid; justify-items: center; gap: .2rem; }
.balance__card { width: 215px; zoom: .95; }
.balance__note { color: var(--text-dim); font: italic 1rem "Crimson Text", serif; }
.balance__note--gain { color: #9fd08a; }
.balance__beam { display: grid; justify-items: center; gap: .5rem; color: #c9925a; font: 700 .7rem "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase; }
.balance__beam svg { width: 110px; height: 110px; fill: none; stroke: #f0b06a; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.balance__beam circle { stroke: rgba(201, 146, 90, .5); fill: rgba(175, 96, 37, .12); }
.balance__beam .balance__inner { stroke: rgba(201, 146, 90, .25); fill: none; }
.balance__fine { margin: 1.2rem 0 0; color: var(--text-dim); font: italic 1rem "Crimson Text", serif; text-align: center; }

/* The duplicates take the height left between the tabs and the sentence; on a very low screen they keep
   a row's height, and the whole content scrolls */
.pose { display: flex; flex: 0 1 auto; flex-direction: column; gap: 1rem; min-height: 0; }
.pose > * { flex: none; }
.pose__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 1rem; flex: 0 1 auto; min-height: 13rem; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
.pose__item { display: grid; justify-items: center; gap: .5rem; width: 100%; padding: .5rem; color: inherit; background: none; border: 1px solid transparent; border-radius: 4px; cursor: pointer; }
.pose__item:hover { border-color: rgba(201, 146, 90, .45); }
.pose__item.is-chosen { border-color: #f0b06a; box-shadow: 0 0 0 1px #f0b06a, 0 0 18px rgba(240, 176, 106, .3); }
.pose__item :deep(*) { pointer-events: none; }
.pose__card { width: 215px; zoom: .68; }
.pose__count { color: var(--text-dim); font: .95rem "Crimson Text", serif; }
.pose__summary { margin: 0; padding: .8rem 1rem; color: #e0d2bb; background: rgba(0, 0, 0, .3); border-left: 2px solid #c9925a; font: 1.05rem/1.35 "Crimson Text", serif; }

@media (max-width: 1200px) {
  .ticket { grid-template-columns: 300px 48px minmax(0, 1fr); }
  .ticket__act { grid-column: 1 / -1; justify-items: end; }
}
</style>
