import { open, realpath } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { parseEnv } from 'node:util'

const settings = [
  'DATABASE_URL', 'TWITCH_BOT_USERNAME', 'TWITCH_BOT_OAUTH_TOKEN',
  'TWITCH_CHANNEL_NAME', 'TWITCH_CHANNEL_ID', 'TWITCH_USER_TOKEN', 'TWITCH_CHATTERS_TOKEN',
  'TWITCH_DAILY_REWARD_ID', 'BOOSTER_CHAT_ENABLED', 'VAAL_CHAT_ENABLED', 'SEASON_CHAT_EVENTS_ENABLED',
  'SEASON_CHAT_TEST_TWITCH_ID', 'SEASON_EVENT_ADMIN_TWITCH_IDS', 'SEASON_CHAT_BOT_LOGINS',
]
const inheritedTwitchSettings = [
  'TWITCH_BOT_USERNAME', 'TWITCH_BOT_OAUTH_TOKEN', 'TWITCH_CHANNEL_NAME',
  'TWITCH_CHANNEL_ID', 'TWITCH_USER_TOKEN', 'TWITCH_CHATTERS_TOKEN',
]
const limit = 64 * 1024

async function localEnvironment(filename) {
  const localPath = value => {
    const path = value?.startsWith('\\\\?\\') ? value.slice(4) : value
    if (!/^[a-z]:[\\/]/i.test(path)) throw new Error('Dossier local attendu.')
    return path
  }
  const location = localPath(await realpath(localPath(filename)))
  const file = await open(location, 'r')
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > limit) throw new Error('Configuration trop volumineuse.')
    const buffer = Buffer.alloc(limit + 1)
    const { bytesRead } = await file.read(buffer)
    if (bytesRead > limit) throw new Error('Configuration trop volumineuse.')
    return parseEnv(buffer.toString('utf8', 0, bytesRead))
  } finally {
    await file.close()
  }
}

async function importSettings(filename) {
  const values = await localEnvironment(filename)
  if (values.TWITCH_BOT_ENV_FILE) {
    const reference = resolve(dirname(filename), values.TWITCH_BOT_ENV_FILE)
    const provider = await localEnvironment(reference).catch(() => ({}))
    for (const key of inheritedTwitchSettings) {
      if (!values[key] && provider[key]) values[key] = provider[key]
    }
  }
  const selected = Object.fromEntries(settings.filter(key => values[key]).map(key => [key, values[key]]))
  process.stdout.write(JSON.stringify(selected))
}

function readStartupSettings() {
  return new Promise((ready, fail) => {
    const input = createInterface({ input: process.stdin, crlfDelay: Infinity })
    input.once('line', line => {
      try {
        if (line.length > limit) throw new Error('Configuration trop volumineuse.')
        ready(JSON.parse(line))
      } catch (error) {
        fail(error)
      } finally {
        input.close()
        process.stdin.resume()
      }
    })
    input.once('close', () => fail(new Error('Configuration du bot indisponible.')))
  })
}

// The app names the bot's account itself; a token from another account would join the chat under
// that other name, so the bot refuses to start and says which account the token belongs to. Twitch
// unreachable is not a reason to refuse: the chat connection will tell.
async function checkTokenOwner(login, token) {
  let answer
  try {
    answer = await fetch('https://id.twitch.tv/oauth2/validate', {
      headers: { Authorization: `OAuth ${String(token ?? '').replace(/^oauth:/, '')}` },
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    return
  }
  if (answer.status === 401) {
    console.error('Jeton du bot refusé par Twitch (expiré ou révoqué). Colle un nouveau jeton du compte ' + login + '.')
    process.exit(1)
  }
  if (!answer.ok) return
  const owner = String((await answer.json().catch(() => ({}))).login ?? '').toLowerCase()
  if (owner && owner !== String(login).toLowerCase()) {
    console.error('Ce jeton appartient au compte ' + owner + ', pas à ' + login + '. Colle un jeton du compte ' + login + '.')
    process.exit(1)
  }
}

let shutdown
let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  if (shutdown) await Promise.race([shutdown().catch(() => {}), delay(3200)])
  process.exit(0)
}

if (process.argv[2] === '--read-settings') {
  try { await importSettings(process.argv[3]) } catch { process.exitCode = 1 }
} else {
  await run()
}

async function run() {
  try {
    process.stdin.once('end', () => void stop())
    const values = await readStartupSettings()
    delete process.env.TWITCH_BOT_ENV_FILE
    for (const key of settings) {
      delete process.env[key]
      if (values[key]) process.env[key] = values[key]
    }
    process.env.COLLECTEUR_BOT_ACTIVITY = '1'
    await checkTokenOwner(values.TWITCH_BOT_USERNAME, values.TWITCH_BOT_OAUTH_TOKEN)
    const bot = await import('./twitch-bot/sets.mjs')
    shutdown = bot.stopSeasonBot
  } catch (error) {
    const missing = /^Missing ([A-Z_]+)$/.exec(error.message)
    const code = error.code ?? error.name
    if (code === 'BOT_ALREADY_RUNNING') {
      console.error('Un bot est déjà actif sur cette chaîne. Arrête l’autre instance avant de réessayer.')
    } else if (missing && settings.includes(missing[1])) {
      console.error('Réglage manquant dans la configuration : ' + missing[1])
    } else if (['EACCES', 'ENOENT'].includes(code)) {
      console.error('Configuration du bot indisponible.')
    } else {
      console.error('Démarrage du bot impossible (' + (/^[A-Za-z0-9_]+$/.test(code) ? code : 'erreur inconnue') + ').')
    }
    process.exit(1)
  }
}
