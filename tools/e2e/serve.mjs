// The site of the end-to-end tests (docs/TESTS.md): a production build, as players get it, served
// on port 3100 against the development database (.env.neon.local). Started by Playwright
// (playwright.config.ts); by hand: node tools/e2e/serve.mjs [--rebuild].
//
// The build has its own folders (.nuxt-e2e, .output-e2e) and the sign-in of the test accounts
// (`import.meta.e2e`); it is rebuilt only when a file of the site changed since the last build.
import { spawn, execSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PRODUCTION_PROJECT } from '../../twitch-bot/database-address.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
process.chdir(root)
if (!existsSync('.env.neon.local')) throw Error('.env.neon.local manque : les tests ont besoin de la base de développement')
process.loadEnvFile('.env.neon.local')
if (process.env.DATABASE_URL?.includes(PRODUCTION_PROJECT)) throw Error('Les tests ne tournent jamais sur la production')

const port = process.env.E2E_PORT ?? '3100'
const output = '.output-e2e'
const stamp = `${output}/.built-from`
const environment = {
  ...process.env,
  COLLECTEUR_E2E_BUILD: '1',
  // The site of the season, open (no prelaunch page), with its live Altar and Temple.
  NUXT_PUBLIC_CARD_SETS: 'true',
  NUXT_PUBLIC_PRELAUNCH: 'false',
  NUXT_PUBLIC_SETS_LIVE_ALTAR: 'true',
  NUXT_DEVTOOLS_ENABLED: 'false',
}

/** What the build is made of: the files of the site (and of the bot, which its server imports), and their last change. */
function sources() {
  const files = execSync('git ls-files --cached --others --exclude-standard app.vue error.vue nuxt.config.ts components pages layouts composables utils constants stores server middleware plugins i18n public assets types twitch-bot',
    { encoding: 'utf8' }).split('\n').filter(Boolean)
  let newest = 0
  for (const file of files) if (existsSync(file)) newest = Math.max(newest, statSync(file).mtimeMs)
  return `${files.length}:${Math.round(newest)}`
}

const current = sources()
const fresh = existsSync(`${output}/server/index.mjs`) && existsSync(stamp) && readFileSync(stamp, 'utf8') === current
if (!fresh || process.argv.includes('--rebuild')) {
  console.log('[e2e] build de production des tests…')
  execSync('npx nuxi build', { stdio: 'inherit', env: environment })
  writeFileSync(stamp, current)
}

console.log(`[e2e] site des tests sur http://127.0.0.1:${port}`)
// Its output goes to the terminal and to tests/e2e/.results/server.log, each line stamped, read
// back by the guards of a failed test (tests/e2e/support/fixtures.ts).
export const serverLog = 'tests/e2e/.results/server.log'
mkdirSync('tests/e2e/.results', { recursive: true })
writeFileSync(serverLog, '')
const server = spawn(process.execPath, [`${output}/server/index.mjs`], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...environment, PORT: port, HOST: '127.0.0.1', NITRO_PORT: port, NITRO_HOST: '127.0.0.1' },
})
for (const [stream, out] of [[server.stdout, process.stdout], [server.stderr, process.stderr]]) {
  stream.on('data', chunk => {
    out.write(chunk)
    const stamp = new Date().toISOString()
    appendFileSync(serverLog, String(chunk).split(/\r?\n/).filter(Boolean).map(line => `${stamp} ${line}\n`).join(''))
  })
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill())
server.on('exit', code => process.exit(code ?? 0))
