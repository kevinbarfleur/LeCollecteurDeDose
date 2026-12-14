import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scenarios } from '../../twitch-bot/season-scenarios.mjs'
import { eventChatLines, eventMessageSlots, scenarioLines, scenarioSigns, validEventTemplate } from '../../twitch-bot/season-event-messages.mjs'

// The identity of the chat's events (docs/ton/EVENEMENTS-DU-CHAT.md, validated December 13, 2026): every
// event has its sign and its own lines, the admin's lines come first.

test('every event has its sign and lines for each of its effects, with only the values of the effect', () => {
  for (const id of Object.keys(scenarios)) {
    assert.ok(scenarioSigns[id], `${id}: a sign`)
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
