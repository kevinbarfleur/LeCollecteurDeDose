import type { NavState } from '~/types/nav'

/**
 * What the top bar shows (components/nav/AppNav.vue), shared with the phone's tab bar: the
 * Temple's state, and the signed-in player's orbs, cards and ascendancy. Read again on each
 * page change, so that the bar follows what the pages did (a Vaal, a new ascendancy). The orbs a
 * page already knows (usePlayerOrbs) take precedence: they are fresher.
 */
export function useNavState() {
  const state = useState<NavState | null>('nav-state', () => null)
  const playerOrbs = usePlayerOrbs()
  const { cardSets } = useRuntimeConfig().public

  async function refresh() {
    if (!cardSets) return
    try {
      state.value = await $fetch<NavState>('/api/sets/nav')
      if (state.value.player) playerOrbs.value = state.value.player.orbs
    } catch {
      // The bar keeps what it had: a failed read must not empty it.
    }
  }

  const orbs = computed(() => playerOrbs.value ?? state.value?.player?.orbs ?? null)
  return { state, orbs, refresh }
}
