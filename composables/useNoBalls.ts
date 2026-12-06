// The No Balls gauge of the signed-in player, shared by the Coffre and the Altar.
import type { NoBallsDrop, NoBallsStatus } from '~/types/noBalls'

export function useNoBalls() {
  const status = useState<NoBallsStatus | null>('no-balls', () => null)
  // The last ritual of this visit: the Coffre tells what it changed when the player comes back.
  const lastRitual = useState<(NoBallsDrop & { at: number }) | null>('no-balls-ritual', () => null)

  async function refresh() {
    try {
      status.value = await $fetch<NoBallsStatus>('/api/sets/no-balls')
    } catch {
      status.value = null
    }
  }

  function recordRitual(drop: NoBallsDrop | null | undefined) {
    if (drop) lastRitual.value = { ...drop, at: Date.now() }
    return refresh()
  }

  /** Shown at all only when the admin turned the gauge on. */
  const visible = computed(() => Boolean(status.value?.enabled))
  return { status, lastRitual, visible, refresh, recordRitual }
}
