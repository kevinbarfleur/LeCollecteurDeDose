// Local entry point for the Neon card-set season.
import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import tmi from 'tmi.js'
import pg from 'pg'
import { startDailyRewards } from './daily-reward.mjs'
import { claimDailyChatBoosters } from './chat-boosters.mjs'
import { claimChatVaals } from './chat-vaals.mjs'
import { startSeasonEvents } from './season-events.mjs'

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
const chatBoosters = process.env.BOOSTER_CHAT_ENABLED === undefined ? !rewardId : process.env.BOOSTER_CHAT_ENABLED === 'true'
const chatVaals = process.env.VAAL_CHAT_ENABLED === 'true'
const cards = JSON.parse(await readFile(new URL('../catalog-data/cards.json', import.meta.url), 'utf8'))
const names = new Map(cards.map(card => [card.uid, card.name]))
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10000 })
const client = new tmi.Client({
  identity: { username: process.env.TWITCH_BOT_USERNAME, password: process.env.TWITCH_BOT_OAUTH_TOKEN },
  channels: [process.env.TWITCH_CHANNEL_NAME],
  connection: { secure: true, reconnect: true }
})
client.on('join', (channel, username, self) => {
  if (self) console.info(`Twitch chat connected: ${username} joined ${channel}`)
})
client.on('disconnected', reason => console.warn('Twitch chat disconnected:', reason))
client.on('notice', (channel, code) => {
  if (code?.startsWith('msg_')) console.warn('Twitch chat notice:', channel, code)
})
client.on('message', async (channel, tags, message, self) => {
  if (self || (rehearsalAccount && tags['user-id'] !== rehearsalAccount)) return
  const isVaalClaim = chatVaals && /^!vaals(?:\s|$)/i.test(message.trim())
  if (!isVaalClaim && (!chatBoosters || message.trim().toLowerCase() !== '!booster')) return
  try {
    const reply = isVaalClaim
      ? await claimChatVaals(pool, tags, message)
      : await claimDailyChatBoosters(pool, names, tags, message)
    if (reply) await client.say(channel, reply)
  } catch (error) {
    console.error('Chat claim failed:', error.code ?? error.name)
    await client.say(channel, '@' + tags.username + ' La commande est temporairement indisponible.')
  }
})
await client.connect()
console.info('Free booster chat command enabled:', chatBoosters)
if (rehearsalAccount) console.info('Private rehearsal enabled: only the configured Twitch account may claim packs or orbs')
if (!rehearsalAccount && process.env.SEASON_CHAT_EVENTS_ENABLED === 'true') {
  await startSeasonEvents({
    client, pool, cards, channel: process.env.TWITCH_CHANNEL_NAME, botLogin: process.env.TWITCH_BOT_USERNAME,
    token: process.env.TWITCH_BOT_OAUTH_TOKEN, chattersToken: process.env.TWITCH_CHATTERS_TOKEN,
    admins: new Set((process.env.SEASON_EVENT_ADMIN_TWITCH_IDS ?? '').split(/[\s,]+/).filter(Boolean)),
  }).catch(error => console.warn('Season events are unavailable:', error.code ?? error.name))
}
if (rewardId && !rehearsalAccount) {
  await startDailyRewards({
    pool, rewardId, channelId: process.env.TWITCH_CHANNEL_ID, token: process.env.TWITCH_USER_TOKEN,
    announce: (login, packs) => client.say(process.env.TWITCH_CHANNEL_NAME,
      packs ? `@${login} 📦 ${packs} booster(s) du jour, ${packs * 5} cartes ajoutées à ta collection !`
        : `@${login} Ton quota du jour est épuisé. Tes points ont été remboursés. Prochain lot à minuit (heure de Paris).`)
  })
}
