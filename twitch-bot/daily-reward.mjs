const endpoint = 'https://api.twitch.tv/helix/channel_points/custom_rewards'

// Only settle a purchase after the database transaction commits. Both operations can be retried.
export async function processDailyPurchases({ listPending, draw, settle, announce, canRun = () => true }) {
  const pending = await listPending()
  for (const purchase of pending) {
    if (!canRun()) break
    const packs = await draw(purchase)
    if (!canRun()) break
    await settle(purchase.id, packs ? 'FULFILLED' : 'CANCELED')
    try {
      if (canRun()) await announce(purchase.user_login, packs, `reward:${purchase.id}`)
    } catch {
      console.warn('Daily boosters: chat announcement unavailable')
    }
  }
  return pending.length
}

// `canRun` false stops the queue for good (the bot stops). `canAct` false only holds it: while the bot
// takes its lock back, another bot may be serving the redemptions; they wait for the next look.
export function startDailyRewards({ pool, channelId, rewardId, token, announce, canRun = () => true, canAct = () => true, holdMs = 5000 }) {
  const accessToken = token.replace(/^oauth:/i, '').trim()
  let headers
  let validatedAt = 0
  const shutdown = new AbortController()
  const active = () => !shutdown.signal.aborted && canRun()
  const requestOptions = () => ({ redirect: 'error', signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(12000)]) })
  async function authorize() {
    const response = await fetch('https://id.twitch.tv/oauth2/validate', {
      ...requestOptions(), headers: { Authorization: 'OAuth ' + accessToken }
    })
    if (!response.ok) throw Error('Twitch token validation HTTP ' + response.status)
    const grant = await response.json()
    if (grant.user_id !== channelId || !grant.scopes?.includes('channel:manage:redemptions')) {
      throw Error('The broadcaster must authorize channel:manage:redemptions')
    }
    headers = { Authorization: 'Bearer ' + accessToken, 'Client-Id': grant.client_id, 'Content-Type': 'application/json' }
    validatedAt = Date.now()
  }
  async function request(path, query, change) {
    const url = new URL(endpoint + path)
    url.search = new URLSearchParams({ broadcaster_id: channelId, ...query })
    const response = await fetch(url, {
      ...requestOptions(), headers, method: change ? 'PATCH' : 'GET', body: change && JSON.stringify(change)
    })
    if (!response.ok) throw Error('Twitch rewards HTTP ' + response.status)
    return (await response.json()).data
  }
  const purchases = {
    listPending: () => request('/redemptions', { reward_id: rewardId, status: 'UNFULFILLED', sort: 'OLDEST', first: '50' }),
    async draw(purchase) {
      if (purchase.reward.id !== rewardId || purchase.broadcaster_id !== channelId || purchase.status !== 'UNFULFILLED') {
        throw Error('Unexpected reward redemption')
      }
      const result = await pool.query(
        'SELECT count(*)::int / 5 AS packs FROM collector.open_packs_at($1,$2,$3,10,$4)',
        ['reward:' + purchase.id, purchase.user_id, purchase.user_login, purchase.redeemed_at]
      )
      return result.rows[0].packs
    },
    settle: (id, status) => request('/redemptions', { reward_id: rewardId, id }, { status }),
    announce, canRun: () => active() && canAct()
  }
  // The queue persists while the PC is offline. Empty reads never wake the database.
  let delay = 15000
  let rewardVerified = false
  let queueReady = false
  let timer
  let pending
  async function tick() {
    if (!active()) return
    if (!canAct()) {
      timer = setTimeout(() => { pending = tick() }, holdMs)
      return
    }
    try {
      if (Date.now() - validatedAt >= 3600000) await authorize()
      if (!rewardVerified) {
        const [reward] = await request('', { id: rewardId, only_manageable_rewards: 'true' })
        if (!reward || reward.should_redemptions_skip_request_queue) throw Error('A manageable reward with a redemption queue is required')
        rewardVerified = true
        console.info('Daily booster reward verified; enabled:', reward.is_enabled)
      }
      const count = await processDailyPurchases(purchases)
      if (!queueReady) console.info('Daily booster redemption queue ready')
      queueReady = true
      delay = count === 50 ? 1000 : 15000
    } catch (error) {
      if (!active()) return
      queueReady = false
      console.error('Daily booster queue:', error.message)
      delay = Math.min(300000, Math.max(15000, delay * 2))
    }
    if (active()) timer = setTimeout(() => { pending = tick() }, delay)
  }
  pending = tick()
  return async () => {
    shutdown.abort()
    clearTimeout(timer)
    await pending
  }
}
