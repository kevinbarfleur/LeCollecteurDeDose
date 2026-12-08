import type { H3Event } from 'h3'
import { createRemoteJWKSet, jwtVerify } from 'jose'

export const twitchIssuer = 'https://id.twitch.tv/oauth2'
const verifyKeys = createRemoteJWKSet(new URL(`${twitchIssuer}/keys`))

export function seasonTwitch(event: H3Event) {
  const config = useRuntimeConfig(event)
  const { clientId, redirectURL } = config.oauth.twitch
  if (!config.public.cardSets || !config.public.setsTwitchLogin || !clientId || !redirectURL ||
    !process.env.DATABASE_URL || (process.env.NUXT_SESSION_PASSWORD?.length ?? 0) < 32) {
    throw createError({ statusCode: 503, statusMessage: wording('auth.errors.twitchNotConfigured') })
  }
  return { clientId, callback: new URL(redirectURL) }
}

export function twitchCookie(callback: URL) {
  return callback.protocol === 'https:' ? '__Host-collector-twitch' : 'collector-twitch'
}

export async function recordSeasonTwitchAccount(user: { id: string; login: string }) {
  await seasonDb().query('SELECT collector.record_season_twitch_account($1,$2)', [user.id, user.login])
    .catch(error => console.warn('Twitch account directory unavailable:', error.code ?? error.name))
}

export async function verifyTwitchIdentity(token: string, clientId: string, nonce: string) {
  const { payload } = await jwtVerify(token, verifyKeys, {
    issuer: twitchIssuer,
    audience: clientId,
    algorithms: ['RS256'],
    requiredClaims: ['sub', 'exp', 'iat', 'nonce'],
    maxTokenAge: '10m',
    clockTolerance: 10,
  })
  if (payload.nonce !== nonce || (payload.azp !== undefined && payload.azp !== clientId) ||
    typeof payload.sub !== 'string' || !/^\d+$/.test(payload.sub)) {
    throw new Error('Invalid Twitch identity')
  }
  const displayName = typeof payload.preferred_username === 'string' && payload.preferred_username.trim()
    ? payload.preferred_username : `Twitch ${payload.sub}`
  const avatar = typeof payload.picture === 'string' && payload.picture.startsWith('https://static-cdn.jtvnw.net/')
    ? payload.picture : ''
  return { id: payload.sub, login: displayName.toLowerCase(), displayName, avatar }
}
