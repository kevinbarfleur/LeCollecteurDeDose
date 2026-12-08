/** The No Balls gauge of a player, as GET /api/sets/no-balls returns it (collector.no_balls_status). */
export type NoBallsStatus = {
  enabled: boolean
  started: boolean
  points: number
  level: number
  multiplier: number
  open: boolean
  nextThreshold: number | null
  hoursToNext: number | null
  vaalDebit: number
  peak: number
  pointsPerHour: number
  thresholds: number[]
  multipliers: number[]
  boosterFoil: Record<'T0' | 'T1' | 'T2' | 'T3', number>
}

/** The drop a real corruption applied to the gauge (null when the gauge does not apply). */
export type NoBallsDrop = { before: number, after: number }
