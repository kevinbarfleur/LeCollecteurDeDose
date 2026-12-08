<script setup lang="ts">
// Prototype of the Coffre without the Registre (pages/atelier-navigation.vue): beside « Doublons »,
// a « Cartes manquantes » switch shows the cards not owned yet in their place in the set, as dark
// slots (not card backs); a click on one gives its hint: tier, kind of item, where it drops.
import GameCard from '~/components/card/GameCard.vue'
import { seasonCards } from '~/utils/staticCardCatalog'

const props = withDefaults(defineProps<{ missing?: boolean, hint?: boolean }>(), { missing: true, hint: true })

const tiers = ['T0', 'T1', 'T2', 'T3'] as const
// Cards of the Path of Exile 2 set with their art (the community easter eggs have none here).
const pool = tiers.flatMap(tier => seasonCards.filter(card => card.tier === tier && card.setId === 'poe2').slice(0, 4)).slice(0, 15)
// Owned or not, in the order of the set: every other slot is missing in this example.
const slots = pool.map((card, index) => ({ card, owned: [0, 2, 3, 5, 6, 8, 11, 12, 14, 15].includes(index) }))
const shown = computed(() => props.missing ? slots : slots.filter(slot => slot.owned))
// The selected missing card: in the middle of the grid, so that its hint has room on its right.
const hinted = 1
</script>

<template>
  <section class="coffre">
    <header class="coffre__head">
      <div>
        <p class="coffre__kicker">Saison Path of Exile 2</p>
        <h1 class="coffre__title">Mon Coffre</h1>
        <p class="coffre__lede">Tout ce que tu as looté. Doublons compris.</p>
      </div>
      <div class="coffre__progress">
        <span class="coffre__count"><b>137</b> / 438 cartes</span>
        <span class="coffre__track"><span style="width: 31%" /></span>
        <span class="coffre__tiers"><span class="is-t0">T0 3/42</span><span class="is-t1">T1 14/53</span><span class="is-t2">T2 41/121</span><span class="is-t3">T3 79/222</span></span>
      </div>
    </header>

    <div class="coffre__tools">
      <label class="coffre__search"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" /></svg><span>Chercher une carte…</span></label>
      <span class="coffre__select">Tous les rangs ▾</span>
      <span class="coffre__select">Rareté (T0 d’abord) ▾</span>
      <span class="coffre__toggles">
        <span class="toggle"><i />Doublons</span>
        <span class="toggle" :class="{ 'is-on': props.missing }"><i />Cartes manquantes</span>
      </span>
    </div>

    <div class="coffre__grid">
      <template v-for="(slot, index) in shown" :key="slot.card.uid">
        <div v-if="slot.owned" class="coffre__cell">
          <GameCard :card="slot.card" :owned="true" :show-flavour="false" preview-only />
        </div>
        <div v-else class="coffre__cell">
          <div class="missing" :class="[`missing--${slot.card.tier.toLowerCase()}`, { 'is-selected': props.hint && index === hinted }]">
            <span class="missing__gem" />
            <span class="missing__mark">?</span>
            <span class="missing__tier">{{ slot.card.tier }}</span>
            <span class="missing__class">{{ slot.card.itemClass }}</span>
          </div>
          <div v-if="props.hint && index === hinted" class="hint">
            <p class="hint__kicker">Carte manquante</p>
            <p class="hint__line"><b>{{ slot.card.tier }}</b> · {{ slot.card.itemClass }}</p>
            <p class="hint__text">Tu ne l’as pas encore. Elle tombe dans les boosters, et parfois au Gambler.</p>
            <p class="hint__fine">2 joueurs l’ont déjà.</p>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.coffre { width: min(1240px, 100% - 48px); margin: 34px auto 60px; font-family: "Crimson Text", Georgia, serif; }
.coffre__head { display: flex; align-items: flex-end; justify-content: space-between; gap: 32px; padding-bottom: 18px; border-bottom: 1px solid rgba(120, 90, 60, .25); }
.coffre__kicker { margin: 0; color: #c97a3a; font: 700 .72rem "Cinzel", serif; letter-spacing: .22em; text-transform: uppercase; }
.coffre__title { margin: 4px 0 2px; color: #f6e8d2; font: 700 2.2rem "Cinzel", serif; letter-spacing: .04em; }
.coffre__lede { margin: 0; color: #a99a84; font-size: 1.1rem; font-style: italic; }
.coffre__progress { display: grid; gap: 8px; width: 420px; }
.coffre__count { color: #cdbfa8; font-size: 1.05rem; text-align: right; }
.coffre__count b { color: #f0cf9a; font: 700 1.3rem "Cinzel", serif; }
.coffre__track { height: 6px; border-radius: 3px; background: #1c1814; box-shadow: inset 0 1px 2px #000; }
.coffre__track span { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, #8c4a22, #c97a3a); }
.coffre__tiers { display: flex; justify-content: flex-end; gap: 14px; font: 600 .72rem "Cinzel", serif; letter-spacing: .06em; }
.is-t0 { color: #e0b65c; } .is-t1 { color: #b89cff; } .is-t2 { color: #7fb2e5; } .is-t3 { color: #a8a094; }
.coffre__tools { display: flex; align-items: center; gap: 10px; margin: 18px 0 22px; }
.coffre__search { display: flex; flex: 1; align-items: center; gap: 10px; height: 42px; padding: 0 14px; border: 1px solid rgba(70, 60, 50, .6); border-radius: 3px; background: #0c0a09; color: #7d7263; font-style: italic; }
.coffre__search svg { width: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; }
.coffre__select { height: 42px; padding: 0 14px; border: 1px solid rgba(70, 60, 50, .6); border-radius: 3px; background: #0c0a09; color: #cdbfa8; font-size: 1rem; line-height: 42px; }
.coffre__toggles { display: flex; gap: 8px; padding-left: 8px; border-left: 1px solid rgba(120, 90, 60, .25); }
.toggle { display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 14px; border: 1px solid rgba(70, 60, 50, .6); border-radius: 3px; color: #a99a84; font: 600 .74rem "Cinzel", serif; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; }
.toggle i { position: relative; width: 26px; height: 14px; border-radius: 7px; background: #1e1a16; box-shadow: inset 0 1px 2px #000; }
.toggle i::after { content: ""; position: absolute; top: 2px; left: 2px; width: 10px; height: 10px; border-radius: 50%; background: #6b6052; }
.toggle.is-on { border-color: rgba(201, 122, 58, .6); color: #f0cf9a; background: rgba(201, 122, 58, .08); }
.toggle.is-on i { background: rgba(201, 122, 58, .35); }
.toggle.is-on i::after { left: 14px; background: #f0b06a; }
.coffre__grid { display: grid; grid-template-columns: repeat(5, 200px); justify-content: space-between; row-gap: 26px; }
.coffre__cell { position: relative; }
.missing { position: relative; display: grid; place-items: center; width: 200px; height: 280px; box-sizing: border-box; border: 1px dashed rgba(120, 100, 80, .35); border-radius: 8px; background: radial-gradient(ellipse at 50% 40%, rgba(60, 50, 40, .25), transparent 70%), repeating-linear-gradient(135deg, rgba(255, 255, 255, .012) 0 6px, transparent 6px 12px), #0b0a09; cursor: pointer; }
.missing__gem { position: absolute; top: 14px; width: 12px; height: 12px; transform: rotate(45deg); background: currentColor; opacity: .55; }
.missing--t0 { color: #e0b65c; } .missing--t1 { color: #b89cff; } .missing--t2 { color: #7fb2e5; } .missing--t3 { color: #8f877b; }
.missing__mark { color: rgba(200, 180, 150, .16); font: 700 5rem "Cinzel", serif; }
.missing__tier { position: absolute; bottom: 38px; font: 700 .8rem "Cinzel", serif; letter-spacing: .14em; opacity: .8; }
.missing__class { position: absolute; bottom: 16px; color: #7d7263; font-size: .95rem; font-style: italic; }
.missing.is-selected { border-style: solid; border-color: rgba(240, 176, 106, .7); box-shadow: 0 0 0 1px rgba(240, 176, 106, .25), 0 0 28px rgba(201, 122, 58, .25); }
.hint { position: absolute; top: 26%; left: calc(100% - 30px); z-index: 3; width: 250px; padding: 14px 16px; border: 1px solid rgba(201, 122, 58, .55); border-radius: 3px; background: linear-gradient(180deg, #1c1814, #100e0c); box-shadow: 0 16px 40px rgba(0, 0, 0, .7); }
.hint__kicker { margin: 0; color: #c97a3a; font: 700 .68rem "Cinzel", serif; letter-spacing: .2em; text-transform: uppercase; }
.hint__line { margin: 6px 0 4px; color: #f1e2cc; font: 600 1rem "Cinzel", serif; }
.hint__text { margin: 0; color: #cdbfa8; font-size: 1.02rem; line-height: 1.3; }
.hint__fine { margin: 8px 0 0; color: #8f8270; font-size: .92rem; font-style: italic; }
</style>
