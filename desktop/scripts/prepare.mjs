import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const desktop = fileURLToPath(new URL('../', import.meta.url))
const project = resolve(desktop, '..')
const tauri = join(desktop, 'src-tauri')
const runtime = join(tauri, 'runtime')
const cache = join(desktop, '.cache')
const nodeRelease = 'node-v22.23.5-win-x64'
const nodeChecksum = '4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3'
const logo = join(project, 'public', 'images', 'logo.png')
const cli = process.env.COLLECTEUR_TAURI_CLI_JS ?? join(desktop, 'node_modules', '@tauri-apps', 'cli', 'tauri.js')
const { build } = createRequire(join(project, 'package.json'))('esbuild')

if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw new Error('Cet installeur utilise le runtime Node pour Windows x64.')
}
for (const dir of [cache, runtime, join(runtime, 'twitch-bot'), join(runtime, 'catalog-data'), join(runtime, 'licenses')]) {
  await mkdir(dir, { recursive: true })
}
const archive = join(cache, nodeRelease + '.zip')
const hash = data => createHash('sha256').update(data).digest('hex')
const archiveBytes = existsSync(archive) ? await readFile(archive) : null
if (!archiveBytes || hash(archiveBytes) !== nodeChecksum) {
  const response = await fetch('https://nodejs.org/dist/v22.23.5/' + nodeRelease + '.zip', {
    redirect: 'error', signal: AbortSignal.timeout(90_000),
  })
  if (!response.ok) throw new Error('Impossible de récupérer le runtime Node officiel.')
  const download = Buffer.from(await response.arrayBuffer())
  if (hash(download) !== nodeChecksum) throw new Error('Empreinte invalide pour le runtime Node.')
  await writeFile(archive, download)
}
const extract = [nodeRelease + '/node.exe', nodeRelease + '/LICENSE']
execFileSync('tar.exe', ['-xf', archive, '-C', cache, ...extract], { stdio: 'inherit' })
await copyFile(join(cache, extract[0]), join(runtime, 'node.exe'))
await copyFile(join(cache, extract[1]), join(runtime, 'licenses', 'Node.js.txt'))
await copyFile(join(desktop, 'scripts', 'runtime.mjs'), join(runtime, 'start-bot.mjs'))
await copyFile(join(project, 'catalog-data', 'cards.json'), join(runtime, 'catalog-data', 'cards.json'))

const worker = join(runtime, 'twitch-bot', 'sets.mjs')
const { metafile } = await build({
  absWorkingDir: project,
  entryPoints: [join(project, 'twitch-bot', 'sets.mjs')],
  outfile: worker,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  metafile: true,
  legalComments: 'eof',
  external: ['pg-native', 'bufferutil', 'utf-8-validate'],
  // The bot tells the admin which version of the app it ships in (twitch-bot/ops-log.mjs)
  define: { __COLLECTEUR_BOT_VERSION__: JSON.stringify(JSON.parse(await readFile(join(desktop, 'package.json'), 'utf8')).version) },
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
})
const packages = new Set()
for (const input of Object.keys(metafile.inputs)) {
  const match = input.replace(/\\/g, '/').match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)\//g)?.at(-1)
  if (match) packages.add(match.split('node_modules/')[1].replace(/\/$/, ''))
}
for (const name of packages) {
  const location = join(project, 'node_modules', name)
  if (!existsSync(location)) continue
  for (const file of await readdir(location)) {
    if (/^(licen[cs]e|copying)(\.|$)/i.test(file)) {
      await copyFile(join(location, file), join(runtime, 'licenses', name.replace(/[/@]/g, '_') + '-' + file))
    }
  }
}

const png = await readFile(logo)
const width = png.readUInt32BE(16)
const height = png.readUInt32BE(20)
const side = Math.max(width, height)
const squareLogo = join(cache, 'collecteur-logo.svg')
await writeFile(squareLogo, '<svg xmlns="http://www.w3.org/2000/svg" width="' + side + '" height="' + side
  + '"><image x="' + (side - width) / 2 + '" y="' + (side - height) / 2 + '" width="' + width
  + '" height="' + height + '" href="data:image/png;base64,' + png.toString('base64') + '"/></svg>')
execFileSync(process.execPath, [cli, 'icon', '-o', join(tauri, 'icons'), squareLogo], { stdio: 'inherit' })
await copyFile(join(tauri, 'icons', '128x128.png'), join(desktop, 'ui', 'brand.png'))
const node = join(runtime, 'node.exe')
execFileSync(node, ['--check', worker], { stdio: 'inherit' })
execFileSync(node, ['--check', join(runtime, 'start-bot.mjs')], { stdio: 'inherit' })
console.log('Bot et icônes prêts dans ' + relative(desktop, runtime))
