import { anonymousUrl, expect, test } from './support/fixtures'
import { w } from './support/wording'

// The words of the site: an unknown page answers in French in the site's own look, and the
// development mode that shows the keys of the dictionary in place of the texts (docs/TEXTES.md).

test('une page inconnue répond en français et ramène à l’accueil', async ({ page, guard }) => {
  // The 404 itself is what the test asks for: its trace in the console is expected.
  guard.allow(/404|Page not found/i)
  const response = await page.goto(anonymousUrl('/cette-page-n-existe-pas'))
  expect(response?.status()).toBe(404)
  await expect(page.getByText(w('errorPage.notFound'))).toBeVisible()
  await page.getByRole('button', { name: w('errorPage.home') }).click()
  await expect(page).toHaveURL(anonymousUrl('/'))
})

test('le mode repérage montre les clés, puis s’éteint', async ({ page, guard }) => {
  guard.allow(/Clé du dictionnaire affichée telle quelle/)
  await page.goto(anonymousUrl('/about?textes=cles'))
  await expect(page.getByText('⟦nav.catalogue⟧').first()).toBeVisible()
  // The mode follows from page to page…
  await page.goto(anonymousUrl('/catalogue'))
  await expect(page.getByText('⟦nav.catalogue⟧').first()).toBeVisible()
  // …until it is turned off.
  await page.goto(anonymousUrl('/about?textes=normal'))
  await expect(page.getByText(w('nav.catalogue')).first()).toBeVisible()
  await expect(page.getByText('⟦nav.catalogue⟧')).toHaveCount(0)
})
