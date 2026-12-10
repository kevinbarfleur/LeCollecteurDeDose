// Keeps assets/css/scrollbars.css the only place that styles scrollbars.
// In Chromium (and the desktop app's WebView2), one stray `scrollbar-width: thin` or
// `scrollbar-color` turns off the custom scrollbar of that element and brings back the
// system one; a local ::-webkit-scrollbar rule paints a different one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '../..')
const source = 'assets/css/scrollbars.css'
const desktopCopy = 'desktop/ui/style.css'
const scanned = ['assets', 'components', 'pages', 'layouts', 'app.vue', 'error.vue', 'desktop/ui']
const skipped = new Set([source, desktopCopy])

function files(entry) {
  const full = path.join(root, entry)
  if (!fs.existsSync(full)) return []
  if (fs.statSync(full).isFile()) return /\.(vue|css|html)$/.test(entry) ? [entry] : []
  return fs.readdirSync(full).flatMap(name => files(path.posix.join(entry, name)))
}

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, match => match.replace(/[^\n]/g, ' '))
}

test('no file but scrollbars.css styles a scrollbar', () => {
  const offences = []
  for (const file of scanned.flatMap(files)) {
    if (skipped.has(file)) continue
    const text = stripComments(fs.readFileSync(path.join(root, file), 'utf8'))
    text.split('\n').forEach((line, index) => {
      const where = `${file}:${index + 1}`
      if (/scrollbar-color\s*:/.test(line)) offences.push(`${where} sets scrollbar-color`)
      const width = line.match(/scrollbar-width\s*:\s*([\w-]+)/)
      if (width && width[1] !== 'none') offences.push(`${where} sets scrollbar-width: ${width[1]} (only none is allowed)`)
    })
    for (const rule of text.matchAll(/::-webkit-scrollbar[^{]*\{([^}]*)\}/g)) {
      if (/^\s*display\s*:\s*none\s*;?\s*$/.test(rule[1])) continue
      const line = text.slice(0, rule.index).split('\n').length
      offences.push(`${file}:${line} styles ::-webkit-scrollbar (only display: none is allowed)`)
    }
  }
  assert.deepEqual(offences, [], `Style scrollbars in ${source} only:\n${offences.join('\n')}`)
})

test('the desktop app carries the same scrollbars as the site', () => {
  const normalize = text => text.replace(/\r\n/g, '\n').trim()
  const site = fs.readFileSync(path.join(root, source), 'utf8')
  const block = normalize(site.slice(site.indexOf('@supports selector(::-webkit-scrollbar)')))
  const desktop = normalize(fs.readFileSync(path.join(root, desktopCopy), 'utf8'))
  assert.ok(desktop.endsWith(block), `${desktopCopy} must end with the @supports blocks of ${source}`)
})

test('the scrollbars are loaded last by the site', () => {
  const config = fs.readFileSync(path.join(root, 'nuxt.config.ts'), 'utf8')
  const sheets = [...config.matchAll(/'~\/assets\/css\/([\w-]+\.css)'/g)].map(match => match[1])
  assert.equal(sheets.at(-1), 'scrollbars.css')
})
