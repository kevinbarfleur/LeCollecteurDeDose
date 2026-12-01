import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const [, , tag, repository, output] = process.argv
if (!/^desktop-v\d+\.\d+\.\d+$/.test(tag ?? '') || !/^[\w.-]+\/[\w.-]+$/.test(repository ?? '') || !output) {
  throw new Error('Usage: node desktop/scripts/prepare-release.mjs desktop-vX.Y.Z propriétaire/dépôt dossier')
}

const config = JSON.parse(await readFile(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'))
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const { version, productName } = config
if (tag !== 'desktop-v' + version || pkg.version !== version) {
  throw new Error('Le tag et les versions de l’application doivent correspondre.')
}

const installer = new URL('../src-tauri/target/release/bundle/nsis/'
  + encodeURIComponent(productName + '_' + version + '_x64-setup.exe'), import.meta.url)
const signature = (await readFile(new URL(installer + '.sig'), 'utf8')).trim()
const signatureText = Buffer.from(signature, 'base64').toString('utf8')
if (!signatureText.split(/\r?\n/).some(line =>
  line.startsWith('trusted comment: ') && line.split(/\s+/).includes('version:' + version))) {
  throw new Error('La signature Tauri doit contenir la version ' + version + '.')
}

const destination = resolve(output)
const filename = 'Admin-Collecteur-de-Dose-' + version + '-x64-setup.exe'
const manifest = {
  version,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': {
      url: 'https://github.com/' + repository + '/releases/download/' + tag + '/' + filename,
      signature,
    },
  },
}

await mkdir(destination, { recursive: true })
await copyFile(installer, join(destination, filename))
await writeFile(join(destination, filename + '.sig'), signature + '\n')
await writeFile(join(destination, 'latest.json'), JSON.stringify(manifest, null, 2) + '\n')
