// Proposals of new wordings, read before they replace the dictionary (docs/TON.md).
//
// docs/ton/propositions/<namespace>.json holds, for the texts to change only, `{ "<full key>": "new text" }`.
//   node tools/wording/review.mjs           checks every proposal and writes docs/ton/AVANT-APRES.md
//   node tools/wording/review.mjs --apply   writes the proposals into i18n/locales/fr/*.json
// A proposal is refused if its key does not exist, if it loses or adds a value ({count}…), if it
// changes the number of plural forms, or if vue-i18n cannot compile it.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { baseCompile } from '@intlify/message-compiler'
import { lookup } from '../../i18n/format.js'

process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const proposalsDir = 'docs/ton/propositions/'
const localeDir = 'i18n/locales/fr/'
const apply = process.argv.includes('--apply')

const values = text => [...text.matchAll(/\{\s*(\w+)\s*\}/g)].map(match => match[1]).sort().filter((name, index, all) => all.indexOf(name) === index)
const forms = text => text.split(/\s*\|\s*/).length
const cell = text => text.replace(/\|/g, '\\|').replace(/\n/g, ' ')

const problems = []
const sections = []
let total = 0
for (const file of existsSync(proposalsDir) ? readdirSync(proposalsDir).filter(name => name.endsWith('.json')).sort() : []) {
  const namespace = file.slice(0, -5)
  const dictionary = JSON.parse(readFileSync(localeDir + file, 'utf8'))
  const proposals = JSON.parse(readFileSync(proposalsDir + file, 'utf8'))
  const rows = []
  for (const [key, after] of Object.entries(proposals)) {
    const before = lookup(dictionary, key)
    if (before === undefined) { problems.push(`${key} : clé introuvable dans ${file}`); continue }
    if (values(before).join() !== values(after).join()) problems.push(`${key} : valeurs différentes (avant ${values(before).join(', ') || 'aucune'}, après ${values(after).join(', ') || 'aucune'})`)
    if (forms(before) !== forms(after)) problems.push(`${key} : ${forms(before)} forme(s) avant, ${forms(after)} après`)
    baseCompile(after, { onError: error => problems.push(`${key} : ${error.message}`) })
    if (before === after) continue
    rows.push([key, before, after])
    if (apply) {
      const parts = key.split('.')
      let node = dictionary
      for (const part of parts.slice(0, -1)) node = node[part]
      node[parts.at(-1)] = after
    }
  }
  total += rows.length
  sections.push([namespace, rows])
  if (apply) writeFileSync(localeDir + file, JSON.stringify(dictionary, null, 2) + '\n')
}

if (problems.length) {
  console.log(`${problems.length} problèmes :`)
  for (const problem of problems) console.log(`  ${problem}`)
  if (apply) console.log('Appliqué quand même : corrige puis relance npm run wording.')
  process.exitCode = 1
}

if (!apply) {
  const lines = [
    '# Avant / après',
    '',
    `Toutes les réécritures proposées selon la charte (\`docs/TON.md\`) : ${total} textes. Les textes absents restent tels quels. Généré par \`node tools/wording/review.mjs\`.`,
    '',
  ]
  for (const [namespace, rows] of sections) {
    if (!rows.length) continue
    lines.push(`## ${namespace} (${rows.length})`, '', '| Clé | Avant | Après |', '|---|---|---|')
    for (const [key, before, after] of rows) lines.push(`| \`${key.slice(namespace.length + 1)}\` | ${cell(before)} | ${cell(after)} |`)
    lines.push('')
  }
  writeFileSync('docs/ton/AVANT-APRES.md', lines.join('\n'))
  console.log(`docs/ton/AVANT-APRES.md : ${total} textes réécrits dans ${sections.filter(([, rows]) => rows.length).length} fichiers`)
} else {
  console.log(`${total} textes appliqués au dictionnaire`)
}
