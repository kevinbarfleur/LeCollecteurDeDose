import { randomUUID } from 'node:crypto'
import { READER, testAccount } from './support/accounts'
import { query, resetPlayer, wipePlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'
import { openingCode } from '../../twitch-bot/opening-link.mjs'

// The boosters a player opened from the chat, replayed in the Coffre through the bot's link
// (/o/<code>), as a player meets them: not signed in yet, they sign in and land on the opening; its
// boosters open one after the other (with the 3D pack and its motion), then the whole haul is laid
// out; the Coffre lists the opening, and it replays from there. Another player cannot read it.

const OPENER = testAccount(10)
test.describe.configure({ mode: 'serial' })

let code = ''
let drawn: { pack: number, uid: number, foil: boolean, tier: string }[] = []

test.beforeAll(async () => {
  await resetPlayer(OPENER.id, { login: OPENER.login })
  // The real opening of the chat command: three packs drawn by the database.
  const event = randomUUID()
  await query('SELECT * FROM collector.open_packs($1,$2,$3,3)', [event, OPENER.id, OPENER.login])
  drawn = (await query<{ pack: number, uid: number, foil: boolean, tier: string }>(
    'SELECT d.pack, d.uid, d.foil, c.tier FROM collector.draws d JOIN collector.cards c USING(uid) WHERE d.event_id=$1 ORDER BY pack, slot', [event])).rows
  code = openingCode(event)!
})

test.afterAll(async () => { await wipePlayer(OPENER.id) })

test('le lien du bot ouvre les boosters après la connexion, puis tout le butin', async ({ page }) => {
  test.setTimeout(120_000)
  expect(drawn).toHaveLength(15)

  // Not signed in: the link leads to the Coffre, which keeps the opening for after the sign-in.
  await page.goto(OPENER.url(`/o/${code}`))
  await expect(page).toHaveURL(new RegExp(`/collection\\?ouverture=${code}$`))
  await signIn(page, OPENER, '/collection')

  const dialog = page.getByRole('dialog', { name: w('collection.opening.title') })
  await expect(dialog).toBeVisible({ timeout: 30_000 })
  await expect(dialog.getByText(w('collection.opening.counter', { current: 1, total: 3 }))).toBeVisible()

  // The first booster: opened with its button, its five cards turn over.
  await dialog.getByRole('button', { name: w('collection.opening.open') }).click()
  await expect(dialog.locator('.opening-card.is-revealed')).toHaveCount(5, { timeout: 20_000 })
  await dialog.getByRole('button', { name: w('collection.opening.next') }).click()

  // The second, with the keyboard: Space opens, Space again turns everything over at once.
  await expect(dialog.getByText(w('collection.opening.counter', { current: 2, total: 3 }))).toBeVisible()
  await expect(dialog.getByRole('button', { name: w('collection.opening.open') })).toBeVisible({ timeout: 10_000 })
  await page.keyboard.press('Space')
  await expect(dialog.locator('.opening-card')).toHaveCount(5, { timeout: 10_000 })
  await page.keyboard.press('Space')
  await expect(dialog.locator('.opening-card.is-revealed')).toHaveCount(5, { timeout: 10_000 })

  // « Passer »: the whole haul, booster by booster, its best cards first.
  await dialog.getByRole('button', { name: w('collection.opening.skip') }).click()
  await expect(dialog.getByRole('heading', { name: w('collection.opening.summaryTitle') })).toBeVisible()
  await expect(dialog.locator('.booster-opening__pack')).toHaveCount(3)
  await expect(dialog.locator('.booster-opening__pack li')).toHaveCount(15)
  const rare = drawn.filter(card => card.tier === 'T0' || card.tier === 'T1' || card.foil).length
  await expect(dialog.locator('.booster-opening__gem')).toHaveCount(rare)

  // Back to the Coffre: the link's code leaves the address, the opening is in the list.
  await dialog.getByRole('button', { name: w('collection.opening.toVault') }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/collection$/)
  const list = page.getByRole('region', { name: w('collection.opening.listTitle') })
  const entry = list.getByRole('button', { name: new RegExp(w('collection.opening.listLine', { packs: 3, count: 3 })) })
  await expect(entry).toBeVisible()

  // It replays from the list.
  await entry.click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('un autre joueur ne lit pas cette ouverture', async ({ page, guard }) => {
  // The refusal is the point: its 404 is expected.
  guard.allow(/status of 404/)
  await signIn(page, READER, '/collection')
  const status = await page.evaluate(async path => (await fetch(path)).status, `/api/sets/openings/${code}`)
  expect(status).toBe(404)
  await page.goto(READER.url(`/o/${code}`))
  await expect(page.getByRole('alert').filter({ hasText: w('collection.opening.notFound') })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('dialog', { name: w('collection.opening.title') })).toHaveCount(0)
})
