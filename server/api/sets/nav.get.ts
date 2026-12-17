import { REGISTRY_DEFAULT_SET } from '~/utils/registryEditions'
import type { AscendancyId } from '~/types/ascendancy'
import type { DailyHarvest, NavState } from '~/types/nav'

export default defineEventHandler(async (event): Promise<NavState> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets) throw createError({ statusCode: 404 })
  if (!process.env.DATABASE_URL) return { templeLive: false, player: null }
  const db = seasonDb()
  const playerId = setsTwitchLogin ? (await getUserSession(event)).user?.id : undefined

  const temple = setsLiveAltar
    ? db.query<{ live: boolean }>("SELECT EXISTS (SELECT 1 FROM collector.temples WHERE status IN ('open','closed')) AS live")
    : Promise.resolve({ rows: [{ live: false }] })
  // The cards counted as in the Coffre: the set of the Registre and the shared sets, every finish,
  // set-aside copies included (Temple, trade offers).
  const player = playerId
    ? db.query<{ orbs: number, owned: number, total: number, ascendancy: AscendancyId | null, no_balls: { enabled: boolean, level: number }, daily: DailyHarvest | null }>(`
      WITH pool AS (
        SELECT uid FROM collector.cards WHERE set_id=$2 OR set_id IN (SELECT id FROM collector.sets WHERE shared)
      ), owned AS (
        SELECT uid FROM collector.owned_cards WHERE player_id=$1 AND quantity>0
        UNION SELECT uid FROM collector.synthesised_inventory WHERE player_id=$1 AND quantity>0
        UNION SELECT uid FROM collector.corrupted_inventory WHERE player_id=$1 AND quantity>0
      )
      SELECT p.vaal_orbs AS orbs,
        (SELECT count(*) FROM owned JOIN pool USING (uid))::integer AS owned,
        (SELECT count(*) FROM pool)::integer AS total,
        collector.current_ascendancy($1) AS ascendancy,
        collector.no_balls_status($1) AS no_balls,
        collector.daily_harvest($1) AS daily
      FROM collector.players p WHERE p.twitch_id=$1`, [playerId, REGISTRY_DEFAULT_SET])
    : Promise.resolve({ rows: [] })
  const [{ rows: [templeRow] }, { rows: [row] }] = await Promise.all([temple, player])
  return {
    templeLive: Boolean(templeRow?.live),
    player: row
      ? { orbs: row.orbs, owned: row.owned, total: row.total, ascendancy: row.ascendancy, noBalls: { enabled: Boolean(row.no_balls?.enabled), level: row.no_balls?.level ?? 0 }, daily: row.daily }
      : null,
  }
})
