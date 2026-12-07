// The four ascendancies as the Labyrinth presents them. Numbers come from the server (settings).
import type { AscendancyId } from '~/types/ascendancy'

export type AscendancyInfo = {
  id: AscendancyId
  name: string
  epithet: string
  /** One sentence on the power; {n} placeholders are filled by the page with live settings. */
  power: string
  /** The feat, with its target. */
  feat: (target: number) => string
  /** The unit of the feat counter. */
  unit: (value: number) => string
  /** Colour of the door's light. */
  hue: string
  /** What the Labyrinth whispers about its feat before it is known (docs/ASCENDANCES_ET_ECHANGES.md). */
  hint: string
}

const plural = (value: number, word: string) => `${word}${value > 1 ? 's' : ''}`

export const ascendancies: AscendancyInfo[] = [
  {
    id: 'vaal_priest', name: 'Vaal Priest', epithet: 'La spirale',
    power: 'Des orbes en plus chaque jour. Une carte détruite à l’Autel passe en sursis : rachète-la, et elle retourne aussitôt sous la Vaal.',
    feat: target => `Corrompre ${target} cartes à l’Autel`, unit: value => plural(value, 'corruption'), hue: '#c4473a', hint: 'Le sang de Vaal ne répond qu’à ceux qui le versent sans compter.',
  },
  {
    id: 'perandus_gambler', name: 'Perandus Gambler', epithet: 'La machine',
    power: 'Une machine qui avale des orbes et recrache le reste : orbes, boosters, cartes, foils… ou rien. Le gros lot existe.',
    feat: target => `Poser ${target} foils à l’Autel, quel que soit le verdict`, unit: value => plural(value, 'foil'), hue: '#d6a548', hint: 'Les coffres de Perandus s’ouvrent à ceux qui misent leur plus bel éclat.',
  },
  {
    id: 'karui_guardian', name: 'Karui Guardian', epithet: 'Le bouclier',
    power: 'Un bouclier des ancêtres : la prochaine destruction, ou la prochaine perte de brillance, devient « rien ». À l’Autel comme dans le chat.',
    feat: target => `Laisser la jauge No Balls atteindre ${target} points`, unit: () => 'points', hue: '#3fa38c', hint: 'Les ancêtres veillent sur ceux qui n’ont jamais osé.',
  },
  {
    id: 'kalguuran_explorer', name: 'Kalguuran Explorer', epithet: 'Les runes',
    power: 'Des paquets de runes et un livre de recettes : garder une carte, la dupliquer, ou provoquer le destin.',
    feat: target => `Échanger avec ${target} joueurs différents`, unit: value => plural(value, 'partenaire'), hue: '#5b8fd0', hint: 'Les routes de Kalguur ne s’ouvrent qu’à ceux qui ont commercé avec d’autres exilés.',
  },
]

export const ascendancyById = Object.fromEntries(ascendancies.map(entry => [entry.id, entry])) as Record<AscendancyId, AscendancyInfo>
