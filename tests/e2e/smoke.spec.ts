import { readFileSync } from 'node:fs'
import { ADMIN, READER } from './support/accounts'
import { anonymousUrl, expect, signIn, test, type Account } from './support/fixtures'
import { w } from './support/wording'

// The tour of the pages: every page of the season opens, for a visitor, a player and an admin, on a
// computer and on a phone, without an error, a failed request, a raw key of the dictionary, or a
// page wider than the screen. The guards of support/fixtures.ts do most of the checking.

const PUBLIC = ['/', '/collection', '/guide', '/ladder', '/altar', '/temple']
const PLAYER = [...PUBLIC, '/ascendances']
const ADMIN_TABS = ['', 'registry', 'altar', 'players', 'temple', 'market', 'events', 'lines', 'balance', 'bot', 'system', 'backups', 'admins', 'audit']

async function settle(page: import('@playwright/test').Page) {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined)
}

async function fitsTheScreen(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow, 'la page ne doit pas déborder en largeur').toBeLessThanOrEqual(1)
}

test.describe('visiteur', () => {
  for (const path of PUBLIC) {
    test(`ouvre ${path}`, async ({ page }) => {
      const response = await page.goto(anonymousUrl(path))
      expect(response?.status(), `HTTP de ${path}`).toBeLessThan(400)
      await settle(page)
      await expect(page.locator('body')).not.toBeEmpty()
      await fitsTheScreen(page)
    })
  }

  test('l’administration renvoie un visiteur ailleurs', async ({ page }) => {
    await page.goto(anonymousUrl('/admin'))
    await expect(page).not.toHaveURL(/\/admin/)
  })
})

// Vercel calls it once a day, to keep the free project of the database awake (docs/HEBERGEMENT.md). On
// December 23, 2026 it first went live under a path the site refuses (server/middleware/sets.ts).
test('la visite quotidienne réveille la base', async ({ request }) => {
  // Read as text: Nuxt's configuration only loads inside Nuxt
  const paths = [...readFileSync('nuxt.config.ts', 'utf8').matchAll(/path: '(\/api\/[^']+)', schedule:/g)].map(match => match[1]!)
  expect(paths).toHaveLength(1)
  for (const path of paths) {
    const response = await request.get(anonymousUrl(path))
    expect(response.status(), path).toBe(200)
    expect(await response.json()).toMatchObject({ awake: true })
  }
})

function tour(name: string, account: Account, paths: string[]) {
  test.describe(name, () => {
    for (const path of paths) {
      test(`ouvre ${path}`, async ({ page }) => {
        await signIn(page, account, path)
        await settle(page)
        await expect(page.locator('body')).not.toBeEmpty()
        await fitsTheScreen(page)
      })
    }
  })
}

tour('joueur', READER, PLAYER)

// On a phone, the places that are played wait for a computer; the Coffre, the Guide and the Ladder
// are read. On a computer, nothing changes.
test('les lieux de jeu attendent un ordinateur sur téléphone, et seulement là', async ({ page }, testInfo) => {
  const notice = page.getByText(w('nav.desktopOnly.title'))
  await signIn(page, READER, '/altar')
  await settle(page)
  if (testInfo.project.name !== 'mobile') {
    await expect(notice).toHaveCount(0)
    return
  }
  await expect(notice).toBeVisible()
  await expect(page.locator('.app-tabbar').getByText(w('nav.play'))).toHaveCount(0)
  await page.getByRole('link', { name: w('nav.desktopOnly.vault') }).click()
  await expect(page).toHaveURL(/\/collection/)
  await expect(notice).toHaveCount(0)
})
tour('admin', ADMIN, ADMIN_TABS.map(tab => tab ? `/admin?tab=${tab}` : '/admin'))

test('un joueur n’entre pas dans l’administration', async ({ page, guard }) => {
  guard.allow(/403|Forbidden|error caught/i)
  await signIn(page, READER, '/collection')
  await page.goto(READER.url('/admin'))
  // The door stays shut: the error page in the site's words, and nothing of the administration.
  await expect(page.getByText(w('errorPage.forbidden'))).toBeVisible()
  await expect(page.getByRole('link', { name: w('seasonAdmin.nav.views.balance.label') })).toHaveCount(0)
})
