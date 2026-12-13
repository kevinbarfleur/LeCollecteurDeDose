import test from 'node:test'
import assert from 'node:assert/strict'
import { startDailyRewards } from '../../twitch-bot/daily-reward.mjs'

// The channel's reward redemptions (twitch-bot/daily-reward.mjs) wait while the bot takes its lock back
// (season-bot-instance.mjs): another bot may be serving them meanwhile. The queue is not stopped for good.
test('the redemptions wait while the bot does not hold its channel, then are served', async () => {
  const calls = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async url => {
    calls.push(new URL(url).pathname)
    const body = String(url).includes('validate') ? { user_id: '1', client_id: 'c', scopes: ['channel:manage:redemptions'] }
      : String(url).includes('redemptions') ? { data: [] } : { data: [{ should_redemptions_skip_request_queue: false, is_enabled: true }] }
    return { ok: true, json: async () => body }
  }
  try {
    let holds = false
    const stop = startDailyRewards({ pool: {}, channelId: '1', rewardId: 'r', token: 't', announce: async () => {}, canAct: () => holds, holdMs: 5 })
    await new Promise(resolve => setTimeout(resolve, 60))
    assert.equal(calls.length, 0, 'nothing asked of Twitch while another bot may hold the channel')
    holds = true
    for (let i = 0; i < 100 && !calls.some(path => path.endsWith('/redemptions')); i++) await new Promise(resolve => setTimeout(resolve, 5))
    assert.ok(calls.some(path => path.endsWith('/redemptions')), 'the queue is read once the channel is held again')
    await stop()
  } finally {
    globalThis.fetch = realFetch
  }
})
