import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { test as base, expect, type Page } from '@playwright/test'

// The accounts and the guards shared by every scenario.
//
// Accounts: each scenario file owns one or more accounts of the tests (90000010x, e2eN.localhost),
// reset in the database before it runs (support/db.ts). Cookies belong to a host name, so each
// account browses on its own address, as with /auth/dev by hand.
//
// Guards (automatic, on every page of every test): an uncaught error in the page, a console error,
// a request of the site answered 5xx, or a key of the dictionary shown instead of its text fails the
// test, with the list of what happened.

import type { Account } from './accounts'
import { accountsState } from './db'

export { anonymousUrl, testAccount, type Account } from './accounts'

/** Signs `page` in as `account` (development sign-in), then opens `path`. */
export async function signIn(page: Page, account: Account, path = '/') {
  await page.goto(account.url(`/auth/dev?as=${account.id}&to=${encodeURIComponent(path)}`))
  // Signed in once the page has left the sign-in route (it may then redirect on its own: /temple
  // goes to the live session).
  await page.waitForURL(url => !url.pathname.startsWith('/auth/'))
}

// Noise that is not the site's: browser extensions, the dev server's own reconnection, fonts.
const IGNORED_CONSOLE = [
  /\[vite\]/i, /\[nuxt\] \[request error\]/i, /fonts\.(googleapis|gstatic)\.com/, /favicon/,
  /Download the Vue Devtools/, /\[Vue warn\]: Hydration/i, /Hydration (node|text|class|attribute|style|children) mismatch/i,
  /WebGL/, /GL_/, /GPU stall/, /Automatic fallback to software WebGL/,
]
// A page whose server HTML differs from the browser's: a real defect (a flicker, a text that
// changes), but not one that stops a player. Noted as a warning on the test, never a failure.
const HYDRATION = /Hydration (completed but contains mismatches|.*mismatch)/i
const SERVER_LOG = new URL('../.results/server.log', import.meta.url)
// A raw key of the dictionary on screen (`temple.door.title`): a namespace of the dictionary (one
// per file of i18n/locales/fr), then at least two segments.
const namespaces = readdirSync(new URL('../../../i18n/locales/fr/', import.meta.url)).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5))
const RAW_KEY = new RegExp(String.raw`\b(?:${namespaces.join('|')})\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_.-]+\b`)

type Guard = {
  problems: string[]
  /** Lets a known, harmless message through, for one test. */
  allow: (pattern: RegExp) => void
  /** Puts another page (of another context, another account) under the same guards. */
  watch: (page: Page) => void
}

export const test = base.extend<{ guard: Guard }>({
  guard: [async ({ page }, use, testInfo) => {
    const problems: string[] = []
    const allowed: RegExp[] = []
    const watched: Page[] = []
    const hydration = new Set<string>()
    const record = (text: string) => { if (!allowed.some(pattern => pattern.test(text))) problems.push(text) }
    const rawKey = async (target: Page) => {
      const text = await target.locator('body').innerText({ timeout: 2000 }).catch(() => '')
      const key = text.match(RAW_KEY)
      if (key) record(`Clé du dictionnaire affichée telle quelle : ${key[0]} (${target.url()})`)
    }
    const watch = (target: Page) => {
      watched.push(target)
      target.on('pageerror', error => record(`Erreur dans la page : ${error.message}`))
      target.on('console', message => {
        if (message.type() !== 'error') return
        const text = message.text()
        if (IGNORED_CONSOLE.some(pattern => pattern.test(text))) return
        if (HYDRATION.test(text)) { hydration.add(new URL(target.url()).pathname); return }
        record(`Console : ${text.slice(0, 300)}`)
      })
      target.on('response', response => {
        if (response.status() >= 500 && /localhost|127\.0\.0\.1/.test(response.url())) record(`HTTP ${response.status()} : ${response.url()}`)
      })
      target.on('load', () => { void rawKey(target) })
    }
    watch(page)
    const logStart = existsSync(SERVER_LOG) ? statSync(SERVER_LOG).size : 0
    await use({ problems, allow: pattern => allowed.push(pattern), watch })
    if (testInfo.status !== testInfo.expectedStatus || problems.length) {
      // What the server said during the test, and where the accounts of the tests stand now.
      if (existsSync(SERVER_LOG)) {
        const lines = readFileSync(SERVER_LOG).subarray(logStart).toString('utf8').split('\n')
          .filter(line => line && !/SECURITY WARNING|libpq|sslmode|pg-connection-string|To prepare for this change|trace-warnings/.test(line))
        await testInfo.attach('serveur', { body: lines.slice(-400).join('\n') || '(rien)', contentType: 'text/plain' })
      }
      await testInfo.attach('base', { body: JSON.stringify(await accountsState().catch(error => ({ error: String(error) })), null, 2), contentType: 'application/json' })
    }
    // One last look at every page as the test left it.
    for (const target of watched) if (!target.isClosed()) await rawKey(target)
    if (hydration.size) testInfo.annotations.push({ type: 'hydratation', description: [...hydration].join(', ') })
    if (problems.length) {
      await testInfo.attach('problèmes', { body: problems.join('\n'), contentType: 'text/plain' })
      expect(problems, 'La page ne doit montrer ni erreur, ni requête en échec, ni clé brute').toEqual([])
    }
  }, { auto: true }],
})

export { expect }
