// The exiles' Twitch pictures, for the ladder (its rows, its steles). Twitch is asked only for the
// accounts the cache lacks or has kept too long (collector.twitch_avatars, db/neon/040), a hundred at
// a time, with the site's own application (no player signs anything). The ladder never waits long:
// past a few seconds, or when Twitch fails, it shows what the cache has, and the initials elsewhere.
import type { Pool } from 'pg'

const FRESH_MS = 3 * 24 * 3600_000
const WAIT_MS = 3500
const LOGIN = /^[a-z0-9_]{1,25}$/

export type AvatarAccount = { id: string | null, login: string }

/** The cache's key of an account: its Twitch id, or its login for a name no account holds today. */
export const avatarKey = (account: AvatarAccount) => account.id ? `id:${account.id}` : `login:${account.login.toLowerCase()}`

let appToken: { value: string, expires: number } | null = null
async function token(clientId: string, clientSecret: string) {
  if (appToken && Date.now() < appToken.expires) return appToken.value
  const response = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST', body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'client_credentials' }),
    signal: AbortSignal.timeout(WAIT_MS), redirect: 'error',
  })
  if (!response.ok) throw Error(`Twitch application token HTTP ${response.status}`)
  const grant = await response.json() as { access_token: string, expires_in: number }
  appToken = { value: grant.access_token, expires: Date.now() + Math.max(60, grant.expires_in - 300) * 1000 }
  return appToken.value
}

/** Asks Twitch for these accounts; every key asked gets an answer, null when Twitch knows none. */
async function askTwitch(keys: string[]) {
  const { clientId, clientSecret } = useRuntimeConfig().oauth.twitch
  if (!clientId || !clientSecret) return null
  const bearer = await token(clientId, clientSecret)
  const found = new Map<string, string | null>(keys.map(key => [key, null]))
  const chunks = Array.from({ length: Math.ceil(keys.length / 100) }, (_, index) => keys.slice(index * 100, index * 100 + 100))
  await Promise.all(chunks.map(async chunk => {
    const url = new URL('https://api.twitch.tv/helix/users')
    for (const key of chunk) {
      const [kind, value] = key.split(':') as ['id' | 'login', string]
      url.searchParams.append(kind, value)
    }
    const response = await fetch(url, { headers: { Authorization: `Bearer ${bearer}`, 'Client-Id': clientId }, signal: AbortSignal.timeout(WAIT_MS), redirect: 'error' })
    if (response.status === 401) appToken = null
    if (!response.ok) throw Error(`Twitch users HTTP ${response.status}`)
    const { data } = await response.json() as { data: { id: string, login: string, profile_image_url: string }[] }
    for (const user of data) {
      const url = user.profile_image_url?.startsWith('https://static-cdn.jtvnw.net/') ? user.profile_image_url : null
      if (found.has(`id:${user.id}`)) found.set(`id:${user.id}`, url)
      if (found.has(`login:${user.login}`)) found.set(`login:${user.login}`, url)
    }
  }))
  return found
}

/** The pictures of these accounts, by avatarKey(); an account without one is absent. */
export async function twitchAvatars(db: Pool, accounts: AvatarAccount[]) {
  const keys = [...new Set(accounts.filter(account => account.id ? /^\d{1,20}$/.test(account.id) : LOGIN.test(account.login.toLowerCase())).map(avatarKey))]
  const pictures = new Map<string, string>()
  if (!keys.length) return pictures
  const fresh = new Set<string>()
  try {
    const { rows } = await db.query<{ account: string, url: string | null, fresh: boolean }>(
      'SELECT account,url,fetched_at > now() - $2::interval AS fresh FROM collector.twitch_avatars WHERE account = ANY($1)', [keys, `${FRESH_MS / 1000} seconds`])
    for (const row of rows) {
      if (row.url) pictures.set(row.account, row.url)
      if (row.fresh) fresh.add(row.account)
    }
  } catch (error) {
    console.warn('[avatars] cache unavailable:', (error as { code?: string }).code ?? error)
    return pictures
  }
  const missing = keys.filter(key => !fresh.has(key))
  // The tests' build never calls Twitch: its accounts are not real ones, their pictures are seeded
  if (!missing.length || import.meta.e2e) return pictures
  try {
    const found = await askTwitch(missing)
    if (!found) return pictures
    for (const [key, url] of found) {
      if (url) pictures.set(key, url)
      else pictures.delete(key)
    }
    await db.query(`INSERT INTO collector.twitch_avatars(account,url,fetched_at)
      SELECT a.account, a.url, now() FROM unnest($1::text[], $2::text[]) AS a(account,url)
      ON CONFLICT (account) DO UPDATE SET url=EXCLUDED.url, fetched_at=EXCLUDED.fetched_at`,
    [[...found.keys()], [...found.values()]])
  } catch (error) {
    // Twitch slow or down: the ladder keeps what the cache had, and asks again next time
    console.warn('[avatars] Twitch unavailable:', error instanceof Error ? error.message : error)
  }
  return pictures
}
