import { canDrawScenes, preloadScenes, type PreloadProgress } from '~/utils/scenePreload'

/**
 * The preparation of the 3D places (utils/scenePreload.ts), started once per visit by the top bar
 * when the page has settled; its progress is shared (for a loader to show it).
 */
export function useScenePreload() {
  const progress = useState<PreloadProgress | null>('scene-preload', () => null)
  const { cardSets, setsLiveAltar } = useRuntimeConfig().public

  function start(worn: Parameters<typeof preloadScenes>[0]['worn']) {
    // Not in the build of the end-to-end tests: a software GPU would make every test wait for it.
    if (import.meta.server || import.meta.e2e || !cardSets || !setsLiveAltar || progress.value) return
    if (!canDrawScenes()) return
    progress.value = { done: 0, total: 1, finished: false, step: 'pages', ratio: 0 }
    const idle = (run: () => void) => 'requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 300)
    idle(() => void preloadScenes({ worn, routes: path => preloadRouteComponents(path), onProgress: value => { progress.value = value } }))
  }
  return { progress, start }
}
