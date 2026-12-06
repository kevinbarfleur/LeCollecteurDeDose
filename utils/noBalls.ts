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
