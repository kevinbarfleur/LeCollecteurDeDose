// Local entry point for the Neon card-set season.
import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import tmi from 'tmi.js'
import pg from 'pg'
import { startDailyRewards } from './daily-reward.mjs'
import { startSeasonEvents } from './season-events.mjs'
import { createSeasonAdminRuntime } from './season-admin-runtime.mjs'
import { acquireSeasonBotInstance } from './season-bot-instance.mjs'
import { parseSeasonCommand, runSeasonChatCommand } from './season-chat-commands.mjs'
import { createTempleAnnouncer, templeSite } from './season-temple.mjs'
import { boostersReady } from './chat-boosters.mjs'
import { createOpeningAnnouncer } from './opening-reactions.mjs'
import { wording } from './wording.mjs'

const rewardId = process.env.TWITCH_DAILY_REWARD_ID
const rehearsalAccount = process.env.SEASON_CHAT_TEST_TWITCH_ID
if (rehearsalAccount && !/^\d+$/.test(rehearsalAccount)) throw Error('Invalid rehearsal Twitch account')
if (process.env.TWITCH_BOT_ENV_FILE) {
  const existing = parseEnv(await readFile(process.env.TWITCH_BOT_ENV_FILE, 'utf8'))
  for (const key of ['TWITCH_BOT_USERNAME','TWITCH_BOT_OAUTH_TOKEN','TWITCH_CHANNEL_NAME','TWITCH_CHANNEL_ID','TWITCH_USER_TOKEN']) {
    if (!process.env[key] && existing[key]) process.env[key] = existing[key]
  }
}
const required = ['DATABASE_URL', 'TWITCH_BOT_USERNAME', 'TWITCH_BOT_OAUTH_TOKEN', 'TWITCH_CHANNEL_NAME']
if (rewardId && !rehearsalAccount) required.push('TWITCH_CHANNEL_ID','TWITCH_USER_TOKEN')
for (const key of required) if (!process.env[key]) throw Error('Missing ' + key)

const defaults = {
  boosters: process.env.BOOSTER_CHAT_ENABLED === undefined ? !rewardId : process.env.BOOSTER_CHAT_ENABLED === 'true',
  vaals: process.env.VAAL_CHAT_ENABLED === undefined || process.env.VAAL_CHAT_ENABLED === 'true',
  automatic: process.env.SEASON_CHAT_EVENTS_ENABLED !== 'false',
}
function chatSettings(settings) {
  const maintenance = Boolean(settings?.maintenance)
  return {
    maintenance,
    boosters: settings?.chat_boosters ?? defaults.boosters,
    vaals: settings?.chat_vaals ?? defaults.vaals,
    automatic: !maintenance && !rehearsalAccount && (settings?.chat_events ?? defaults.automatic),
  }
}
const channel = process.env.TWITCH_CHANNEL_NAME.trim().toLowerCase().replace(/^#/, '')
const cards = JSON.parse(await readFile(new URL('../catalog-data/cards.json', import.meta.url), 'utf8'))
const names = new Map(cards.map(card => [card.uid, card.name]))
const client = new tmi.Client({
  identity: { username: process.env.TWITCH_BOT_USERNAME, password: process.env.TWITCH_BOT_OAUTH_TOKEN },
  channels: [channel],
  connection: { secure: true, reconnect: true },
})
const instance = await acquireSeasonBotInstance(process.env.DATABASE_URL, channel, () => {
  console.error('Verrou du bot perdu. Connexion au chat arrêtée.')
  void stopSeasonBot().finally(() => process.exit(1))
})
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000, query_timeout: 12000,
})
pool.on('error', error => console.warn('Connexion Neon interrompue :', error.code ?? error.name))
const admin = createSeasonAdminRuntime(pool)
const pending = new Set()
const reportActivity = process.env.COLLECTEUR_BOT_ACTIVITY === '1'
let stopping = false
let shutdown
let adminTimer
let adminSync
let eventEngine
let stopRewards
let current = chatSettings()

client.on('join', (_channel, username, self) => {
  if (self && !stopping) console.info(`Twitch chat connected: ${username} joined #${channel}`)
})
client.on('disconnected', reason => {
  if (!stopping) console.warn('Twitch chat disconnected:', reason)
})
client.on('notice', (activeChannel, code) => {
  if (code?.startsWith('msg_')) console.warn('Twitch chat notice:', activeChannel, code)
})

async function respond(activeChannel, tags, command) {
  if (!await instance.check() || stopping) return
  let reply
  try {
    const settings = chatSettings(await admin.settings())
    if (!stopping) reply = await runSeasonChatCommand(pool, names, tags, command, settings)
  } catch (error) {
    console.error('Commande !' + command.name + ' :', error.code ?? error.name)
    return
  }
  if (!reply || stopping || !await instance.check() || stopping) return
  try {
    await client.say(activeChannel, reply)
    if (reportActivity) console.info('Commande !' + command.name + ' traitée.')
  } catch (error) {
    console.warn('Réponse dans le chat indisponible :', error.code ?? error.name)
  }
}

client.on('message', (activeChannel, tags, message, self) => {
  if (stopping || self || activeChannel.toLowerCase() !== '#' + channel ||
    (rehearsalAccount && tags['user-id'] !== rehearsalAccount)) return
  const command = parseSeasonCommand(message)
  if (!command) return
  const task = respond(activeChannel, tags, command)
  pending.add(task)
  void task.then(() => pending.delete(task), () => pending.delete(task))
})

async function syncAdmin() {
  try {
    if (!await instance.check() || stopping) return
    const settings = await admin.settings(true)
    current = chatSettings(settings)
    const connected = client.readyState() === 'OPEN'
    if (!stopping && !rehearsalAccount && connected && !eventEngine && !current.maintenance) {
      try {
        eventEngine = await startSeasonEvents({
          client, pool, cards, channel, botLogin: process.env.TWITCH_BOT_USERNAME,
          token: process.env.TWITCH_BOT_OAUTH_TOKEN, chattersToken: process.env.TWITCH_CHATTERS_TOKEN,
          admins: new Set((process.env.SEASON_EVENT_ADMIN_TWITCH_IDS ?? '').split(/[\s,]+/).filter(Boolean)),
          automatic: current.automatic,
        })
      } catch (error) {
        console.warn('Événements Twitch indisponibles :', error.code ?? error.name)
      }
    }
    if (stopping) {
      eventEngine?.configure({ automatic: false, paused: true })
      return
    }
    eventEngine?.configure({ automatic: current.automatic, paused: current.maintenance })
    const events = Boolean(connected && eventEngine && !current.maintenance)
    await admin.report({ connected, rehearsal: Boolean(rehearsalAccount), events, ...current })
    if (settings && !rehearsalAccount) await admin.expireRequests()
  } catch (error) {
    console.warn('Synchronisation de l’administration indisponible :', error.code ?? error.name)
  } finally {
    if (!stopping) adminTimer = setTimeout(() => { adminSync = syncAdmin() }, 30_000)
  }
}

// An admin switched something (migration 026): read the settings now rather than at the next
// 30-second check, after any check already running.
function resyncAdmin() {
  if (stopping) return
  clearTimeout(adminTimer)
  adminSync = Promise.resolve(adminSync).catch(() => {}).then(() => {
    if (stopping) return
    clearTimeout(adminTimer)
    return syncAdmin()
  })
}

const activeRequests = new Set()
function dispatchManualEvent(id) {
  if (stopping || activeRequests.has(id)) return
  activeRequests.add(id)
  const task = admin.dispatch(id, async event => {
    const settings = await admin.settings(true)
    if (!eventEngine || !settings || settings.maintenance || stopping || client.readyState() !== 'OPEN' || !await instance.check()) {
      throw Error('Twitch events unavailable')
    }
    return eventEngine.runManualEvent(event)
  }).catch(error => console.warn('Déclenchement manuel indisponible :', error.code ?? error.name))
  pending.add(task)
  void task.finally(() => { activeRequests.delete(id); pending.delete(task) })
}

export function stopSeasonBot() {
  if (shutdown) return shutdown
  stopping = true
  clearTimeout(adminTimer)
  eventEngine?.configure({ automatic: false, paused: true })
  shutdown = (async () => {
    try {
      await Promise.allSettled([client.disconnect(), stopRewards?.(), adminSync, ...pending])
      if (await instance.check()) {
        await admin.report({
          ...current, connected: false, rehearsal: Boolean(rehearsalAccount), events: false,
        }).catch(() => {})
      }
    } finally {
      try { await pool.end() } finally { await instance.close() }
    }
  })()
  return shutdown
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => void stopSeasonBot().finally(() => process.exit(0)))
}

try {
  await pool.query("DELETE FROM collector.chat_command_receipts WHERE handled_at < now() - interval '7 days'")
  if (!await instance.check() || stopping) throw Error('Bot lock unavailable')
  await client.connect()
  const announceTemple = createTempleAnnouncer({
    pool, say: line => client.say(channel, line), canRun: () => !stopping && client.readyState() === 'OPEN',
  })
  // A player saw a T0 in their opening on the site: the chat hears of it (opening-reactions.mjs).
  const announceOpening = createOpeningAnnouncer({
    pool, names, say: line => client.say(channel, line), canRun: () => !stopping && client.readyState() === 'OPEN',
  })
  if (!rehearsalAccount) await instance.listenForEvents(dispatchManualEvent, announceTemple, resyncAdmin, announceOpening)
  if (rehearsalAccount) console.info('Private rehearsal enabled: only the configured Twitch account may claim packs or orbs')
  adminSync = syncAdmin()
  if (rewardId && !rehearsalAccount && !stopping) {
    stopRewards = startDailyRewards({
      pool, rewardId, channelId: process.env.TWITCH_CHANNEL_ID, token: process.env.TWITCH_USER_TOKEN,
      canRun: () => !stopping,
      announce: (login, packs, event) => client.say(channel, `@${login} ` + (packs
        ? boostersReady(packs, event, true)
        : wording('bot.boosters.rewardQuotaUsed'))),
    })
  }
} catch (error) {
  await stopSeasonBot().catch(() => {})
  throw error
}
