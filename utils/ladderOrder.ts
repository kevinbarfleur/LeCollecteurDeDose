// The order of the Panthéon (pages/ladder.vue), the same on the server (server/api/sets/ladder.get.ts)
// and on the page: by the tab's own measure (the cards owned, the T0, the foils, the total), then by
// the rarest (T0, T1), the foils and the total. Players equal in all of it share their rank (ex
// aequo): nothing arbitrary, such as a Twitch id, ever puts one before the other. The page explains
// it to the players (ladder.rules).

export type LadderMeasures = {
  uniqueCards: number
  t0Count: number
  t1Count: number
  foilCount: number
  totalCards: number
  rank: number
}

const ties = ['uniqueCards', 't0Count', 't1Count', 'foilCount', 'totalCards'] as const

/** Negative when `a` comes first, by `measure`, then by the tie-breaks; 0 when they are equal in all. */
export function compareLadder<T extends LadderMeasures>(a: T, b: T, measure: keyof T) {
  for (const key of [measure, ...ties] as (keyof T)[]) {
    const difference = Number(b[key]) - Number(a[key])
    if (difference) return difference
  }
  return 0
}

/**
 * Sorts by `measure` (best first; `reverse` for the worst first) and numbers the ranks: an ex aequo
 * shares the rank of the one before it, and the next rank skips as many places (1, 1, 3).
 */
export function rankLadder<T extends LadderMeasures>(players: T[], measure: keyof T, reverse = false) {
  const sorted = [...players].sort((a, b) => (reverse ? -1 : 1) * compareLadder(a, b, measure))
  sorted.forEach((player, index) => {
    const previous = sorted[index - 1]
    player.rank = previous && compareLadder(previous, player, measure) === 0 ? previous.rank : index + 1
  })
  return sorted
}
