// Prepares the 3D places of the site once per visit, as soon as it has arrived: the Temple's door,
// the hall of the Labyrinth, the scene of the ascendancy the player wears, the 3D Altar's code.
// Each scene is built once, out of sight on a canvas of no size, then thrown away: what it took
// long to compute (carved maps, stone, walls, floors) stays in utils/labyrinth3d/buildCache.ts, in
// memory and in the browser. Afterwards, opening one of these places only puts ready pieces
// together. The work runs a slice at a time: the page keeps answering meanwhile.
import type { AscendancyId } from '~/types/ascendancy'
import { ascendancies } from '~/utils/ascendancies'
import { breathe } from '~/utils/cooperative'

/** `step`: the place being prepared (nav.preload.steps.<step> in the dictionary). */
export type PreloadStep = 'pages' | 'temple' | 'labyrinth' | 'power'
/** `ratio`: how far the preparation is, each step weighted by how long it takes. */
export type PreloadProgress = { done: number, total: number, finished: boolean, step: PreloadStep, ratio: number }
const WEIGHT: Record<PreloadStep, number> = { pages: 1, temple: 4, labyrinth: 4, power: 2 }

type Disposable = { dispose(): void }
const offscreen = () => document.createElement('canvas')

/** Every door of the Labyrinth sealed: the hall as a visitor sees it (the open doors only add their keystone). */
const sealedDoors = () => ascendancies.map(info => ({ id: info.id, hue: info.hue, state: 'sealed' as const, trials: 0 }))

type Step = { step: PreloadStep, run: () => Promise<void> }
function steps(options: { worn: AscendancyId | null, routes: (path: string) => Promise<void> }): Step[] {
  const build = (create: () => Promise<Disposable>) => async () => { (await create()).dispose() }
  const list: Step[] = [
    // The code of the pages and of the scenes (the 3D Altar's included), before anything is computed.
    { step: 'pages', run: () => Promise.all([
      ...['/temple', '/ascendances', '/altar'].map(options.routes),
      import('~/utils/labyrinth3d/door'), import('~/utils/labyrinth3d/labyrinth'), import('~/utils/altar3d/seal3d'),
    ]).then(() => undefined) },
    { step: 'temple', run: build(async () => (await import('~/utils/labyrinth3d/door')).createDoor(offscreen(), { overlay: true })) },
    { step: 'labyrinth', run: build(async () => (await import('~/utils/labyrinth3d/labyrinth')).createLabyrinth(offscreen(), { doors: sealedDoors() })) },
  ]
  // The place behind the door of the ascendancy worn (the Gambler's and the Explorer's need the
  // player's own data: they are left to their page).
  if (options.worn === 'karui_guardian') list.push({ step: 'power', run: build(async () => (await import('~/utils/labyrinth3d/karui')).createKarui(offscreen())) })
  if (options.worn === 'vaal_priest') list.push({ step: 'power', run: build(async () => (await import('~/utils/labyrinth3d/veneration')).createVeneration(offscreen())) })
  return list
}

let running: Promise<void> | null = null

/** Runs once per visit; `onProgress` follows it, step by step. A step that fails is skipped. */
export function preloadScenes(options: { worn: AscendancyId | null, routes: (path: string) => Promise<void>, onProgress?: (progress: PreloadProgress) => void }) {
  running ??= (async () => {
    const list = steps(options)
    const total = list.reduce((sum, item) => sum + WEIGHT[item.step], 0)
    let weight = 0
    for (let i = 0; i < list.length; i++) {
      options.onProgress?.({ done: i, total: list.length, finished: false, step: list[i]!.step, ratio: weight / total })
      // A step starts only when the page lets it (an opening of boosters holds it back: utils/cooperative.ts)
      await breathe()
      try { await list[i]!.run() } catch { /* the place will build itself when opened */ }
      weight += WEIGHT[list[i]!.step]
    }
    options.onProgress?.({ done: list.length, total: list.length, finished: true, step: list.at(-1)!.step, ratio: 1 })
  })()
  return running
}

/** Whether this browser can draw the 3D places at all. */
export function canDrawScenes() {
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(context)
  } catch {
    return false
  }
}
