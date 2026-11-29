// Local entry point for the Neon card-set season.
import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import tmi from 'tmi.js'
import pg from 'pg'
import { startDailyRewards } from './daily-reward.mjs'

const rewardId = process.env.TWITCH_DAILY_REWARD_ID
if (process.env.TWITCH_BOT_ENV_FILE) {
  const existing = parseEnv(await readFile(process.env.TWITCH_BOT_ENV_FILE, 'utf8'))
  for (const key of ['TWITCH_BOT_USERNAME','TWITCH_BOT_OAUTH_TOKEN','TWITCH_CHANNEL_NAME','TWITCH_CHANNEL_ID','TWITCH_USER_TOKEN']) {
    if (!process.env[key] && existing[key]) process.env[key] = existing[key]
  }
}
const required = ['DATABASE_URL', 'TWITCH_BOT_USERNAME', 'TWITCH_BOT_OAUTH_TOKEN', 'TWITCH_CHANNEL_NAME']
if (rewardId) required.push('TWITCH_CHANNEL_ID','TWITCH_USER_TOKEN')
for (const key of required) if (!process.env[key]) throw Error('Missing ' + key)
const chatBoosters = process.env.BOOSTER_CHAT_ENABLED === undefined ? !rewardId : process.env.BOOSTER_CHAT_ENABLED === 'true'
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
  if (!chatBoosters || self || !tags.id || !tags['user-id'] || !tags.username) return
  const match = /^!booster(?:\s+(all|[1-9]\d?))?$/i.exec(message.trim())
  if (!match) return
  try {
    const count = match[1]?.toLowerCase() === 'all' ? 10 : Math.min(10, Number(match[1] ?? 1))
    const { rows } = await pool.query('SELECT * FROM collector.open_packs($1,$2,$3,$4)',
      [tags.id, tags['user-id'], tags.username, count])
    const summary = rows.length === 0 ? 'Limite atteinte pour aujourd’hui.'
      : rows.length === 5 ? rows.map(row => (names.get(row.uid) ?? row.uid) + (row.foil ? ' ✨' : '')).join(', ')
      : (rows.length / 5) + ' boosters ouverts, ' + rows.filter(row => row.foil).length + ' brillantes.'
    await client.say(channel, '@' + tags.username + ' 📦 ' + summary)
  } catch (error) {
    console.error('Booster request failed:', error.code ?? error.name)
    await client.say(channel, '@' + tags.username + ' Le service de boosters est indisponible.')
  }
})
await client.connect()
console.info('Free booster chat command enabled:', chatBoosters)
if (rewardId) {
  await startDailyRewards({
    pool, rewardId, channelId: process.env.TWITCH_CHANNEL_ID, token: process.env.TWITCH_USER_TOKEN,
    announce: (login, packs) => client.say(process.env.TWITCH_CHANNEL_NAME,
      packs ? `@${login} 📦 ${packs} booster(s) du jour, ${packs * 5} cartes ajoutées à ta collection !`
        : `@${login} Ton quota du jour est épuisé. Tes points ont été remboursés. Prochain lot à minuit (heure de Paris).`)
  })
}
