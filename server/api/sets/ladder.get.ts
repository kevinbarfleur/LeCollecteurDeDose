import type { LadderGlobalStats, LadderPlayer } from '~/composables/useLadder'

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar) throw createError({ statusCode: 404 })
  const { rows } = await seasonDb().query(`
    WITH cards AS (
      SELECT c.uid,c.tier FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
      JOIN collector.season a ON a.singleton AND (c.set_id=a.active_set OR s.shared)
      WHERE c.enabled
    ), quantities AS (
      SELECT player_id,uid,quantity,foil FROM collector.inventory WHERE quantity>0
      UNION ALL SELECT player_id,uid,quantity,false FROM collector.synthesised_inventory
    ), ladder AS (
      SELECT p.twitch_id,p.login,count(DISTINCT q.uid)::integer AS owned,
        sum(q.quantity)::integer AS copies,
        COALESCE(sum(q.quantity) FILTER (WHERE q.foil),0)::integer AS foils,
        count(DISTINCT q.uid) FILTER (WHERE cards.tier='T0')::integer AS t0,
        count(DISTINCT q.uid) FILTER (WHERE cards.tier='T1')::integer AS t1,
        count(DISTINCT q.uid) FILTER (WHERE cards.tier='T2')::integer AS t2,
        count(DISTINCT q.uid) FILTER (WHERE cards.tier='T3')::integer AS t3
      FROM quantities q JOIN cards USING (uid) JOIN collector.players p ON p.twitch_id=q.player_id
      GROUP BY p.twitch_id,p.login
    )
    SELECT (SELECT count(*)::integer FROM cards) AS catalogue,
      COALESCE((SELECT sum(copies)::integer FROM ladder),0) AS distributed,
      (SELECT count(*)::integer FROM ladder) AS participants,
      COALESCE((SELECT jsonb_agg(r ORDER BY owned DESC, copies DESC, twitch_id)
        FROM (SELECT * FROM ladder ORDER BY owned DESC, copies DESC, twitch_id LIMIT 200) r),'[]') AS players
  `)
  const { catalogue, distributed, participants, players } = rows[0]!
  const globalStats: LadderGlobalStats = { totalPlayers: participants, totalCardsDistributed: distributed, totalUniqueCards: catalogue }
  const results: LadderPlayer[] = players.map((row: { twitch_id: string; login: string; owned: number; copies: number; foils: number; t0: number; t1: number; t2: number; t3: number }, index: number) => ({
    userId: row.twitch_id, twitchUsername: row.login, displayName: row.login, avatarUrl: null,
    uniqueCards: row.owned, totalCards: row.copies, foilCount: row.foils,
    t0Count: row.t0, t1Count: row.t1, t2Count: row.t2, t3Count: row.t3,
    completionPercent: Math.round(row.owned * 1000 / Math.max(1, catalogue)) / 10,
    rank: index + 1,
  }))
  return { players: results, globalStats }
})
