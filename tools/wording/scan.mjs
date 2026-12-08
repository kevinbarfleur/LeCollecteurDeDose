// Finds the texts written straight into the code instead of the dictionary (i18n/locales/fr/*.json).
//
// In a template, every text node and every static attribute meant for people (title, alt,
// placeholder, aria-label, label…) counts, and so does every string literal inside an expression.
// In a script (of a component or a .ts file), a string counts when it reads as French: an accent,
// a typographic apostrophe or ellipsis, or a common French word. English strings are code: CSS
// classes, keys, ids, messages for developers.
//
// A line can opt out with a comment holding `wording-ignore` (on it or on the line above): a proper
// name, a sample in an atelier, a unit.
import { readFile } from 'node:fs/promises'
import { parse as parseSfc } from '@vue/compiler-sfc'
import ts from 'typescript'

const FRENCH = /[àâäçéèêëîïôöùûüÿœæÀÂÇÉÈÊËÎÏÔÖÙÛÜŒ’…«»]|\b(le|la|les|des|une?|du|et|est|pour|pas|tu|te|ton|ta|tes|toi|vous|votre|ce|cette|ces|sur|avec|dans|au|aux|ne|plus|qui|que|sans|par|son|sa|ses|il|elle|on|nous|mon|ma|mes|encore|déjà|rien|aucune?|carte|cartes|orbes?|joueur|joueurs|streamer)\b/i
const PEOPLE_ATTRIBUTES = new Set(['title', 'alt', 'placeholder', 'aria-label', 'aria-description', 'aria-roledescription', 'aria-valuetext', 'label', 'description', 'hint', 'eyebrow', 'kicker', 'caption', 'tooltip', 'subtitle', 'heading', 'text', 'help', 'empty', 'legend', 'confirm-text', 'cancel-text', 'confirm-label', 'cancel-label', 'message', 'unit', 'suffix', 'prefix', 'name'])
const LETTER = /\p{L}/u
// Properties of an object that hold a text for people, whatever its language.
const PEOPLE_PROPERTIES = /^(label|title|description|text|placeholder|message|hint|caption|eyebrow|kicker|heading|statusMessage|subtitle|tooltip|summary|detail|help|empty|unit|short|verb|action|status|tagline|lede|note|legend|confirm|cancel|singular|plural|headline|ariaLabel|alt|question|answer|warning|reason)$/
// Bindings that never hold text for people.
const TECHNICAL_BINDINGS = new Set(['class', 'style', 'd', 'fill', 'stroke', 'clip-path', 'mask', 'filter', 'href', 'xlink:href', 'src', 'srcset', 'id', 'key', 'ref', 'to', 'transform', 'viewBox', 'points', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'type', 'is', 'variant', 'size', 'tone', 'icon', 'role', 'for', 'tag', 'as', 'offset', 'stop-color', 'gradientTransform', 'patternTransform', 'data-testid'])

const ignored = (source, offset) => {
  const lineStart = source.lastIndexOf('\n', offset - 1) + 1
  const previousStart = source.lastIndexOf('\n', lineStart - 2) + 1
  const lineEnd = source.indexOf('\n', offset)
  return source.slice(previousStart, lineEnd < 0 ? undefined : lineEnd).includes('wording-ignore')
}

const lineOf = (source, offset) => source.slice(0, offset).split('\n').length

/** Is this script string meant for a person to read? */
function proseInScript(text) {
  const value = text.trim()
  if (value.length < 2 || !LETTER.test(value)) return false
  if (/^(https?:|\/|#|\.|data:|mailto:)/.test(value)) return false
  // CSS, class lists, selectors.
  if (/^[\w-]+(\s+[\w-]+)*$/.test(value) && value === value.toLowerCase() && !/[à-ÿœ]/i.test(value)) return false
  if (/(rgba?\(|px\b|cubic-bezier|var\(--|^\d)/.test(value)) return false
  // SQL.
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|WITH|CREATE|ALTER|DROP|LISTEN|NOTIFY)\b/.test(value)) return false
  return FRENCH.test(value)
}

/** Is this template text (a text node) meant for people? Any letter is. */
const proseInTemplate = text => LETTER.test(text) && !/^\s*[&#]\w+;\s*$/.test(text)

/** String literals of a JS/TS expression or program, with their offset in `code`. */
function literals(code, { asExpression = false } = {}) {
  const wrapped = asExpression ? `(${code})` : code
  const shift = asExpression ? 1 : 0
  const file = ts.createSourceFile('x.ts', wrapped, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const found = []
  const visit = node => {
    // Imports, types and console messages are code, never shown.
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node) || ts.isLiteralTypeNode?.(node)) return
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(file)
      if (/^console\.|^(t|\$t|tm|te|rt|useI18n|wording|w|i18n\.t)$/.test(callee) || /\.(includes|startsWith|endsWith|split|replace|replaceAll|match|test|querySelector|querySelectorAll|closest|getElementById|addEventListener|removeEventListener|get|has|indexOf|emit)$/.test(callee)) return
      if (/^(defineEmits|defineProps|Error|TypeError|RangeError)$/.test(callee)) return
    }
    if (ts.isNewExpression(node) && /Error$/.test(node.expression.getText(file))) return
    if (ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name)) { visit(node.initializer); return }
    if (ts.isElementAccessExpression(node)) { visit(node.expression); return }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      // The value of a property that holds a text for people (`label: 'Registre'`).
      const parent = node.parent
      const labelled = ts.isPropertyAssignment(parent) && parent.initializer === node && ts.isIdentifier(parent.name) && PEOPLE_PROPERTIES.test(parent.name.text)
      found.push({ text: node.text, offset: node.getStart(file) - shift, labelled })
    } else if (ts.isTemplateExpression(node)) {
      // The literal parts, a placeholder where the values go.
      const parts = [node.head.text, ...node.templateSpans.map(span => span.literal.text)].join(' {} ')
      found.push({ text: parts, offset: node.getStart(file) - shift })
      node.templateSpans.forEach(span => visit(span.expression))
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

/** Every hardcoded text of one file: `{ line, kind, text }`. */
export async function scanFile(path) {
  const source = await readFile(path, 'utf8')
  const hits = []
  const add = (offset, kind, text) => {
    if (ignored(source, offset)) return
    hits.push({ line: lineOf(source, offset), kind, text: text.replace(/\s+/g, ' ').trim() })
  }
  const scanScript = (code, base) => {
    for (const { text, offset, labelled } of literals(code)) {
      if (proseInScript(text) || labelled && /^[A-ZÀ-Ý]/.test(text.trim()) && !/^[A-Z0-9_]+$/.test(text.trim()) && LETTER.test(text)) add(base + offset, 'script', text)
    }
  }

  if (!path.endsWith('.vue')) {
    scanScript(source, 0)
    return hits
  }
  const { descriptor } = parseSfc(source, { filename: path })
  for (const block of [descriptor.script, descriptor.scriptSetup]) {
    if (block) scanScript(block.content, block.loc.start.offset)
  }
  const template = descriptor.template
  if (!template?.ast) return hits
  // `people`: the expression feeds an attribute or a mustache meant for people, where a single
  // capitalised word (`'Finition'`) is a text too.
  const expression = (code, offset, kind, people = false) => {
    try {
      for (const literal of literals(code, { asExpression: true })) {
        const value = literal.text.trim()
        const capitalised = /^[A-ZÀ-Ý]/.test(value) && !/^[A-Z0-9_]+$/.test(value)
        if (LETTER.test(value) && (proseInScript(value) || capitalised && (/\s/.test(value) || people))) add(offset + literal.offset, kind, literal.text)
      }
    } catch { /* v-for / v-slot syntax: not an expression */ }
  }
  const walk = node => {
    if (node.type === 2 /* TEXT */) {
      if (proseInTemplate(node.content)) add(node.loc.start.offset, 'text', node.content)
    } else if (node.type === 5 /* INTERPOLATION */) {
      expression(node.content.content, node.content.loc.start.offset, 'expression', true)
    } else if (node.type === 1 /* ELEMENT */) {
      for (const prop of node.props) {
        if (prop.type === 6 /* ATTRIBUTE */ && prop.value && PEOPLE_ATTRIBUTES.has(prop.name) && LETTER.test(prop.value.content) && !(prop.name === 'name' && !/\s/.test(prop.value.content))) {
          add(prop.value.loc.start.offset, `attr:${prop.name}`, prop.value.content)
        } else if (prop.type === 7 /* DIRECTIVE */ && prop.exp && prop.name !== 'for' && prop.name !== 'slot' && !TECHNICAL_BINDINGS.has(prop.arg?.content ?? '')) {
          expression(prop.exp.content, prop.exp.loc.start.offset, `bind:${prop.arg?.content ?? prop.name}`, PEOPLE_ATTRIBUTES.has(prop.arg?.content ?? ''))
        }
      }
      node.children?.forEach(walk)
    } else {
      node.children?.forEach(walk)
      for (const branch of node.branches ?? []) walk(branch)
    }
  }
  walk(template.ast)
  return hits
}
