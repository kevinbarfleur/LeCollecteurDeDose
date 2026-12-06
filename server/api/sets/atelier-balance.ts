// Development workshop: the Équilibrage view on a real Postgres in memory (PGlite), with every
// season migration applied. Nothing reaches the season database.
import { createDatabase, seedSeason } from '~/tools/db/harness.mjs'

let database: ReturnType<typeof createDatabase> | undefined

export default defineEventHandler(async event => {
  if (!import.meta.dev) throw createError({ statusCode: 404 })
  database ??= createDatabase().then(async db => { await seedSeason(db); return db })
  const db = await database
  if (event.method === 'GET') return { settings: await readGameSettings(db) }
  if (event.method !== 'POST') throw createError({ statusCode: 405 })
  const body = await readBody<{ action?: string, requestId?: string, data?: { values?: unknown } }>(event)
  if (body?.action !== 'game_settings' || typeof body.requestId !== 'string' || !validGameSettingValues(body.data?.values)) {
    throw createError({ statusCode: 400, statusMessage: 'Réglage invalide' })
  }
  return writeGameSettings(db, '1', body.requestId, body.data.values)
})
