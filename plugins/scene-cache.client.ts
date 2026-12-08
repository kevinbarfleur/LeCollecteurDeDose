// The cache of the pieces of the 3D scenes (utils/labyrinth3d/buildCache.ts): its version is the
// build of the site, so that a new version never reuses pieces drawn by older code. In development
// the build does not change with the code: the version is a fingerprint of the builders' sources.
import { configureBuildCache, fingerprint } from '~/utils/labyrinth3d/buildCache'

export default defineNuxtPlugin(async () => {
  if (import.meta.dev) {
    const sources = import.meta.glob(['/utils/labyrinth3d/*.ts', '/utils/altar3d/*.ts', '/utils/cooperative.ts'], { query: '?raw', import: 'default' })
    const print = fingerprint()
    for (const path of Object.keys(sources).sort()) print.text(String(await sources[path]!()))
    configureBuildCache({ version: `dev-${print.value}` })
    return
  }
  configureBuildCache({ version: useRuntimeConfig().app.buildId })
})
