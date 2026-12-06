// Reading the No Balls gauge for the screens: levels, labels, the next step, the drop of a Vaal.
// The rules live in SQL (db/neon/012_no_balls.sql); spec: docs/VAAL_OR_NO_BALLS.md.
import type { NoBallsStatus } from '~/types/noBalls'

// The local simulation of the workshop (/atelier-no-balls), with the first rules written in.
const hour = 3_600_000;
const levels = [
  { label: 'Aucun malus', multiplier: 1 },
  { label: 'No Balls I', multiplier: 0.85 },
  { label: 'No Balls II', multiplier: 0.70 },
  { label: 'No Balls III', multiplier: 0.55 },
] as const;

export interface NoBallsClock {
  points: number;
  at: number;
  open: boolean;
}

export function noBallsPoints(clock: NoBallsClock, now: number) {
  const elapsed = clock.open ? Math.max(0, now - clock.at) / hour : 0;
  return Math.min(100, clock.points + elapsed);
}

export function afterVaal(points: number) {
  return Math.max(0, points - 25);
}

export function noBallsStatus(points: number, open: boolean) {
  const level = Math.min(3, Math.floor(points / 25));
  return {
    points: Math.floor(points),
    label: levels[level].label,
    multiplier: open ? levels[level].multiplier : 1,
    minutesToNext: open && level < 3 ? Math.ceil(((level + 1) * 25 - points) * 60) : null,
  };
}

// The real gauge, read from the server.
const romans = ['', 'I', 'II', 'III']

/** Points as players read them: the whole part only. */
export const shownPoints = (points: number) => Math.floor(points)

export function levelOf(points: number, thresholds: number[]) {
  let level = 0
  thresholds.forEach((threshold, index) => { if (points >= threshold) level = index + 1 })
  return level
}

export const levelName = (level: number) => level > 0 ? `No Balls ${romans[level]}` : 'Aucun malus'

export const percent = (value: number) =>
  `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`

/** « dans 7 h », « dans 1 j 3 h », « dans moins d’une heure ». */
export function delay(hours: number) {
  if (hours < 1) return 'dans moins d’une heure'
  const whole = Math.ceil(hours)
  if (whole < 24) return `dans ${whole} h`
  const days = Math.floor(whole / 24), rest = whole % 24
  return `dans ${days} j${rest ? ` ${rest} h` : ''}`
}

/** The foil chance of a booster card of this tier, now and without the gauge. */
export function boosterFoil(status: NoBallsStatus, tier: keyof NoBallsStatus['boosterFoil'] = 'T2') {
  const base = status.boosterFoil[tier]
  return { base, now: Math.round(base * status.multiplier * 100) / 100, reduced: status.multiplier < 1 }
}

/** What the seal says about the next step. */
export function nextStep(status: NoBallsStatus) {
  if (!status.open) return 'En pause'
  if (status.level >= status.thresholds.length || status.nextThreshold === null) return 'Maximum atteint'
  if (status.hoursToNext === null) return '—'
  return `${levelName(status.level + 1).replace('No Balls', 'Niveau')} ${delay(status.hoursToNext)}`
}

/** The drop the next Vaal will apply: never more than the points there are. */
export function projectedDrop(status: NoBallsStatus) {
  const before = shownPoints(status.points)
  const after = Math.max(0, shownPoints(status.points - status.vaalDebit))
  return { before, after, drop: before - after, levelBefore: status.level, levelAfter: levelOf(after, status.thresholds) }
}

/** Said when the gauge is full. The joke is on the dusty cards and the missing courage. */
export const fullGaugeLines = [
  'Maximum atteint. Tes balls ont officiellement quitté Wraeclast.',
  'Cent points. Même Navali n’avait pas prédit autant de prudence.',
  'Jauge pleine : on cherche encore tes balls au fond des Mines d’Azurite.',
  'Maximum atteint. Kitava a regardé ton Coffre, et il a eu pitié.',
  'Cent sur cent. Tes cartes prennent la poussière, et ton courage aussi.',
  'Plafond touché. Même Einhar capture plus de bêtes que tu ne poses de Vaal.',
  'Maximum atteint. Les Vaal t’attendent ; ils ont tout leur temps, eux.',
]
