// The bot's operations log: a line is bounded and never carries a secret, a failed write never
// reaches the bot, and the messages of the last 30 seconds are counted.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createOpsLog, opsLogRow } from '../../twitch-bot/ops-log.mjs'

test('a line is bounded and never carries a secret', () => {
  const [level, source, actor, message, duration, request, signature, context] = opsLogRow({
    source: 'boosters', actor: 'x'.repeat(60), message: 'échec postgres://user:secret@host/db '.padEnd(700, '.'),
    durationMs: 12.6, requestId: 'r'.repeat(100), context: { token: 'oauth:abc123', nested: { url: 'postgresql://a:b@c/d' } },
  })
  assert.equal(level, 'info')
  assert.equal(source, 'boosters')
  assert.equal(actor.length, 40)
  assert.equal(message.length, 500)
  assert.ok(!message.includes('secret') && message.includes('[masqué]'))
  assert.equal(duration, 13)
  assert.equal(request.length, 80)
  assert.equal(signature, null)
  assert.ok(!JSON.stringify(context).includes('abc123') && !JSON.stringify(context).includes('a:b@c'))
  assert.deepEqual(opsLogRow({ source: 'bot', message: 'x', context: { big: 'y'.repeat(7000) } })[7], { truncated: true })
})

test('a write that fails never reaches the bot', async () => {
  const ops = createOpsLog({ query: async () => { throw Object.assign(Error('down'), { code: '57P01' }) } })
  await ops.error({ source: 'bot', message: 'test' })
  await ops.purge()
})

test('the messages of the last 30 seconds are counted', () => {
  const ops = createOpsLog({ query: async () => ({}) })
  ops.sent(); ops.sent()
  assert.equal(ops.messages30s(), 2)
})
