import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { COCKPIT_ADMIN as ADMIN } from './support/accounts'
import { query, resetPlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The bot's cockpit (components/admin/bot/): its box at the top of the sidebar and its banner on the
// bot's tab. In the desktop app the page drives the bot of its PC through the app's commands
// (desktop/src-tauri/src/main.rs: desktop_bot, desktop_bot_start, desktop_bot_stop,
// desktop_bot_configure); here a stand-in app answers them as the real one does, the same process
// states and console lines. The lease of the bot holding the channel (db/neon/035) is the database's.

const THIS_PC = 'PC-DE-TEST'
const OTHER_PC = 'BUREAU-COLLEGUE'
const CHANNEL = 'e2e_cockpit'

/** A stand-in for the desktop app: the commands, a bot process that starts, runs and stops. */
async function standInApp(page: Page, { configured = true, failsWith }: { configured?: boolean, failsWith?: string } = {}) {
  await page.addInitScript(({ thisPc, channel, configured, failsWith }) => {
    let id = 0
    const logs: { id: number, at: number, level: string, message: string }[] = []
    const say = (level: string, message: string) => logs.push({ id: ++id, at: Date.now(), level, message })
    const bot = { phase: 'stopped', running: false, channel: configured ? channel : null }
    const calls: string[] = []
    Object.assign(window, { __standIn: { bot, calls, say } })
    Object.defineProperties(window, {
      __COLLECTEUR_BOT_PANEL__: { value: true },
      __COLLECTEUR_BOT_CONTROLS__: { value: 2 },
      __TAURI__: { value: { core: { invoke: async (command: string, args?: { after?: number | null }) => {
        calls.push(command)
        if (command === 'desktop_bot') {
          const after = args?.after ?? 0
          return { phase: bot.phase, channel: bot.channel, running: bot.running, host: thisPc, oldest_id: logs[0]?.id ?? null, logs: logs.filter(line => line.id > after) }
        }
        if (command === 'desktop_bot_start') {
          if (!bot.channel) throw 'Configure le bot dans Bot et commandes.'
          Object.assign(bot, { phase: 'starting', running: true })
          say('info', 'Démarrage du bot local.')
          setTimeout(() => {
            if (failsWith) {
              say('warning', failsWith)
              say('error', 'Le processus du bot s’est arrêté.')
              Object.assign(bot, { phase: 'failed', running: false })
              return
            }
            say('info', 'Chat Twitch connecté · lecollecteurdedose joined #' + channel)
            bot.phase = 'online'
          }, 1200)
          return null
        }
        if (command === 'desktop_bot_stop') {
          bot.phase = 'stopping'
          say('info', 'Arrêt du bot demandé.')
          setTimeout(() => { Object.assign(bot, { phase: 'stopped', running: false }); say('info', 'Bot arrêté.') }, 900)
          return null
        }
        if (command === 'desktop_bot_configure') return null
        throw 'unknown command'
      } } } },
    })
  }, { thisPc: THIS_PC, channel: CHANNEL, configured, failsWith })
}

const lease = (host: string, silentSeconds: number) => query(`INSERT INTO collector.bot_lease (channel, instance, seat, host, version, pid, heartbeat_at, acquired_at)
  VALUES ($1, $2, $3, $4, '0.4.18', 1, now() - make_interval(secs => $5), now() - interval '38 minutes')
  ON CONFLICT (channel) DO UPDATE SET instance = EXCLUDED.instance, seat = EXCLUDED.seat, host = EXCLUDED.host, heartbeat_at = EXCLUDED.heartbeat_at, acquired_at = EXCLUDED.acquired_at`,
  [CHANNEL, randomUUID(), host + '/x/app', host, silentSeconds])

const box = (page: Page) => page.locator('.admin-sidebar .bot-cockpit')
const banner = (page: Page) => page.locator('.bot-hero')

test.describe.configure({ mode: 'serial' })
test.beforeEach(async () => {
  await resetPlayer(ADMIN.id, { login: ADMIN.login, orbs: 30, registry: .3, admin: true })
  await query('DELETE FROM collector.bot_lease')
})
test.afterAll(async () => { await query('DELETE FROM collector.bot_lease') })

test('le bot se démarre et s’arrête depuis la boîte de la barre latérale, sur toutes les pages', async ({ page }) => {
  test.setTimeout(90_000)
  await standInApp(page)
  await signIn(page, ADMIN, '/admin?tab=registry')
  await expect(box(page)).toContainText(w('seasonAdmin.botCockpit.badge.stopped'), { timeout: 30_000 })

  await box(page).getByRole('button', { name: w('seasonAdmin.botCockpit.action.start') }).click()
  await expect(box(page)).toContainText(w('seasonAdmin.botCockpit.badge.starting'))
  // Online: the lease of this PC is written by the bot (here, by the test, as the bot would)
  await lease(THIS_PC, 2)
  await expect(box(page)).toContainText(w('seasonAdmin.botCockpit.badge.here'), { timeout: 30_000 })
  await expect(box(page).getByRole('button', { name: w('seasonAdmin.botCockpit.action.stop') })).toBeVisible()

  // The box goes with every page
  await page.getByRole('link', { name: w('seasonAdmin.nav.views.players.label'), exact: true }).first().click()
  await expect(box(page)).toContainText(w('seasonAdmin.botCockpit.badge.here'))

  await box(page).getByRole('button', { name: w('seasonAdmin.botCockpit.action.stop') }).click()
  await query('DELETE FROM collector.bot_lease')
  await expect(box(page)).toContainText(w('seasonAdmin.botCockpit.badge.stopped'), { timeout: 30_000 })
  expect(await page.evaluate(() => (window as unknown as { __standIn: { calls: string[] } }).__standIn.calls.filter(call => call !== 'desktop_bot'))).toEqual(['desktop_bot_start', 'desktop_bot_stop'])
})

test('le bandeau du bot dit l’état, les vérifications, et montre la console de ce PC', async ({ page }) => {
  test.setTimeout(90_000)
  await standInApp(page)
  await signIn(page, ADMIN, '/admin?tab=bot')
  await expect(banner(page).getByRole('heading', { level: 2 })).toHaveText(w('seasonAdmin.botCockpit.headline.stopped'), { timeout: 30_000 })

  await banner(page).getByRole('button', { name: w('seasonAdmin.botCockpit.action.start') }).click()
  await expect(banner(page).getByRole('heading', { level: 2 })).toHaveText(w('seasonAdmin.botCockpit.headline.starting'))
  await lease(THIS_PC, 1)
  await expect(banner(page).getByRole('heading', { level: 2 })).toHaveText(w('seasonAdmin.botCockpit.headline.here'), { timeout: 30_000 })
  await expect(banner(page)).toContainText(THIS_PC)
  await expect(banner(page)).toContainText(w('seasonAdmin.botCockpit.facts.thisPc'))

  // The console, folded until asked
  await expect(page.getByRole('log', { name: w('seasonAdmin.botCockpit.tools.console') })).toHaveCount(0)
  await banner(page).getByRole('button', { name: w('seasonAdmin.botCockpit.tools.console') }).click()
  const console_ = page.getByRole('log', { name: w('seasonAdmin.botCockpit.tools.console') })
  await expect(console_).toContainText('Démarrage du bot local.')
  await expect(console_).toContainText('Chat Twitch connecté')

  // The app's panel laid over the page is gone, and so is the Twitch card
  await expect(page.locator('.desktop-bot-slot')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: w('seasonAdmin.bot.connection') })).toHaveCount(0)

  // The settings open in the app's own window
  await banner(page).getByRole('button', { name: w('seasonAdmin.botCockpit.tools.configure') }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __standIn: { calls: string[] } }).__standIn.calls.includes('desktop_bot_configure'))).toBe(true)
})

test('un bot qui tourne sur un autre PC est montré, sans bouton pour le démarrer ici', async ({ page }) => {
  await standInApp(page)
  await lease(OTHER_PC, 3)
  await signIn(page, ADMIN, '/admin?tab=bot')
  await expect(banner(page).getByRole('heading', { level: 2 })).toHaveText(w('seasonAdmin.botCockpit.headline.elsewhere', { host: OTHER_PC }), { timeout: 30_000 })
  await expect(banner(page)).toContainText(w('seasonAdmin.botCockpit.note.elsewhere'))
  await expect(box(page)).toContainText(w('seasonAdmin.botCockpit.noteShort.elsewhere'))
  await expect(page.getByRole('button', { name: w('seasonAdmin.botCockpit.action.start') })).toHaveCount(0)

  // Silent for a minute: gone, and this PC may start it again
  await lease(OTHER_PC, 75)
  await page.reload()
  await expect(banner(page).getByRole('heading', { level: 2 })).toHaveText(w('seasonAdmin.botCockpit.headline.silent', { host: OTHER_PC }), { timeout: 30_000 })
  await expect(banner(page).getByRole('button', { name: w('seasonAdmin.botCockpit.action.start') })).toBeVisible()
})

test('un démarrage qui échoue dit pourquoi, et mène à la configuration', async ({ page }) => {
  test.setTimeout(90_000)
  await standInApp(page, { failsWith: 'Réglage manquant dans la configuration : TWITCH_BOT_OAUTH_TOKEN' })
  await signIn(page, ADMIN, '/admin?tab=bot')
  await banner(page).getByRole('button', { name: w('seasonAdmin.botCockpit.action.start') }).click({ timeout: 30_000 })
  await expect(banner(page).getByRole('heading', { level: 2 })).toHaveText(w('seasonAdmin.botCockpit.headline.failed'), { timeout: 30_000 })
  await expect(banner(page).getByRole('alert')).toContainText('TWITCH_BOT_OAUTH_TOKEN')
  await expect(banner(page).getByRole('button', { name: w('seasonAdmin.botCockpit.action.retry') })).toBeVisible()
  await expect(box(page)).toContainText(w('seasonAdmin.botCockpit.badge.failed'))
  await banner(page).getByRole('button', { name: w('seasonAdmin.botCockpit.tools.openConfig') }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __standIn: { calls: string[] } }).__standIn.calls.includes('desktop_bot_configure'))).toBe(true)
})

test('un bot pas encore configuré sur ce PC propose de le configurer', async ({ page }) => {
  await standInApp(page, { configured: false })
  await signIn(page, ADMIN, '/admin?tab=bot')
  await expect(banner(page).getByRole('heading', { level: 2 })).toHaveText(w('seasonAdmin.botCockpit.headline.unconfigured'), { timeout: 30_000 })
  await expect(box(page).getByRole('button', { name: w('seasonAdmin.botCockpit.action.configure') })).toBeVisible()
})

test('dans un navigateur, le bot est montré sans commandes', async ({ page }) => {
  await lease(OTHER_PC, 2)
  await signIn(page, ADMIN, '/admin?tab=bot')
  await expect(banner(page).getByRole('heading', { level: 2 })).toHaveText(w('seasonAdmin.botCockpit.headline.elsewhere', { host: OTHER_PC }), { timeout: 30_000 })
  await expect(banner(page)).toContainText(w('seasonAdmin.botCockpit.note.web'))
  await expect(box(page)).toContainText(w('seasonAdmin.botCockpit.noteShort.web'))
  await expect(banner(page).getByRole('button', { name: w('seasonAdmin.botCockpit.tools.console') })).toHaveCount(0)
})

test('l’application d’avant 0.4.18 garde son panneau posé sur la page, le temps de la mettre à jour', async ({ page }) => {
  const placed: unknown[] = []
  await page.exposeFunction('__placed', (placement: unknown) => { placed.push(placement) })
  await page.addInitScript(() => Object.defineProperties(window, {
    __COLLECTEUR_BOT_PANEL__: { value: true },
    __TAURI__: { value: { core: { invoke: async (command: string, args: { placement: unknown }) => {
      if (command !== 'place_desktop_bot') throw 'unknown command'
      void (window as unknown as { __placed: (placement: unknown) => void }).__placed(args.placement)
      return null
    } } } },
  }))
  await signIn(page, ADMIN, '/admin?tab=bot')
  await expect(banner(page)).toContainText(w('seasonAdmin.botCockpit.note.legacy'), { timeout: 30_000 })
  await expect(box(page)).toContainText(w('seasonAdmin.botCockpit.noteShort.legacy'))
  await expect(page.locator('.desktop-bot-slot')).toBeVisible()
  await expect.poll(() => placed.some(placement => placement !== null)).toBe(true)
})
