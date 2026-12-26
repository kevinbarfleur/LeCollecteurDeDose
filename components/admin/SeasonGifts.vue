<script setup lang="ts">
// The gifts of the events seen from the admin (db/neon/042): the two versions of the card face to face
// with who chose each, then the choices day by day. A card opens in large, as in the Coffre. A running gift can be closed for a while, and
// opened again. Launching one is not done here (db/neon/041_event_gifts.sql).
import { eventCard, siteEvents, type GiftChoice } from '~/utils/eventCards'
import type { SeasonAdminGift, SeasonAdminGiftClaim, SeasonAdminGifts } from '~/types/seasonAdmin'
import AdminEmblem from './AdminEmblem.vue'

const props = defineProps<{ busy: boolean, submit: (action: string, values: Record<string, unknown>) => Promise<unknown> }>()
const { t } = useI18n()
const { confirm } = useConfirmModal()
const { data, error, refresh } = useFetch<SeasonAdminGifts>('/api/sets/admin', { query: { view: 'gifts' }, lazy: true, server: false, deep: false })

// The choices come in during a live: the view follows them while it is on screen
let follow: ReturnType<typeof setInterval> | undefined
onMounted(() => { follow = setInterval(() => { if (!document.hidden && !props.busy) void refresh() }, 20_000) })
onBeforeUnmount(() => clearInterval(follow))

const CHOICES: GiftChoice[] = ['keep', 'vaal']
const DAY = 24 * 3600_000
const number = new Intl.NumberFormat('fr-FR')
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' })
const dayName = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
const dayShort = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'short', day: 'numeric' })
const moment = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
// French writes the first of a month « 1er », which Intl does not
const time = (value: string | number) => moment.format(new Date(value)).replace(/^1 /, '1er ')

/** The days of a gift, in Paris, from its launch to its last day, with the choices of each. */
function daysOf(gift: SeasonAdminGift) {
  if (!gift.openedAt) return []
  const first = Date.parse(dayKey.format(Date.parse(gift.openedAt)))
  const last = Date.parse(dayKey.format(Date.parse(gift.closesAt) - 1))
  const today = dayKey.format(Date.now())
  const days = Array.from({ length: Math.min(62, Math.max(1, (last - first) / DAY + 1)) }, (_, index) => {
    const at = first + index * DAY
    return { key: dayKey.format(at), at, keep: 0, vaal: 0 }
  })
  const byKey = new Map(days.map(day => [day.key, day]))
  for (const claim of gift.claims) {
    const day = byKey.get(dayKey.format(Date.parse(claim.at)))
    if (day) day[claim.choice]++
  }
  const peak = Math.max(1, ...days.map(day => day.keep + day.vaal))
  return days.map(day => ({
    ...day, total: day.keep + day.vaal, name: dayName.format(day.at), short: dayShort.format(day.at),
    keepHeight: `${day.keep / peak * 100}%`, vaalHeight: `${day.vaal / peak * 100}%`, today: day.key === today, ahead: day.key > today,
  }))
}

function mood(keep: number, vaal: number) {
  if (!keep && !vaal) return 'none'
  if (!keep) return 'allVaal'
  if (!vaal) return 'allKeep'
  return keep === vaal ? 'tie' : vaal > keep ? 'vaal' : 'keep'
}

const gifts = computed(() => (data.value?.gifts ?? []).map((gift) => {
  const [slug, event] = Object.entries(siteEvents).find(([, entry]) => entry.gift === gift.id) ?? []
  const total = gift.claims.length
  const count = (choice: GiftChoice) => gift.claims.filter(claim => claim.choice === choice).length
  // Rounded together, so that both shares always make 100
  const vaalShare = total ? Math.round(count('vaal') / total * 100) : 0
  return {
    ...gift, slug, total, name: event?.name ?? gift.id, mood: mood(count('keep'), count('vaal')), days: daysOf(gift),
    sides: CHOICES.map(choice => ({
      choice, card: eventCard(gift.id, choice), claims: gift.claims.filter(claim => claim.choice === choice), count: count(choice),
      share: !total ? 0 : choice === 'vaal' ? vaalShare : 100 - vaalShare,
    })),
  }
}))

const loginOf = (claim: SeasonAdminGiftClaim) => claim.login ?? t('seasonAdmin.gifts.unknown', { id: claim.playerId })
const broken = ref(new Set<string>())

async function pause(gift: SeasonAdminGift, name: string) {
  if (props.busy) return
  const paused = gift.state === 'open'
  const words = paused ? 'close' : 'reopen'
  if (!await confirm({
    title: t(`seasonAdmin.gifts.${words}.title`, { name }), message: t(`seasonAdmin.gifts.${words}.message`),
    confirmText: t(`seasonAdmin.gifts.${words}.action`), cancelText: t('common.cancel'),
  })) return
  await props.submit('event_gift', { gift: gift.id, paused })
  await refresh()
}
</script>

<template>
  <RunicBox v-if="error && !data" padding="md" :wear="false" class="admin-panel">
    <p role="alert">{{ t('seasonAdmin.gifts.failed') }}</p>
    <RunicButton size="sm" @click="refresh()">{{ t('seasonAdmin.feedback.retry') }}</RunicButton>
  </RunicBox>
  <p v-else-if="!data" role="status" class="admin-muted">{{ t('seasonAdmin.gifts.loading') }}</p>
  <RunicBox v-else-if="!gifts.length" padding="md" :wear="false" class="admin-panel">
    <div class="admin-empty-state"><AdminEmblem id="gifts" :size="58" dim /><p>{{ t('seasonAdmin.gifts.empty') }}</p></div>
  </RunicBox>
  <template v-else>
    <section v-for="gift in gifts" :key="gift.id" class="admin-gift-event" :aria-label="gift.name">
      <RunicBox padding="md" :wear="false" class="admin-panel admin-gift">
        <div class="admin-panel__heading">
          <div class="admin-panel__heading admin-panel__heading--emblem">
            <AdminEmblem id="gifts" :size="48" :dim="gift.state !== 'open'" />
            <div>
              <h2>{{ gift.name }}</h2>
              <p class="admin-muted">{{ gift.openedAt
                ? t(gift.state === 'over' ? 'seasonAdmin.gifts.ran' : 'seasonAdmin.gifts.runs', { from: time(gift.openedAt), to: time(Date.parse(gift.closesAt) - 1) })
                : t('seasonAdmin.gifts.notLaunched') }}</p>
            </div>
          </div>
          <div class="admin-gift__actions">
            <span class="admin-signal" :data-tone="gift.state === 'open' ? 'ok' : 'waiting'">{{ t(`seasonAdmin.gifts.state.${gift.state}`) }}</span>
            <RunicButton v-if="gift.state === 'open' || gift.state === 'paused'" size="sm" variant="secondary" :disabled="busy"
              @click="pause(gift, gift.name)">{{ t(`seasonAdmin.gifts.${gift.state === 'open' ? 'close' : 'reopen'}.action`) }}</RunicButton>
          </div>
        </div>

        <!-- Face to face: the card taken as it is, the card Vaaled. -->
        <div class="admin-gift__duel">
          <section v-for="side in gift.sides" :key="side.choice" class="admin-gift__side" :data-choice="side.choice"
            :aria-label="t(`seasonAdmin.gifts.choice.${side.choice}`)">
            <GameCard v-if="side.card" :card="side.card" :finish="side.card.event" :owned="true" :show-flavour="false" class="admin-gift__card" />
            <div class="admin-gift__score">
              <h3>{{ t(`seasonAdmin.gifts.choice.${side.choice}`) }}</h3>
              <p class="admin-gift__count">{{ number.format(side.count) }}</p>
              <p v-if="gift.total" class="admin-gift__share">{{ t('seasonAdmin.gifts.share', { share: side.share }) }}</p>
            </div>
          </section>
          <p class="admin-gift__total">
            <strong>{{ number.format(gift.total) }}</strong>
            <span>{{ t('seasonAdmin.gifts.choices', gift.total) }}</span>
            <small>{{ t('seasonAdmin.gifts.outOf', { count: number.format(data.players) }, data.players) }}</small>
          </p>
        </div>
        <p class="admin-gift__hint admin-muted">{{ t('seasonAdmin.gifts.enlarge') }}</p>
        <div class="admin-gift__scale" :class="{ 'is-empty': !gift.total }" aria-hidden="true">
          <span v-for="side in gift.sides" v-show="side.count" :key="side.choice" :data-choice="side.choice" :style="{ flexGrow: side.count }"></span>
        </div>
        <p class="admin-gift__mood">{{ t(`seasonAdmin.gifts.mood.${gift.mood}`) }}</p>
      </RunicBox>

      <div v-if="gift.total" class="admin-panels admin-gift__camps">
        <RunicBox v-for="side in gift.sides" :key="side.choice" padding="md" :wear="false" class="admin-panel" :data-choice="side.choice">
          <div class="admin-panel__heading">
            <h2>{{ t(`seasonAdmin.gifts.camp.${side.choice}`) }}</h2>
            <span class="admin-state">{{ t('seasonAdmin.gifts.playerCount', { count: number.format(side.count) }, side.count) }}</span>
          </div>
          <p v-if="!side.count" class="admin-muted">{{ t(`seasonAdmin.gifts.nobody.${side.choice}`) }}</p>
          <ul v-else class="admin-gift__players" :tabindex="side.count > 8 ? 0 : undefined" :aria-label="t(`seasonAdmin.gifts.camp.${side.choice}`)">
            <li v-for="claim in side.claims" :key="claim.playerId">
              <span class="admin-gift__avatar" aria-hidden="true">
                <img v-if="claim.avatarUrl && !broken.has(claim.playerId)" :src="claim.avatarUrl" alt="" loading="lazy" @error="broken.add(claim.playerId)">
                <template v-else>{{ (claim.login ?? '?').charAt(0).toUpperCase() }}</template>
              </span>
              <b>{{ loginOf(claim) }}</b>
              <time :datetime="claim.at">{{ time(claim.at) }}</time>
            </li>
          </ul>
        </RunicBox>
      </div>

      <RunicBox v-if="gift.total && gift.days.length" padding="md" :wear="false" class="admin-panel">
        <div class="admin-panel__heading">
          <h2>{{ t('seasonAdmin.gifts.days.title') }}</h2>
          <p class="admin-gift__legend"><span v-for="choice in CHOICES" :key="choice" :data-choice="choice">{{ t(`seasonAdmin.gifts.choice.${choice}`) }}</span></p>
        </div>
        <div class="admin-gift__chart">
          <ol :style="{ '--days': gift.days.length }">
            <li v-for="day in gift.days" :key="day.key" :class="{ 'is-today': day.today, 'is-ahead': day.ahead }">
              <div class="admin-gift__column" aria-hidden="true">
                <b v-if="day.total">{{ day.total }}</b>
                <span v-if="day.vaal" data-choice="vaal" :style="{ height: day.vaalHeight }"></span>
                <span v-if="day.keep" data-choice="keep" :style="{ height: day.keepHeight }"></span>
              </div>
              <time :datetime="day.key" aria-hidden="true">{{ day.short }}</time>
              <span class="sr-only">{{ t('seasonAdmin.gifts.days.detail', { day: day.name, keep: day.keep, vaal: day.vaal }) }}</span>
            </li>
          </ol>
        </div>
      </RunicBox>
    </section>
  </template>
</template>

<style scoped>
.admin-gift-event { display: grid; gap: var(--admin-gap); min-width: 0; }
.admin-gift, .admin-gift__camps, .admin-gift__legend, .admin-gift__chart { --gift-keep: #d59a4a; --gift-vaal: #c23a2b; }
[data-choice="keep"] { --side: var(--gift-keep, #d59a4a); }
[data-choice="vaal"] { --side: var(--gift-vaal, #c23a2b); }

.admin-gift__actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px 16px; }

/* The duel: gold on the left, blood on the right, the count of the choices between them. */
.admin-gift__duel { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 18px 28px; margin-top: 10px; }
.admin-gift__side { display: flex; align-items: center; justify-content: center; gap: 26px; grid-column: 1; grid-row: 1; min-width: 0; }
.admin-gift__side[data-choice="vaal"] { grid-column: 3; flex-direction: row-reverse; }
/* The card's own height, without the room it keeps in a grid */
.admin-gift__side .admin-gift__card { flex: none; width: clamp(178px, 17vw, 264px); height: auto; min-height: 0; }
.admin-gift__score { min-width: 0; }
.admin-gift__side[data-choice="vaal"] .admin-gift__score { text-align: right; }
.admin-gift__count { color: color-mix(in srgb, var(--side) 84%, #fff3df); font: 700 clamp(2.6rem, 4.6vw, 4.2rem)/1.05 "Cinzel", Georgia, serif; text-shadow: 0 0 26px color-mix(in srgb, var(--side) 55%, transparent); }
.admin-gift__share { color: var(--admin-muted); font-style: italic; }
.admin-gift__total { display: grid; justify-items: center; gap: 2px; grid-column: 2; grid-row: 1; padding-inline: 24px; border-inline: 1px solid var(--admin-border); text-align: center; }
.admin-gift__total strong { font: 700 1.7rem/1.1 "Cinzel", Georgia, serif; }
.admin-gift__total span { color: var(--admin-gold-dim); font: 700 .66rem/1.3 "Cinzel", Georgia, serif; letter-spacing: .16em; text-transform: uppercase; }
.admin-gift__total small { font-style: italic; }

.admin-gift__hint { margin-top: 10px; font-style: italic; text-align: center; }
.admin-gift__scale { display: flex; gap: 3px; height: 12px; margin-top: 14px; padding: 2px; border: 1px solid var(--mat-groove-border); border-radius: 7px; background: var(--mat-groove); }
.admin-gift__scale span { flex: 0 1 0; min-width: 6px; border-radius: 4px; background: linear-gradient(180deg, color-mix(in srgb, var(--side) 78%, #fff), var(--side) 45%, color-mix(in srgb, var(--side) 60%, #000)); transition: flex-grow .6s ease; }
.admin-gift__mood { color: var(--text-body); font-size: 1.1rem; font-style: italic; text-align: center; }

/* Who is on which side, the latest first. */
.admin-gift__camps { align-items: start; }
.admin-gift__players { display: grid; max-height: 372px; padding: 0; overflow-y: auto; list-style: none; }
.admin-gift__players li { display: flex; align-items: center; gap: 12px; min-width: 0; padding: 7px 8px 7px 4px; border-top: 1px solid var(--admin-border); }
.admin-gift__players li:first-child { border-top: 0; }
.admin-gift__players b { flex: 1; min-width: 0; overflow: hidden; color: var(--admin-text); font: 700 .86rem/1.3 "Cinzel", Georgia, serif; text-overflow: ellipsis; white-space: nowrap; }
.admin-gift__players time { flex: none; color: var(--admin-muted); font-size: .95rem; font-style: italic; }
.admin-gift__avatar { display: grid; place-items: center; flex: none; width: 34px; height: 34px; overflow: hidden; border-radius: 50%; background: radial-gradient(circle at 50% 35%, #2a2018, #0e0c0a); box-shadow: 0 0 0 1px #000, 0 0 0 2px var(--side); color: var(--admin-text); font: 700 .9rem/1 "Cinzel", Georgia, serif; }
.admin-gift__avatar img { width: 100%; height: 100%; object-fit: cover; }

/* Day by day. */
.admin-gift__legend { display: flex; flex-wrap: wrap; gap: 4px 18px; color: var(--admin-muted); font-style: italic; }
.admin-gift__legend span { display: inline-flex; align-items: center; gap: 7px; }
.admin-gift__legend span::before { content: ""; width: 10px; height: 10px; border-radius: 2px; background: var(--side); }
.admin-gift__chart { overflow-x: auto; }
.admin-gift__chart ol { display: grid; grid-template-columns: repeat(var(--days), minmax(46px, 1fr)); gap: 8px; padding: 0; list-style: none; }
.admin-gift__chart li { position: relative; display: grid; justify-items: center; gap: 6px; }
.admin-gift__column { display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 2px; width: 100%; height: 150px; padding-top: 22px; border-bottom: 1px solid var(--admin-border); }
.admin-gift__column b { color: #f0c49d; font: 700 .8rem/1.4 "Cinzel", Georgia, serif; }
.admin-gift__column span { flex: 0 1 auto; width: min(70%, 54px); min-height: 4px; border-radius: 3px; background: linear-gradient(180deg, color-mix(in srgb, var(--side) 82%, #fff), var(--side) 30%, color-mix(in srgb, var(--side) 52%, #000)); }
.admin-gift__chart time { color: var(--admin-muted); font: 700 .7rem/1.2 "Cinzel", Georgia, serif; }
.admin-gift__chart .is-today time { color: #ffcf95; }
.admin-gift__chart .is-ahead { opacity: .45; }

@media (max-width: 1240px) {
  .admin-gift__side, .admin-gift__side[data-choice] { flex-direction: column; gap: 14px; }
  .admin-gift__score, .admin-gift__side[data-choice="vaal"] .admin-gift__score { text-align: center; }
}
@media (max-width: 760px) {
  .admin-gift__duel { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 12px; }
  .admin-gift__side[data-choice="vaal"] { grid-column: 2; }
  .admin-gift__total { grid-column: 1 / -1; grid-row: 2; padding: 12px 0 0; border-inline: 0; border-top: 1px solid var(--admin-border); }
  .admin-gift__side .admin-gift__card { width: min(100%, 150px); }
  .admin-gift__camps { grid-template-columns: minmax(0, 1fr); }
}
</style>
