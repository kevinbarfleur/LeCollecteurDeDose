import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { altarAnimationGroups, vaalSealComparisons } from '~/utils/altarAnimationCases.js'

export default defineEventHandler(async event => {
  const clip = getRouterParam(event, 'clip')
  if (!import.meta.dev || !clip) throw createError({ statusCode: 404 })

  const available = altarAnimationGroups.some(group => group.clips.some(entry => {
    const file = entry.id + '.mp4'
    return clip === file || clip === (group.prefix ?? '') + file
  }))
    || vaalSealComparisons.some(entry => clip === 'reference-' + entry.id + '.mp4' || clip === 'vaal-' + entry.id + '.mp4')
  if (!available) throw createError({ statusCode: 404 })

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
