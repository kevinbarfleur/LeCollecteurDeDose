// The cache of the pieces of the 3D scenes (utils/labyrinth3d/buildCache.ts): its version is the
// build of the site, so that a new version never reuses pieces drawn by older code. In development
// the build does not change with the code: the version is a fingerprint of the builders' sources,
// read in the background (the app starts without waiting for it).
import { configureBuildCache, fingerprint } from '~/utils/labyrinth3d/buildCache'

export default defineNuxtPlugin(() => {
  if (import.meta.dev) {
    const sources = import.meta.glob(['/utils/labyrinth3d/*.ts', '/utils/altar3d/*.ts', '/utils/cooperative.ts'], { query: '?raw', import: 'default' })
    configureBuildCache({ version: (async () => {
      const print = fingerprint()
      for (const path of Object.keys(sources).sort()) print.text(String(await sources[path]!()))
      return `dev-${print.value}`
    })() })
    return
  }
  configureBuildCache({ version: useRuntimeConfig().app.buildId })
})
