<script setup lang="ts">
// The season-2 sheet of a player in the admin (db/neon/023): ascendancy and feats, the powers worn
// (Karui shield, Priest reprieve and held card, Explorer runes and wards), No Balls, the Marché, the
// cards set aside and the last Vaals, with the admin's hand on each power. Every action goes through
// the dashboard's `submit` (one request id per intent, audited once).
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'
import AdminEmblem from '~/components/admin/AdminEmblem.vue'
import type { AscendancyId, AscendancyState } from '~/types/ascendancy'
import { ascendancies, ascendancyById } from '~/utils/ascendancies'
import { cardByUid } from '~/utils/staticCardCatalog'
import AdminStud from '~/components/admin/AdminStud.vue'
import RuneGlyph from '~/components/ascendancy/RuneGlyph.vue'
import NoBallsGauge from '~/components/noBalls/NoBallsGauge.vue'

type Sheet = {
  ascendancy: AscendancyState
  held: { uid: number, foil: boolean, savedAt: string } | null
  noBalls: { enabled: boolean, started: boolean, points: number, level: number, multiplier: number, thresholds?: number[] }
  runes: { id: string, name: string, enabled: boolean, quantity: number }[]
  wards: { uid: number, foil: boolean, createdAt: string }[]
  offers: { id: string, uid: number, tier: string, createdAt: string, expiresAt: string }[]
  trades: number
  escrow: { kind: string, uid: number, foil: boolean }[]
  corruptions: { uid: number, foil: boolean, outcome: string, resultUid: number | null, source: string, blocked: string | null, corrupted?: boolean, createdAt: string }[]
}

const props = defineProps<{ playerId: string, busy: boolean, submit: (action: string, values: Record<string, unknown>) => Promise<unknown> }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()

const sheet = shallowRef<Sheet>()
const failed = ref(false)
async function load() {
  failed.value = false
  try { sheet.value = (await $fetch<{ sheet: Sheet }>('/api/sets/admin', { query: { sheet: props.playerId } })).sheet } catch { failed.value = true }
}
watch(() => props.playerId, () => { sheet.value = undefined; void load() }, { immediate: true })

async function act(power: string, details: Record<string, unknown> = {}) {
  if (props.busy) return
  if (await props.submit('player_power', { playerId: props.playerId, power, details })) {
    await load()
    emit('changed')
  }
}

const cardName = (uid: number | null | undefined, foil = false) => {
  const name = (uid && cardByUid.get(uid)?.name) || t('seasonAdmin.players.sheet.someCard')
  return foil ? t('seasonAdmin.players.sheet.foilName', { name }) : name
}
const when = (value: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris' }).format(new Date(value))
const percent = (value: number) => `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`
const state = computed(() => sheet.value?.ascendancy)
const rows = computed(() => ascendancies.map(info => {
  const entry = state.value?.ascendancies.find(item => item.id === info.id)
  return { info, feat: entry?.feat, unlocked: Boolean(entry?.unlockedAt), worn: state.value?.current === info.id }
}))
const outcome = (value: string) => t(`seasonAdmin.players.sheet.outcomes.${value}`)
const art = (uid: number | null | undefined) => (uid && cardByUid.get(uid)?.gameData?.img) || ''
const progress = (feat?: { value: number, target: number }) => feat ? Math.min(100, feat.value / Math.max(1, feat.target) * 100) : 0
const holder = (kind: string) => t(`seasonAdmin.players.sheet.holders.${kind === 'temple' ? 'temple' : 'trade'}`)
</script>

<template>
  <div class="player-sheet">
    <RunicBox v-if="failed" padding="md" :wear="false" class="admin-panel">
      <p role="alert">{{ t('seasonAdmin.players.sheet.failed') }}</p>
      <RunicButton size="sm" @click="load">{{ t('seasonAdmin.feedback.retry') }}</RunicButton>
    </RunicBox>
    <p v-else-if="!sheet" role="status" class="admin-muted">{{ t('seasonAdmin.players.sheet.loading') }}</p>

    <template v-else>
      <!-- ===== The four ascendancies: the feat of each, unlocked or not, worn or not ===== -->
      <RunicBox padding="md" :wear="false" class="admin-panel">
        <div class="admin-panel__heading">
          <div>
            <h2>{{ t('seasonAdmin.players.sheet.ascendancy.title') }}</h2>
            <p class="admin-muted">{{ t('seasonAdmin.players.sheet.ascendancy.help') }}</p>
          </div>
          <span class="player-sheet__registry">{{ t('seasonAdmin.players.sheet.ascendancy.registry', { share: percent(state!.registry), needed: percent(state!.registryNeeded) }) }}</span>
        </div>
        <ul class="player-sheet__ascendancies">
          <li v-for="row in rows" :key="row.info.id" class="player-sheet__ascendancy" :class="{ 'is-worn': row.worn, 'is-locked': !row.unlocked }"
            :style="{ '--hue': row.info.hue }">
            <AscendancyEmblem :id="row.info.id as AscendancyId" :size="58" :dim="!row.unlocked" />
            <h3>{{ t(row.info.nameKey) }}</h3>
            <span class="admin-state" :class="{ 'is-positive': row.unlocked && !row.worn, 'is-pending': row.worn }">
              {{ t(row.worn ? 'seasonAdmin.players.sheet.ascendancy.worn' : row.unlocked ? 'seasonAdmin.players.sheet.ascendancy.unlocked' : 'seasonAdmin.players.sheet.ascendancy.locked') }}
            </span>
            <div v-if="row.feat" class="player-sheet__feat">
              <span class="player-sheet__feat-bar"><span :style="{ width: progress(row.feat) + '%' }" /></span>
              <small>{{ t('seasonAdmin.players.sheet.ascendancy.feat', { value: row.feat.value, target: row.feat.target, unit: t(row.info.unitKey, { count: row.feat.target }, row.feat.target) }) }}</small>
            </div>
            <RunicButton v-if="!row.unlocked" size="sm" variant="secondary" :disabled="busy" @click="act('unlock', { ascendancy: row.info.id })">{{ t('seasonAdmin.players.sheet.ascendancy.unlock') }}</RunicButton>
            <RunicButton v-else size="sm" variant="ghost" :disabled="busy || row.worn" @click="act('lock', { ascendancy: row.info.id })">{{ t('seasonAdmin.players.sheet.ascendancy.lock') }}</RunicButton>
          </li>
        </ul>
      </RunicBox>

      <div class="admin-panels">
        <!-- ===== The powers worn ===== -->
        <RunicBox padding="md" :wear="false" class="admin-panel">
          <h2>{{ t('seasonAdmin.players.sheet.powers.title') }}</h2>
          <div class="admin-settings-row admin-settings-row--emblem">
            <AscendancyEmblem id="karui_guardian" :size="40" :dim="!state!.shield" />
            <div>
              <h3>{{ t('seasonAdmin.players.sheet.powers.shield') }}</h3>
              <p>{{ state!.shield ? t('seasonAdmin.players.sheet.powers.shieldUp', { since: when(state!.shield.boughtAt) }) : t('seasonAdmin.players.sheet.powers.shieldDown') }}</p>
            </div>
            <RunicButton v-if="!state!.shield" size="sm" variant="secondary" :disabled="busy" @click="act('shield_give')">{{ t('seasonAdmin.players.sheet.powers.shieldGive') }}</RunicButton>
            <RunicButton v-else size="sm" variant="ghost" :disabled="busy" @click="act('shield_remove')">{{ t('seasonAdmin.players.sheet.powers.shieldRemove') }}</RunicButton>
          </div>
          <div class="admin-settings-row admin-settings-row--emblem">
            <AscendancyEmblem id="vaal_priest" :size="40" :dim="!state!.reprieve && !sheet.held" />
            <div>
              <h3>{{ t('seasonAdmin.players.sheet.powers.reprieve') }}</h3>
              <p v-if="state!.reprieve">{{ t('seasonAdmin.players.sheet.powers.reprieveOpen', { card: cardName(state!.reprieve.uid, state!.reprieve.foil), until: when(state!.reprieve.expiresAt) }) }}</p>
              <p v-else-if="sheet.held">{{ t('seasonAdmin.players.sheet.powers.held', { card: cardName(sheet.held.uid, sheet.held.foil) }) }}</p>
              <p v-else>{{ t('seasonAdmin.players.sheet.powers.reprieveNone') }}</p>
            </div>
            <RunicButton v-if="state!.reprieve" size="sm" variant="ghost" :disabled="busy" @click="act('reprieve_release')">{{ t('seasonAdmin.players.sheet.powers.release') }}</RunicButton>
            <RunicButton v-else-if="sheet.held" size="sm" variant="ghost" :disabled="busy" @click="act('hold_clear')">{{ t('seasonAdmin.players.sheet.powers.holdClear') }}</RunicButton>
            <span v-else />
          </div>
          <p class="player-sheet__caption">{{ t('seasonAdmin.players.sheet.powers.runes') }}</p>
          <p v-if="!sheet.runes.length" class="admin-muted">{{ t('seasonAdmin.players.sheet.powers.runesNone') }}</p>
          <ul v-else class="player-sheet__runes">
            <li v-for="(rune, index) in sheet.runes" :key="rune.id" :class="{ 'is-empty': !rune.quantity }">
              <RuneGlyph :index="index" :size="34" :dim="!rune.quantity" />
              <span>{{ rune.name }}<small v-if="!rune.enabled"> · {{ t('seasonAdmin.players.sheet.powers.runeRetired') }}</small></span>
              <span class="player-sheet__stepper">
                <AdminStud icon="minus" :label="t('seasonAdmin.players.sheet.powers.runeLess', { name: rune.name })" :disabled="busy || !rune.quantity" @click="act('runes', { rune: rune.id, amount: -1 })" />
                <b>{{ rune.quantity }}</b>
                <AdminStud icon="plus" :label="t('seasonAdmin.players.sheet.powers.runeMore', { name: rune.name })" :disabled="busy" @click="act('runes', { rune: rune.id, amount: 1 })" />
              </span>
            </li>
          </ul>
          <p class="player-sheet__caption">{{ t('seasonAdmin.players.sheet.powers.wards') }}</p>
          <p v-if="!sheet.wards.length" class="admin-muted">{{ t('seasonAdmin.players.sheet.powers.wardsNone') }}</p>
          <ul v-else class="player-sheet__cards">
            <li v-for="ward in sheet.wards" :key="`${ward.uid}-${ward.foil}`">
              <span class="player-sheet__art"><img v-if="art(ward.uid)" :src="art(ward.uid)" alt="" loading="lazy"><AdminEmblem v-else id="cards" :size="24" dim /></span>
              <span>{{ cardName(ward.uid, ward.foil) }}</span>
              <RunicButton size="xs" variant="ghost" :disabled="busy" @click="act('ward_remove', { uid: ward.uid, foil: ward.foil })">{{ t('seasonAdmin.players.sheet.powers.wardRemove') }}</RunicButton>
            </li>
          </ul>
        </RunicBox>

        <div class="player-sheet__column">
          <!-- ===== No Balls, with the site's own gauge ===== -->
          <RunicBox padding="md" :wear="false" class="admin-panel">
            <div class="admin-panel__heading">
              <h2>{{ t('seasonAdmin.players.sheet.noBalls.title') }}</h2>
              <span v-if="sheet.noBalls.level" class="player-sheet__level">{{ 'I'.repeat(sheet.noBalls.level) }}</span>
            </div>
            <p v-if="!sheet.noBalls.enabled" class="admin-muted">{{ t('seasonAdmin.players.sheet.noBalls.disabled') }}</p>
            <NoBallsGauge :points="sheet.noBalls.points" :thresholds="sheet.noBalls.thresholds ?? [25, 50, 75]" scale :paused="!sheet.noBalls.enabled" />
            <dl class="admin-metrics">
              <div><dt>{{ t('seasonAdmin.players.sheet.noBalls.level') }}</dt><dd>{{ sheet.noBalls.level ? 'I'.repeat(sheet.noBalls.level) : '0' }}</dd></div>
              <div><dt>{{ t('seasonAdmin.players.sheet.noBalls.points') }}</dt><dd>{{ Math.floor(sheet.noBalls.points) }}</dd></div>
              <div><dt>{{ t('seasonAdmin.players.sheet.noBalls.multiplier') }}</dt><dd>× {{ sheet.noBalls.multiplier.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) }}</dd></div>
            </dl>
          </RunicBox>

          <!-- ===== The Marché and the cards set aside ===== -->
          <RunicBox padding="md" :wear="false" class="admin-panel">
            <div class="admin-panel__heading admin-panel__heading--emblem">
              <AdminEmblem id="market" :size="40" />
              <div><h2>{{ t('seasonAdmin.players.sheet.market.title') }}</h2><p class="admin-muted">{{ t('seasonAdmin.players.sheet.market.trades', { count: sheet.trades }, sheet.trades) }}</p></div>
            </div>
            <p v-if="!sheet.offers.length" class="admin-muted">{{ t('seasonAdmin.players.sheet.market.noOffer') }}</p>
            <ul v-else class="player-sheet__cards">
              <li v-for="offer in sheet.offers" :key="offer.id">
                <span class="player-sheet__art"><img v-if="art(offer.uid)" :src="art(offer.uid)" alt="" loading="lazy"><AdminEmblem v-else id="cards" :size="24" dim /></span>
                <span>{{ cardName(offer.uid) }} <small>· {{ offer.tier }} · {{ t('seasonAdmin.players.sheet.market.until', { date: when(offer.expiresAt) }) }}</small></span>
                <RunicButton size="xs" variant="ghost" :disabled="busy" @click="act('offer_withdraw', { offer: offer.id })">{{ t('seasonAdmin.players.sheet.market.withdraw') }}</RunicButton>
              </li>
            </ul>
            <p class="player-sheet__caption">{{ t('seasonAdmin.players.sheet.market.aside') }}</p>
            <p v-if="!sheet.escrow.length" class="admin-muted">{{ t('seasonAdmin.players.sheet.market.asideNone') }}</p>
            <ul v-else class="player-sheet__cards">
              <li v-for="(card, k) in sheet.escrow" :key="k">
                <span class="player-sheet__art"><img v-if="art(card.uid)" :src="art(card.uid)" alt="" loading="lazy"><AdminEmblem v-else id="cards" :size="24" dim /></span>
                <span>{{ cardName(card.uid, card.foil) }}</span><small>{{ holder(card.kind) }}</small>
              </li>
            </ul>
          </RunicBox>
        </div>
      </div>

      <!-- ===== The last Vaals: the card, the sigil of what happened ===== -->
      <RunicBox padding="md" :wear="false" class="admin-panel">
        <h2>{{ t('seasonAdmin.players.sheet.vaals.title') }}</h2>
        <p v-if="!sheet.corruptions.length" class="admin-muted">{{ t('seasonAdmin.players.sheet.vaals.none') }}</p>
        <ol v-else class="player-sheet__vaals">
          <li v-for="(vaal, k) in sheet.corruptions" :key="k">
            <span class="player-sheet__art"><img v-if="art(vaal.uid)" :src="art(vaal.uid)" alt="" loading="lazy"><AdminEmblem v-else id="cards" :size="24" dim /></span>
            <div>
              <strong>{{ cardName(vaal.uid, vaal.foil) }}</strong>
              <small>{{ t(`seasonAdmin.players.sheet.vaals.sources.${vaal.source === 'temple_host' || vaal.source === 'temple' ? 'temple' : 'altar'}`) }} · {{ when(vaal.createdAt) }}</small>
            </div>
            <span class="player-sheet__outcome">
              <!-- A Vaal that corrupted the card kept the outcome « rien » (db/neon/036) -->
              <OutcomeSigil :outcome="vaal.corrupted ? 'corrupted' : vaal.outcome" :size="28" />
              <b>{{ outcome(vaal.corrupted ? 'corrupted' : vaal.outcome) }}</b>
              <small v-if="vaal.resultUid && vaal.resultUid !== vaal.uid">{{ cardName(vaal.resultUid) }}</small>
              <small v-if="vaal.blocked" class="player-sheet__blocked">{{ t('seasonAdmin.players.sheet.vaals.blocked', { outcome: outcome(vaal.blocked) }) }}</small>
            </span>
          </li>
        </ol>
      </RunicBox>
    </template>
  </div>
</template>

<style scoped>
.player-sheet { display: contents; }
.player-sheet__registry { color: var(--admin-gold-dim); font: 700 .62rem/1.3 "Cinzel", Georgia, serif; letter-spacing: .14em; text-transform: uppercase; }
.player-sheet__caption {
  display: flex; align-items: center; gap: .7em; margin-top: 12px;
  color: #b48a5c; font: 700 .58rem/1.2 "Cinzel", Georgia, serif; letter-spacing: .22em; text-transform: uppercase;
}
.player-sheet__caption::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, #8a643f88, transparent); }
.player-sheet__column { display: grid; gap: var(--admin-gap); align-content: start; }

/* The four ascendancies, side by side. */
.player-sheet__ascendancies { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 6px 0 0; padding: 0; list-style: none; }
.player-sheet__ascendancy {
  display: grid; justify-items: center; align-content: start; gap: 8px; padding: 16px 12px 14px; text-align: center;
  border: 1px solid rgba(144, 111, 73, .26); border-radius: 6px;
  background: radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--hue) 18%, transparent), transparent 60%), linear-gradient(180deg, #0f0c0a99, #0b090866);
}
.player-sheet__ascendancy.is-worn { border-color: color-mix(in srgb, var(--hue) 70%, #e1a35c); box-shadow: 0 0 22px -8px var(--hue); }
.player-sheet__ascendancy.is-locked { background: linear-gradient(180deg, #0f0c0a99, #0b090866); }
.player-sheet__ascendancy h3 { color: var(--text-strong); font: 700 .86rem/1.25 "Cinzel", Georgia, serif !important; }
.player-sheet__feat { display: grid; gap: 4px; width: 100%; }
.player-sheet__feat-bar { display: block; height: 5px; border-radius: 3px; background: #0b0908; box-shadow: inset 0 0 0 1px #3a2e23; overflow: hidden; }
.player-sheet__feat-bar span { display: block; height: 100%; background: linear-gradient(90deg, color-mix(in srgb, var(--hue) 70%, #000), var(--hue)); }
.player-sheet__feat small { color: var(--text-dim); font-style: italic; }

/* Runes, wards, offers: one line each, with its sign. */
.player-sheet__runes, .player-sheet__cards { display: grid; gap: 4px; margin: 4px 0 0; padding: 0; list-style: none; }
.player-sheet__runes li, .player-sheet__cards li {
  display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 6px 0;
  border-bottom: 1px solid rgba(144, 111, 73, .16);
}
.player-sheet__runes li:last-child, .player-sheet__cards li:last-child { border-bottom: 0; }
.player-sheet__runes li.is-empty > span:nth-child(2) { color: var(--text-mute); }
.player-sheet__runes small, .player-sheet__cards small { color: var(--text-mute); font-style: italic; }
.player-sheet__stepper { display: inline-flex; align-items: center; gap: 8px; }
.player-sheet__stepper b { min-width: 2ch; text-align: center; color: var(--text-strong); font: 700 1rem/1 "Cinzel", Georgia, serif; }
.player-sheet__art {
  display: grid; place-items: center; width: 34px; height: 34px; overflow: hidden;
  border: 1px solid #5e452e; border-radius: 4px; background: var(--mat-groove);
}
.player-sheet__art img { width: 92%; height: 92%; object-fit: contain; }
.player-sheet__level {
  display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%;
  color: #ffe2b0; font: 700 .9rem/1 "Cinzel", Georgia, serif;
  background: radial-gradient(circle at 35% 30%, #6b2a1c, #1a0b08);
  box-shadow: 0 0 0 1px #0a0705, 0 0 0 2px #b98546, 0 0 0 3px #0a0705, 0 0 14px #8e1f1666;
}

/* The last Vaals. */
.player-sheet__vaals { display: grid; margin: 0; padding: 0; list-style: none; }
.player-sheet__vaals li {
  display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 9px 0;
  border-bottom: 1px solid rgba(144, 111, 73, .16);
}
.player-sheet__vaals li:last-child { border-bottom: 0; }
.player-sheet__vaals strong { display: block; color: var(--text-strong); font-weight: 700; }
.player-sheet__vaals small { color: var(--text-mute); font-style: italic; }
.player-sheet__outcome { display: grid; grid-template-columns: auto auto; align-items: center; justify-items: start; gap: 2px 8px; text-align: left; }
.player-sheet__outcome b { color: var(--text-strong); font: 700 .78rem/1 "Cinzel", Georgia, serif; letter-spacing: .04em; }
.player-sheet__outcome small { grid-column: 2; }
.player-sheet__blocked { color: #b4cfad !important; }

@media (max-width: 1100px) { .player-sheet__ascendancies { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
