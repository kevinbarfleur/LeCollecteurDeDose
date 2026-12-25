import { scenarios } from '~/twitch-bot/season-scenarios.mjs'
import { scenarioDetails } from '~/twitch-bot/season-event-messages.mjs'
import { templeLineSlots } from '~/twitch-bot/season-temple.mjs'
import { openingLineSlots } from '~/twitch-bot/opening-reactions.mjs'
import { botLineKinds } from '~/twitch-bot/bot-lines.mjs'
import { cardByUid } from '~/utils/staticCardCatalog'
import type { Card, CardTier } from '~/types/card'
import type { SeasonAdminGiftClaim, SeasonAdminGifts, SeasonAdminSummary } from '~/types/seasonAdmin'

const definitions = scenarioDetails(scenarios)
const scenarioTitles = Object.fromEntries(definitions.map(({ id, title }) => [id, title]))

export default defineEventHandler(async event => {
  await requireSeasonAdmin(event)
  const db = seasonDb()
  const query = getQuery(event)
  if (typeof query.player === 'string') {
    const login = query.player.trim().replace(/^@/, '').toLowerCase()
    if (!/^[a-z0-9_]{1,25}$/.test(login)) throw createError({ statusCode: 400, statusMessage: wording('seasonAdmin.errors.invalidPlayerQuery') })
    const { rows } = await db.query('SELECT collector.admin_player($1) AS players', [login])
    const players: { twitch_id: string }[] = rows[0]?.players ?? []
    // The ascendancy worn this season, so the admin can switch it while testing.
    const worn = await Promise.all(players.map(player => db.query(
      "SELECT collector.ascendancy_state($1)->>'current' AS ascendancy", [player.twitch_id]).then(result => result.rows[0]?.ascendancy ?? null, () => null)))
    return { players: players.map((player, index) => ({ ...player, ascendancy: worn[index] })) }
  }
  // The full sheet of one player: ascendancy, powers, Marché, last Vaals (db/neon/023).
  if (typeof query.sheet === 'string') {
    if (!/^\d{1,25}$/.test(query.sheet)) throw createError({ statusCode: 400 })
    const [{ rows }, { rows: levels }] = await Promise.all([
      db.query('SELECT collector.admin_player_sheet($1) AS sheet', [query.sheet]),
      // The thresholds of No Balls, to draw the player's gauge as the game counts it.
      db.query<{ value: number }>("SELECT value::float8 AS value FROM collector.game_settings WHERE key IN ('no_balls.level1','no_balls.level2','no_balls.level3') ORDER BY key"),
    ])
    if (!rows[0]?.sheet) throw createError({ statusCode: 404 })
    return { sheet: { ...rows[0].sheet, noBalls: { ...rows[0].sheet.noBalls, thresholds: levels.map(level => level.value) } } }
  }
  if (typeof query.backup === 'string') {
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(query.backup)) throw createError({ statusCode: 400 })
    const { rows } = await db.query('SELECT collector.admin_backup($1) AS backup', [query.backup])
    if (!rows[0]?.backup) throw createError({ statusCode: 404 })
    return { backup: rows[0].backup }
  }
  // The bot tab: its journal, and the timeline of one operation (server/utils/botJournal.ts)
  if (query.view === 'botJournal') {
    const text = (value: unknown) => typeof value === 'string' ? value : undefined
    return readBotJournal(db, { period: text(query.period), level: text(query.level), source: text(query.source), search: text(query.search), before: text(query.before) })
  }
  if (query.view === 'botRequest') return { entries: await readBotRequest(db, typeof query.id === 'string' ? query.id : '') }
  if (query.view === 'overview') {
    const { rows: [overview] } = await db.query<{ state: SeasonAdminSummary; cardCount: number }>(`
      SELECT collector.admin_summary() AS state,
        (SELECT count(*)::integer FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
         WHERE c.enabled AND (s.shared OR c.set_id=(SELECT active_set FROM collector.season WHERE singleton))) AS "cardCount"
    `)
    return { ...overview, scenarioTitles }
  }

  async function readScenarios() {
    const { rows } = await db.query<{ scenario: string, slot: string, variants: string[] }>(
      'SELECT scenario,slot,variants FROM collector.admin_event_messages',
    )
    const messages = new Map<string, Record<string, string[]>>()
    for (const row of rows) {
      const slots = messages.get(row.scenario) ?? {}
      slots[row.slot] = row.variants
      messages.set(row.scenario, slots)
    }
    return definitions.map(scenario => ({ ...scenario, messages: messages.get(scenario.id) ?? {} }))
  }

  async function readCards(setId: string | null = null) {
    const { rows } = await db.query<{ uid: number, setId: string, tier: CardTier, weight: string, enabled: boolean, descriptor: Card | null }>(`
      SELECT c.uid,c.set_id AS "setId",c.tier,c.weight,c.enabled,d.data AS descriptor
      FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
      LEFT JOIN collector.card_descriptors d USING(uid)
      WHERE s.shared OR c.set_id=COALESCE($1,(SELECT active_set FROM collector.season WHERE singleton))
      ORDER BY c.uid
    `, [setId])
    return rows.flatMap(row => {
      const card = row.descriptor ?? cardByUid.get(row.uid)
      return card ? [{ ...row, descriptor: undefined, ...card, tier: row.tier, enabled: row.enabled, weight: Number(row.weight) }] : []
    })
  }

  // The Temple's last sessions and the Marché's open offers and trades (db/neon/024).
  if (query.view === 'temples') {
    const { rows: [{ sessions }] } = await db.query('SELECT collector.admin_temples() AS sessions')
    return { sessions }
  }
  // The admin log with its logins, its targets and what changed (db/neon/025).
  if (query.view === 'journal') {
    const { rows: [{ entries }] } = await db.query('SELECT collector.admin_journal(160) AS entries')
    return { entries }
  }
  if (query.view === 'market') {
    const { rows: [{ market }] } = await db.query('SELECT collector.admin_market() AS market')
    return market
  }
  // The gifts of the events, with who chose what and their Twitch pictures (db/neon/042).
  if (query.view === 'gifts') {
    const { rows: [{ view }] } = await db.query<{ view: SeasonAdminGifts }>('SELECT collector.admin_event_gifts() AS view')
    const account = (claim: SeasonAdminGiftClaim) => ({ id: claim.playerId, login: claim.login ?? '' })
    const pictures = await twitchAvatars(db, view.gifts.flatMap(gift => gift.claims.map(account)))
    return { ...view, gifts: view.gifts.map(gift => ({
      ...gift, claims: gift.claims.map(claim => ({ ...claim, avatarUrl: pictures.get(avatarKey(account(claim))) ?? null })),
    })) }
  }
  if (query.view === 'registry') return { cards: await readCards() }
  if (query.view === 'balance') return { settings: await readGameSettings(db), content: await readAscendancyContent(db) }
  if (query.view === 'events') return { scenarios: await readScenarios() }
  if (query.view === 'lines') {
    // What the bot says: the Temple and its reactions to the openings (custom variants or the
    // defaults), and the ascendancies.
    const [{ rows: custom }, { rows: ascendancy }] = await Promise.all([
      db.query<{ scenario: string, slot: string, variants: string[] }>("SELECT scenario,slot,variants FROM collector.admin_event_messages WHERE scenario IN ('temple','openings')"),
      db.query<{ kind: string, line: string }>('SELECT kind,line FROM collector.ascendancy_lines WHERE kind = ANY($1) ORDER BY kind,line', [Object.keys(botLineKinds)]),
    ])
    const saved = new Map(custom.map(row => [`${row.scenario}:${row.slot}`, row.variants]))
    const slots = (scenario: string, definitions: Record<string, { label: string, tokens: string[], defaults: string[] }>) =>
      Object.entries(definitions).map(([slot, definition]) => ({
        slot, label: definition.label, tokens: definition.tokens, defaults: definition.defaults, variants: saved.get(`${scenario}:${slot}`) ?? [],
      }))
    return {
      temple: slots('temple', templeLineSlots),
      openings: slots('openings', openingLineSlots),
      ascendancy: Object.entries(botLineKinds).map(([kind, tokens]) => ({
        kind, tokens, lines: ascendancy.filter(row => row.kind === kind).map(row => row.line),
      })),
    }
  }
  const { rows: [{ state }] } = await db.query<{ state: SeasonAdminSummary }>('SELECT collector.admin_summary() AS state')
  const [cards, eventScenarios] = await Promise.all([readCards(state.setId), readScenarios()])
  return { state, cards, scenarios: eventScenarios }
})
