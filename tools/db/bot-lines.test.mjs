import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { before, beforeEach, afterEach, test } from 'node:test'
import { createDatabase, seedSeason } from './harness.mjs'
import { templeLineSlots, templeMessage, validTempleTemplate } from '../../twitch-bot/season-temple.mjs'

let db
before(async () => {
  db = await createDatabase()
  await seedSeason(db)
})
beforeEach(() => db.exec('BEGIN'))
afterEach(() => db.exec('ROLLBACK'))

const set = (kind, lines, request = randomUUID()) =>
  db.query('SELECT collector.admin_set_ascendancy_lines($1,$2,$3,$4) AS result', ['42', request, kind, lines]).then(r => r.rows[0].result)
const lines = async kind => (await db.query('SELECT line FROM collector.ascendancy_lines WHERE kind=$1 ORDER BY line', [kind])).rows.map(row => row.line)
async function refused(run) {
  await db.exec('SAVEPOINT refusal')
  try { await assert.rejects(run(), error => error.code === '22023') } finally { await db.exec('ROLLBACK TO SAVEPOINT refusal') }
}

test('the lines of an ascendancy are replaced as a whole, audited, and never left empty', async () => {
  const request = randomUUID()
  await set('karui_shield', ['Les ancêtres veillent sur @{username}.', ' Kaom dit non. '], request)
  assert.deepEqual(await lines('karui_shield'), ['Kaom dit non.', 'Les ancêtres veillent sur @{username}.'])
  assert.deepEqual((await db.query('SELECT action FROM collector.admin_audit WHERE request_id=$1', [request])).rows[0], { action: 'ascendancy_lines' })
  assert.deepEqual(await set('karui_shield', ['Les ancêtres veillent sur @{username}.', ' Kaom dit non. '], request), { updated: true }, 'a replay')
  await refused(() => set('karui_shield', []))
  await refused(() => set('karui_shield', ['même', 'même']))
  await refused(() => set('priest', ['une ligne']))
  await refused(() => set('explorer_ward', ['ligne' + String.fromCharCode(10) + 'cassée']))
  assert.equal((await lines('explorer_ward')).length, 3, 'the other kind is untouched')
})

test('the Temple announcements take the custom variants of the admin, and keep the link', () => {
  const view = { id: 'abcdefghij', host: { login: 'streamer', outcome: 'destroyed' }, entries: [{ status: 'resolved' }, { status: 'resolved' }] }
  const custom = { verdict_destroyed: ['Tout brûle chez @{host} : {count} cartes.'] }
  assert.match(templeMessage('resolved', view, () => 0, custom), /^Tout brûle chez @streamer : 2 cartes\. · https:\/\/.+\/temple\/abcdefghij$/)
  assert.match(templeMessage('resolved', view, () => 0), /^Verdict du Temple : brick\. 2 carte\(s\) détruites/, 'the defaults without custom variants')
  assert.match(templeMessage('open', view, () => 0, { open: ['Le Temple de @{host} est ouvert'] }), /^Le Temple de @streamer est ouvert · https:/)
  assert.match(templeMessage('open', view, () => 0, { open: ['Entrez : {url} !'] }), /^Entrez : https:\/\/.+\/temple\/abcdefghij !$/)
  assert.ok(validTempleTemplate('verdict_foil', '@{host} : {count} cartes'))
  assert.ok(!validTempleTemplate('verdict_foil', '{username}'), 'an unknown variable')
  assert.ok(!validTempleTemplate('cancelled', '{count}'), 'a variable of another slot')
  assert.equal(Object.keys(templeLineSlots).length, 10)
})

test('the Temple announces its closed doors with the cards waiting for the verdict', () => {
  const view = { id: 'abcdefghij', host: null, openedBy: 'streamer', entries: [{ status: 'placed' }, { status: 'placed' }, { status: 'placed' }] }
  assert.match(templeMessage('closed', view, () => 0), /^🔒 Les portes du Temple sont fermées : plus personne n’entre\. 3 carte\(s\) attendent le verdict\. · https:\/\/.+\/temple\/abcdefghij$/)
  assert.equal(templeMessage('closed', view, () => 0, { closed: ['@{host} ferme les portes, {count} cartes en jeu.'] }).split(' · ')[0], '@streamer ferme les portes, 3 cartes en jeu.')
  assert.ok(validTempleTemplate('closed', 'Fermé, {count} cartes : {url}'))
  assert.ok(!validTempleTemplate('closed', '{username}'))
})
