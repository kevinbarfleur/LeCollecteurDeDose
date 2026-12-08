import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

// End-to-end tests of the season site (docs/TESTS.md): the pages as a person uses them, in Chrome,
// against the local site (npm run dev:sets) and its development database (.env.neon.local).
// Usage: npm run e2e   (npm run e2e -- --headed to watch, npm run e2e:report for the last report)
// The tests run against a production build of the site, as players get it, served on port 3100
// with folders of its own (.nuxt-e2e, .output-e2e): the development server on port 3000 is never
// touched. A server already running on 3100 is reused.
if (existsSync('.env.neon.local')) process.loadEnvFile('.env.neon.local')
process.env.E2E_PORT ??= '3100'
const port = Number(process.env.E2E_PORT)

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'tests/e2e/.results',
  // The scenarios share one database: each owns its accounts, but the Temple and the settings are
  // global. Two workers keep the run short without letting them collide (see `serial` groups).
  workers: 2,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { outputFolder: 'tests/e2e/.report', open: 'never' }]],
  globalSetup: './tests/e2e/support/global-setup.ts',
  globalTeardown: './tests/e2e/support/global-teardown.ts',
  use: {
    channel: 'chrome',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    // WebGL in a headless Chrome: the GPU when there is one, a software one otherwise.
    launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    // A production build of the site, rebuilt only when its files changed (tools/e2e/serve.mjs).
    command: 'node tools/e2e/serve.mjs',
    url: `http://127.0.0.1:${port}/about`,
    reuseExistingServer: true,
    timeout: 600_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
  projects: [
    { name: 'ordinateur', use: { viewport: { width: 1440, height: 900 } } },
    // Phones: only the tour of the pages (smoke) runs there.
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' }, testMatch: /smoke\.spec\.ts/ },
  ],
})
