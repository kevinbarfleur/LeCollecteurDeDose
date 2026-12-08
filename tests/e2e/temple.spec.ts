import type { Browser, Page } from '@playwright/test'
import { ADMIN, testAccount, type Account } from './support/accounts'
import { activeCards, cancelTestTemples, query, resetPlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The Temple as it goes on stream (docs/TEMPLE.md), with three browsers side by side: an admin of
// the season opens a session, two players place a card each through the Altar of the room, the
// admin closes the doors and sacrifices with an orb; every placed card undergoes the movement, and
// each player reads what became of theirs. The door scenes are skipped (reduced motion): the door
// itself is the Altar's 3D, tried by the tour of the pages.

const PLAYERS = [testAccount(6), testAccount(7)]
test.describe.configure({ mode: 'serial' })

async function as(browser: Browser, account: Account, path: string, watch: (page: Page) => void) {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  watch(page)
  await signIn(page, account, path)
  return page
}

async function offerFirstCard(page: Page) {
  const select = page.getByRole('combobox', { name: w('altar.selector.chooseCard') })
  await expect(select).toBeEnabled({ timeout: 45_000 })
  await select.click()
  await page.getByRole('option').first().click()
  await expect(page.locator('.altar-card')).toBeVisible({ timeout: 15_000 })
}

async function dragOrbOntoCard(page: Page) {
  const orb = page.locator('.vaal-orb:not(.vaal-orb--disabled)').first()
  await expect(orb).toBeVisible({ timeout: 15_000 })
  const from = (await orb.boundingBox())!
  const to = (await page.locator('.altar-card').boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  for (let step = 1; step <= 24; step++) {
    await page.mouse.move(from.x + from.width / 2 + (to.x + to.width / 2 - from.x - from.width / 2) * step / 24,
      from.y + from.height / 2 + (to.y + to.height / 2 - from.y - from.height / 2) * step / 24)
    await page.waitForTimeout(16)
  }
  await page.mouse.up()
}

test('une session complète : ouverture, poses, fermeture, sacrifice, verdicts', async ({ browser, guard }) => {
  test.setTimeout(240_000)
  // One session at a time on the database: one opened by a person is never touched; one left by
  // a test account is cancelled (its cards go back).
  await cancelTestTemples()
  const { rows: live } = await query<{ id: string }>("SELECT id FROM collector.temples WHERE status IN ('open','closed')")
  test.skip(live.length > 0, `Une session du Temple est en cours (${live.map(session => session.id).join(', ')}) : le scénario ne la touche pas.`)

  const tiers = new Map<string, number>()
  for (const card of await activeCards()) if (!tiers.has(card.tier)) tiers.set(card.tier, card.uid)
  for (const player of PLAYERS) {
    await resetPlayer(player.id, { login: player.login, orbs: 3, cards: [...tiers.values()].map(uid => [uid, false, 1]) })
  }

  // Whatever happens below, the session never stays open in the database.
  try {
    await playSession(browser, guard.watch)
  } finally {
    await cancelTestTemples()
  }
})

async function playSession(browser: Browser, watch: (page: Page) => void) {
  // The admin opens the session.
  const host = await as(browser, ADMIN, '/temple', watch)
  await host.getByRole('button', { name: w('temple.list.openSession') }).click()
  await host.waitForURL(/\/temple\/[a-z0-9]{10}$/)
  const id = host.url().split('/').pop()!
  const status = async () => (await query<{ status: string }>('SELECT status FROM collector.temples WHERE id=$1', [id])).rows[0].status

  // Each player places a card through the Altar of the room.
  const players = await Promise.all(PLAYERS.map(player => as(browser, player, `/temple/${id}`, watch)))
  for (const page of players) {
    await offerFirstCard(page)
    await expect(page.getByText(w('temple.session.placed'))).toBeVisible({ timeout: 30_000 })
  }
  await expect.poll(async () => (await query<{ n: number }>("SELECT count(*)::int AS n FROM collector.temple_entries WHERE temple_id=$1 AND status='placed'", [id])).rows[0].n,
    { timeout: 30_000 }).toBe(2)

  // The admin closes the doors, then sacrifices their own card.
  await host.getByRole('button', { name: w('temple.session.closeDoors') }).click()
  await expect.poll(status, { timeout: 30_000 }).toBe('closed')
  await offerFirstCard(host)
  await dragOrbOntoCard(host)
  await expect.poll(status, { timeout: 60_000, message: 'le sacrifice rend le verdict' }).toBe('resolved')

  // Every placed card underwent the movement; each player reads it.
  const { rows: entries } = await query<{ outcome: string | null }>('SELECT outcome FROM collector.temple_entries WHERE temple_id=$1', [id])
  expect(entries.every(entry => entry.outcome !== null)).toBe(true)
  for (const page of players) {
    await page.reload()
    await expect(page.getByText(w('temple.session.sacrifice')).first()).toBeVisible({ timeout: 45_000 })
  }
  // The session is in the archives.
  await host.goto(ADMIN.url('/temple?archives'))
  await expect(host.locator(`a[href="/temple/${id}"]`)).toBeVisible({ timeout: 30_000 })
  for (const page of [host, ...players]) await page.context().close()
}
