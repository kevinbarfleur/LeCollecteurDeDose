/**
 * The places of « Jouer » (the Altar, the Temple, the Labyrinth), as the top bar's triptych and the
 * phone's sheet show them, with what each one says of the player: their orbs, the Temple live or
 * closed, their ascendancy. `playOpen` is shared, so that one « Jouer » opens on any screen.
 */
import { ascendancyById } from '~/utils/ascendancies'

export type NavPlace = {
  id: 'altar' | 'temple' | 'labyrinth' | 'market'
  to: string
  name: string
  line: string
  state: string | null
  live: boolean
}

export type NavEntry = 'vault' | 'play' | 'ladder' | 'guide'

export function useNavPlaces() {
  const { t } = useI18n()
  const { cardSets, setsLiveAltar } = useRuntimeConfig().public
  const { loggedIn } = useUserSession()
  const { state, orbs } = useNavState()
  const playOpen = useState('nav-play-open', () => false)

  const places = computed<NavPlace[]>(() => {
    const player = state.value?.player
    const live = Boolean(state.value?.templeLive)
    const ascendancy = player?.ascendancy ? ascendancyById[player.ascendancy] : null
    const list: NavPlace[] = [{
      id: 'altar', to: '/altar', name: t('nav.places.altar.name'), line: t('nav.places.altar.line'),
      state: loggedIn.value && orbs.value !== null ? t('nav.places.state.orbs', { count: orbs.value }, orbs.value) : null,
      live: false,
    }]
    if (cardSets && setsLiveAltar) {
      list.push({
        id: 'temple', to: '/temple', name: t('nav.places.temple.name'), line: t('nav.places.temple.line'),
        state: t(live ? 'nav.places.state.live' : 'nav.places.state.closed'), live,
      }, {
        id: 'labyrinth', to: '/ascendances', name: t('nav.places.labyrinth.name'), line: t('nav.places.labyrinth.line'),
        state: !loggedIn.value ? null : ascendancy ? t(ascendancy.nameKey) : t('nav.places.state.chooseAscendancy'),
        live: false,
      })
    }
    return list
  })

  /** The entry of the bar a page belongs to (none for the home page). */
  function entryOf(path: string): NavEntry | null {
    const under = (root: string) => path === root || path.startsWith(`${root}/`)
    if (under('/collection')) return 'vault'
    if (under('/altar') || under('/temple') || under('/ascendances')) return 'play'
    if (under('/ladder')) return 'ladder'
    if (under('/guide')) return 'guide'
    return null
  }

  const closePlay = () => { playOpen.value = false }
  return { places, playOpen, closePlay, entryOf }
}
