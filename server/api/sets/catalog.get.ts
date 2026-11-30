import pg from 'pg'
import { setCards } from '~/utils/staticCardCatalog'

let pool: pg.Pool | undefined

export default defineEventHandler(async event => {
  const config = useRuntimeConfig(event)
  if (!config.public.cardSets) {
    throw createError({ statusCode: 503, statusMessage: 'Card sets are offline' })
  }
  const requested = getQuery(event).set
  if (requested !== undefined && requested !== 'poe1' && requested !== 'poe2') {
    throw createError({ statusCode: 400, statusMessage: 'Unknown card set' })
  }
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (!process.env.DATABASE_URL) {
    if (!config.refontePreview || config.public.setsTwitchLogin) {
      throw createError({ statusCode: 503, statusMessage: 'Card sets are offline' })
    }
    const setId = requested ?? 'poe2'
    const cards = setCards
      .filter(card => card.setId === setId || card.setId === 'community')
      .map(({ uid, tier }) => ({ uid, tier, foil: 0, normal: 0 }))
    return { setId, cards }
  }
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10000 })
  const playerId = config.public.setsTwitchLogin ? (await getUserSession(event)).user?.id : undefined
  const result = await pool.query(`
    WITH selection AS (SELECT COALESCE($1, active_set) AS id FROM collector.season)
    SELECT selection.id AS set_id, c.uid, c.tier,
      COALESCE(sum(i.quantity) FILTER (WHERE i.foil),0)::integer AS foil,
      COALESCE(sum(i.quantity) FILTER (WHERE NOT i.foil),0)::integer AS normal
    FROM selection JOIN collector.cards c ON c.set_id=selection.id OR c.set_id IN
        (SELECT id FROM collector.sets WHERE shared)
    LEFT JOIN collector.inventory i ON i.uid=c.uid AND i.player_id=$2
    GROUP BY selection.id,c.uid ORDER BY c.uid`, [requested ?? null, playerId ?? null])
  return { setId: result.rows[0]?.set_id, cards: result.rows.map(({ uid, tier, foil, normal }) => ({ uid, tier, foil, normal })) }
})
