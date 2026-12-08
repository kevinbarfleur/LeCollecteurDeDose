<script setup lang="ts">
// Kalguuran Explorer: the rune book (a 2D stand-in until its 3D scene, task-024). Left page: the
// runes and the packs. Right page: the recipes, each with its cost and, when it acts on a card,
// the card to engrave.
import type { EffectResult, ExplorerState } from '~/types/ascendancy'
import { describeEffect } from '~/utils/ascendancyEffects'

type OwnedCard = { uid: number, foil: boolean, name: string }
const props = defineProps<{ state: ExplorerState, cards: OwnedCard[], result?: EffectResult[] | null, busy?: boolean, error?: string }>()
const emit = defineEmits<{ pack: [], craft: [recipe: string, card?: { uid: number, foil: boolean }] }>()

const { t } = useI18n()
const chosen = reactive<Record<string, string>>({})
const held = computed(() => Object.fromEntries(props.state.runes.map(rune => [rune.id, rune.quantity])))
const runeName = computed(() => Object.fromEntries(props.state.runes.map(rune => [rune.id, rune.name])))
const glyph = (name: string) => name.replace(/^Rune (de |d’|du )?/i, '').charAt(0).toUpperCase()
const key = (card: OwnedCard) => `${card.uid}:${card.foil}`
const cardName = (uid: number) => props.cards.find(card => card.uid === uid)?.name ?? t('ascendancy.common.unknownCard', { uid })
function craft(recipe: ExplorerState['recipes'][number]) {
  if (!recipe.needsCard) return emit('craft', recipe.id)
  const [uid, foil] = (chosen[recipe.id] ?? '').split(':')
  if (uid) emit('craft', recipe.id, { uid: Number(uid), foil: foil === 'true' })
}
const said = (item: EffectResult): string => item.then ? said(item.then)
  : item.effect === 'rune' ? (runeName.value[item.rune ?? ''] ?? t('ascendancy.book.someRune'))
  : item.ward ? t('ascendancy.book.said.warded', { name: cardName(item.uid!) })
  : item.outcome === 'duplicate' ? t('ascendancy.book.said.duplicated', { name: cardName(item.uid!) })
  : item.outcome === 'foil' ? t('ascendancy.book.said.foil', { name: cardName(item.uid!) })
  : item.missed ? t('ascendancy.book.said.missed')
  : describeEffect(t, item.effect, item.amount, item.params)
</script>

<template>
  <div class="book">
    <section class="book__page book__page--left" :aria-label="t('ascendancy.book.runes')">
      <h3 class="book__title">{{ t('ascendancy.book.runes') }}</h3>
      <ul class="book__runes">
        <li v-for="rune in state.runes" :key="rune.id" :class="{ 'book__rune--empty': !rune.quantity }" :title="rune.help">
          <span class="book__glyph" aria-hidden="true">{{ glyph(rune.name) }}</span>
          <span class="book__rune-name">{{ rune.name }}</span>
          <b>× {{ rune.quantity }}</b>
        </li>
      </ul>
      <button type="button" class="book__button" :disabled="busy || !state.current || state.orbs < state.packCost" @click="emit('pack')">
        {{ t('ascendancy.book.buyPack') }} <small>{{ t('ascendancy.book.packPrice', { cost: state.packCost, size: state.packSize }) }}</small>
      </button>
      <details class="book__odds">
        <summary>{{ t('ascendancy.book.packOdds') }}</summary>
        <ul><li v-for="odd in state.packOdds" :key="odd.id"><span>{{ odd.label }}</span><b>{{ odd.chance.toLocaleString('fr-FR') }} %</b></li></ul>
      </details>
      <div v-if="result?.length" class="book__result" role="status">
        <p class="book__title">{{ t('ascendancy.book.result') }}</p>
        <p v-for="(item, index) in result" :key="index">{{ said(item) }}<em v-if="item.line">{{ t('ascendancy.common.line', { line: item.line }) }}</em></p>
      </div>
      <p v-if="error" class="book__error" role="alert">{{ error }}</p>
    </section>

    <section class="book__page book__page--right" :aria-label="t('ascendancy.book.recipes')">
      <h3 class="book__title">{{ t('ascendancy.book.recipes') }}</h3>
      <article v-for="recipe in state.recipes" :key="recipe.id" class="book__recipe" :class="{ 'book__recipe--ready': recipe.craftable }">
        <header>
          <h4>{{ recipe.name }}</h4>
          <p>{{ recipe.help }}</p>
        </header>
        <ul class="book__cost">
          <li v-for="cost in recipe.runes" :key="cost.rune" :class="{ 'book__cost--missing': (held[cost.rune] ?? 0) < cost.quantity }">
            <span class="book__glyph book__glyph--small" aria-hidden="true">{{ glyph(runeName[cost.rune] ?? cost.rune) }}</span>
            {{ cost.quantity }} × {{ runeName[cost.rune] ?? cost.rune }}
          </li>
        </ul>
        <div class="book__craft">
          <select v-if="recipe.needsCard" v-model="chosen[recipe.id]" class="book__select" :disabled="busy || !recipe.craftable"
            :aria-label="t('ascendancy.book.cardFor', { name: recipe.name })">
            <option :value="undefined" disabled>{{ t('ascendancy.book.chooseCard') }}</option>
            <option v-for="card in cards" :key="key(card)" :value="key(card)">{{ card.foil ? t('ascendancy.common.foilName', { name: card.name }) : card.name }}</option>
          </select>
          <button type="button" class="book__button book__button--small"
            :disabled="busy || !state.current || !recipe.craftable || (recipe.needsCard && !chosen[recipe.id])" @click="craft(recipe)">
            {{ t('ascendancy.book.engrave') }}
          </button>
        </div>
      </article>
      <div v-if="state.wards.length" class="book__wards">
        <p class="book__title">{{ t('ascendancy.book.wards') }}</p>
        <p>{{ state.wards.map(ward => ward.foil ? t('ascendancy.common.foilParen', { name: cardName(ward.uid) }) : cardName(ward.uid)).join(' · ') }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.book {
  display: grid; grid-template-columns: 1fr 1fr; padding: 22px; gap: 0;
  background: linear-gradient(90deg, #1e1813 0%, #241c16 48%, #120e0b 50%, #241c16 52%, #1e1813 100%);
  border: 1px solid #6e5134; border-radius: 6px; box-shadow: inset 0 0 40px rgba(0, 0, 0, .6), 0 18px 40px rgba(0, 0, 0, .45);
}
.book__page { display: grid; align-content: start; gap: 14px; padding: 8px 26px; }
.book__page--left { border-right: 1px solid #3a2b21; }
.book__title { margin: 0; color: #8fb6e6; font: 600 .74rem/1 "Cinzel", serif; letter-spacing: .16em; text-transform: uppercase; }
.book__runes { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; margin: 0; padding: 0; list-style: none; }
.book__runes li { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; padding: 8px 10px; background: #15110e; border: 1px solid #3a2e23; border-radius: 4px; color: #d9c9b2; }
.book__runes b { color: #f1e2cc; font: 600 .9rem/1 ui-monospace, monospace; }
.book__rune--empty { opacity: .45; }
.book__glyph {
  display: grid; place-items: center; width: 30px; height: 36px; color: #cfe3ff; background: linear-gradient(180deg, #24364d, #142131);
  border: 1px solid #5b8fd0; border-radius: 8px 8px 12px 12px; font: 700 1rem/1 "Cinzel", serif; text-shadow: 0 0 8px #5b8fd0;
}
.book__glyph--small { display: inline-grid; width: 18px; height: 22px; font-size: .7rem; border-radius: 5px 5px 7px 7px; vertical-align: middle; }
.book__button {
  display: grid; gap: 3px; justify-items: center; padding: 11px 16px; cursor: pointer; color: #e9f2ff;
  background: linear-gradient(180deg, #2f4a6b, #1b2c42); border: 1px solid #6f9ad3; border-radius: 3px;
  font: 700 .82rem/1 "Cinzel", serif; letter-spacing: .1em; text-transform: uppercase;
}
.book__button small { color: #b9cde6; font: 500 .76rem/1 Georgia, serif; letter-spacing: 0; text-transform: none; }
.book__button--small { padding: 9px 14px; }
.book__button:disabled { filter: grayscale(.85) brightness(.6); cursor: default; }
.book__odds { color: #a8977f; font-size: .85rem; }
.book__odds summary { cursor: pointer; }
.book__odds ul { margin: 8px 0 0; padding: 0; list-style: none; }
.book__odds li { display: flex; justify-content: space-between; padding: 3px 0; }
.book__result { display: grid; gap: 4px; padding: 12px 14px; background: #101820; border: 1px solid #35587f; border-radius: 4px; }
.book__result p { margin: 0; color: #d9e6f5; }
.book__result em { color: #9fb3c9; }
.book__error { color: #e08a6c; margin: 0; }
.book__recipe { display: grid; gap: 8px; padding: 12px 14px; background: #15110e; border: 1px solid #3a2e23; border-radius: 4px; }
.book__recipe--ready { border-color: #4f76a6; box-shadow: 0 0 18px rgba(91, 143, 208, .12); }
.book__recipe h4 { margin: 0; color: #f1e2cc; font: 700 1rem/1.2 "Cinzel", serif; }
.book__recipe header p { margin: 2px 0 0; color: #c9b9a2; font-size: .88rem; }
.book__cost { display: flex; flex-wrap: wrap; gap: 6px 12px; margin: 0; padding: 0; list-style: none; color: #cfe3ff; font-size: .85rem; }
.book__cost--missing { color: #a07a6e; }
.book__cost--missing .book__glyph { filter: grayscale(1); opacity: .6; }
.book__craft { display: flex; gap: 8px; align-items: center; }
.book__select { flex: 1; min-width: 0; min-height: 34px; padding: 0 8px; color: #e8dcc8; background: #0e0b09; border: 1px solid #4a3a2c; border-radius: 3px; font: inherit; }
.book__wards p { margin: 4px 0 0; color: #d9c9b2; font-size: .9rem; }
@media (max-width: 860px) {
  .book { grid-template-columns: 1fr; background: #1e1813; }
  .book__page--left { border-right: 0; border-bottom: 1px solid #3a2b21; padding-bottom: 20px; }
  .book__page--right { padding-top: 20px; }
}
</style>
