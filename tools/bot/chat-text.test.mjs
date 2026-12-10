// A command typed twice in a row reaches the bot with Twitch's invisible suffix: it must still be read
// as the bare command (live test of December 10, 2026: the second !boosters answered with the usage).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanChatMessage } from '../../twitch-bot/chat-text.mjs'
import { parseSeasonCommand } from '../../twitch-bot/season-chat-commands.mjs'

const repeated = ['!boosters \u{E0000}', '!boosters\u{E0000}', '!boosters ​', '﻿!boosters ', '!boosters ͏']

test('a repeated command loses the invisible characters Twitch adds', () => {
  for (const message of repeated) assert.equal(cleanChatMessage(message), '!boosters', JSON.stringify(message))
})

test('the bot reads a repeated !boosters or !vaals without arguments', () => {
  for (const message of repeated) assert.deepEqual(parseSeasonCommand(message), { name: 'boosters', args: '' })
  assert.deepEqual(parseSeasonCommand('!vaals \u{E0000}'), { name: 'vaals', args: '' })
})

test('real arguments are kept', () => {
  assert.deepEqual(parseSeasonCommand('!boosters all \u{E0000}'), { name: 'boosters', args: 'all' })
})

test('the chat has two commands, and a forgotten letter claims all the same', () => {
  assert.deepEqual(parseSeasonCommand('!vaal'), { name: 'vaals', args: '' })
  assert.deepEqual(parseSeasonCommand('!Booster'), { name: 'boosters', args: '' })
  for (const gone of ['!collection', '!stats joe', '!classement', '!ladder', '!vaalorb', '!ping', '!aide', '!constructor', '!toString']) {
    assert.equal(parseSeasonCommand(gone), undefined, gone)
  }
})
