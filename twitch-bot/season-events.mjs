import { randomUUID } from 'node:crypto'
import { applySeasonEvent } from './season-event-store.mjs'
import { randomScenario, scenarios } from './season-scenarios.mjs'
import { eventChatLines, groupAnnouncement, groupEmptyLine } from './season-event-messages.mjs'
import { GROUP_MIN_PRESENT } from './season-scenarios.mjs'
import { wording } from './wording.mjs'
import { cleanChatMessage } from './chat-text.mjs'

const SPEAKER_TTL = 10 * 60_000
const CHATTERS_TTL = 2 * 60_000
const WINDOW = 30_000
// The wait between two automatic events: 10 to 30 minutes, then the event's window. Twice the first
// pace (5 to 15 minutes), found too often on the opening night (December 11, 2026).
export const PAUSE_MIN = 10 * 60_000
export const PAUSE_SPREAD = 20 * 60_000
const channelLogin = channel => channel.replace(/^#/, '').toLowerCase()

async function identity(token) {
  const response = await fetch('https://id.twitch.tv/oauth2/validate', {
    headers: { Authorization: 'OAuth ' + token }, signal: AbortSignal.timeout(6000),
  })
  if (!response.ok) throw Error('Twitch token validation failed')
  return await response.json()
}

async function helix(path, token, clientId, params) {
  const url = new URL(path, 'https://api.twitch.tv/helix/')
  url.search = new URLSearchParams(params)
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + token, 'Client-Id': clientId }, signal: AbortSignal.timeout(6500),
  })
  if (!response.ok) throw Error('Twitch request failed: ' + response.status)
  return await response.json()
}

// `canAct`: whether the bot holds its channel (season-bot-instance.mjs). While it takes its lock back,
// another bot may hold the channel: no event is opened or applied, not even one asked in the chat.
export async function startSeasonEvents({ client, pool, cards, channel, botLogin, token, chattersToken, admins, automatic = true, canAct = () => true }) {
  const login = channelLogin(channel)
  const accessToken = token.replace(/^oauth:/, '')
  const chatToken = chattersToken?.replace(/^oauth:/, '') ?? accessToken
  const botIdentity = await identity(accessToken)
  const moderator = chatToken === accessToken ? botIdentity : await identity(chatToken).catch(() => null)
  const knownBots = new Set([
    botLogin.toLowerCase(), 'nightbot', 'streamelements', 'streamlabs', 'moobot', 'wizebot',
    ...(process.env.SEASON_CHAT_BOT_LOGINS ?? '').toLowerCase().split(/[\s,]+/),
  ])
  const catalog = new Map(cards.map(card => [card.uid, card]))
  const speakers = new Map()
  const departed = new Set()
  let listening = true
  let silent = { loaded: 0, users: [] }
  let current
  let paused = false

  function eligibleIdentity(id, name) {
    return /^\d+$/.test(id ?? '') && /^[a-z0-9_]{1,25}$/.test(name ?? '') && !knownBots.has(name)
  }

  async function refreshSilent(broadcaster) {
    if (!(moderator?.scopes ?? []).includes('moderator:read:chatters')) return
    if (silent.loaded > Date.now() - CHATTERS_TTL) return
    const users = []
    let cursor
    do {
      const params = { broadcaster_id: broadcaster, moderator_id: moderator.user_id, first: '1000' }
      if (cursor) params.after = cursor
      const result = await helix('chat/chatters', chatToken, moderator.client_id, params)
      users.push(...result.data.map(user => ({ id: user.user_id, login: user.user_login, spoken: 0 })))
      cursor = result.pagination?.cursor
    } while (cursor)
    silent = { loaded: Date.now(), users }
  }

  async function streamState() {
    const { data } = await helix('streams', accessToken, botIdentity.client_id, { user_login: login })
    const live = data[0]
    if (live) await refreshSilent(live.user_id).catch(() => { silent = { loaded: 0, users: [] } })
    return Boolean(live)
  }

  function presence(windowStart) {
    const now = Date.now()
    const roster = new Map()
    if (silent.loaded > now - CHATTERS_TTL) {
      for (const person of silent.users) {
        if (!departed.has(person.login) && eligibleIdentity(person.id, person.login)) roster.set(person.id, person)
      }
    }
    for (const [id, speaker] of speakers) {
      if (speaker.at < now - SPEAKER_TTL) speakers.delete(id)
      else if (!departed.has(speaker.login)) {
        roster.set(id, { id, login: speaker.login, spoken: speaker.at >= windowStart ? 2 : 1 })
      }
    }
    return [...roster.values()]
  }

  async function eventMessages(scenario) {
    const templates = await pool.query('SELECT slot,variants FROM collector.admin_event_messages WHERE scenario=$1', [scenario])
      .catch(error => {
        if (error.code !== '42P01') console.warn('Event templates unavailable:', error.code ?? error.name)
        return { rows: [] }
      })
    return Object.fromEntries(templates.rows.map(row => [row.slot, row.variants]))
  }

  async function resolveEvent(event, early) {
    if (event.busy || event.done || !listening || paused || !canAct()) return
    event.busy = true
    try {
      const result = await applySeasonEvent(pool, catalog, {
        ...event, channel: login, early, candidates: presence(event.start),
        isPresent: person => listening && !departed.has(person.login),
      })
      if (result) {
        event.done = true
        if (!listening || paused) return result
        const messages = await eventMessages(event.scenario)
        for (const line of eventChatLines(result, messages, Math.random, { announced: Boolean(event.announced) })) {
          if (!listening || paused) break
          await client.say(channel, line)
        }
      } else if (event.announced && !early && listening && !paused) {
        // An announced group event that found nobody says so, rather than leave the chat waiting
        event.done = true
        const definition = scenarios[event.scenario]
        await client.say(channel, groupEmptyLine({ scenario: event.scenario, title: definition.title }))
      }
      return result
    } finally {
      event.busy = false
    }
  }

  async function closeWindow(event) {
    try {
      if (event.busy) return setTimeout(() => void closeWindow(event), 300)
      if (current === event) await resolveEvent(event, false)
    } catch (error) {
      console.warn('Season event not applied:', error.code ?? error.name)
    } finally {
      if (!event.busy && current === event) current = undefined
    }
  }

  function schedule() {
    setTimeout(async () => {
      try {
        if (!automatic || paused || !listening || !canAct() || !await streamState() || !listening) return
        // A group event needs a few people in the chat; it is announced as its window opens
        const start = Date.now()
        const scenario = randomScenario(Math.random, { group: presence(start).length >= GROUP_MIN_PRESENT })
        const event = { id: 'automatic:' + randomUUID(), start, source: 'automatic', scenario }
        current = event
        if (scenarios[scenario].group) {
          event.announced = true
          await client.say(channel, groupAnnouncement({ scenario, title: scenarios[scenario].title }, await eventMessages(scenario)))
        }
        setTimeout(() => void closeWindow(event), WINDOW)
      } catch (error) {
        console.warn('Season event window skipped:', error.code ?? error.name)
      } finally {
        // Wait after the window so the intervals are between completed opportunities.
        setTimeout(schedule, WINDOW)
      }
    }, PAUSE_MIN + Math.random() * PAUSE_SPREAD)
  }
  schedule()

  client.on('disconnected', () => {
    listening = false
    current = undefined
    speakers.clear()
    departed.clear()
    silent = { loaded: 0, users: [] }
  })
  client.on('join', (activeChannel, name, self) => {
    if (channelLogin(activeChannel) !== login) return
    if (self) listening = true
    departed.delete(name.toLowerCase())
  })
  client.on('part', (activeChannel, name) => {
    if (channelLogin(activeChannel) === login) {
      if (silent.users.some(person => person.login === name.toLowerCase())) departed.add(name.toLowerCase())
      for (const [id, speaker] of speakers) if (speaker.login === name.toLowerCase()) speakers.delete(id)
    }
  })
  client.on('message', async (activeChannel, tags, message, self) => {
    if (!listening || self || channelLogin(activeChannel) !== login) return
    const id = tags['user-id']
    const name = tags.username?.toLowerCase()
    if (!eligibleIdentity(id, name)) return
    const text = cleanChatMessage(message)
    const command = /^!evenement\s+([a-z_]+)(?:\s+@?([a-z0-9_]+))?$/i.exec(text)
    if (command && admins.has(id) && tags.id) {
      const [, scenario, target] = command
      if (!Object.hasOwn(scenarios, scenario.toLowerCase())) return
      try {
        await streamState().catch(() => false)
        await resolveEvent({ id: 'manual:' + tags.id, start: Date.now(), source: 'manual',
          scenario: scenario.toLowerCase(), target: target?.toLowerCase() }, false)
      } catch (error) {
        console.warn('Manual season event not applied:', error.code ?? error.name)
      }
      return
    }
    if (text.startsWith('!') || !text) return
    departed.delete(name)
    speakers.set(id, { at: Date.now(), login: name })
    const event = current
    // A group event falls when its window closes, on people drawn at random: speaking does not hasten it
    if (!event || event.done || event.talkTimer || event.busy || event.announced || Date.now() >= event.start + WINDOW) return
    event.talkTimer = setTimeout(() => {
      event.talkTimer = undefined
      if (current === event) void resolveEvent(event, Date.now() < event.start + WINDOW)
        .catch(error => console.warn('Season speech event not applied:', error.code ?? error.name))
    }, Math.min(2000, event.start + WINDOW - Date.now()))
  })

  return {
    configure(settings) {
      automatic = settings.automatic
      paused = settings.paused
      if (!automatic || paused) current = undefined
    },
    async runManualEvent({ id, scenario, target }) {
      if (!listening || paused) throw Error('Twitch chat unavailable')
      await streamState().catch(() => false)
      if (!listening || paused) throw Error('Twitch chat unavailable')
      const result = await resolveEvent({ id, scenario, target, source: 'manual', start: Date.now() }, false)
      if (!result && listening && !paused) {
        await client.say(channel, wording('bot.events.noTarget', { title: scenarios[scenario].title }))
      }
      return result
    },
  }
}
