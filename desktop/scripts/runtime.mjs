import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseEnv } from 'node:util'

const settings = [
  'DATABASE_URL', 'TWITCH_BOT_USERNAME', 'TWITCH_BOT_OAUTH_TOKEN', 'TWITCH_BOT_ENV_FILE',
  'TWITCH_CHANNEL_NAME', 'TWITCH_CHANNEL_ID', 'TWITCH_USER_TOKEN', 'TWITCH_CHATTERS_TOKEN',
  'TWITCH_DAILY_REWARD_ID', 'BOOSTER_CHAT_ENABLED', 'VAAL_CHAT_ENABLED', 'SEASON_CHAT_EVENTS_ENABLED',
  'SEASON_CHAT_TEST_TWITCH_ID', 'SEASON_EVENT_ADMIN_TWITCH_IDS', 'SEASON_CHAT_BOT_LOGINS',
]
let shutdown
let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  if (shutdown) await Promise.race([shutdown().catch(() => {}), delay(3200)])
  process.exit(0)
}

process.stdin.once('end', () => void stop())
process.stdin.resume()

try {
  const filename = process.argv[2]
  if (!filename) throw new Error('Fichier de configuration manquant.')
  const values = parseEnv(await readFile(filename, 'utf8'))
  for (const key of settings) {
    delete process.env[key]
    if (values[key]) process.env[key] = values[key]
  }
  if (process.env.TWITCH_BOT_ENV_FILE) {
    process.env.TWITCH_BOT_ENV_FILE = resolve(dirname(filename), process.env.TWITCH_BOT_ENV_FILE)
  }
  process.env.COLLECTEUR_BOT_ACTIVITY = '1'
  const bot = await import('./twitch-bot/sets.mjs')
  shutdown = bot.stopSeasonBot
} catch (error) {
  const missing = /^Missing ([A-Z_]+)$/.exec(error.message)
  const code = error.code ?? error.name
  if (missing && settings.includes(missing[1])) {
    console.error('Réglage manquant dans la configuration : ' + missing[1])
  } else if (['EACCES', 'ENOENT'].includes(code)) {
    console.error('Fichier de configuration ou fichier Twitch référencé introuvable.')
  } else {
    console.error('Démarrage du bot impossible (' + (/^[A-Za-z0-9_]+$/.test(code) ? code : 'erreur inconnue') + ').')
  }
  process.exit(1)
}
