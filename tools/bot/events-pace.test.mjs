import test from 'node:test'
import assert from 'node:assert/strict'
import { randomScenario, scenarios } from '../../twitch-bot/season-scenarios.mjs'
import { PAUSE_MIN, PAUSE_SPREAD } from '../../twitch-bot/season-events.mjs'

// The automatic events of the chat (twitch-bot/season-events.mjs): their pace and their balance,
// set on the opening night (December 11, 2026) after a night of almost only gifts, too often.
const GOOD = ['blessing_rngesus', 'cartographer_gift', 'einhar_approved', 'atlas_influence', 'mirror_moment']
const BAD = ['heist_tax', 'trade_scam', 'chris_wilson', 'sirus']

test('the automatic draw weighs 100, about as many bad events as good ones', () => {
  const weight = keys => keys.reduce((sum, key) => sum + scenarios[key].weight, 0)
  const automatic = Object.entries(scenarios).filter(([, scenario]) => scenario.weight)
  assert.equal(automatic.reduce((sum, [, scenario]) => sum + scenario.weight, 0), 100)
  assert.equal(weight(GOOD), 46)
  assert.equal(weight(BAD), 44)
  assert.equal(scenarios.alch_misclick.weight, 10)
  // Group scenarios have no weight: they are drawn apart, one window in seven (event-lines.test.mjs)
  assert.ok(Object.values(scenarios).filter(scenario => scenario.group).every(scenario => !scenario.weight))
})

test('the draw follows the weights', () => {
  const counts = new Map()
  const draws = 20_000
  for (let i = 0; i < draws; i++) { const key = randomScenario(); counts.set(key, (counts.get(key) ?? 0) + 1) }
  const share = keys => keys.reduce((sum, key) => sum + (counts.get(key) ?? 0), 0) / draws
  assert.ok(Math.abs(share(BAD) - .44) < .02, `bad share ${share(BAD)}`)
  assert.ok(Math.abs(share(GOOD) - .46) < .02, `good share ${share(GOOD)}`)
})

test('an automatic event waits 10 to 30 minutes after the last one', () => {
  assert.equal(PAUSE_MIN, 10 * 60_000)
  assert.equal(PAUSE_MIN + PAUSE_SPREAD, 30 * 60_000)
})
