import { randomUUID } from 'node:crypto'
import type { Browser, Page } from '@playwright/test'
import { ADMIN, testAccount, type Account } from './support/accounts'
import { activeCards, cancelTestTemples, db, query, resetPlayer, wipePlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'
import { templeMessage } from '../../twitch-bot/season-temple.mjs'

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
  // What the bot hears of the session (twitch-bot/season-temple.mjs): opened, doors closed, verdict.
  const listener = await db().connect()
  const heard: { id: string, event: string }[] = []
  listener.on('notification', ({ channel, payload }) => { if (channel === 'collector_temple' && payload) heard.push(JSON.parse(payload)) })
  await listener.query('LISTEN collector_temple')
  try {
    await playAndHear(browser, watch, heard)
  } finally {
    await listener.query('UNLISTEN collector_temple').catch(() => undefined)
    listener.release()
  }
}

async function playAndHear(browser: Browser, watch: (page: Page) => void, heard: { id: string, event: string }[]) {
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

  // The admin closes the doors, then sacrifices their own card. The build of the tests imposes the
  // outcome (foil), so that each card's movement can be checked exactly.
  await host.route('**/api/sets/temple/*', route => route.continue({ headers: { ...route.request().headers(), 'x-test-outcome': 'foil' } }))
  await host.getByRole('button', { name: w('temple.session.closeDoors') }).click()
  await expect.poll(status, { timeout: 30_000 }).toBe('closed')
  // The bot is told the doors closed, and says so with the cards waiting for the verdict.
  await expect.poll(() => heard.filter(notice => notice.id === id).map(notice => notice.event), { timeout: 15_000 }).toEqual(['open', 'closed'])
  const { rows: [{ view }] } = await query<{ view: unknown }>('SELECT collector.temple_view($1) AS view', [id])
  expect(templeMessage('closed', view, () => 0)).toMatch(/portes du Temple sont fermées.* 2 carte\(s\) attendent le verdict/)
  await offerFirstCard(host)
  await dragOrbOntoCard(host)
  await expect.poll(status, { timeout: 60_000, message: 'le sacrifice rend le verdict' }).toBe('resolved')
  await expect.poll(() => heard.filter(notice => notice.id === id).map(notice => notice.event), { timeout: 15_000 }).toEqual(['open', 'closed', 'resolved'])

  // Every placed card underwent the movement: each became foil and is back in its owner's Coffre.
  const { rows: entries } = await query<{ player_id: string, uid: number, outcome: string | null }>(
    'SELECT player_id, uid, outcome FROM collector.temple_entries WHERE temple_id=$1', [id])
  expect(entries.map(entry => entry.outcome)).toEqual(['foil', 'foil'])
  for (const entry of entries) {
    const { rows } = await query<{ foil: boolean, quantity: number }>(
      'SELECT foil, quantity FROM collector.inventory WHERE player_id=$1 AND uid=$2', [entry.player_id, entry.uid])
    expect(rows, `la carte de ${entry.player_id}`).toEqual([{ foil: true, quantity: 1 }])
  }
  for (const page of players) {
    await page.reload()
    await expect(page.getByText(w('temple.session.sacrifice')).first()).toBeVisible({ timeout: 45_000 })
  }
  // The session is in the archives.
  await host.goto(ADMIN.url('/temple?archives'))
  await expect(host.locator(`a[href="/temple/${id}"]`)).toBeVisible({ timeout: 30_000 })
  for (const page of [host, ...players]) await page.context().close()
}

// A session stuck open is cancelled from the admin: the card placed goes back to its player. The
// player never signs in: their card is placed in the database.
test('une session bloquée s’annule depuis l’administration', async ({ page }) => {
  const STUCK = { id: '900000111', login: 'e2e_temple_bloque' }
  await cancelTestTemples()
  const [card] = await activeCards()
  await resetPlayer(STUCK.id, { login: STUCK.login, cards: [[card!.uid, false, 1]] })
  const { rows: [{ id }] } = await query<{ id: string }>('SELECT collector.temple_open($1,$2) AS id', [ADMIN.id, randomUUID()])
  await query('SELECT collector.temple_place($1,$2,$3,false)', [STUCK.id, id, card!.uid])
  const copies = async () => (await query<{ quantity: number }>(
    'SELECT COALESCE(sum(quantity),0)::int AS quantity FROM collector.inventory WHERE player_id=$1 AND uid=$2 AND NOT foil', [STUCK.id, card!.uid])).rows[0].quantity
  expect(await copies()).toBe(0)

  try {
    await signIn(page, ADMIN, '/admin?tab=temple')
    const session = page.locator('.admin-temple[data-live]')
    await expect(session.getByText(STUCK.login)).toBeVisible({ timeout: 30_000 })
    await session.getByRole('button', { name: w('seasonAdmin.temple.cancel') }).click()
    await expect(session.getByText(w('seasonAdmin.temple.cancelHelp'))).toBeVisible()
    await session.getByRole('button', { name: w('seasonAdmin.temple.confirmCancel') }).click()
    await expect(page.locator('.admin-temple[data-live]')).toHaveCount(0)
    await expect(page.locator('.admin-temple').first().getByText(w('seasonAdmin.temple.status.cancelled'))).toBeVisible()

    const { rows: [temple] } = await query<{ status: string }>('SELECT status FROM collector.temples WHERE id=$1', [id])
    expect(temple!.status).toBe('cancelled')
    expect(await copies()).toBe(1)
  } finally {
    await cancelTestTemples()
    await wipePlayer(STUCK.id)
  }
})

// An admin who did not open the session takes part like any player (live test of December 11, 2026:
// the owner's admin account placed a card and was not counted, every admin being the host). The
// session's controls stay with the admin who opened it.
test('un admin qui n’a pas ouvert la session y pose une carte comme un joueur', async ({ browser, guard }) => {
  test.setTimeout(120_000)
  await cancelTestTemples()
  const { rows: live } = await query<{ id: string }>("SELECT id FROM collector.temples WHERE status IN ('open','closed')")
  test.skip(live.length > 0, 'Une session du Temple est en cours : le scénario ne la touche pas.')
  const [card] = await activeCards()
  const other = PLAYERS[1]!
  await resetPlayer(other.id, { login: other.login, cards: [[card!.uid, false, 1]], admin: true })
  try {
    const { rows: [{ id }] } = await query<{ id: string }>('SELECT collector.temple_open($1,$2) AS id', [ADMIN.id, randomUUID()])
    const page = await as(browser, other, `/temple/${id}`, guard.watch)
    await offerFirstCard(page)
    await expect(page.getByText(w('temple.session.placed'))).toBeVisible({ timeout: 30_000 })
    const { rows } = await query<{ uid: number, status: string }>('SELECT uid, status FROM collector.temple_entries WHERE temple_id=$1 AND player_id=$2', [id, other.id])
    expect(rows).toEqual([{ uid: card!.uid, status: 'placed' }])
    await expect(page.getByRole('button', { name: w('temple.session.closeDoors') })).toHaveCount(0)
    await page.context().close()
  } finally {
    await cancelTestTemples()
    await resetPlayer(other.id, { login: other.login })
  }
})

// The host cancels their session from the room: the site's own confirmation (never the browser's),
// and every card placed goes back to its owner.
test('l’hôte annule sa session depuis la salle', async ({ browser, guard }) => {
  await cancelTestTemples()
  const { rows: live } = await query<{ id: string }>("SELECT id FROM collector.temples WHERE status IN ('open','closed')")
  test.skip(live.length > 0, 'Une session du Temple est en cours : le scénario ne la touche pas.')
  const [card] = await activeCards()
  const player = PLAYERS[0]!
  await resetPlayer(player.id, { login: player.login, cards: [[card!.uid, false, 1]] })
  try {
    const page = await as(browser, ADMIN, '/temple', guard.watch)
    await page.getByRole('button', { name: w('temple.list.openSession') }).click()
    await page.waitForURL(/\/temple\/[a-z0-9]{10}$/)
    const id = page.url().split('/').pop()!
    await query('SELECT collector.temple_place($1,$2,$3,false)', [player.id, id, card!.uid])
    await page.getByRole('button', { name: w('temple.session.cancel') }).click()
    const dialog = page.getByRole('dialog', { name: w('temple.session.cancelDialog.title') })
    await expect(dialog.getByText(w('temple.session.confirmCancel'))).toBeVisible({ timeout: 15_000 })
    await dialog.getByRole('button', { name: w('temple.session.cancelDialog.confirm') }).click()
    await expect.poll(async () => (await query<{ status: string }>('SELECT status FROM collector.temples WHERE id=$1', [id])).rows[0].status,
      { timeout: 30_000 }).toBe('cancelled')
    const { rows } = await query<{ quantity: number }>('SELECT quantity FROM collector.inventory WHERE player_id=$1 AND uid=$2 AND NOT foil', [player.id, card!.uid])
    expect(rows[0]?.quantity).toBe(1)
  } finally {
    await cancelTestTemples()
  }
})

// The Temple's door as the streamer meets it, with its 3D and its motion (the scenario above skips
// them): the sealed door pushed three times opens a session and crosses into its room; going back to
// the Temple from the room (its link, or the menu) leads to that same live session, never to the
// sealed door that would try to open a second one.
test('la porte ouvre une session, et revenir au Temple ramène à cette session', async ({ browser, guard }) => {
  test.setTimeout(180_000)
  await cancelTestTemples()
  const { rows: live } = await query<{ id: string }>("SELECT id FROM collector.temples WHERE status IN ('open','closed')")
  test.skip(live.length > 0, `Une session du Temple est en cours (${live.map(session => session.id).join(', ')}) : le scénario ne la touche pas.`)

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  guard.watch(page)
  try {
    await signIn(page, ADMIN, '/temple')
    await expect(page.getByRole('status').filter({ hasText: w('temple.door.sealedHost') })).toBeVisible({ timeout: 60_000 })

    // Three pushes open the session and cross into its room.
    const push = page.getByRole('button', { name: w('temple.door.push') })
    for (let time = 0; time < 3; time++) {
      await expect(push).toBeVisible({ timeout: 30_000 })
      await push.click()
    }
    await page.waitForURL(/\/temple\/[a-z0-9]{10}$/, { timeout: 30_000 })
    const id = page.url().split('/').pop()!
    await expect(page.locator('.temple-door')).toHaveCount(0, { timeout: 60_000 })

    // "Back to the sessions" from the room: the list, with this session live at its top.
    await page.getByRole('link', { name: w('temple.backToSessions') }).first().click()
    await expect(page).toHaveURL(/\/temple\?archives$/)
    await expect(page.locator(`a[href="/temple/${id}"]`).first()).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(w('temple.door.sealedHost'))).toHaveCount(0)

    // The Temple in the menu (/temple, within the same page): the live session's room, not the
    // sealed door that would try to open a second one.
    await page.goBack()
    await expect(page).toHaveURL(new RegExp(`/temple/${id}$`))
    await page.getByRole('button', { name: w('nav.play') }).click()
    await page.locator('a.retable__link[href="/temple"]').click()
    await expect(page).toHaveURL(new RegExp(`/temple/${id}$`), { timeout: 15_000 })
    await expect(page.getByText(w('temple.door.sealedHost'))).toHaveCount(0)
    await expect(page.getByText(w('temple.errors.alreadyLive'))).toHaveCount(0)
    await expect(page.locator('.temple-door')).toHaveCount(0)
    const { rows } = await query<{ n: number }>("SELECT count(*)::int AS n FROM collector.temples WHERE status IN ('open','closed')")
    expect(rows[0].n, 'une seule session ouverte').toBe(1)
  } finally {
    await context.close()
    await cancelTestTemples()
  }
})
