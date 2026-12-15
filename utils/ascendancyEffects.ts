// The effects of the Gambler's machine, rune packs and recipes, as the admin and players read them.
// The rules live in SQL: db/neon/015_gambler_explorer.sql (collector.apply_effect).
import type { EffectKind, EffectParams } from '~/types/seasonAdmin'
import type { EffectResult } from '~/types/ascendancy'

/** vue-i18n's t(), handed in by the component (this module never reads the dictionary itself). */
export type Translate = (key: string, ...rest: any[]) => string

// The texts are keys of the dictionary (i18n/locales/fr/ascendancy.json): `t(kind.labelKey)`.
export const effectKinds: { value: EffectKind, labelKey: string, helpKey: string }[] = [
  { value: 'nothing', labelKey: 'ascendancy.effects.nothing.label', helpKey: 'ascendancy.effects.nothing.help' },
  { value: 'orbs', labelKey: 'ascendancy.effects.orbs.label', helpKey: 'ascendancy.effects.orbs.help' },
  { value: 'lose_orbs', labelKey: 'ascendancy.effects.loseOrbs.label', helpKey: 'ascendancy.effects.loseOrbs.help' },
  { value: 'booster', labelKey: 'ascendancy.effects.booster.label', helpKey: 'ascendancy.effects.booster.help' },
  { value: 'card', labelKey: 'ascendancy.effects.card.label', helpKey: 'ascendancy.effects.card.help' },
  { value: 'foil_card', labelKey: 'ascendancy.effects.foilCard.label', helpKey: 'ascendancy.effects.foilCard.help' },
  { value: 'duplicate', labelKey: 'ascendancy.effects.duplicate.label', helpKey: 'ascendancy.effects.duplicate.help' },
  { value: 'destroy_duplicate', labelKey: 'ascendancy.effects.destroyDuplicate.label', helpKey: 'ascendancy.effects.destroyDuplicate.help' },
  { value: 'destroy_card', labelKey: 'ascendancy.effects.destroyCard.label', helpKey: 'ascendancy.effects.destroyCard.help' },
  { value: 'dull_card', labelKey: 'ascendancy.effects.dullCard.label', helpKey: 'ascendancy.effects.dullCard.help' },
  { value: 'ward', labelKey: 'ascendancy.effects.ward.label', helpKey: 'ascendancy.effects.ward.help' },
  { value: 'rune', labelKey: 'ascendancy.effects.rune.label', helpKey: 'ascendancy.effects.rune.help' },
  { value: 'pool', labelKey: 'ascendancy.effects.pool.label', helpKey: 'ascendancy.effects.pool.help' },
]
/** The key of an effect's label; undefined for an unknown effect (show the kind itself then). */
export const effectLabelKey = (kind: EffectKind) => effectKinds.find(entry => entry.value === kind)?.labelKey

/** Effects that act on one card: the chosen one in a recipe, one at random otherwise. */
export const cardEffects: EffectKind[] = ['foil_card', 'duplicate', 'destroy_duplicate', 'destroy_card', 'dull_card', 'ward']
/** Effects whose worth in orbs is known by itself, without the admin's estimate. */
export const countedEffects: EffectKind[] = ['nothing', 'orbs', 'lose_orbs']

export function effectValue(kind: EffectKind, amount: number, estimate: number) {
  return kind === 'nothing' ? 0 : kind === 'orbs' ? amount : kind === 'lose_orbs' ? -amount : estimate
}

/** A short French sentence for an effect, e.g. « 2 boosters », « une carte T1 foil ». `t` comes from the component. */
export function describeEffect(t: Translate, kind: EffectKind, amount: number, params: EffectParams = {},
  names: { runes?: Record<string, string>, pools?: Record<string, string> } = {}) {
  const count = { count: amount }
  switch (kind) {
    case 'nothing': return t('ascendancy.effects.describe.nothing')
    case 'orbs': return t('ascendancy.effects.describe.orbs', count, amount)
    case 'lose_orbs': return t('ascendancy.effects.describe.loseOrbs', count, amount)
    case 'booster': return t('ascendancy.effects.describe.booster', count, amount)
    case 'card': {
      const tier = params.tier
      if (tier && params.foil) return t('ascendancy.effects.describe.cardTierFoil', { count: amount, tier }, amount)
      if (tier) return t('ascendancy.effects.describe.cardTier', { count: amount, tier }, amount)
      if (params.foil) return t('ascendancy.effects.describe.cardFoil', count, amount)
      return t('ascendancy.effects.describe.card', count, amount)
    }
    case 'foil_card': return t('ascendancy.effects.describe.foilCard')
    case 'duplicate': return t('ascendancy.effects.describe.duplicate')
    case 'destroy_duplicate': return t('ascendancy.effects.describe.destroyDuplicate')
    case 'destroy_card': return t('ascendancy.effects.describe.destroyCard')
    case 'dull_card': return t('ascendancy.effects.describe.dullCard')
    case 'ward': return t('ascendancy.effects.describe.ward')
    case 'rune': return t('ascendancy.effects.describe.rune',
      { count: amount, name: names.runes?.[params.rune ?? ''] ?? params.rune ?? t('ascendancy.effects.describe.someRune') }, amount)
    case 'pool': return t('ascendancy.effects.describe.pool',
      { name: names.pools?.[params.pool ?? ''] ?? params.pool ?? t('ascendancy.effects.describe.somePool') })
    default: return kind
  }
}

/** A card a result concerns: one it gave, or the one it acted on (`lost`: the effect took it away). */
export type OutcomeCard = { uid: number, foil: boolean, lost?: boolean }

/** The cards an effect's result concerns, as the player should see them after it. */
export function outcomeCards(result: EffectResult): OutcomeCard[] {
  if (result.then) return outcomeCards(result.then)
  if (result.cards?.length) return result.cards.map(card => ({ uid: card.uid, foil: card.foil }))
  if (result.uid === undefined || result.missed) return []
  if (result.outcome === 'foil') return [{ uid: result.uid, foil: true }]
  if (result.outcome === 'lose_foil') return [{ uid: result.uid, foil: false }]
  if (result.outcome === 'destroyed') return [{ uid: result.uid, foil: Boolean(result.foil), lost: true }]
  return [{ uid: result.uid, foil: Boolean(result.foil) }]
}

/**
 * What an effect did, in one French sentence that always names the cards: the one drawn, the one
 * made foil, the one destroyed. The recipe or the prize says what could happen; this says what did
 * (a Pacte d'Aldur once only said « une carte », and the player never learnt which T0 it gave,
 * December 15, 2026). `names.card` gives a card's name, `names.rune` a rune's.
 */
export function describeOutcome(t: Translate, result: EffectResult,
  names: { card: (uid: number) => string, rune?: (id: string) => string | undefined }): string {
  if (result.then) return describeOutcome(t, result.then, names)
  if (result.missed) return t('ascendancy.book.said.missed')
  const shown = (uid: number, foil?: boolean) => foil ? t('ascendancy.common.foilName', { name: names.card(uid) }) : names.card(uid)
  switch (result.effect) {
    case 'nothing':
    case 'pool': return t('ascendancy.effects.describe.nothing')
    case 'rune': return names.rune?.(result.rune ?? '') ?? t('ascendancy.power.said.aRune')
    case 'orbs':
    case 'lose_orbs': {
      const orbs = result.orbs ?? 0
      if (orbs > 0) return t('ascendancy.effects.describe.orbs', { count: orbs }, orbs)
      if (orbs < 0) return t('ascendancy.effects.describe.loseOrbs', { count: -orbs }, -orbs)
      return t(result.effect === 'lose_orbs' ? 'ascendancy.outcome.noOrbLost' : 'ascendancy.effects.describe.nothing')
    }
    case 'card':
    case 'booster': {
      const cards = result.cards ?? []
      if (!cards.length) return t('ascendancy.outcome.noCard')
      if (cards.length > 3) return t('ascendancy.outcome.gainedMany', { count: cards.length })
      const list = new Intl.ListFormat('fr', { type: 'conjunction' }).format(cards.map(card => shown(card.uid, card.foil)))
      return t('ascendancy.outcome.gained', { names: list, count: cards.length }, cards.length)
    }
  }
  if (result.uid === undefined) return describeEffect(t, result.effect, result.amount, result.params)
  const uid = result.uid
  if (result.warded) return t('ascendancy.power.gain.warded', { name: shown(uid, result.foil) })
  if (result.ward) return t('ascendancy.power.said.warded', { name: shown(uid, result.foil) })
  switch (result.outcome) {
    case 'foil': return t('ascendancy.power.said.foil', { name: names.card(uid) })
    case 'duplicate': return t('ascendancy.power.said.duplicated', { name: shown(uid, result.foil) })
    case 'lose_foil': return t('ascendancy.power.gain.dulled', { name: names.card(uid) })
    case 'destroyed':
      if (result.effect === 'destroy_duplicate') return t('ascendancy.power.gain.duplicateOf', { name: names.card(uid) })
      return t(result.foil ? 'ascendancy.power.gain.destroyedFoil' : 'ascendancy.power.gain.destroyed', { name: names.card(uid) })
  }
  return describeEffect(t, result.effect, result.amount, result.params)
}

/** An identifier the database accepts (^[a-z][a-z0-9_]{0,40}$), unique among those taken. */
export function slugId(label: string, taken: Set<string>, fallback = 'ligne') {
  let base = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 34)
  if (!/^[a-z]/.test(base)) base = (fallback + (base ? '_' + base : '')).slice(0, 34)
  let id = base
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`
  taken.add(id)
  return id
}

/** The parameters with their keys in a fixed order, to compare a draft with what is saved. */
export function sortedParams(params: EffectParams): EffectParams {
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))) as EffectParams
}
