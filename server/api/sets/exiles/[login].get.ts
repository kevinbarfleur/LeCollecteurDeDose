import type { CardTier } from '~/types/card'
import type { Stele, SteleCard, SteleSeason } from '~/types/ladder'
import { listSeasons, pickSeason, seasonLadder } from '~/server/utils/seasonLadder'

// The stele of an exile (pages/ladder/[login].vue), and the glance of the Panthéon: every season they
// played, with their rank, their Registre, their finest pieces and their feats. An exile of the current
// season is found by their account, and their closed seasons by that same account only (db/neon/037),
// never by a name; a season-1 name without an account today is found by that name.
const FINISH = (card: SteleCard) => (card.synthesised ? 0 : card.corrupted ? 1 : card.foil ? 2 : 3)
const TIER: Record<CardTier, number> = { T0: 0, T1: 1, T2: 2, T3: 3 }

/** The five finest pieces: synthesised, corrupted, foil, then standard; the highest tiers first. */
function vitrine(cards: Array<SteleCard & { tier: CardTier }>): SteleCard[] {
  const seen = new Set<number>()
  return cards.slice().sort((a, b) => FINISH(a) - FINISH(b) || TIER[a.tier] - TIER[b.tier] || a.uid - b.uid)
    .filter(card => !seen.has(card.uid) && seen.add(card.uid))
    .slice(0, 5)
    .map(({ uid, foil, synthesised, corrupted }) => ({ uid, foil, synthesised, corrupted }))
}

export default defineEventHandler(async (event): Promise<Stele> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsLiveAltar } = useRuntimeConfig(event).public
  if (!cardSets || !setsLiveAltar) throw createError({ statusCode: 404 })
  const login = String(getRouterParam(event, 'login') ?? '').trim().toLowerCase().slice(0, 64)
  if (!login) throw createError({ statusCode: 404 })
  const db = seasonDb()
  const seasons = await listSeasons(db)

  type Archived = { season: number, login: string, twitch_id: string | null, vaals: number, boosters: number }
  const columns = 'season,login,twitch_id,vaals,boosters'
  let { rows: [player] } = await db.query<{ twitch_id: string, login: string }>(
    'SELECT twitch_id,login FROM collector.players WHERE lower(login)=$1 ORDER BY login_observed_at DESC NULLS LAST LIMIT 1', [login])
  // Not a name of the current season: a name of a closed one, which leads to its account if it has one
  const { rows: [byName] } = player ? { rows: [] } : await db.query<Archived>(
    `SELECT ${columns} FROM collector.archive_players WHERE lower(login)=$1 ORDER BY season DESC LIMIT 1`, [login])
  const account = player?.twitch_id ?? byName?.twitch_id ?? null
  if (!player && account) ({ rows: [player] } = await db.query<{ twitch_id: string, login: string }>('SELECT twitch_id,login FROM collector.players WHERE twitch_id=$1', [account]))
  const archived = account
    ? (await db.query<Archived>(`SELECT ${columns} FROM collector.archive_players WHERE twitch_id=$1`, [account])).rows
    : byName ? [byName] : []
  if (!player && !archived.length) throw createError({ statusCode: 404, statusMessage: wording('ladder.stele.unknown') })

  const steles: SteleSeason[] = []
  for (const season of seasons) {
    const archive = archived.find(row => row.season === season.number)
    if (season.archived ? !archive : !player) continue
    const { players, tierTotals } = await seasonLadder(db, season)
    const id = season.archived ? archive!.twitch_id ?? `s${season.number}:${archive!.login}` : player!.twitch_id
    const entry = players.find(exile => exile.userId === id)
    const tiers = Object.fromEntries((['T0', 'T1', 'T2', 'T3'] as const).map(tier =>
      [tier, { owned: entry ? entry[`${tier.toLowerCase() as 't0'}Count`] : 0, total: tierTotals[tier] }])) as SteleSeason['tiers']
    let cards: Array<SteleCard & { tier: CardTier }>
    let feats: SteleSeason['feats']
    if (season.archived) {
      const { rows } = await db.query<{ uid: number, tier: CardTier, foil: number, synthesised: number }>(
        `SELECT a.uid,c.tier,a.foil,a.synthesised FROM collector.archive_cards a JOIN collector.cards c USING (uid)
         WHERE a.season=$1 AND a.login=$2`, [season.number, archive!.login])
      cards = rows.map(row => ({ uid: row.uid, tier: row.tier, foil: row.foil > 0 || row.synthesised > 0, synthesised: row.synthesised > 0, corrupted: false }))
      const synthesised = rows.reduce((sum, row) => sum + row.synthesised, 0)
      feats = { vaals: archive!.vaals, synthesised, corrupted: 0, trades: null, temples: null, boosters: archive!.boosters, copies: entry?.totalCards ?? 0 }
    } else {
      const { rows } = await db.query<{ uid: number, tier: CardTier, finish: 'standard' | 'foil' | 'synthesised' | 'corrupted' }>(`
        WITH cards AS (SELECT c.uid,c.tier FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id WHERE c.set_id=$2 OR s.shared)
        SELECT q.uid,cards.tier,q.finish FROM (
          SELECT uid,CASE WHEN foil THEN 'foil' ELSE 'standard' END AS finish FROM collector.owned_cards WHERE player_id=$1 AND quantity>0
          UNION ALL SELECT uid,'synthesised' FROM collector.synthesised_inventory WHERE player_id=$1 AND quantity>0
          UNION ALL SELECT uid,'corrupted' FROM collector.corrupted_inventory WHERE player_id=$1 AND quantity>0
        ) q JOIN cards USING (uid)`, [player!.twitch_id, season.setId])
      cards = rows.map(row => ({ uid: row.uid, tier: row.tier, foil: row.finish === 'foil' || row.finish === 'synthesised', synthesised: row.finish === 'synthesised', corrupted: row.finish === 'corrupted' }))
      const { rows: [{ feats: current }] } = await db.query<{ feats: Record<string, number | string> }>('SELECT collector.exile_feats($1) AS feats', [player!.twitch_id])
      feats = {
        vaals: Number(current.vaals), synthesised: Number(current.synthesised), corrupted: Number(current.corrupted),
        trades: Number(current.trades), temples: Number(current.temples), boosters: Number(current.boosters), copies: entry?.totalCards ?? 0,
      }
    }
    steles.push({
      number: season.number, name: season.name, archived: season.archived,
      login: season.archived ? archive!.login : player!.login,
      rank: entry?.rank ?? players.length + 1, players: players.length,
      completion: entry?.completionPercent ?? 0, owned: entry?.uniqueCards ?? 0, total: Object.values(tierTotals).reduce((a, b) => a + b, 0),
      tiers, foils: entry?.foilCount ?? 0, synthesised: feats.synthesised, corrupted: feats.corrupted, copies: entry?.totalCards ?? 0,
      ascendancy: entry?.ascendancy ?? null, noBalls: entry?.noBalls ?? 0,
      vitrine: vitrine(cards), feats,
    })
  }
  if (!steles.length) throw createError({ statusCode: 404, statusMessage: wording('ladder.stele.unknown') })
  const asked = pickSeason(seasons, getQuery(event).season).number
  const shown = steles.some(stele => stele.number === asked) ? asked : steles.at(-1)!.number
  return { login: player?.login ?? archived.at(-1)!.login, linked: Boolean(account), seasons: steles, shown }
})
