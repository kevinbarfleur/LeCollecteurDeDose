// Captures the picture of a shared link (components/atelier/event/ShareImage.vue) from the development
// server: node tools/event-art/share.mjs [address of the server]
import { chromium } from '@playwright/test'

const site = process.argv[2] ?? 'http://127.0.0.1:3000'
const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
  await page.goto(site + '/atelier-cadeau?vue=partage', { timeout: 90_000 })
  // 1200 x 630: what the networks ask for
  await page.locator('.share.is-ready').waitFor({ timeout: 90_000 })
  await page.locator('.share').screenshot({ path: 'public/images/event/engraved/merry-vaalmas-share.jpg', type: 'jpeg', quality: 88 })
} finally {
  await browser.close()
}
