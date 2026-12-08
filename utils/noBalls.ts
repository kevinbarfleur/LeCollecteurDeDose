// Reading the No Balls gauge for the screens: levels, labels, the next step, the drop of a Vaal.
// The rules live in SQL (db/neon/012_no_balls.sql); spec: docs/VAAL_OR_NO_BALLS.md.
// The texts are in the dictionary (noBalls.*): the functions that write one take `t` from the component.
import type { NoBallsStatus } from '~/types/noBalls'

type Translate = (key: string, values?: Record<string, unknown>) => string

// The local simulation of the workshop (/atelier-no-balls), with the first rules written in.
const hour = 3_600_000;
const multipliers = [1, 0.85, 0.70, 0.55] as const;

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

export function noBallsStatus(t: Translate, points: number, open: boolean) {
  const level = Math.min(3, Math.floor(points / 25));
  return {
    points: Math.floor(points),
    label: levelName(t, level),
    multiplier: open ? multipliers[level] : 1,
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

export const levelName = (t: Translate, level: number) => level > 0 ? t('noBalls.level.named', { roman: romans[level] }) : t('noBalls.level.none')

/** The level without its name, after an arrow: « I », « II », or « Aucun malus ». */
export const levelShort = (t: Translate, level: number) => level > 0 ? romans[level]! : t('noBalls.level.none')

export const percent = (value: number) =>
  `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`

/** « dans 7 h », « dans 1 j 3 h », « dans moins d’une heure ». */
export function delay(t: Translate, hours: number) {
  if (hours < 1) return t('noBalls.delay.underHour')
  const whole = Math.ceil(hours)
  if (whole < 24) return t('noBalls.delay.hours', { hours: whole })
  const days = Math.floor(whole / 24), rest = whole % 24
  return rest ? t('noBalls.delay.daysHours', { days, hours: rest }) : t('noBalls.delay.days', { days })
}

/** The foil chance of a booster card of this tier, now and without the gauge. */
export function boosterFoil(status: NoBallsStatus, tier: keyof NoBallsStatus['boosterFoil'] = 'T2') {
  const base = status.boosterFoil[tier]
  return { base, now: Math.round(base * status.multiplier * 100) / 100, reduced: status.multiplier < 1 }
}

/** What the seal says about the next step. */
export function nextStep(t: Translate, status: NoBallsStatus) {
  if (!status.open) return t('noBalls.nextStep.paused')
  if (status.level >= status.thresholds.length || status.nextThreshold === null) return t('noBalls.nextStep.max')
  if (status.hoursToNext === null) return '—'
  return t('noBalls.nextStep.level', { roman: romans[status.level + 1], delay: delay(t, status.hoursToNext) })
}

/** The drop the next Vaal will apply: never more than the points there are. */
export function projectedDrop(status: NoBallsStatus) {
  const before = shownPoints(status.points)
  const after = Math.max(0, shownPoints(status.points - status.vaalDebit))
  return { before, after, drop: before - after, levelBefore: status.level, levelAfter: levelOf(after, status.thresholds) }
}

/** Said when the gauge is full. The joke is on the dusty cards and the missing courage. */
export const fullGaugeLines = [
  { textKey: 'noBalls.fullGauge.wraeclast' },
  { textKey: 'noBalls.fullGauge.navali' },
  { textKey: 'noBalls.fullGauge.azurite' },
  { textKey: 'noBalls.fullGauge.kitava' },
  { textKey: 'noBalls.fullGauge.dust' },
  { textKey: 'noBalls.fullGauge.einhar' },
  { textKey: 'noBalls.fullGauge.patience' },
]
