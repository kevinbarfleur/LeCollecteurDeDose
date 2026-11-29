// Local entry point for the Neon card-set season.
import { readFile } from 'node:fs/promises'
import tmi from 'tmi.js'
import pg from 'pg'

const required = ['DATABASE_URL', 'TWITCH_BOT_USERNAME', 'TWITCH_BOT_OAUTH_TOKEN', 'TWITCH_CHANNEL_NAME']
for (const key of required) if (!process.env[key]) throw Error('Missing ' + key)
const cards = JSON.parse(await readFile(new URL('../catalog-data/cards.json', import.meta.url), 'utf8'))
const names = new Map(cards.map(card => [card.uid, card.name]))
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10000 })
const client = new tmi.Client({
  identity: { username: process.env.TWITCH_BOT_USERNAME, password: process.env.TWITCH_BOT_OAUTH_TOKEN },
  channels: [process.env.TWITCH_CHANNEL_NAME],
  connection: { secure: true, reconnect: true }
})
client.on('message', async (channel, tags, message, self) => {
  if (self || !tags.id || !tags['user-id'] || !tags.username) return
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
