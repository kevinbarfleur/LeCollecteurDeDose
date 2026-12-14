import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scenarios } from '../../twitch-bot/season-scenarios.mjs'
import { eventChatLines, eventMessageSlots, groupAnnouncement, groupAnnouncements, scenarioLines, scenarioSigns, validEventTemplate } from '../../twitch-bot/season-event-messages.mjs'
import { GROUP_SHARE, randomScenario } from '../../twitch-bot/season-scenarios.mjs'

// The identity of the chat's events (docs/ton/EVENEMENTS-DU-CHAT.md, validated December 13, 2026): every
// event has its sign and its own lines, the admin's lines come first.

test('every event has its sign, every individual event its lines, with only the values of the effect', () => {
  for (const id of Object.keys(scenarios)) {
    assert.ok(scenarioSigns[id], `${id}: a sign`)
    if (scenarios[id].group) continue
    const lines = scenarioLines[id]
    assert.ok(lines && Object.keys(lines).length, `${id}: lines`)
    for (const [slot, variants] of Object.entries(lines)) {
      assert.ok(eventMessageSlots[slot], `${id}/${slot}: a known effect`)
      for (const line of variants) assert.ok(validEventTemplate(slot, line), `${id}/${slot}: ${line}`)
    }
  }
})

const heist = {
  scenario: 'heist_tax', title: 'Heist Tax', summary: ['@seiknz perd une orbe de Vaal'],
  plans: [{ players: ['1'], notices: [{ slot: 'lose_orb', text: '@seiknz perd une orbe de Vaal', values: { username: 'seiknz' } }] }],
}

test('a line opens with the sign and the name of the event, then one of its own lines', () => {
  const [line] = eventChatLines(heist, {}, () => 0)
  assert.equal(line, '💸 Heist Tax · @seiknz se fait taxer une orbe de Vaal. Pas de reçu.')
  // Another draw, another line of the same event
  assert.notEqual(eventChatLines(heist, {}, () => .99)[0], line)
})

test('the admin’s lines come before the event’s own', () => {
  assert.deepEqual(eventChatLines(heist, { lose_orb: ['@{username} paie la taxe.'] }, () => 0), ['💸 Heist Tax · @seiknz paie la taxe.'])
})

test('a transfer names both players, and the finish « (normal) » is not said', () => {
  const [line] = eventChatLines({
    scenario: 'trade_scam', title: 'Trade Scam', summary: ['Keeper of the Arc (normal) passe de @dolorki à @ixvpn26'],
    plans: [{ players: ['1', '2'], notices: [{ slot: 'transfer', text: 'x', values: { username: 'dolorki', card: 'Keeper of the Arc', variant: 'normal', targetUsername: 'ixvpn26' } }] }],
  }, {}, () => 0)
  assert.equal(line, '🤝 Trade Scam · @ixvpn26 repart avec Keeper of the Arc de @dolorki. Toujours relire la fenêtre d’échange.')
})

test('an event the bot of before announces, without its scenario, keeps its plain line', () => {
  const { scenario, ...old } = heist
  assert.deepEqual(eventChatLines(old, {}, () => 0), ['Heist Tax · @seiknz perd une orbe de Vaal'])
})

// The group events (decision of December 13, 2026): one window in seven when enough people are present,
// announced when it opens, then one line of result on the people drawn.
test('one automatic event in seven is a group event, and none when too few people are present', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const draws = 70_000
  const groups = Array.from({ length: draws }, () => randomScenario(random, { group: true })).filter(key => scenarios[key].group).length
  assert.ok(Math.abs(groups / draws - GROUP_SHARE) < .01, `${(groups / draws).toFixed(3)} instead of ${GROUP_SHARE.toFixed(3)}`)
  assert.ok(Array.from({ length: 5000 }, () => randomScenario(random)).every(key => !scenarios[key].group), 'no group event without enough people')
})

test('every group event has its announcement', () => {
  for (const [id, definition] of Object.entries(scenarios)) if (definition.group) assert.ok(groupAnnouncements[id], id)
  assert.equal(groupAnnouncement({ scenario: 'bow_meta', title: 'Bow Meta' }),
    '🏹 Bow Meta arrive · Les arcs sont méta ce soir. Quelques archers du chat vont en profiter.')
})

const notice = (username, card) => ({ players: [username], notices: [{ slot: 'foil', text: `@${username} · ${card} devient foil`, values: { username, card } }] })

test('a group event says its result in one line after its announcement', () => {
  const result = { scenario: 'bow_meta', title: 'Bow Meta', group: true, summary: [],
    plans: [notice('seiknz', 'Lioneye’s Glare'), notice('hazu_sc', 'Death’s Harp'), notice('dolorki', 'Quill Rain')] }
  assert.deepEqual(eventChatLines(result, {}, () => 0, { announced: true }), [
    '🏹 Bow Meta · 3 exilés : Lioneye’s Glare (@seiknz), Death’s Harp (@hazu_sc) et Quill Rain (@dolorki) passent foil.',
  ])
  // Asked by an admin, without a window: the announcement first, then the result
  const lines = eventChatLines(result, {}, () => 0)
  assert.equal(lines.length, 2)
  assert.match(lines[0], /^🏹 Bow Meta arrive · /)
})

test('a mixed group event names each outcome, and one person is one exilé', () => {
  const [line] = eventChatLines({ scenario: 'vaal_roulette', title: 'Vaal Roulette', group: true, summary: [], plans: [
    notice('a', 'Headhunter'),
    { players: ['b'], notices: [{ slot: 'remove', text: '@b perd Mageblood (normal)', values: { username: 'b', card: 'Mageblood', variant: 'normal' } }] },
  ] }, {}, () => 0, { announced: true })
  assert.equal(line, '🎰 Vaal Roulette · 2 exilés : Headhunter (@a) passe foil ; Mageblood (@b) part en fumée.')
  const [alone] = eventChatLines({ scenario: 'bow_meta', title: 'Bow Meta', group: true, summary: [], plans: [notice('a', 'Quill Rain')] }, {}, () => 0, { announced: true })
  assert.equal(alone, '🏹 Bow Meta · 1 exilé : Quill Rain (@a) passe foil.')
})
