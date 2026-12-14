// The reading of the dictionary outside the pages (i18n/format.js), and the bot's answers built on it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { format, frenchPlural, lookup } from '../../i18n/format.js'
import { noBallsTaunt } from '../../twitch-bot/chat-boosters.mjs'
import { wording } from '../../twitch-bot/wording.mjs'

test('le pluriel français met 0 et 1 au singulier', () => {
  assert.deepEqual([0, 1, 2, 10].map(n => frenchPlural(n, 2)), [0, 0, 1, 1])
  assert.deepEqual([0, 1, 2].map(n => frenchPlural(n, 3)), [0, 1, 2])
})

test('un message reçoit ses valeurs, ses formes et ses caractères littéraux', () => {
  assert.equal(format('{count} orbe | {count} orbes', { count: 0 }), '0 orbe')
  assert.equal(format('{count} orbe | {count} orbes', { count: 4 }), '4 orbes')
  assert.equal(format("Tape !vaals, {'@'}{login}", { login: 'exile' }), 'Tape !vaals, @exile')
  assert.equal(format('Il manque {name}'), 'Il manque {name}')
})

test('une clé se lit dans le dictionnaire, groupe par groupe', () => {
  const dictionary = { temple: { door: { close: 'Fermer' } } }
  assert.equal(lookup(dictionary, 'temple.door.close'), 'Fermer')
  assert.equal(lookup(dictionary, 'temple.door'), undefined)
  assert.equal(lookup(dictionary, 'temple.nope.close'), undefined)
})

test('les réponses du bot sortent du dictionnaire, à l’identique', async () => {
  assert.equal(wording('bot.boosters.readyInVault', { count: 1 }), 'Ton booster t’attend dans ton Coffre.')
  assert.equal(wording('bot.boosters.readyInVault', { count: 3 }), 'Tes 3 boosters t’attendent dans ton Coffre.')
  // Without any line written in the admin, the taunts of No Balls are the dictionary's.
  const noLines = { query: async () => ({ rows: [] }) }
  // Never the number of orbs in the chat (db/neon/039)
  assert.equal(await noBallsTaunt(noLines, { orbs: 3 }), 'Tes orbes de Vaal attendent toujours leur moment.')
  assert.equal(await noBallsTaunt(noLines, { orbs: 0, level: 2, points: 41.7 }), 'No Balls II · 41 points. L’Autel t’attend.')
  assert.throws(() => wording('bot.nope'), /Missing wording/)
})
