import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import { EncryptJWT, jwtDecrypt } from 'jose'

const flowType = 'collector-desktop-flow'
const ticketType = 'collector-desktop-ticket'
const flowLifetime = 600
const ticketLifetime = 120
const proofPattern = /^[A-Za-z0-9_-]{43}$/
const tokenPattern = /^[A-Za-z0-9_-]+\.\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/
const desktopScheme = 'collecteur-admin://session'

type DesktopUser = { id: string; login: string; displayName: string; avatar: string }

function digest(value: string) {
  return createHash('sha256').update(value).digest('base64url')
}

function key() {
  return createHmac('sha256', process.env.NUXT_SESSION_PASSWORD!)
    .update('collector-desktop-auth-v1').digest()
}

function cookieName(callback: URL, purpose: 'proof' | 'browser') {
  const prefix = callback.protocol === 'https:' ? '__Host-' : ''
  return prefix + 'collector-desktop-' + purpose
}

function cookieOptions(callback: URL) {
  return { path: '/', httpOnly: true, secure: callback.protocol === 'https:', sameSite: 'lax' as const }
}

async function seal(type: string, subject: string, lifetime: number, claims = {}) {
  return new EncryptJWT(claims)
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM', typ: type })
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime(lifetime + 's')
    .encrypt(key())
}

async function unseal(value: unknown, type: string, lifetime: number) {
  if (typeof value !== 'string' || value.length > 4096 || !tokenPattern.test(value)) return
  const decoded = await jwtDecrypt(value, key(), {
    typ: type,
    requiredClaims: ['sub', 'iat', 'exp'],
    maxTokenAge: lifetime,
    keyManagementAlgorithms: ['dir'],
    contentEncryptionAlgorithms: ['A256GCM'],
  }).catch(() => undefined)
  return decoded?.payload
}

export function requireDesktopOrigin(event: H3Event, callback: URL) {
  if (getRequestURL(event).origin !== callback.origin) {
    throw createError({ statusCode: 404 })
  }
}

export function clearDesktopProof(event: H3Event, callback: URL) {
  deleteCookie(event, cookieName(callback, 'proof'), { ...cookieOptions(callback), sameSite: 'strict' })
}

export async function beginDesktopAuth(event: H3Event, callback: URL) {
  const proof = randomBytes(32).toString('base64url')
  const flow = await seal(flowType, digest(proof), flowLifetime)
  setCookie(event, cookieName(callback, 'proof'), proof, {
    ...cookieOptions(callback), sameSite: 'strict', maxAge: flowLifetime,
  })
  return flow
}

export async function acceptDesktopBrowser(event: H3Event, callback: URL, flow: unknown) {
  const payload = await unseal(flow, flowType, flowLifetime)
  if (typeof flow !== 'string' || !payload?.exp) return false
  const maxAge = Math.floor(payload.exp - Date.now() / 1000)
  if (maxAge < 1) return false
  setCookie(event, cookieName(callback, 'browser'), flow, { ...cookieOptions(callback), maxAge })
  return true
}

export async function desktopBrowserState(event: H3Event, callback: URL) {
  const flow = getCookie(event, cookieName(callback, 'browser'))
  if (flow && await unseal(flow, flowType, flowLifetime)) return digest(flow)
}

export async function issueDesktopTicket(event: H3Event, callback: URL, state: string, user: DesktopUser) {
  const cookie = cookieName(callback, 'browser')
  const flow = getCookie(event, cookie)
  if (!flow || digest(flow) !== state) return
  const payload = await unseal(flow, flowType, flowLifetime)
  deleteCookie(event, cookie, cookieOptions(callback))
  if (!payload?.sub || !await isSeasonAdmin(event, user.id)) return
  const ticket = await seal(ticketType, payload.sub, ticketLifetime, { user })
  return desktopScheme + '?ticket=' + ticket
}

export async function redeemDesktopTicket(event: H3Event, callback: URL, ticket: unknown) {
  const cookie = cookieName(callback, 'proof')
  const proof = getCookie(event, cookie)
  if (!proof || !proofPattern.test(proof)) return
  const payload = await unseal(ticket, ticketType, ticketLifetime)
  const user = payload?.user as DesktopUser | undefined
  if (!payload?.sub || !proofPattern.test(payload.sub) ||
    !timingSafeEqual(Buffer.from(payload.sub), Buffer.from(digest(proof))) ||
    !user || !await isSeasonAdmin(event, user.id)) return

  await replaceUserSession(event, { user, loggedInAt: Date.now() })
  clearDesktopProof(event, callback)
  return user
}
