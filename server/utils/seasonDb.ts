import pg from 'pg'
import { databaseConnection } from '~/twitch-bot/database-address.mjs'

let pool: pg.Pool | undefined

export function seasonDb() {
  if (!process.env.DATABASE_URL) throw createError({ statusCode: 503, statusMessage: wording('common.errors.cardSetsOffline') })
  return pool ??= new pg.Pool({ ...databaseConnection(process.env.DATABASE_URL), max: 3, idleTimeoutMillis: 10000 })
}
