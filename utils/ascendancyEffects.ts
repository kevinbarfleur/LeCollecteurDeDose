// The effects of the Gambler's machine, rune packs and recipes, as the admin and players read them.
// The rules live in SQL: db/neon/015_gambler_explorer.sql (collector.apply_effect).
import type { EffectKind, EffectParams } from '~/types/seasonAdmin'

export const effectKinds: { value: EffectKind, label: string, help: string }[] = [
  { value: 'nothing', label: 'Rien', help: 'Il ne se passe rien.' },
  { value: 'orbs', label: 'Gagner des orbes', help: 'Ajoute la quantité d’orbes de Vaal.' },
  { value: 'lose_orbs', label: 'Perdre des orbes', help: 'Retire la quantité d’orbes, sans descendre sous zéro.' },
  { value: 'booster', label: 'Ouvrir des boosters', help: 'Ouvre aussitôt des boosters en plus du quota du jour (10 au plus).' },
  { value: 'card', label: 'Recevoir des cartes', help: 'Tire des cartes comme dans un booster, d’un tier donné si besoin (10 au plus).' },
  { value: 'foil_card', label: 'Une carte devient foil', help: 'Une carte normale du joueur devient foil.' },
  { value: 'duplicate', label: 'Dupliquer une carte', help: 'Une carte du joueur est dupliquée, avec sa finition.' },
  { value: 'destroy_duplicate', label: 'Détruire un doublon', help: 'Un doublon normal est détruit. Jamais le dernier exemplaire.' },
  { value: 'destroy_card', label: 'Détruire une carte', help: 'Une carte du joueur, quelle qu’elle soit, perd un exemplaire, même le dernier. Un sceau de garde la protège.' },
  { value: 'dull_card', label: 'Ternir une foil', help: 'Une carte foil du joueur perd son éclat et redevient normale. Un sceau de garde la protège.' },
  { value: 'ward', label: 'Garder une carte', help: 'La prochaine destruction de la carte, à l’Autel ou par le chat, devient « rien ».' },
  { value: 'rune', label: 'Recevoir des runes', help: 'Donne des runes de l’Explorer.' },
  { value: 'pool', label: 'Tirer dans une autre table', help: 'Tire une ligne d’une autre table : un « événement ».' },
]
export const effectLabel = (kind: EffectKind) => effectKinds.find(entry => entry.value === kind)?.label ?? kind

/** Effects that act on one card: the chosen one in a recipe, one at random otherwise. */
export const cardEffects: EffectKind[] = ['foil_card', 'duplicate', 'destroy_duplicate', 'destroy_card', 'dull_card', 'ward']
/** Effects whose worth in orbs is known by itself, without the admin's estimate. */
export const countedEffects: EffectKind[] = ['nothing', 'orbs', 'lose_orbs']

export function effectValue(kind: EffectKind, amount: number, estimate: number) {
  return kind === 'nothing' ? 0 : kind === 'orbs' ? amount : kind === 'lose_orbs' ? -amount : estimate
}

/** A short French sentence for an effect, e.g. « 2 boosters », « une carte T1 foil ». */
export function describeEffect(kind: EffectKind, amount: number, params: EffectParams = {},
  names: { runes?: Record<string, string>, pools?: Record<string, string> } = {}) {
  switch (kind) {
    case 'nothing': return 'rien'
    case 'orbs': return `+${amount} orbe${amount > 1 ? 's' : ''}`
    case 'lose_orbs': return `−${amount} orbe${amount > 1 ? 's' : ''}`
    case 'booster': return amount > 1 ? `${amount} boosters` : 'un booster'
    case 'card': return `${amount > 1 ? `${amount} cartes` : 'une carte'}${params.tier ? ' ' + params.tier : ''}${params.foil ? ' foil' : ''}`
    case 'foil_card': return 'une carte devient foil'
    case 'duplicate': return 'une carte dupliquée'
    case 'destroy_duplicate': return 'un doublon détruit'
    case 'destroy_card': return 'une carte détruite'
    case 'dull_card': return 'une foil ternie'
    case 'ward': return 'une carte gardée'
    case 'rune': return `${amount > 1 ? amount + ' × ' : ''}${names.runes?.[params.rune ?? ''] ?? params.rune ?? 'rune'}`
    case 'pool': return `un tirage : ${names.pools?.[params.pool ?? ''] ?? params.pool ?? 'table'}`
    default: return kind
  }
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
