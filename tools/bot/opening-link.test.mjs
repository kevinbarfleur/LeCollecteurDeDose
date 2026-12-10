// The link the bot gives after an opening folds the event into a short code, and the site unfolds
// it back to the same event: a chat command (its message id) and a channel-points purchase alike.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openingCode, openingEvent, openingLink } from '../../twitch-bot/opening-link.mjs'

const CHAT = '7b2c4f1e-9a3d-4c5b-8e6f-0a1b2c3d4e5f'
const REWARD = 'reward:00000000-0000-4000-8000-ffffffffffff'

test('a chat command and a purchase come back to the same event', () => {
  for (const event of [CHAT, REWARD]) {
    const code = openingCode(event)
    assert.match(code, /^[cr][A-Za-z0-9_-]{22}$/)
    assert.equal(openingEvent(code), event)
  }
})

test('the link stays short and points to the site', () => {
  const link = openingLink('https://collecteur.lesdoseurs.com/', CHAT)
  assert.match(link, /^https:\/\/collecteur\.lesdoseurs\.com\/o\/c[A-Za-z0-9_-]{22}$/)
  assert.ok(link.length < 60)
})

test('an event that is not a Twitch id gets no link, and a bad code no event', () => {
  for (const event of ['rehearsal-1', '', undefined, 'reward:abc']) assert.equal(openingLink('https://x', event), null)
  for (const code of ['', 'x' + 'A'.repeat(22), 'c' + 'A'.repeat(21), 'c' + 'A'.repeat(23), 'c$' + 'A'.repeat(21), null]) {
    assert.equal(openingEvent(code), null, String(code))
  }
})
