import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { altarAnimationGroups, altarOutcomeClips, vaalSealComparisons } from '~/utils/altarAnimationCases.js'

export default defineEventHandler(async event => {
  const clip = getRouterParam(event, 'clip')
  const available = altarAnimationGroups.some(group => group.clips.some(entry => clip === entry.id + '.mp4'))
    || vaalSealComparisons.some(entry => clip === 'reference-' + entry.id + '.mp4' || clip === 'vaal-' + entry.id + '.mp4')
    || altarOutcomeClips.some(entry => clip === 'vaal-' + entry.id + '.mp4')
  if (!import.meta.dev || !clip || !available) throw createError({ statusCode: 404 })

  const directory = resolve(process.cwd(), 'node_modules', '.cache', 'altar-reference-loops')
  let data: Buffer
  try {
    data = await readFile(resolve(directory, clip))
  } catch {
    throw createError({ statusCode: 404 })
  }

  setResponseHeader(event, 'Content-Type', 'video/mp4')
  setResponseHeader(event, 'Cache-Control', 'no-cache')
  return data
})
