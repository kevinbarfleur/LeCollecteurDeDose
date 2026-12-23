// Imports the collections of season 1 from the old site (Supabase) into the archive of Neon
// (db/neon/037_season_archives.sql). Read only on Supabase; on Neon, season 1 is replaced as a whole in
// one transaction, so running it again gives the same archive.
//
// Every season-1 name is resolved to the Twitch account that holds it today (Twitch API, by login), or
// to the account written by hand in tools/archive/season1-identities.json for a name that no longer
// exists; never to a Neon player found by name. A name without an account stays in the archive without
// one.
//
//   node --env-file=.env --env-file=.env.neon.local tools/archive/import-season1.mjs [--dry-run]
//
// Needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, NUXT_OAUTH_TWITCH_CLIENT_ID,
// NUXT_OAUTH_TWITCH_CLIENT_SECRET and DATABASE_URL_UNPOOLED (the Neon branch to write).
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { databaseConnection } from '../../twitch-bot/database-address.mjs'

const SEASON = 1
const dryRun = process.argv.includes('--dry-run')
const need = name => process.env[name] || (() => { throw Error(`${name} is missing`) })()

// --- Season 1, from Supabase -------------------------------------------------------------------
const supabase = need('SUPABASE_URL'), serviceKey = need('SUPABASE_SERVICE_ROLE_KEY')
async function all(path) {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const response = await fetch(`${supabase}/rest/v1/${path}`, { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Range: `${from}-${from + 999}` } })
    if (!response.ok) throw Error(`Supabase ${path}: ${response.status} ${await response.text()}`)
    const page = await response.json()
    rows.push(...page)
    if (page.length < 1000) return rows
  }
}
const [users, collections, logs, boosters] = await Promise.all([
  all('users?select=id,twitch_username,twitch_user_id&order=created_at'),
  all('user_collections?select=user_id,card_uid,quantity,normal_count,foil_count,synthesised_count&order=id'),
  all('activity_logs?select=username&order=id'),
  all('user_boosters?select=user_id&order=id'),
])

// --- Their Twitch accounts today -----------------------------------------------------------------
const clientId = need('NUXT_OAUTH_TWITCH_CLIENT_ID')
const token = (await (await fetch('https://id.twitch.tv/oauth2/token', {
  method: 'POST', body: new URLSearchParams({ client_id: clientId, client_secret: need('NUXT_OAUTH_TWITCH_CLIENT_SECRET'), grant_type: 'client_credentials' }),
})).json()).access_token
if (!token) throw Error('No Twitch token')
const accounts = new Map()
const logins = [...new Set(users.map(user => user.twitch_username.toLowerCase()))]
for (let i = 0; i < logins.length; i += 100) {
  const query = logins.slice(i, i + 100).map(login => 'login=' + encodeURIComponent(login)).join('&')
  const response = await fetch('https://api.twitch.tv/helix/users?' + query, { headers: { 'Client-Id': clientId, Authorization: 'Bearer ' + token } })
  if (!response.ok) throw Error(`Twitch: ${response.status} ${await response.text()}`)
  for (const account of (await response.json()).data ?? []) accounts.set(account.login, account.id)
}
const byHand = JSON.parse(readFileSync(new URL('./season1-identities.json', import.meta.url), 'utf8')).accounts

// --- The archive ---------------------------------------------------------------------------------
const vaals = new Map(), opened = new Map(), cards = new Map()
for (const log of logs) vaals.set(log.username.toLowerCase(), (vaals.get(log.username.toLowerCase()) ?? 0) + 1)
for (const booster of boosters) opened.set(booster.user_id, (opened.get(booster.user_id) ?? 0) + 1)
for (const row of collections) {
  const normal = row.normal_count ?? 0, foil = row.foil_count ?? 0, synthesised = row.synthesised_count ?? 0
  if (normal + foil + synthesised !== row.quantity) throw Error(`Card ${row.card_uid} of ${row.user_id}: ${row.quantity} copies, ${normal}+${foil}+${synthesised} by finish`)
  if (row.quantity > 0) cards.set(row.user_id, [...(cards.get(row.user_id) ?? []), { uid: row.card_uid, normal, foil, synthesised }])
}
const players = users.filter(user => cards.has(user.id)).map(user => {
  const name = user.twitch_username.toLowerCase()
  // The id the old site stored, the account holding the name today, or the one written by hand
  const twitchId = byHand[name] ?? user.twitch_user_id ?? accounts.get(name) ?? null
  if (user.twitch_user_id && accounts.has(name) && accounts.get(name) !== user.twitch_user_id) {
    throw Error(`${user.twitch_username}: stored id ${user.twitch_user_id}, the name is held today by ${accounts.get(name)}`)
  }
  return { login: user.twitch_username, twitchId, vaals: vaals.get(name) ?? 0, boosters: opened.get(user.id) ?? 0, cards: cards.get(user.id) }
})
const taken = new Map()
for (const player of players.filter(player => player.twitchId)) {
  if (taken.has(player.twitchId)) throw Error(`${player.login} and ${taken.get(player.twitchId)} lead to the same account ${player.twitchId}`)
  taken.set(player.twitchId, player.login)
}

const db = new pg.Client(databaseConnection(need('DATABASE_URL_UNPOOLED')))
await db.connect()
try {
  const known = new Set((await db.query('SELECT uid FROM collector.cards')).rows.map(row => row.uid))
  const unknown = [...new Set(players.flatMap(player => player.cards.map(card => card.uid)))].filter(uid => !known.has(uid))
  if (unknown.length) throw Error(`Cards missing from Neon: ${unknown.join(', ')}`)
  const summary = {
    players: players.length,
    withAccount: players.filter(player => player.twitchId).length,
    withoutAccount: players.filter(player => !player.twitchId).map(player => player.login),
    byHand: players.filter(player => byHand[player.login.toLowerCase()]).map(player => player.login),
    rows: players.reduce((sum, player) => sum + player.cards.length, 0),
    copies: players.reduce((sum, player) => sum + player.cards.reduce((n, card) => n + card.normal + card.foil + card.synthesised, 0), 0),
  }
  console.log(JSON.stringify(summary, null, 2))
  if (dryRun) { console.log('Dry run: nothing written.'); process.exit(0) }

  await db.query('BEGIN')
  await db.query('DELETE FROM collector.archive_players WHERE season=$1', [SEASON])
  for (const player of players) {
    await db.query('INSERT INTO collector.archive_players(season,login,twitch_id,vaals,boosters) VALUES ($1,$2,$3,$4,$5)',
      [SEASON, player.login, player.twitchId, player.vaals, player.boosters])
    await db.query(`INSERT INTO collector.archive_cards(season,login,uid,normal,foil,synthesised)
      SELECT $1,$2,* FROM unnest($3::int[],$4::int[],$5::int[],$6::int[])`,
    [SEASON, player.login, player.cards.map(card => card.uid), player.cards.map(card => card.normal), player.cards.map(card => card.foil), player.cards.map(card => card.synthesised)])
  }
  const { rows: [check] } = await db.query(`SELECT count(DISTINCT login)::int AS players, COALESCE(sum(normal+foil+synthesised),0)::int AS copies
    FROM collector.archive_cards WHERE season=$1`, [SEASON])
  if (check.players !== summary.players || check.copies !== summary.copies) throw Error(`Written ${JSON.stringify(check)}, expected ${summary.players} players and ${summary.copies} copies`)
  await db.query('COMMIT')
  console.log(`Season ${SEASON} archived: ${check.players} players, ${check.copies} copies.`)
} catch (error) {
  await db.query('ROLLBACK').catch(() => {})
  throw error
} finally {
  await db.end()
}
