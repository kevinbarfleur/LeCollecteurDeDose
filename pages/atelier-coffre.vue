<script setup lang="ts">
// Atelier (development only): how the Coffre marks the copies set aside (on the stall of the
// Marché, or placed at the Temple) and the cards under an Explorer's ward, for
// design/coffre-marques.design. Two directions on the real stacks of the Coffre: A, seals hung on
// the stack; B, the copy set aside pulled out of the stack, the warded card ringed with runes.
import CardStack from '~/components/card/CardStack.vue'
import RuneGlyph from '~/components/ascendancy/RuneGlyph.vue'
import type { Card } from '~/types/card'
import { resolveSeasonCard, seasonCards } from '~/utils/staticCardCatalog'

if (!import.meta.dev) throw createError({ statusCode: 404 })
const directions = ['a', 'b'] as const

const pick = (tier: string, skip = 0) => {
  const entry = seasonCards.filter(card => card.tier === tier)[skip]!
  return resolveSeasonCard({ uid: entry.uid, tier: entry.tier })!
}
type Pile = { card: Card, count: number, reserved: number, warded: boolean, caption: string }
const piles: Pile[] = [
  { card: pick('T2'), count: 3, reserved: 1, warded: false, caption: 'Une copie sur l’étal du Marché' },
  { card: pick('T1'), count: 1, reserved: 0, warded: true, caption: 'Gardée par une rune' },
  { card: pick('T3', 2), count: 4, reserved: 2, warded: true, caption: 'Les deux à la fois' },
  { card: pick('T3', 5), count: 2, reserved: 0, warded: false, caption: 'Sans marque' },
]
const cardsOf = (pile: Pile) => Array.from({ length: pile.count }, (_, k) => ({ ...pile.card, instanceId: `${pile.card.uid}-${k}` }))
</script>

<template>
  <NuxtLayout>
    <div class="atelier-vault">
     <section v-for="direction in directions" :key="direction" class="atelier-vault__row" :class="`atelier-vault--${direction}`">
      <div v-for="pile in piles" :key="pile.card.uid" class="atelier-vault__cell">
        <div class="mark-host">
          <CardStack :cards="cardsOf(pile)" :count="pile.count" />

          <!-- A · seals hung on the left edge of the stack -->
          <div v-if="direction === 'a' && (pile.reserved || pile.warded)" class="seals">
            <span v-if="pile.reserved" class="seal seal--stall" :title="`${pile.reserved} mise${pile.reserved > 1 ? 's' : ''} de côté : sur l’étal ou au Temple`">
              <svg viewBox="0 0 40 40" aria-hidden="true">
                <path d="M20 9v20M11 13h18M14 30h12" class="seal__metal" />
                <path d="M11 13l-4 8h8zM29 13l-4 8h8z" class="seal__metal seal__pans" />
              </svg>
              <b>{{ pile.reserved }}</b>
            </span>
            <span v-if="pile.warded" class="seal seal--ward" title="Gardée : survit à sa prochaine destruction">
              <RuneGlyph :index="0" :size="26" />
            </span>
          </div>

          <!-- B · the copy set aside, pulled out of the stack; the ward, runes at the corners -->
          <template v-if="direction === 'b'">
            <div v-if="pile.reserved" class="aside" />
            <span v-if="pile.reserved" class="aside__plate">{{ pile.reserved }} sur l’étal</span>
            <div v-if="pile.warded" class="ward-ring" aria-hidden="true">
              <RuneGlyph v-for="corner in 4" :key="corner" :index="[0, 2, 4, 7][corner - 1]!" :size="22" class="ward-ring__rune" :class="`ward-ring__rune--${corner}`" />
            </div>
          </template>
        </div>
        <p class="atelier-vault__caption">{{ pile.caption }}</p>
      </div>
     </section>
    </div>
  </NuxtLayout>
</template>

<style scoped>
.atelier-vault { display: grid; gap: 40px; padding: 120px 40px 90px; }
.atelier-vault__row { display: grid; grid-template-columns: repeat(4, 230px); gap: 56px 48px; justify-content: center; padding: 40px 0; }
.atelier-vault__cell { display: grid; justify-items: center; gap: 18px; }
.atelier-vault__caption { margin: 0; color: #cdbfa8; font: italic 1.02rem/1.3 "Crimson Text", Georgia, serif; text-align: center; }
.mark-host { position: relative; }

/* ---- A · seals ---- */
.seals { position: absolute; z-index: 120; top: 26px; left: -18px; display: grid; gap: 8px; pointer-events: auto; }
.seal { position: relative; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%;
  box-shadow: 0 3px 8px rgba(0, 0, 0, .7), inset 0 1px 0 rgba(255, 230, 180, .25); }
.seal::before { content: ""; position: absolute; inset: 3px; border-radius: 50%; border: 1px solid rgba(255, 220, 160, .28); }
.seal--stall { background: radial-gradient(circle at 35% 30%, #a8743c, #5a3618 70%, #2e1a0c); }
.seal--stall svg { width: 26px; height: 26px; }
.seal__metal { fill: none; stroke: #f2d29a; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.seal__pans { fill: rgba(242, 210, 154, .25); }
.seal--stall b { position: absolute; right: -6px; bottom: -4px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px;
  background: #1a120c; border: 1px solid #c9a26a; color: #f2d29a; font: 700 11px/16px "Cinzel", serif; text-align: center; }
.seal--ward { background: radial-gradient(circle at 35% 30%, #2c4a6e, #121c2c 70%, #080c14);
  box-shadow: 0 3px 8px rgba(0, 0, 0, .7), 0 0 14px rgba(90, 168, 255, .35); }

/* ---- B · the copy set aside, the ward ---- */
.aside { position: absolute; z-index: 5; top: 14px; left: 24px; width: 100%; height: calc(100% - 18px); border-radius: 12px;
  background: linear-gradient(145deg, #1d1712, #0d0a08); border: 2px solid #8a6a44; transform: rotate(6deg); transform-origin: bottom left;
  box-shadow: 0 6px 18px rgba(0, 0, 0, .6); }
.aside__plate { position: absolute; z-index: 125; right: -40px; top: 40%; padding: 5px 12px; border-radius: 3px; transform: rotate(-4deg);
  background: linear-gradient(180deg, #a8743c, #5a3618); border: 1px solid #f2d29a; color: #fff1d6;
  font: 700 .72rem/1 "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; box-shadow: 0 3px 8px rgba(0, 0, 0, .6); }
.atelier-vault--b .mark-host :deep(.card-stack) { z-index: 10; }
.ward-ring { position: absolute; z-index: 130; inset: -6px; border-radius: 16px; pointer-events: none;
  box-shadow: 0 0 0 1px rgba(90, 168, 255, .55), 0 0 22px rgba(90, 168, 255, .35), inset 0 0 18px rgba(90, 168, 255, .18); }
.ward-ring__rune { position: absolute; filter: drop-shadow(0 0 6px rgba(90, 168, 255, .7)); }
.ward-ring__rune--1 { top: -11px; left: -11px; }
.ward-ring__rune--2 { top: -11px; right: -11px; }
.ward-ring__rune--3 { bottom: -11px; left: -11px; }
.ward-ring__rune--4 { bottom: -11px; right: -11px; }
</style>
