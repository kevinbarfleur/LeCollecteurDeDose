// Every line the bot writes to the operations log comes from the dictionary (bot.log.*): a missing
// key would throw inside the bot, so each one it uses must exist, and read with its values.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { wording } from '../../twitch-bot/wording.mjs'

const source = readFileSync(new URL('../../twitch-bot/sets.mjs', import.meta.url), 'utf8')

test('every bot.log key the bot uses exists', () => {
  const keys = [...source.matchAll(/wording\('(bot\.log\.[\w.]+)'/g)].map(match => match[1])
  assert.ok(keys.length > 10, 'the bot logs through the dictionary')
  for (const key of keys) assert.doesNotThrow(() => wording(key, { count: 1 }), key)
  for (const status of ['applied', 'failed', 'skipped', 'other']) assert.doesNotThrow(() => wording(`bot.log.event.${status}`, { scenario: 'x', status }))
})

test('a line reads with its values', () => {
  assert.equal(wording('bot.log.answered', { command: 'boosters', reply: 'Tes 10 boosters t’attendent' }), '!boosters : Tes 10 boosters t’attendent')
  assert.equal(wording('bot.log.reward', { count: 2 }), '2 boosters du jour, lien envoyé')
  assert.equal(wording('bot.log.signatures.command', { command: 'vaals', code: '40001' }), '!vaals · 40001')
})
