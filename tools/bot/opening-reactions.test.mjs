// The bot's reaction when a player found a T0 in their boosters: one line drawn among the variants of
// its case (one T0, one T0 foil, several), the admin's own when there are some.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openingLineSlots, openingMessage, validOpeningTemplate } from '../../twitch-bot/opening-reactions.mjs'

const names = new Map([[7, 'Mageblood'], [8, 'Headhunter']])
const first = () => 0

test('one T0, one T0 foil, several T0: each its own lines', () => {
  const plain = openingMessage({ login: 'exile', cards: [{ uid: 7, foil: false }] }, names, first)
  assert.equal(plain, openingLineSlots.jackpot.defaults[0].replace('{login}', 'exile').replace('{card}', 'Mageblood'))
  const foil = openingMessage({ login: 'exile', cards: [{ uid: 7, foil: true }] }, names, first)
  assert.equal(foil, openingLineSlots.jackpot_foil.defaults[0].replace('{login}', 'exile').replace('{card}', 'Mageblood'))
  const many = openingMessage({ login: 'exile', cards: [{ uid: 8, foil: true }, { uid: 7, foil: false }] }, names, first)
  assert.equal(many, openingLineSlots.jackpot_many.defaults[0].replace('{login}', 'exile').replace('{count}', '2').replace('{card}', 'Headhunter (foil)'))
})

test('the name the admin gave a card comes first, and the admin\'s variants replace the defaults', () => {
  const line = openingMessage({ login: 'exile', cards: [{ uid: 7, foil: false, name: 'Le Sang' }] }, names, first, { jackpot: ['{login} : {card} !'] })
  assert.equal(line, 'exile : Le Sang !')
})

test('nothing to say without a T0, a login or a name', () => {
  assert.equal(openingMessage({ login: 'exile', cards: [] }, names), undefined)
  assert.equal(openingMessage({ cards: [{ uid: 7, foil: false }] }, names), undefined)
  assert.equal(openingMessage({ login: 'exile', cards: [{ uid: 99, foil: false }] }, names), undefined)
  assert.equal(openingMessage(null, names), undefined)
})

test('a variant uses only the variables of its case', () => {
  assert.ok(validOpeningTemplate('jackpot', '@{login} : {card}'))
  assert.ok(!validOpeningTemplate('jackpot', '{count} T0'))
  assert.ok(validOpeningTemplate('jackpot_many', '{count} T0 pour {login}'))
  assert.ok(!validOpeningTemplate('nope', 'x'))
  for (const [slot, definition] of Object.entries(openingLineSlots)) {
    for (const line of definition.defaults) assert.ok(validOpeningTemplate(slot, line), line)
  }
})
