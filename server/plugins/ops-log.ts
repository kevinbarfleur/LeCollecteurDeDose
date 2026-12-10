import { randomUUID } from 'node:crypto'
import type { H3Event } from 'h3'

// Every game operation of the site in the operations log (server/utils/opsLog.ts, read in the admin's
// bot tab): each write to /api/sets (the Altar, the Temple, the Marché, the openings, the ascendancies,
// the admin), and any read that failed, with who did it, how long it took, and the error's code. A
// refusal the game expects (4xx) is a warning; a failure (5xx) an error, with its SQL code if any.

const SOURCES: [RegExp, string][] = [
  [/^\/api\/sets\/(corrupt|altar-outcome|ritual)/, 'vaals'],
  [/^\/api\/sets\/temple/, 'temple'],
  [/^\/api\/sets\/trades/, 'market'],
  [/^\/api\/sets\/openings/, 'openings'],
  [/^\/api\/sets\/(ascendancies|gambler|explorer)/, 'ascendancies'],
  [/^\/api\/sets\/admin/, 'admin'],
]
const sourceOf = (path: string) => SOURCES.find(([pattern]) => pattern.test(path))?.[1] ?? 'site'

type Failure = { status: number, message: string, code?: string }
declare module 'h3' {
  interface H3EventContext { opsLog?: { start: number, requestId: string, logged?: boolean } }
}

/** One line for one request, written once: from the error hook when it threw, else after the response. */
async function record(event: H3Event, status: number, failure?: Failure) {
  const state = event.context.opsLog
  if (!state || state.logged) return
  if (event.method === 'GET' && status < 500) return
  state.logged = true
  const path = event.path.split('?')[0]!
  const session = await getUserSession(event).catch(() => null) as { user?: { login?: string } } | null
  const failed = status >= 500
  const refused = status >= 400 && !failed
  const code = failure?.code
  const written = writeOpsLog({
    level: failed ? 'error' : refused ? 'warn' : 'info',
    source: sourceOf(path),
    actor: session?.user?.login ?? null,
    message: `${event.method} ${path} · ${status}${failure ? ` · ${failure.message}` : ''}`,
    durationMs: performance.now() - state.start,
    requestId: state.requestId,
    signature: failed || refused ? `${path.replace(/\/[0-9a-f-]{8,}|\/[A-Za-z0-9_-]{20,}/g, '/…')} · ${code ?? status}` : null,
    context: { route: path, method: event.method, status, ...(code ? { code } : {}) },
  })
  // Kept alive past the response where the platform allows it (Vercel's waitUntil)
  event.waitUntil?.(written)
  await written
}

export default defineNitroPlugin(nitro => {
  nitro.hooks.hook('request', event => {
    if (!event.path.startsWith('/api/sets/')) return
    const header = getHeader(event, 'x-request-id')
    event.context.opsLog = { start: performance.now(), requestId: header && /^[\w-]{6,80}$/.test(header) ? header : randomUUID() }
  })

  // A request that threw never reaches afterResponse (live check of December 10, 2026): its line is
  // written here, with the error's status and code
  nitro.hooks.hook('error', async (error, { event }) => {
    if (!event?.context.opsLog) return
    const cause = (error as { cause?: { code?: string } }).cause
    const own = error as { statusCode?: number, statusMessage?: string, message?: string, code?: string }
    await record(event, own.statusCode ?? 500, { status: own.statusCode ?? 500, message: own.statusMessage || own.message || 'error', code: own.code ?? cause?.code })
  })

  nitro.hooks.hook('afterResponse', event => record(event, getResponseStatus(event)))
})
