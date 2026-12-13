import { resolveSeasonCard } from '~/utils/staticCardCatalog'
import type { Card, CardTier } from '~/types/card'
import type { AnyVaalOutcome } from '~/types/vaalOutcome'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin || !setsLiveAltar || !(await seasonSettings()).altar_open) {
    throw createError({ statusCode: 403, statusMessage: wording('altar.errors.closed') })
  }
  const { user } = await requireUserSession(event)
  if (!user?.id || getHeader(event, 'origin') !== getRequestURL(event).origin) {
    throw createError({ statusCode: 403, statusMessage: wording('altar.errors.invalidSession') })
  }
  const body = await readBody<{ uid?: unknown, foil?: unknown, requestId?: unknown }>(event)
  if (typeof body?.uid !== 'number' || !Number.isSafeInteger(body.uid) || body.uid < 1 || body.uid > 2147483647 ||
    typeof body.foil !== 'boolean' || typeof body.requestId !== 'string' ||
    !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.requestId)) {
    throw createError({ statusCode: 400, statusMessage: wording('altar.errors.invalidRequest') })
  }

  const db = seasonDb()
  type Corruption = { outcome: AnyVaalOutcome, result_uid: number | null, no_balls_before: string | null, no_balls_after: string | null, blocked_outcome: string | null, reprieve_id: string | null, ward_id: string | null, corrupted: boolean, streak: number | null }
  // In the build of the tests, a test account may impose the roll (server/utils/testOverride.ts).
  const result = await seasonQueryWithTestDraw<Corruption>(event, user.id, 'outcome',
    'SELECT outcome,result_uid,no_balls_before,no_balls_after,blocked_outcome,reprieve_id,ward_id,corrupted,streak FROM collector.corrupt_card($1,$2,$3,$4)',
    [user.id, body.requestId, body.uid, body.foil],
  ).catch((error: { code?: string }) => {
    if (error.code === 'P0001' && (error as { message?: string }).message === 'A card is held for the Vaal') {
      throw createError({ statusCode: 409, statusMessage: wording('altar.errors.cardHeld') })
    }
    if (error.code === 'P0001' && (error as { message?: string }).message === 'No Vaal Orb available') {
      throw createError({ statusCode: 409, statusMessage: wording('altar.errors.noOrbs') })
    }
    if (error.code === 'P0001' || error.code === 'P0002') {
      throw createError({ statusCode: 409, statusMessage: wording('altar.errors.unavailable') })
    }
    if (error.code === '22023') throw createError({ statusCode: 409, statusMessage: wording('altar.errors.conflict') })
    throw error
  })
  const { outcome, result_uid, no_balls_before, no_balls_after, blocked_outcome, reprieve_id, ward_id, corrupted, streak } = result.rows[0]!
  const replacement = result_uid ? await db.query<{ uid: number, tier: CardTier, descriptor: Card | null }>(
    'SELECT c.uid,c.tier,d.data AS descriptor FROM collector.cards c LEFT JOIN collector.card_descriptors d USING(uid) WHERE c.uid=$1',
    [result_uid],
  ).then(({ rows }) => rows[0] && resolveSeasonCard(rows[0])) : undefined
  const balance = await db.query<{ vaal_orbs: number }>('SELECT vaal_orbs FROM collector.players WHERE twitch_id=$1', [user.id])
  return {
    outcome,
    vaalOrbs: balance.rows[0]!.vaal_orbs,
    // The drop actually applied to the No Balls gauge, null when the gauge does not apply.
    noBalls: no_balls_before === null ? null : { before: Number(no_balls_before), after: Number(no_balls_after) },
    // The outcome turned into nothing, by an Explorer's ward (warded) or else a Karui shield.
    // Priest: the reprieve of a destroyed card.
    shielded: blocked_outcome,
    warded: ward_id !== null,
    reprieveId: reprieve_id,
    // The Vaal that ends a series of « rien » corrupts the card (db/neon/036): its outcome stays
    // 'nothing', and the card left the normal copies for good. Otherwise, how long the series of this
    // card now is (null when the Vaal did not count), for the Altar's hint: never shown as a number.
    corrupted,
    streak,
    newCard: replacement && {
      uid: replacement.uid, id: replacement.id, name: replacement.name, tier: replacement.tier, game_data: replacement.gameData,
    },
  }
})
