// The ascendancies of the signed-in player: registry gate, feats, unlocks, current choice,
// Karui shield and Priest reprieve. Reading it records the unlocks reached.
export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cardSets, setsTwitchLogin } = useRuntimeConfig(event).public
  if (!cardSets || !setsTwitchLogin) throw createError({ statusCode: 404 })
  const { user } = await requireUserSession(event)
  if (!user?.id) throw createError({ statusCode: 401 })
  const db = seasonDb()
  // In development only: opening the page tops the player's orbs up to 500, to try every
  // ascendancy and every power without running dry.
  if (import.meta.dev && getQuery(event).refill !== undefined) {
    await db.query('UPDATE collector.players SET vaal_orbs = GREATEST(vaal_orbs, 500) WHERE twitch_id = $1', [user.id])
  }
  const [{ rows: [{ state }] }, { rows: settings }, { rows: [{ held }] }, { rows: [{ shieldBroken }] }] = await Promise.all([
    db.query('SELECT collector.ascendancy_state($1) AS state', [user.id]),
    // The Priest's numbers, for the page to say them (game settings, editable in the admin).
    db.query<{ key: string, value: number }>(
      "SELECT key, value::float8 AS value FROM collector.game_settings WHERE key IN ('priest.daily_bonus','priest.reprieve_minutes','priest.redeem_cost')"),
    // Vaal Priest: the saved card that must go under the Vaal before any other.
    db.query('SELECT collector.priest_hold($1) AS held', [user.id]),
    // Karui Guardian: the last shield that broke, for the page to play its shattering once.
    db.query('SELECT collector.karui_last_break($1) AS "shieldBroken"', [user.id]),
  ])
  const setting = (key: string) => settings.find(row => row.key === key)?.value
  return { ...state, held, shieldBroken, priestBonus: setting('priest.daily_bonus') ?? 5, reprieveMinutes: setting('priest.reprieve_minutes') ?? 10, saveCost: setting('priest.redeem_cost') ?? 5 }
})
