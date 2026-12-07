<script setup lang="ts">
// Under the real Altar, what the ascendancy worn changes to the ritual (docs/ASCENDANCES.md):
// the Karui shield standing or fallen, the Explorer's ward on the card or broken, the Priest's card
// in reprieve with its countdown and its buy-back. Nothing in practice mode, nothing without power.
import type { AscendancyState } from '~/types/ascendancy'
import { ascendancyById } from '~/utils/ascendancies'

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
  busy?: boolean
  error?: string
}>()
const emit = defineEmits<{ redeem: [] }>()

const current = computed(() => props.state?.current ?? null)
const info = computed(() => current.value ? ascendancyById[current.value] : undefined)
const warded = computed(() => Boolean(props.card && props.wards?.some(ward => ward.uid === props.card!.uid && ward.foil === props.card!.foil)))

// The reprieve's countdown, by the second.
const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => { clock = setInterval(() => { now.value = Date.now() }, 1000) })
onBeforeUnmount(() => clearInterval(clock))
const reprieve = computed(() => {
  const held = props.state?.reprieve
  if (!held) return undefined
  const left = Math.max(0, new Date(held.expiresAt).getTime() - now.value)
  const minutes = Math.floor(left / 60000), seconds = Math.floor(left / 1000) % 60
  return { ...held, left, clock: `${minutes}:${String(seconds).padStart(2, '0')}`, name: props.cardName(held.uid) + (held.foil ? ' (foil)' : '') }
})
const affordable = computed(() => Boolean(reprieve.value && props.state && props.state.orbs >= reprieve.value.cost))

const blockedLabel = (outcome?: string | null) => outcome === 'lose_foil' ? 'La perte de brillance' : 'La destruction'
</script>

<template>
  <div v-if="state && current" class="power-note" :style="{ '--hue': info?.hue }" role="status" aria-live="polite">
    <!-- The Priest's card in reprieve: the first thing to see, until it is bought back or lost. -->
    <section v-if="current === 'vaal_priest' && reprieve && reprieve.left > 0" class="power-note__reprieve">
      <p class="power-note__title"><span class="power-note__glyph" aria-hidden="true">✦</span> Sursis du Vaal Priest</p>
      <p class="power-note__line"><strong>{{ reprieve.name }}</strong> n’est pas encore perdue.</p>
      <p class="power-note__clock" :class="{ 'is-urgent': reprieve.left < 60000 }"><span>{{ reprieve.clock }}</span> pour la racheter</p>
      <RunicButton size="sm" :disabled="busy || !affordable" @click="emit('redeem')">
        {{ busy ? 'La spirale tourne…' : `Racheter · ${reprieve.cost} orbes` }}
      </RunicButton>
      <p class="power-note__help">
        {{ affordable ? 'Elle revient sur l’Autel et retourne aussitôt sous la Vaal : un nouveau verdict, qui peut encore la détruire.'
          : `Il te faut ${reprieve.cost} orbes, dont celle de la nouvelle Vaal.` }}
      </p>
      <p v-if="error" class="power-note__error" role="alert">{{ error }}</p>
    </section>

    <!-- After a verdict: what the power did. -->
    <p v-else-if="echo?.shielded && !echo.warded" class="power-note__echo">
      <strong>Le bouclier des ancêtres a tenu.</strong> {{ blockedLabel(echo.shielded) }} devient « rien », et le bouclier tombe.
      <NuxtLink to="/ascendances">En lever un autre</NuxtLink>
    </p>
    <p v-else-if="echo?.warded" class="power-note__echo">
      <strong>Le sceau de garde a tenu.</strong> {{ blockedLabel(echo.shielded) }} devient « rien » ; le sceau s’est brisé.
    </p>
    <p v-else-if="echo?.redeemed && echo.outcome !== 'destroyed'" class="power-note__echo">
      <strong>Rachetée à la spirale.</strong> La nouvelle Vaal a parlé, et son verdict est enregistré dans ton Coffre.
    </p>
    <p v-else-if="echo && echo.outcome === 'destroyed' && current === 'vaal_priest' && !echo.reprieveId" class="power-note__echo">
      La spirale n’a rien retenu cette fois : la destruction est définitive.
    </p>

    <!-- Before the orb: the protection that stands. -->
    <p v-else-if="!echo && card && current === 'karui_guardian' && state.shield" class="power-note__guard">
      <span class="power-note__glyph" aria-hidden="true">◈</span> Bouclier levé : une destruction ou une perte de brillance deviendra « rien ».
    </p>
    <p v-else-if="!echo && card && current === 'kalguuran_explorer' && warded" class="power-note__guard">
      <span class="power-note__glyph" aria-hidden="true">ᚱ</span> Sceau de garde : cette carte survivra à sa prochaine destruction.
    </p>
    <p v-else-if="!echo && card && current === 'vaal_priest'" class="power-note__guard">
      <span class="power-note__glyph" aria-hidden="true">✦</span> Si la Vaal la détruit, elle passe en sursis : tu pourras la racheter.
    </p>
  </div>
</template>

<style scoped>
.power-note { display: grid; justify-items: center; margin-top: 10px; text-align: center; font-family: "Crimson Text", Georgia, serif; }
.power-note p { margin: 0; }
.power-note__glyph { color: var(--hue); text-shadow: 0 0 10px color-mix(in srgb, var(--hue) 60%, transparent); }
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
