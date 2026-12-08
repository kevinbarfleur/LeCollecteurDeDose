<script setup lang="ts">
// Under the real Altar, what the ascendancy worn changes to the ritual (docs/ASCENDANCES.md):
// the Karui shield standing or fallen, the Explorer's ward on the card or broken, the Priest's saved
// card held for the Vaal (the choice itself is asked by PriestSaveDialog). Nothing in practice mode.
import type { AscendancyState } from '~/types/ascendancy'
import { ascendancyById } from '~/utils/ascendancies'
import AscendancyEmblem from '~/components/ascendancy/AscendancyEmblem.vue'

export type AltarPowerEcho = { outcome: string, shielded?: string | null, warded?: boolean, reprieveId?: string | null, redeemed?: boolean }

const props = defineProps<{
  state?: AscendancyState
  /** The card on the Altar (uid without the copy fraction). */
  card?: { uid: number, foil: boolean } | null
  /** The Explorer's warded cards. */
  wards?: { uid: number, foil: boolean }[]
  /** The last real corruption, while its verdict is shown. */
  echo?: AltarPowerEcho | null
  cardName: (uid: number) => string
}>()

const { t } = useI18n()
const current = computed(() => props.state?.current ?? null)
const info = computed(() => current.value ? ascendancyById[current.value] : undefined)
const warded = computed(() => Boolean(props.card && props.wards?.some(ward => ward.uid === props.card!.uid && ward.foil === props.card!.foil)))

// The saved card, held for the Vaal.
const held = computed(() => props.state?.held ? { ...props.state.held, name: props.state.held.foil ? t('ascendancy.common.foilName', { name: props.cardName(props.state.held.uid) }) : props.cardName(props.state.held.uid) } : null)

const blockedKey = (outcome?: string | null) => outcome === 'lose_foil' ? 'loseFoil' : 'destroyed'
</script>

<template>
  <div v-if="state && current" class="power-note" :style="{ '--hue': info?.hue }" role="status" aria-live="polite">
    <!-- The Priest's saved card: it alone may go under the Vaal, until it has. -->
    <section v-if="current === 'vaal_priest' && held && !echo?.shielded" class="power-note__reprieve">
      <p class="power-note__title"><AscendancyEmblem :id="current" :size="22" class="power-note__emblem" /> {{ t('ascendancy.altarNote.savedTitle') }}</p>
      <i18n-t scope="global" keypath="ascendancy.altarNote.savedLine" tag="p" class="power-note__line"><template #name><strong>{{ held.name }}</strong></template></i18n-t>
      <p class="power-note__help">{{ t('ascendancy.altarNote.savedHelp') }}</p>
    </section>

    <!-- After a verdict: what the power did. -->
    <p v-else-if="echo?.shielded && !echo.warded" class="power-note__echo">
      <AscendancyEmblem :id="current" :size="22" class="power-note__emblem" />
      <strong>{{ t('ascendancy.altarNote.shieldHeld') }}</strong> {{ t(`ascendancy.altarNote.shieldBlocked.${blockedKey(echo.shielded)}`) }}
      <NuxtLink to="/ascendances">{{ t('ascendancy.altarNote.raiseAnother') }}</NuxtLink>
    </p>
    <p v-else-if="echo?.warded" class="power-note__echo">
      <AscendancyEmblem :id="current" :size="22" class="power-note__emblem" />
      <strong>{{ t('ascendancy.altarNote.wardHeld') }}</strong> {{ t(`ascendancy.altarNote.wardBlocked.${blockedKey(echo.shielded)}`) }}
    </p>
    <p v-else-if="echo?.outcome === 'released'" class="power-note__echo">
      <AscendancyEmblem :id="current" :size="22" class="power-note__emblem" />
      {{ t('ascendancy.altarNote.released') }}
    </p>
    <p v-else-if="echo && echo.outcome === 'destroyed' && current === 'vaal_priest' && !echo.reprieveId" class="power-note__echo">
      <AscendancyEmblem :id="current" :size="22" class="power-note__emblem" />
      {{ t('ascendancy.altarNote.notHeld') }}
    </p>

    <!-- Before the orb: the protection that stands. -->
    <p v-else-if="!echo && card && current === 'karui_guardian' && state.shield" class="power-note__guard">
      <AscendancyEmblem :id="current" :size="22" class="power-note__emblem" /> {{ t('ascendancy.altarNote.shieldUp') }}
    </p>
    <p v-else-if="!echo && card && current === 'kalguuran_explorer' && warded" class="power-note__guard">
      <AscendancyEmblem :id="current" :size="22" class="power-note__emblem" /> {{ t('ascendancy.altarNote.warded') }}
    </p>
    <p v-else-if="!echo && card && current === 'vaal_priest'" class="power-note__guard">
      <AscendancyEmblem :id="current" :size="22" class="power-note__emblem" /> {{ t('ascendancy.altarNote.reprieve') }}
    </p>
  </div>
</template>

<style scoped>
.power-note { display: grid; justify-items: center; margin-top: 10px; text-align: center; font-family: "Crimson Text", Georgia, serif; }
.power-note p { margin: 0; }
.power-note__emblem { display: inline-block; margin: -4px 6px -6px 0; vertical-align: middle; }
.power-note__guard, .power-note__echo { max-width: 360px; color: #cdbca5; font-size: .92rem; line-height: 1.35; }
.power-note__echo strong { color: color-mix(in srgb, var(--hue) 55%, #f1e2cc); font-weight: 600; }
.power-note__echo a { display: inline-block; margin-left: 4px; color: #e4c28c; }
.power-note__reprieve {
  display: grid; gap: 7px; justify-items: center; width: min(340px, 100%); padding: 14px 16px 12px;
  border: 1px solid color-mix(in srgb, var(--hue) 45%, #3a2c20); border-radius: 3px;
  background: radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--hue) 22%, transparent), transparent 70%), rgba(12, 8, 8, .82);
  box-shadow: inset 0 0 24px rgba(0, 0, 0, .7), 0 0 22px color-mix(in srgb, var(--hue) 18%, transparent);
}
.power-note__title {
  display: flex; align-items: center; gap: 8px; color: color-mix(in srgb, var(--hue) 60%, #f1e2cc);
  font: 700 .74rem/1 "Cinzel", serif; letter-spacing: .14em; text-transform: uppercase;
}
.power-note__line { color: #e6d6bf; font-size: 1rem; }
.power-note__line strong { color: #f6e8d2; }
.power-note__clock { color: #b8a68e; font-size: .9rem; }
.power-note__clock span { color: #f1e2cc; font: 700 1.35rem/1 "Cinzel", serif; font-variant-numeric: tabular-nums; margin-right: 4px; }
.power-note__clock.is-urgent span { color: #ff8c70; animation: power-note-pulse 1s ease-in-out infinite; }
.power-note__help { color: #a2937c; font-size: .84rem; font-style: italic; line-height: 1.3; }
.power-note__error { color: #e08a6c; font-size: .86rem; font-style: italic; }
@keyframes power-note-pulse { 50% { opacity: .55 } }
@media (prefers-reduced-motion: reduce) { .power-note__clock.is-urgent span { animation: none } }
</style>
