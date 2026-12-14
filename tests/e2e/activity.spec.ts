import { randomUUID } from 'node:crypto'
import { READER } from './support/accounts'
import { activeCards, query, resetPlayer, wipePlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'
import { w } from './support/wording'

// The panel of activity shows the Vaals of the season (December 13, 2026: it stayed empty for the
// whole of season 2, reading only the old site's feed). A player plays a Vaal in the database; another
// opens the panel and reads it.
const VAALER = { id: '900000131', login: 'e2e_chronique' }
const EVENT = { id: `test:e2e-${randomUUID()}`, summary: '@e2e_chronique · un événement du chat pour le test' }
const GROUP = { id: `test:e2e-${randomUUID()}`, summary: '@e2e_groupe_a · une carte devient foil ; @e2e_groupe_b · une autre devient foil' }
test.afterAll(async () => {
  await query('DELETE FROM collector.chat_events WHERE id=ANY($1)', [[EVENT.id, GROUP.id]])
  await wipePlayer(VAALER.id)
})

test('le panneau d’activité montre les Vaals de la saison', async ({ page }) => {
  const card = (await activeCards()).find(entry => entry.tier === 'T3')!
  await resetPlayer(VAALER.id, { login: VAALER.login, orbs: 2, cards: [[card.uid, false, 2]] })
  await query('SELECT * FROM collector.corrupt_card($1,$2,$3,false)', [VAALER.id, randomUUID(), card.uid])

  await signIn(page, READER, '/')
  await page.locator('.activity-tab').click()
  await expect(page.locator('.activity-panel')).toContainText(VAALER.login, { timeout: 30_000 })
})

// The Twitch tab: the chat's events of the season (it read only the old site's logs, and stayed empty)
test('l’onglet Twitch du panneau montre les événements du chat de la saison', async ({ page }) => {
  await query(`INSERT INTO collector.chat_events(id,channel,scenario,source,summary) VALUES ($1,'test','heist_tax','manual',$2)`, [EVENT.id, EVENT.summary])
  await signIn(page, READER, '/')
  await page.locator('.activity-tab').click()
  await page.locator('.activity-panel').getByText(w('activityLogs.tabHistory'), { exact: true }).click()
  await expect(page.locator('.activity-panel')).toContainText(EVENT.summary, { timeout: 30_000 })
})

// A group event is one entry, « Groupe · 2 exilés », one line per person
test('l’onglet Twitch montre un événement de groupe comme une seule entrée', async ({ page }) => {
  await query(`INSERT INTO collector.chat_events(id,channel,scenario,source,summary) VALUES ($1,'test','divine_blessing','manual',$2)`, [GROUP.id, GROUP.summary])
  await signIn(page, READER, '/')
  await page.locator('.activity-tab').click()
  await page.locator('.activity-panel').getByText(w('activityLogs.tabHistory'), { exact: true }).click()
  const entry = page.locator('.chat-event').filter({ hasText: 'e2e_groupe_a' })
  await expect(entry).toContainText(w('activityLogs.group', { count: 2 }), { timeout: 30_000 })
  await expect(entry.locator('.chat-event__line')).toHaveCount(2)
})
