import { randomUUID } from 'node:crypto'
import { READER } from './support/accounts'
import { activeCards, query, resetPlayer, wipePlayer } from './support/db'
import { expect, signIn, test } from './support/fixtures'

// The panel of activity shows the Vaals of the season (December 13, 2026: it stayed empty for the
// whole of season 2, reading only the old site's feed). A player plays a Vaal in the database; another
// opens the panel and reads it.
const VAALER = { id: '900000131', login: 'e2e_chronique' }
test.afterAll(() => wipePlayer(VAALER.id))

test('le panneau d’activité montre les Vaals de la saison', async ({ page }) => {
  const card = (await activeCards()).find(entry => entry.tier === 'T3')!
  await resetPlayer(VAALER.id, { login: VAALER.login, orbs: 2, cards: [[card.uid, false, 2]] })
  await query('SELECT * FROM collector.corrupt_card($1,$2,$3,false)', [VAALER.id, randomUUID(), card.uid])

  await signIn(page, READER, '/')
  await page.locator('.activity-tab').click()
  await expect(page.locator('.activity-panel')).toContainText(VAALER.login, { timeout: 30_000 })
})
