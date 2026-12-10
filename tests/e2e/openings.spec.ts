import { randomUUID } from 'node:crypto'
import { READER, testAccount } from './support/accounts'
import { db, query, resetPlayer, wipePlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'
import { openingCode } from '../../twitch-bot/opening-link.mjs'
import { openingMessage } from '../../twitch-bot/opening-reactions.mjs'

// The boosters a player opened from the chat, replayed in the Coffre through the bot's link
// (/o/<code>, the opening's own page), as a player meets them: not signed in yet, they are asked to
// sign in, and come back to the opening afterwards; all
// its boosters open at once (with the 3D packs and their motion), one row of five cards per booster;
// the Coffre lists the opening, and it replays from there. Another player cannot read it. Once every
// card is turned, the bot is told of the T0 (to react in the chat), once: a replay says nothing.

const OPENER = testAccount(10)
test.describe.configure({ mode: 'serial' })

let code = ''
let drawn: { pack: number, uid: number, foil: boolean, tier: string }[] = []

test.beforeAll(async () => {
  await resetPlayer(OPENER.id, { login: OPENER.login })
  // The real opening of the chat command: three packs drawn by the database.
  const event = randomUUID()
  await query('SELECT * FROM collector.open_packs($1,$2,$3,3)', [event, OPENER.id, OPENER.login])
  // A T0 foil among them, for the bot's reaction
  await query(`UPDATE collector.draws SET uid=(SELECT uid FROM collector.cards WHERE tier='T0' AND enabled ORDER BY uid LIMIT 1), foil=true
    WHERE event_id=$1 AND pack=1 AND slot=1`, [event])
  drawn = (await query<{ pack: number, uid: number, foil: boolean, tier: string }>(
    'SELECT d.pack, d.uid, d.foil, c.tier FROM collector.draws d JOIN collector.cards c USING(uid) WHERE d.event_id=$1 ORDER BY pack, slot', [event])).rows
  code = openingCode(event)!
})

test.afterAll(async () => { await wipePlayer(OPENER.id) })

test('le lien du bot ouvre les boosters après la connexion, puis tout le butin', async ({ page }) => {
  test.setTimeout(120_000)
  expect(drawn).toHaveLength(15)

  // Not signed in: the opening's page asks for Twitch, and keeps the opening for the way back (the
  // sign-in returns to the Coffre, which sends the player on to it).
  await page.goto(OPENER.url(`/o/${code}`))
  await expect(page).toHaveURL(new RegExp(`/ouverture/${code}$`))
  await expect(page.getByText(w('collection.opening.signIn'))).toBeVisible()
  await signIn(page, OPENER, '/collection')
  await expect(page).toHaveURL(new RegExp(`/ouverture/${code}$`), { timeout: 30_000 })

  const dialog = page.getByRole('dialog', { name: w('collection.opening.title') })
  await expect(dialog).toBeVisible({ timeout: 30_000 })


  // What the bot hears (db/neon/031_opening_reveal.sql)
  const listener = await db().connect()
  const heard: string[] = []
  listener.on('notification', ({ channel, payload }) => { if (channel === 'collector_opening' && payload) heard.push(payload) })
  await listener.query('LISTEN collector_opening')

  // All three open with one touch: fifteen cards strewn, every one turned over, the haul's title.
  await dialog.getByRole('button', { name: w('collection.opening.open') }).click()
  await expect(dialog.locator('.opening-card.is-revealed')).toHaveCount(15, { timeout: 30_000 })
  await expect(dialog.getByRole('heading', { name: w('collection.opening.summaryTitle') })).toBeVisible()

  // The player saw their T0: the bot is told, and says it in the chat
  await expect.poll(() => heard.length, { timeout: 15_000 }).toBe(1)
  const notice = JSON.parse(heard[0]!)
  const t0 = drawn.filter(card => card.tier === 'T0')
  expect(notice.login).toBe(OPENER.login)
  expect(notice.cards).toHaveLength(t0.length)
  expect(notice.cards[0].foil).toBe(true)
  const line = openingMessage(notice, new Map(t0.map(card => [card.uid, 'La T0'])), () => 0)
  expect(line).toContain(`@${OPENER.login}`)
  // The rare ones (T0, T1, foil) lie on top of every common one
  const rare = drawn.filter(card => card.tier === 'T0' || card.tier === 'T1' || card.foil).length
  await expect(dialog.locator('.booster-opening__card:not([data-rarity="0"])')).toHaveCount(rare)
  const layers = await dialog.locator('.booster-opening__card').evaluateAll(cards => cards.map(card => ({ rare: card.getAttribute('data-rarity') !== '0', z: Number(getComputedStyle(card).zIndex) })))
  const commons = layers.filter(layer => !layer.rare).map(layer => layer.z)
  for (const layer of layers.filter(layer => layer.rare)) expect(layer.z).toBeGreaterThan(Math.max(...commons))

  // Back to the Coffre: the link's code leaves the address, the opening is in the list.
  await dialog.getByRole('button', { name: w('collection.opening.toVault') }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/\/collection$/)
  const list = page.getByRole('region', { name: w('collection.opening.listTitle') })
  const entry = list.getByRole('button', { name: new RegExp(w('collection.opening.listLine', { packs: 3, count: 3 })) })
  await expect(entry).toBeVisible()

  // It replays from the list; « Passer » lays everything out at once, Escape closes.
  await entry.click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: w('collection.opening.skip') }).click()
  await expect(dialog.locator('.opening-card.is-revealed')).toHaveCount(15)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  // The replay told the bot nothing more
  await page.waitForTimeout(2_000)
  expect(heard).toHaveLength(1)
  await listener.query('UNLISTEN collector_opening')
  listener.release()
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
