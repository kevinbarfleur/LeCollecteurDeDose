import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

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
  console.log('Verified five slots, guaranteed tier, set isolation, shared eggs, retries, concurrent exclusion, daily limit and atomic rollback.')
} finally {
  await Promise.allSettled([db.query('ROLLBACK'), rival.query('ROLLBACK')])
  await Promise.all([db.end(), rival.end()])
}
