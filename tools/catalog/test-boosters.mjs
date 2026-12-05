import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { processDailyPurchases } from '../../twitch-bot/daily-reward.mjs'
import { claimDailyChatBoosters } from '../../twitch-bot/chat-boosters.mjs'
import { parseSeasonCommand } from '../../twitch-bot/season-chat-commands.mjs'

if (!process.env.DATABASE_URL_UNPOOLED) throw Error('Set the development database URL')
const connection = { connectionString: process.env.DATABASE_URL_UNPOOLED }
const db = new pg.Client(connection)
const rival = new pg.Client(connection)
const probe = 'check-' + randomUUID()
const open = (event, count) => db.query('SELECT * FROM collector.open_packs($1,$2,$3,$4)', [probe + event, probe, 'test', count])
await Promise.all([db.connect(), rival.connect()])
try {
  await db.query('BEGIN')
  await rival.query('BEGIN')
  await db.query("UPDATE collector.season SET active_set='poe2'")
  // Both purchases and chat can observe the same account under different logins.
  const original = probe + '-original'
  const newcomer = probe + '-newcomer'
  const formerLogin = 'former_name'
  const newLogin = 'current_name'
  const purchase = (event, login, time, packs) => db.query(
    'SELECT * FROM collector.open_packs_at($1,$2,$3,$4,$5)',
    [probe + event, original, login, packs, time])
  const older = '2026-11-29T09:00:00Z'
  const newer = '2026-11-29T11:00:00Z'
  const oldDraws = await purchase('-before-rename', formerLogin, older, 2)
  assert.equal(oldDraws.rowCount, 10)
  const balance = async id => (await db.query(
    `SELECT collector.remaining_packs($1,$2) AS remaining, COALESCE(sum(quantity),0)::int AS copies
     FROM collector.inventory WHERE player_id=$1`,
    [id, newer])).rows[0]
  assert.deepEqual(await balance(newcomer), { remaining: 10, copies: 0 })
  // The new holder of a name can appear before the former holder comes back to chat.
  await db.query('SELECT * FROM collector.open_packs_at($1,$2,$3,10,$4)',
    [probe + '-reuse', newcomer, formerLogin, newer])
  assert.deepEqual(await balance(newcomer), { remaining: 0, copies: 50 })
  assert.deepEqual(await balance(original), { remaining: 8, copies: 10 })
  assert.equal((await purchase('-after-rename', newLogin, newer, 1)).rowCount, 5)
  assert.deepEqual(await balance(original), { remaining: 7, copies: 15 })
  // An old purchase arriving late and a replay received now must preserve the latest login.
  assert.equal((await purchase('-late-identity', formerLogin, '2026-11-29T10:00:00Z', 1)).rowCount, 5)
  const replay = await db.query('SELECT * FROM collector.open_packs($1,$2,$3,2)',
    [probe + '-before-rename', original, formerLogin])
  assert.deepEqual(replay.rows, oldDraws.rows)
  const identity = await db.query('SELECT login FROM collector.players WHERE twitch_id=$1', [original])
  assert.equal(identity.rows[0].login, newLogin)
  assert.deepEqual(await balance(original), { remaining: 6, copies: 20 })
  assert.deepEqual(parseSeasonCommand(' !BOOSTERS '), { name: 'boosters', args: '' })
  assert.deepEqual(parseSeasonCommand('!booster'), parseSeasonCommand('!boosters'))
  assert.equal(await claimDailyChatBoosters(db, new Map(), { id: probe, username: formerLogin }, '!boosters'), undefined)
  for (const used of [0,1,9]) {
    const player = probe + '-chat-' + used
    const tags = { id: player + '-claim', 'user-id': player, username: 'test' }
    if (used) await db.query('SELECT * FROM collector.open_packs($1,$2,$3,$4)', [player+'-prior',player,'test',used])
    const names = new Map()
    for (const ignored of ['!boosters 1','!boosters all','!booster','bonjour']) {
      assert.equal(await claimDailyChatBoosters(db,names,tags,ignored),undefined)
    }
    const first = await claimDailyChatBoosters(db,names,tags,'!boosters')
    assert.ok(first.includes((10-used) + (used === 9 ? ' booster ouvert' : ' boosters ouverts')))
    assert.equal(await claimDailyChatBoosters(db,names,tags,'!boosters'),first)
    assert.match(await claimDailyChatBoosters(db,names,{...tags,id:player+'-again'},'!boosters'),/minuit/)
    const stored = await db.query('SELECT sum(quantity)::int AS n FROM collector.inventory WHERE player_id=$1',[player])
    assert.equal(stored.rows[0].n,50)
  }
  const initial = await open('-first', 2)
  assert.equal(initial.rowCount, 10)
  assert.deepEqual((await open('-first', 2)).rows, initial.rows)
  const inventory = await db.query('SELECT sum(quantity)::int AS n FROM collector.inventory WHERE player_id=$1', [probe])
  assert.equal(inventory.rows[0].n, 10)
  const invalid = await db.query(`SELECT 1 FROM collector.draws d JOIN collector.cards c USING (uid)
    WHERE event_id=$1 AND (c.set_id NOT IN ('poe2','community') OR (slot=1 AND tier='T3'))`, [probe + '-first'])
  assert.equal(invalid.rowCount, 0)
  // A second session cannot spend the same player's allowance while a grant is in flight.
  await rival.query("SET LOCAL lock_timeout = '600ms'")
  await assert.rejects(rival.query('SELECT * FROM collector.open_packs($1,$2,$3,1)', [probe + '-rival',probe,'test']),
    error => error.code === '55P03')
  assert.equal((await open('-remaining', 10)).rowCount, 40)
  assert.equal((await open('-limit', 1)).rowCount, 0)
  const buyer = probe + '-buyer'
  const purchases = ['one','two'].map(id => ({ id: probe + id, user_login: 'test' }))
  const states = []
  const notices = []
  let offline = true
  const queue = {
    listPending: async () => purchases.filter(p => !states.some(([id]) => id === p.id)),
    async draw(p) {
      const rows = await db.query('SELECT * FROM collector.open_packs_at($1,$2,$3,10,$4)',
        ['reward:'+p.id, buyer, p.user_login, '2026-11-29T20:00:00Z'])
      return rows.rowCount / 5
    },
    async settle(id,status) {
      if (offline) throw Error('Twitch temporarily offline')
      states.push([id,status])
    },
    announce: async (_,packs) => notices.push(packs)
  }
  await assert.rejects(processDailyPurchases(queue), /temporarily offline/)
  offline = false
  await processDailyPurchases(queue)
  assert.deepEqual(states, [[purchases[0].id,'FULFILLED'],[purchases[1].id,'CANCELED']])
  assert.deepEqual(notices, [10,0])
  assert.equal((await db.query('SELECT sum(quantity)::int AS n FROM collector.inventory WHERE player_id=$1',[buyer])).rows[0].n,50)
  for (const [season, before, after] of [
    ['winter','2026-11-29T22:59:59Z','2026-11-29T23:00:00Z'],
    ['summer','2026-07-15T21:59:59Z','2026-07-15T22:00:00Z']
  ]) {
    const player = probe + season
    const draw = (id,count,time) => db.query('SELECT * FROM collector.open_packs_at($1,$2,$3,$4,$5)',
      [player + id, player, 'test', count, time])
    assert.equal((await draw('chat',1,before)).rowCount,5)
    assert.equal((await draw('purchase',10,before)).rowCount,45)
    assert.equal((await draw('repeat-purchase',10,before)).rowCount,0)
    assert.equal((await draw('next-day',10,after)).rowCount,50)
    assert.equal((await draw('purchase',10,before)).rowCount,45)
    assert.equal((await draw('another-next-day',10,after)).rowCount,0)
  }
  const boughtAt = (await db.query('SELECT clock_timestamp()::text AS t')).rows[0].t
  await db.query("UPDATE collector.season SET active_set='poe1'")
  await db.query('SELECT * FROM collector.open_packs_at($1,$2,$3,10,$4)',
    [probe+'-delayed',probe+'-delayed','test',boughtAt])
  await db.query('SELECT * FROM collector.open_packs($1,$2,$3,10)',
    [probe+'-new-season',probe+'-new-season','test'])
  for (const [suffix,set] of [['-delayed','poe2'],['-new-season','poe1']]) {
    const { rows } = await db.query('SELECT set_id FROM collector.openings WHERE event_id=$1',[probe+suffix])
    assert.equal(rows[0].set_id,set)
  }
  await db.query("UPDATE collector.cards SET enabled=false WHERE set_id <> 'community'")
  for (const set of ['poe2','poe1']) {
    await db.query('UPDATE collector.season SET active_set=$1', [set])
    const draws = await db.query('SELECT * FROM collector.open_packs($1,$2,$3,1)', [probe + set, probe + set,'test'])
    assert.equal(draws.rowCount, 5)
    const eligible = await db.query("SELECT uid FROM collector.cards WHERE set_id='community'")
    assert.ok(draws.rows.every(row => eligible.rows.some(egg => egg.uid === row.uid)))
  }
  await db.query("UPDATE collector.cards SET enabled=false")
  await db.query('SAVEPOINT unavailable')
  await assert.rejects(db.query('SELECT * FROM collector.open_packs($1,$2,$3,1)',
    [probe+'-empty',probe+'-empty','test']), error => error.code === 'P0002')
  await db.query('ROLLBACK TO SAVEPOINT unavailable')
  const partial = await db.query('SELECT 1 FROM collector.openings WHERE event_id=$1', [probe+'-empty'])
  assert.equal(partial.rowCount, 0)
  console.log('Verified Twitch renames and recycled logins, packs, seasonal pools, Paris midnight, daily purchases, refunds, late delivery, retries, concurrency and rollback.')
} finally {
  await Promise.allSettled([db.query('ROLLBACK'), rival.query('ROLLBACK')])
  await Promise.all([db.end(), rival.end()])
}
