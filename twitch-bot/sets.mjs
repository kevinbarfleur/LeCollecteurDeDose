// Local entry point of the season's bot.
import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import tmi from 'tmi.js'
import pg from 'pg'
import { startDailyRewards } from './daily-reward.mjs'
import { startSeasonEvents } from './season-events.mjs'
import { createSeasonAdminRuntime } from './season-admin-runtime.mjs'
import { acquireSeasonBotInstance } from './season-bot-instance.mjs'
import { databaseConnection } from './database-address.mjs'
import { parseSeasonCommand, runSeasonChatCommand } from './season-chat-commands.mjs'
import { createTempleAnnouncer, templeSite } from './season-temple.mjs'
import { boostersReady } from './chat-boosters.mjs'
import { botVersion, createOpsLog, errorCode } from './ops-log.mjs'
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
const pool = new pg.Pool({
  ...databaseConnection(process.env.DATABASE_URL), max: 3, idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000, query_timeout: 12000,
})
pool.on('error', error => console.warn('Connexion à la base interrompue :', error.code ?? error.name))
const admin = createSeasonAdminRuntime(pool)
// Everything the bot does, for the admin's bot tab (ops-log.mjs). Ready before the lock, so that a start
// refused because the bot runs on another PC is written down too.
const ops = createOpsLog(pool)
const seconds = ms => Math.round(Number(ms ?? 0) / 1000)
// The bot's hold on its channel (season-bot-instance.mjs). A dropped connection is taken back on its
// own; meanwhile the bot stays in the chat but does nothing (`instance.owns()`). It only stops when
// another bot, alive, holds the channel.
let instance
try {
  instance = await acquireSeasonBotInstance(process.env.DATABASE_URL, channel, holder => {
    console.error(holder?.host
      ? `Bot handed over: le bot tourne désormais sur le PC « ${holder.host} ». Arrêt ici.`
      : 'Bot handed over: un autre bot tient la chaîne. Arrêt ici.')
    void ops.error({ source: 'bot', message: holder?.host ? wording('bot.log.lockLostTo', { host: holder.host }) : wording('bot.log.lockLost'),
      signature: wording('bot.log.signatures.lockLost'), context: holder })
    // Not a failure of this PC: the bot runs elsewhere (desktop/scripts/runtime.mjs reads the exit code).
    void stopSeasonBot().finally(() => process.exit(0))
  }, {
    dropped: code => {
      console.warn('Connexion du verrou coupée :', code)
      void ops.warn({ source: 'bot', message: wording('bot.log.lockDropped', { code }), signature: wording('bot.log.signatures.lockDropped'), context: { code } })
    },
    // Every try is logged at first, then one in ten: a PC asleep for an hour must not fill the journal.
    retrying: (code, attempt) => {
      if (attempt <= 5 || attempt % 10 === 0) void ops.warn({ source: 'bot', message: wording('bot.log.lockRetrying', { code, attempt }), context: { code, attempt } })
    },
    retaken: attempts => void ops.info({ source: 'bot', message: wording('bot.log.lockRetaken', { attempts }), context: { attempts } }),
    // A former session of this bot, a former run of this PC, or a bot silent for a minute held the lock:
    // closed on the server to free it.
    cleared: holder => {
      console.warn('Verrou libéré :', holder.reason, holder.host ?? '')
      void ops.warn({ source: 'bot', message: wording(`bot.log.lockCleared.${holder.reason}`, { host: holder.host ?? '?', seconds: seconds(holder.silentMs) }),
        signature: holder.reason === 'silent' ? wording('bot.log.signatures.takeover') : null, context: holder })
    },
  }, { version: botVersion })
} catch (error) {
  if (error.code === 'BOT_ALREADY_RUNNING') {
    await ops.warn({ source: 'bot', message: error.holder?.host ? wording('bot.log.startRefused', { host: error.holder.host }) : wording('bot.log.startRefusedUnknown'),
      signature: wording('bot.log.signatures.startRefused'), context: error.holder ?? null })
  }
  await pool.end().catch(() => {})
  throw error
}
let connectedSince = null
const listening = { events: false, temple: false, settings: false, openings: false }
// Each message to the chat is counted, for the rate Twitch allows
const sayToChat = client.say.bind(client)
client.say = (...args) => { ops.sent(); return sayToChat(...args) }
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
  if (!self || stopping) return
  console.info(`Twitch chat connected: ${username} joined #${channel}`)
  connectedSince = new Date()
  void ops.info({ source: 'twitch', message: wording('bot.log.connected', { channel }), context: { account: username, version: botVersion } })
})
client.on('disconnected', reason => {
  if (stopping) return
  console.warn('Twitch chat disconnected:', reason)
  connectedSince = null
  void ops.error({ source: 'twitch', message: wording('bot.log.disconnected', { reason }), signature: wording('bot.log.signatures.disconnected'), context: { reason: String(reason) } })
})
client.on('reconnect', () => { if (!stopping) void ops.warn({ source: 'twitch', message: wording('bot.log.reconnecting') }) })
client.on('notice', (activeChannel, code, text) => {
  if (!code?.startsWith('msg_')) return
  console.warn('Twitch chat notice:', activeChannel, code)
  void ops.warn({ source: 'twitch', message: wording('bot.log.refused', { code }), signature: wording('bot.log.signatures.twitch', { code }), context: { code, text: String(text ?? '').slice(0, 200) } })
})

async function respond(activeChannel, tags, command) {
  if (!await instance.check() || stopping) return
  const start = performance.now()
  const line = { source: command.name, actor: tags.username, requestId: tags.id }
  let reply
  try {
    const settings = chatSettings(await admin.settings())
    if (!stopping) reply = await runSeasonChatCommand(pool, names, tags, command, settings)
  } catch (error) {
    console.error('Commande !' + command.name + ' :', error.code ?? error.name)
    void ops.error({ ...line, message: wording('bot.log.commandFailed', { command: command.name, code: errorCode(error) }), durationMs: performance.now() - start,
      signature: wording('bot.log.signatures.command', { command: command.name, code: errorCode(error) }), context: { command: command.name, args: command.args, code: errorCode(error), error: String(error.message ?? '').slice(0, 300) } })
    return
  }
  if (!reply || stopping || !await instance.check() || stopping) return
  try {
    await client.say(activeChannel, reply)
    if (reportActivity) console.info('Commande !' + command.name + ' traitée.')
    void ops.info({ ...line, message: wording('bot.log.answered', { command: command.name + (command.args ? ' ' + command.args : ''), reply: reply.replace(/^@\S+\s*/, '').slice(0, 160) }), durationMs: performance.now() - start, context: { command: command.name, args: command.args, reply } })
  } catch (error) {
    console.warn('Réponse dans le chat indisponible :', error.code ?? error.name)
    void ops.error({ ...line, source: 'twitch', message: wording('bot.log.replyLost', { command: command.name, code: errorCode(error) }), durationMs: performance.now() - start,
      signature: wording('bot.log.signatures.reply', { code: errorCode(error) }), context: { command: command.name, code: errorCode(error), reply } })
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
          // Nothing while the bot takes its lock back: another bot may hold the channel meanwhile.
          canAct: () => instance.owns() && !stopping,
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
    await admin.report({ connected, rehearsal: Boolean(rehearsalAccount), events, ...current,
      version: botVersion, connectedSince: connected ? connectedSince : null, listeners: listening, messages30s: ops.messages30s() })
    if (settings && !rehearsalAccount) await admin.expireRequests()
  } catch (error) {
    console.warn('Synchronisation de l’administration indisponible :', error.code ?? error.name)
    void ops.warn({ source: 'bot', message: wording('bot.log.syncFailed', { code: errorCode(error) }), signature: wording('bot.log.signatures.sync', { code: errorCode(error) }), context: { code: errorCode(error) } })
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
  const start = performance.now()
  const task = admin.dispatch(id, async event => {
    const settings = await admin.settings(true)
    if (!eventEngine || !settings || settings.maintenance || stopping || client.readyState() !== 'OPEN' || !await instance.check()) {
      throw Error('Twitch events unavailable')
    }
    return eventEngine.runManualEvent(event)
  }).then(result => {
    if (!result) return
    const level = result.status === 'applied' ? 'info' : result.status === 'failed' ? 'error' : 'warn'
    void ops.log({ level, source: 'events', actor: result.target ?? null, requestId: id, durationMs: performance.now() - start,
      message: wording(`bot.log.event.${['applied', 'failed', 'skipped'].includes(result.status) ? result.status : 'other'}`, { scenario: result.scenario, status: result.status }),
      signature: level === 'error' ? wording('bot.log.signatures.event', { code: result.scenario }) : null, context: result })
  }).catch(error => {
    console.warn('Déclenchement manuel indisponible :', error.code ?? error.name)
    void ops.error({ source: 'events', requestId: id, message: wording('bot.log.eventUnavailable', { code: errorCode(error) }), signature: wording('bot.log.signatures.event', { code: errorCode(error) }), context: { code: errorCode(error) } })
  })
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
      await ops.info({ source: 'bot', message: wording('bot.log.stopped'), context: { host: instance.host, instance: instance.instance } })
      if (await instance.check()) {
        // Stopped, the bot still says which version it is (the admin's Bot tab showed none).
        await admin.report({
          ...current, connected: false, rehearsal: Boolean(rehearsalAccount), events: false, version: botVersion,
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
  void ops.purge()
  void ops.info({ source: 'bot', message: wording('bot.log.started', { version: botVersion, host: instance.host }),
    context: { version: botVersion, channel, rehearsal: Boolean(rehearsalAccount), host: instance.host, instance: instance.instance } })
  if (!await instance.check() || stopping) throw Error('Bot lock unavailable')
  await client.connect()
  // Each announcement said in the chat is logged with what it said
  const announcing = source => async line => {
    try {
      await client.say(channel, line)
      void ops.info({ source, message: wording('bot.log.announced', { line: line.slice(0, 200) }), context: { line } })
    } catch (error) {
      void ops.error({ source, message: wording('bot.log.announcementLost', { code: errorCode(error) }), signature: wording('bot.log.signatures.announcement', { code: errorCode(error) }), context: { code: errorCode(error), line } })
      throw error
    }
  }
  const announceTemple = createTempleAnnouncer({
    pool, say: announcing('temple'), canRun: () => !stopping && instance.owns() && client.readyState() === 'OPEN',
  })
  // A player saw a T0 in their opening on the site: the chat hears of it (opening-reactions.mjs).
  const announceOpening = createOpeningAnnouncer({
    pool, names, say: announcing('openings'), canRun: () => !stopping && instance.owns() && client.readyState() === 'OPEN',
  })
  if (!rehearsalAccount) {
    await instance.listenForEvents(dispatchManualEvent, announceTemple, resyncAdmin, announceOpening)
    Object.assign(listening, { events: true, temple: true, settings: true, openings: true })
  }
  if (rehearsalAccount) console.info('Private rehearsal enabled: only the configured Twitch account may claim packs or orbs')
  adminSync = syncAdmin()
  if (rewardId && !rehearsalAccount && !stopping) {
    stopRewards = startDailyRewards({
      pool, rewardId, channelId: process.env.TWITCH_CHANNEL_ID, token: process.env.TWITCH_USER_TOKEN,
      canRun: () => !stopping,
      // The redemptions wait while the bot takes its lock back: another bot may be serving them.
      canAct: () => instance.owns(),
      announce: async (login, packs, event) => {
        const line = `@${login} ` + (packs ? boostersReady(packs, event, true) : wording('bot.boosters.rewardQuotaUsed'))
        try {
          await client.say(channel, line)
          void ops.info({ source: 'rewards', actor: login, requestId: event, message: packs ? wording('bot.log.reward', { count: packs }) : wording('bot.log.rewardQuotaUsed'), context: { packs, line } })
        } catch (error) {
          void ops.error({ source: 'rewards', actor: login, requestId: event, message: wording('bot.log.rewardLost', { code: errorCode(error) }), signature: wording('bot.log.signatures.reward', { code: errorCode(error) }), context: { code: errorCode(error), packs } })
          throw error
        }
      },
    })
  }
} catch (error) {
  await stopSeasonBot().catch(() => {})
  throw error
}
