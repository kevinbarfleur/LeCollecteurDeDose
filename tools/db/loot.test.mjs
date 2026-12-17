import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, test } from 'node:test'
import { createDatabase, seedSeason, addPlayer } from './harness.mjs'
import { claimChatLoot } from '../../twitch-bot/chat-loot.mjs'
import { claimChatVaals } from '../../twitch-bot/chat-vaals.mjs'
import { claimDailyChatBoosters } from '../../twitch-bot/chat-boosters.mjs'
import { parseSeasonCommand, runSeasonChatCommand } from '../../twitch-bot/season-chat-commands.mjs'
import { wording } from '../../twitch-bot/wording.mjs'

// !loot (twitch-bot/chat-loot.mjs): the day's orbs and boosters in one command, said with the
// sentences of !vaals and !boosters, and every case of a day half taken. Also the day's harvest the
// top bar shows (collector.daily_harvest, db/neon/040), which must agree with the claims.

let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
// The bot's pool over the database in memory: node-postgres says rowCount where PGlite says affectedRows
const pool = { connect: async () => ({ query: async (sql, params) => { const result = await db.query(sql, params); return { ...result, rowCount: result.affectedRows ?? result.rows.length } }, release() {} }) }
const open = { boosters: true, vaals: true }
const tagsOf = (user, id = randomUUID()) => ({ id, 'user-id': user, username: user })
const loot = (user, settings = open, id) => claimChatLoot(db, tagsOf(user, id), settings)
const orbs = player => db.query('SELECT vaal_orbs FROM collector.players WHERE twitch_id=$1', [player]).then(r => r.rows[0]?.vaal_orbs)
const packs = player => db.query('SELECT COALESCE(sum(packs),0)::int AS n FROM collector.openings WHERE player_id=$1', [player]).then(r => r.rows[0].n)
const harvest = player => db.query('SELECT collector.daily_harvest($1) AS h', [player]).then(r => r.rows[0].h)
const orbsLine = wording('bot.vaals.claimed', { count: 25 })
const boostersLine = /📦 Tes 10 boosters t’attendent, ouvre-les ici : \S+\/o\/c[\w-]{22}$/

test('!loot is a command of its own, and its typos are nothing', () => {
  assert.deepEqual(parseSeasonCommand('!loot'), { name: 'loot', args: '' })
  assert.deepEqual(parseSeasonCommand('!LOOT'), { name: 'loot', args: '' })
  assert.deepEqual(parseSeasonCommand('!loot moi'), { name: 'loot', args: 'moi' })
  assert.equal(parseSeasonCommand('!loots'), undefined)
})

test('a first !loot of the day gives the orbs, then the boosters with their link, in the words of !vaals and !boosters', async () => {
  await addPlayer(db, 'l1', { orbs: 0 })
  const reply = await loot('l1')
  assert.ok(reply.startsWith(`@l1 ${orbsLine} 📦 `), reply)
  assert.match(reply, boostersLine)
  assert.equal(await orbs('l1'), 25)
  assert.equal(await packs('l1'), 10)
  // Then nothing is left: one sentence, the next day
  assert.equal(await loot('l1'), '@l1 ' + wording('bot.loot.allTaken'))
  assert.equal(await orbs('l1'), 25)
})

test('after !vaals, !loot opens the boosters and says the orbs are taken; after !boosters, the reverse', async () => {
  await addPlayer(db, 'l2', { orbs: 0 })
  await claimChatVaals(db, tagsOf('l2'), '!vaals')
  const boostersOnly = await loot('l2')
  assert.ok(boostersOnly.startsWith(`@l2 ${wording('bot.loot.orbsTaken')} 📦 `), boostersOnly)
  assert.match(boostersOnly, boostersLine)

  await addPlayer(db, 'l3', { orbs: 0 })
  await claimDailyChatBoosters(db, tagsOf('l3'), '!boosters')
  assert.equal(await loot('l3'), `@l3 ${orbsLine} ${wording('bot.loot.boostersTaken')}`)
  assert.equal(await orbs('l3'), 25)
})

test('the boosters left are counted, a channel-points purchase included', async () => {
  await addPlayer(db, 'l4', { orbs: 0 })
  await db.query("SELECT * FROM collector.open_packs_at('reward:' || gen_random_uuid(),'l4','l4',3,now())")
  assert.match(await loot('l4'), /📦 Tes 7 boosters t’attendent/)
  assert.equal(await packs('l4'), 10)
})

test('a Vaal Priest hears the line of the admin for their bonus, then the boosters', async () => {
  await addPlayer(db, 'l5', { orbs: 0 })
  await db.query("SELECT collector.admin_set_ascendancy('1',gen_random_uuid(),'l5','vaal_priest')")
  const reply = await loot('l5')
  assert.ok(reply.startsWith('@l5 ' + wording('bot.vaals.claimedPriest', { count: 25, bonus: 5 }) + ' 📦 '), reply)
  assert.equal(await orbs('l5'), 30)
})

test('a claim closed in the admin is left out; both closed, !loot says it is', async () => {
  await addPlayer(db, 'l6', { orbs: 0 })
  assert.equal(await loot('l6', { boosters: false, vaals: true }), `@l6 ${orbsLine}`)
  assert.equal(await packs('l6'), 0, 'no booster opened')
  assert.equal(await loot('l6', { boosters: false, vaals: true }), '@l6 ' + wording('bot.vaals.quotaUsed'))

  await addPlayer(db, 'l7', { orbs: 0 })
  assert.match(await loot('l7', { boosters: true, vaals: false }), /^@l7 📦 Tes 10 boosters/)
  assert.equal(await orbs('l7'), 0, 'no orb claimed')
  assert.equal(await loot('l7', { boosters: true, vaals: false }), '@l7 ' + wording('bot.boosters.quotaUsed'))

  assert.equal(await loot('l7', { boosters: false, vaals: false }), '@l7 ' + wording('bot.commands.lootOff'))
})

test('a message delivered twice is answered and paid once', async () => {
  // The bot answers real Twitch accounts only: a numeric id, a login
  await addPlayer(db, '8008', { orbs: 0 })
  const tags = { ...tagsOf('8008'), username: 'u8008' }
  const settings = { ...open, maintenance: false }
  const first = await runSeasonChatCommand(pool, new Map(), tags, { name: 'loot', args: '' }, settings)
  assert.ok(first.startsWith(`@u8008 ${orbsLine}`), first)
  assert.equal(await runSeasonChatCommand(pool, new Map(), tags, { name: 'loot', args: '' }, settings), undefined)
  assert.equal(await orbs('8008'), 25)
  assert.equal(await packs('8008'), 10)
  // With an argument: how to use it, nothing given
  await addPlayer(db, '8009', { orbs: 0 })
  assert.equal(await runSeasonChatCommand(pool, new Map(), { ...tagsOf('8009'), username: 'u8009' }, { name: 'loot', args: 'tout' }, settings), '@u8009 ' + wording('bot.commands.lootUsage'))
  assert.equal(await orbs('8009'), 0)
})

test('the day’s harvest of the top bar follows the claims, the Priest’s bonus and the admin', async () => {
  await addPlayer(db, 'h1', { orbs: 0 })
  let day = await harvest('h1')
  assert.deepEqual([day.boosters, day.orbs, day.boostersOpen, day.vaalsOpen], [10, 25, true, true])
  assert.ok(Date.parse(day.resetAt) > Date.now())
  await claimChatVaals(db, tagsOf('h1'), '!vaals')
  day = await harvest('h1')
  assert.deepEqual([day.boosters, day.orbs], [10, 0])
  await loot('h1')
  day = await harvest('h1')
  assert.deepEqual([day.boosters, day.orbs], [0, 0])

  await addPlayer(db, 'h2', { orbs: 0 })
  await db.query("SELECT collector.admin_set_ascendancy('1',gen_random_uuid(),'h2','vaal_priest')")
  assert.equal((await harvest('h2')).orbs, 30, 'the Priest’s bonus of the first claim')

  await db.query('UPDATE collector.admin_settings SET chat_boosters=false WHERE singleton')
  assert.equal((await harvest('h2')).boostersOpen, false)
  await db.query('UPDATE collector.admin_settings SET chat_boosters=NULL, maintenance=true WHERE singleton')
  day = await harvest('h2')
  assert.deepEqual([day.boostersOpen, day.vaalsOpen], [false, false], 'maintenance closes both')
  await db.query('UPDATE collector.admin_settings SET maintenance=false WHERE singleton')
})
