// Prepares the 3D places of the site once per visit, as soon as it has arrived: the Temple's door,
// the hall of the Labyrinth, the scene of the ascendancy the player wears, the 3D Altar's code.
// Each scene is built once, out of sight on a canvas of no size, then thrown away: what it took
// long to compute (carved maps, stone, walls, floors) stays in utils/labyrinth3d/buildCache.ts, in
// memory and in the browser. Afterwards, opening one of these places only puts ready pieces
// together. The work runs a slice at a time: the page keeps answering meanwhile.
import type { AscendancyId } from '~/types/ascendancy'
import { ascendancies } from '~/utils/ascendancies'

export type PreloadProgress = { done: number, total: number, finished: boolean }

type Disposable = { dispose(): void }
const offscreen = () => document.createElement('canvas')

/** Every door of the Labyrinth sealed: the hall as a visitor sees it (the open doors only add their keystone). */
const sealedDoors = () => ascendancies.map(info => ({ id: info.id, hue: info.hue, state: 'sealed' as const, trials: 0 }))

function steps(options: { worn: AscendancyId | null, routes: (path: string) => Promise<void> }): Array<() => Promise<void>> {
  const build = (create: () => Promise<Disposable>) => async () => { (await create()).dispose() }
  const list: Array<() => Promise<void>> = [
    // The code of the pages and of the scenes, before anything is computed.
    () => Promise.all(['/temple', '/ascendances', '/altar'].map(options.routes)).then(() => undefined),
    () => Promise.all([import('~/utils/labyrinth3d/door'), import('~/utils/labyrinth3d/labyrinth'), import('~/utils/altar3d/seal3d')]).then(() => undefined),
    build(async () => (await import('~/utils/labyrinth3d/door')).createDoor(offscreen(), { overlay: true })),
    build(async () => (await import('~/utils/labyrinth3d/labyrinth')).createLabyrinth(offscreen(), { doors: sealedDoors() })),
  ]
  // The place behind the door of the ascendancy worn (the Gambler's and the Explorer's need the
  // player's own data: they are left to their page).
  if (options.worn === 'karui_guardian') list.push(build(async () => (await import('~/utils/labyrinth3d/karui')).createKarui(offscreen())))
  if (options.worn === 'vaal_priest') list.push(build(async () => (await import('~/utils/labyrinth3d/veneration')).createVeneration(offscreen())))
  return list
}

let running: Promise<void> | null = null

/** Runs once per visit; `onProgress` follows it, step by step. A step that fails is skipped. */
export function preloadScenes(options: { worn: AscendancyId | null, routes: (path: string) => Promise<void>, onProgress?: (progress: PreloadProgress) => void }) {
  running ??= (async () => {
    const list = steps(options)
    options.onProgress?.({ done: 0, total: list.length, finished: false })
    for (let i = 0; i < list.length; i++) {
      try { await list[i]!() } catch { /* the place will build itself when opened */ }
      options.onProgress?.({ done: i + 1, total: list.length, finished: i + 1 === list.length })
    }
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
