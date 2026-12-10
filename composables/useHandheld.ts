/**
 * Whether the site is seen on a phone or a tablet. There, the places that are played (the Altar,
 * the Temple, the Labyrinth, the Marché) are closed: only the Coffre, the Guide and the Ladder are
 * open, to be read (pages declare `definePageMeta({ desktopOnly: true })`, app.vue).
 *
 * The server decides first, from the user agent, so that a phone never builds a 3D scene and the
 * page hydrates without a mismatch. Once mounted, the browser decides with the same rule as the
 * navigation (the bottom bar under 1024 px), plus touch screens without a mouse: a tablet that
 * calls itself a computer, or a narrow window, is caught there.
 */
export const HANDHELD_QUERY = '(max-width: 1023px), (hover: none) and (pointer: coarse)'
const HANDHELD_AGENT = /Mobi|Android|iPhone|iPad|iPod/i

export function useHandheld() {
  return useState<boolean>('handheld', () => {
    if (import.meta.server) return HANDHELD_AGENT.test(useRequestHeaders(['user-agent'])['user-agent'] ?? '')
    return matchMedia(HANDHELD_QUERY).matches
  })
}

/** Keeps `useHandheld` true to the browser: called once, by app.vue. */
export function watchHandheld() {
  const handheld = useHandheld()
  let stop = () => {}
  onMounted(() => {
    const query = matchMedia(HANDHELD_QUERY)
    const apply = () => { handheld.value = query.matches }
    apply()
    query.addEventListener('change', apply)
    stop = () => query.removeEventListener('change', apply)
  })
  onBeforeUnmount(() => stop())
  return handheld
}
