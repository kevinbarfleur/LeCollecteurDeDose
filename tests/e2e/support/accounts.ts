// The accounts of the tests (9000001xx): each signs in on its own address, e2eN.localhost, because
// cookies belong to a host name. /auth/dev knows them; support/db.ts resets them.

export const port = Number(process.env.E2E_PORT ?? 3100)

export type Account = { id: string, login: string, host: string, url: (path?: string) => string }

export function testAccount(index: number): Account {
  const host = `e2e${index}.localhost:${port}`
  return { id: `9000001${String(index).padStart(2, '0')}`, login: `e2e_${index}`, host, url: (path = '/') => `http://${host}${path}` }
}

export const anonymousUrl = (path = '/') => `http://127.0.0.1:${port}${path}`

/** Read only: set up once before the run (support/global-setup.ts), for the tour of the pages. */
export const READER = testAccount(1)
/** An admin of the season (not the owner): also the host of the Temple in its scenario. */
export const ADMIN = testAccount(8)
/** An admin of its own for the bot's cockpit (bot-cockpit.spec.ts), reset before each of its tests. */
export const COCKPIT_ADMIN = testAccount(11)
/** A player with a collection archived in season 1 (ladder.spec.ts), reset before its tests. */
export const SEASONS = testAccount(12)
