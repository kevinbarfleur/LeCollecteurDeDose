// The four ascendancies as the Labyrinth presents them. Numbers come from the server (settings).
import type { AscendancyId } from '~/types/ascendancy'

// The texts are keys of the dictionary (i18n/locales/fr/ascendancy.json), read by the components
// with t(): `t(info.nameKey)`, `t(info.featKey, { target })`, `t(info.unitKey, { count }, count)`.
export type AscendancyInfo = {
  id: AscendancyId
  nameKey: string
  epithetKey: string
  /** One sentence on the power. */
  powerKey: string
  /** The feat, with its target: `{ target }`. */
  featKey: string
  /** The unit of the feat counter, plural by its count. */
  unitKey: string
  /** Colour of the door's light. */
  hue: string
  /** What the Labyrinth whispers about its feat before it is known (docs/ASCENDANCES_ET_ECHANGES.md). */
  hintKey: string
}

export const ascendancies: AscendancyInfo[] = [
  {
    id: 'vaal_priest', nameKey: 'ascendancy.list.vaalPriest.name', epithetKey: 'ascendancy.list.vaalPriest.epithet',
    powerKey: 'ascendancy.list.vaalPriest.power', featKey: 'ascendancy.list.vaalPriest.feat', unitKey: 'ascendancy.list.vaalPriest.unit',
    hue: '#c4473a', hintKey: 'ascendancy.list.vaalPriest.hint',
  },
  {
    id: 'perandus_gambler', nameKey: 'ascendancy.list.perandusGambler.name', epithetKey: 'ascendancy.list.perandusGambler.epithet',
    powerKey: 'ascendancy.list.perandusGambler.power', featKey: 'ascendancy.list.perandusGambler.feat', unitKey: 'ascendancy.list.perandusGambler.unit',
    hue: '#d6a548', hintKey: 'ascendancy.list.perandusGambler.hint',
  },
  {
    id: 'karui_guardian', nameKey: 'ascendancy.list.karuiGuardian.name', epithetKey: 'ascendancy.list.karuiGuardian.epithet',
    powerKey: 'ascendancy.list.karuiGuardian.power', featKey: 'ascendancy.list.karuiGuardian.feat', unitKey: 'ascendancy.list.karuiGuardian.unit',
    hue: '#3fa38c', hintKey: 'ascendancy.list.karuiGuardian.hint',
  },
  {
    id: 'kalguuran_explorer', nameKey: 'ascendancy.list.kalguuranExplorer.name', epithetKey: 'ascendancy.list.kalguuranExplorer.epithet',
    powerKey: 'ascendancy.list.kalguuranExplorer.power', featKey: 'ascendancy.list.kalguuranExplorer.feat', unitKey: 'ascendancy.list.kalguuranExplorer.unit',
    hue: '#5b8fd0', hintKey: 'ascendancy.list.kalguuranExplorer.hint',
  },
]

export const ascendancyById = Object.fromEntries(ascendancies.map(entry => [entry.id, entry])) as Record<AscendancyId, AscendancyInfo>
