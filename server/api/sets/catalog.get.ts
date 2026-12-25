import { setCards } from '~/utils/staticCardCatalog'
import { REGISTRY_DEFAULT_SET, registryEditions } from '~/utils/registryEditions'
import type { Card, CardTier } from '~/types/card'

export default defineEventHandler(async event => {
  const config = useRuntimeConfig(event)
  if (!config.public.cardSets) {
    throw createError({ statusCode: 503, statusMessage: wording('common.errors.cardSetsOffline') })
  }
  const requested = getQuery(event).set ?? REGISTRY_DEFAULT_SET
  const edition = registryEditions.find(({ value }) => value === requested)
  if (!edition) {
    throw createError({ statusCode: 400, statusMessage: wording('catalogue.errors.unknownSet') })
  }
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (edition.disabled) {
    throw createError({ statusCode: 403, statusMessage: wording('catalogue.errors.setUnavailable') })
  }
  const setId = edition.value
  if (!process.env.DATABASE_URL) {
    if (!config.refontePreview || config.public.setsTwitchLogin) {
      throw createError({ statusCode: 503, statusMessage: wording('common.errors.cardSetsOffline') })
    }
    const cards = setCards
      .filter(card => card.setId === setId || card.setId === 'community')
      .map(({ uid, tier }) => ({ uid, tier, foil: 0, normal: 0, synthesised: 0, corrupted: 0, streak: 0, descriptor: null as Card | null }))
    return { setId, events: [], cards }
  }
  const pool = seasonDb()
  const playerId = config.public.setsTwitchLogin ? (await getUserSession(event)).user?.id : undefined
  const live = config.public.setsLiveAltar && Boolean(playerId)
  // Cards set aside (Temple, trade offers) are still owned: they count in the registry.
  const result = await pool.query<{ uid: number, tier: CardTier, foil: number, normal: number, reservedNormal: number, reservedFoil: number, synthesised: number | null, corrupted: number | null, streak: number | null, descriptor: Card | null }>(`
    SELECT c.uid, c.tier, d.data AS descriptor,
      COALESCE(sum(i.quantity) FILTER (WHERE i.foil),0)::integer AS foil,
      COALESCE(sum(i.quantity) FILTER (WHERE NOT i.foil),0)::integer AS normal,
      COALESCE(sum(i.reserved) FILTER (WHERE NOT i.foil),0)::integer AS "reservedNormal",
      COALESCE(sum(i.reserved) FILTER (WHERE i.foil),0)::integer AS "reservedFoil",
      ${live ? '(SELECT quantity FROM collector.synthesised_inventory WHERE uid=c.uid AND player_id=$2)' : '0'} AS synthesised,
      -- The corrupted copies, and the series of « rien » of the normal ones, for the Altar's hint (db/neon/036)
      ${live ? '(SELECT quantity FROM collector.corrupted_inventory WHERE uid=c.uid AND player_id=$2)' : '0'} AS corrupted,
      ${live ? '(SELECT nothings FROM collector.vaal_streaks WHERE uid=c.uid AND player_id=$2)' : '0'} AS streak
    FROM collector.cards c
    LEFT JOIN collector.card_descriptors d USING(uid)
    LEFT JOIN collector.owned_cards i ON i.uid=c.uid AND i.player_id=$2
    WHERE c.set_id=$1 OR c.set_id IN (SELECT id FROM collector.sets WHERE shared)
    GROUP BY c.uid,d.data ORDER BY c.uid`, [setId, playerId ?? null])
  const balance = live ? await pool.query('SELECT vaal_orbs FROM collector.players WHERE twitch_id=$1', [playerId]) : undefined
  // The cards under an Explorer's ward (a ward stays when the player changes ascendancy), for the
  // Coffre to mark them. explorer_state is the site's way to read them.
  const wards = live
    ? (await pool.query<{ wards: { uid: number, foil: boolean }[] | null }>("SELECT collector.explorer_state($1)->'wards' AS wards", [playerId])).rows[0]?.wards ?? []
    : []
  const warded = (uid: number, foil: boolean) => wards.some(ward => ward.uid === uid && ward.foil === foil) ? 1 : 0
  return {
    setId,
    // The cards of the events, apart from the set: they count nowhere
    events: live ? await eventClaims(pool, String(playerId)) : [],
    vaalOrbs: balance?.rows[0]?.vaal_orbs ?? 0,
    cards: result.rows.map(({ uid, tier, foil, normal, reservedNormal, reservedFoil, synthesised, corrupted, streak, descriptor }) => ({
      uid, tier, foil, normal, reservedNormal, reservedFoil, wardedNormal: warded(uid, false), wardedFoil: warded(uid, true),
      synthesised: synthesised ?? 0, corrupted: corrupted ?? 0, streak: streak ?? 0, descriptor,
    })),
  }
})
