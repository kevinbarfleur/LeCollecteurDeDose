// The language of the ascendancies' emblems (utils/ascendancyEmblems.ts, components/ui/StruckEmblem.vue), for the
// drawings of the events (engraved.mjs, engraved-walls.mjs): black outline, gold line, dark enamel, gems, and the
// slanted lines of an engraver. A drawing is a list of parts; there are three pictures of it: what is seen (art),
// how high each part stands (height, which gives the relief a light plays on), what shines by itself (light).
export const f = n => +n.toFixed(2)
export const poly = (points, closed = true) => `M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')}${closed ? ' Z' : ''}`
export const box = (x, y, w, h) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])
export const circle = (x, y, r) => `M${f(x - r)} ${f(y)} a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0 Z`
export const diamond = (x, y, w, h = w * 1.35) => poly([[x, y - h], [x + w, y], [x, y + h], [x - w, y]])
export const flip = points => points.map(([x, y]) => [200 - x, y])
const mix = (a, amount, b) => {
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), [x, y] = [rgb(a), rgb(b)]
  return '#' + x.map((v, i) => Math.round(v * amount + y[i] * (1 - amount)).toString(16).padStart(2, '0')).join('')
}
export const HUES = { wood: '#a8641f', silk: '#d3281e', jade: '#2fae86', ivory: '#f0d9a4', gold: '#d9963a', ember: '#ff9a3a', blood: '#e0261a', flesh: '#c4231b' }

/** One piece of the puppet, its parts from the back to the front. `z`: how near a part stands, 0 to 1. */
export class Piece {
  parts = []
  constructor(name, draw, { zoom = 1 } = {}) { this.name = name; this.zoom = zoom; draw(this) }
  /** What `draw` adds is moved by an SVG transform. */
  group(at, draw) { const before = this.at; this.at = before ? `${before} ${at}` : at; draw(); this.at = before }
  add(kind, d, options) { this.parts.push({ kind, d, at: this.at, w: 1.7, z: .5, hue: 'wood', ...options }) }
  plate(d, options) { this.add('plate', d, options) }
  line(d, options) { this.add('line', d, { w: 1.1, ...options }) }
  gem(d, options) { this.add('gem', d, { w: .8, hue: 'blood', ...options }) }
  glow(d, options) { this.add('glow', d, { w: 1, hue: 'ember', ...options }) }
  /** A flat shade over a part already there: the side of it the light does not reach. */
  shade(d, options) { this.add('shade', d, { amount: .4, ...options }) }
  /** The same, as an engraver darkens: fine slanted lines. */
  hatch(d, options) { this.add('hatch', d, { amount: .5, ...options }) }
  /** A row of small gold studs. */
  studs(points, r, options) { this.gem(points.map(([x, y]) => circle(x, y, r)).join(' '), { hue: 'gold', w: .45, soft: true, ...options }) }
}
export const range = (n, make) => Array.from({ length: n }, (_, k) => make(k))

/** The Vaal fret: a square spiral in a box, turned by `dx`. */
export const fret = (x, y, w, h, dx = 1) => {
  const p = (u, v) => [dx > 0 ? x + u * w : x + w - u * w, y + v * h]
  return poly([p(0, 1), p(0, 0), p(1, 0), p(1, .78), p(.38, .78), p(.38, .4), p(.66, .4)], false)
}

const gray = v => { const n = Math.round(Math.min(1, Math.max(0, v)) * 255); return `rgb(${n},${n},${n})` }
/** Gradients and hatching, for a drawing whose gold runs from `top` to `bottom`. */
export const defs = (top, bottom) => `<defs>
  <linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="0" y1="${top}" x2="0" y2="${bottom}"><stop offset="0" stop-color="#fff0c4"/><stop offset=".45" stop-color="#e3b264"/><stop offset="1" stop-color="#a06a2e"/></linearGradient>
  <linearGradient id="under" gradientUnits="userSpaceOnUse" x1="0" y1="${(top + bottom) / 2}" x2="0" y2="${bottom}"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#e8912c"/></linearGradient>
  <pattern id="hatch" width="1.5" height="1.5" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><rect width=".62" height="1.5" fill="#050302"/></pattern>
  ${Object.entries(HUES).map(([name, hue]) => `
  <radialGradient id="enamel-${name}" cx=".42" cy=".30" r=".9"><stop offset="0" stop-color="${mix(hue, .68, '#1c140f')}"/><stop offset=".6" stop-color="${mix(hue, .40, '#120d0a')}"/><stop offset="1" stop-color="${mix(hue, .15, '#0b0807')}"/></radialGradient>
  <radialGradient id="gem-${name}" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="${mix(hue, .35, '#fff6e8')}"/><stop offset=".45" stop-color="${hue}"/><stop offset="1" stop-color="${mix(hue, .55, '#120806')}"/></radialGradient>`).join('')}
  <radialGradient id="glossy" cx=".36" cy=".28" r=".8"><stop offset="0" stop-color="#ffe9b0"/><stop offset=".3" stop-color="#d9963a"/><stop offset=".75" stop-color="#7a4714"/><stop offset="1" stop-color="#2c1706"/></radialGradient>
  <linearGradient id="enamel-bright" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7e8c2"/><stop offset="1" stop-color="#b98d52"/></linearGradient>
  <linearGradient id="throat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140302"/><stop offset="1" stop-color="#5a0d07"/></linearGradient>
  <filter id="blur" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.4"/></filter>
</defs>`
const stroke = (d, color, w, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
const fill = (d, color, more = '') => `<path d="${d}" fill="${color}" ${more}/>`
/** A rounded thread standing over `z`. */
const thread = (d, z, w, high = .07) => [1, .8, .6, .4, .2].map((part, k) => stroke(d, gray(z + high * [.3, .6, .8, .94, 1][k]), w * part)).join('')

export const pictures = {
  art: ({ kind, d, w, hue, deep, dark, bright, glossy, throat, soft, amount, facet, pupil, skin, lit, edge }) => {
    if (skin) return stroke(d, '#080504', w * 2.5) + fill(d, '#8e1a12') + stroke(d, 'url(#gold)', w)
    if (kind === 'plate') return stroke(d, '#080504', w * 2.5) + fill(d, deep ? '#1c0504' : throat ? 'url(#throat)' : bright ? 'url(#enamel-bright)' : glossy ? 'url(#glossy)' : `url(#enamel-${hue})`) + stroke(d, 'url(#gold)', w)
    if (kind === 'shade') return fill(d, '#050302', `opacity="${amount}"`)
    if (kind === 'hatch') return fill(d, 'url(#hatch)', `opacity="${amount}"`)
    if (kind === 'line') return dark ? stroke(d, '#3a2210', w) : facet ? stroke(d, '#ffe3d2', w, 'opacity=".7"') : stroke(d, '#080504', w * 2.1) + stroke(d, 'url(#gold)', w)
    if (kind === 'gem') return pupil ? fill(d, '#0c0403') : stroke(d, '#080504', w * 2.4) + fill(d, dark ? '#1c0f06' : `url(#gem-${hue})`) + stroke(d, '#f3d08a', w)
    // the inked heads of the orb
    if (kind === 'contour') return stroke(d, 'url(#gold)', w)
    if (kind === 'plane') return fill(d, { '-1': '#7d2a22', 0: '#5e100b', 1: '#c4251a', 2: '#e23423', 3: '#ff8a55' }[lit])
    if (kind === 'ink') return edge ? stroke(d, '#080504', w * 2.6) + fill(d, '#160605') + stroke(d, 'url(#gold)', w) : stroke(d, '#080504', w) + fill(d, '#0b0504')
    if (kind === 'strands') return stroke(d, '#c4392a', w * 1.5) + stroke(d, '#f0a860', w * .55)
    if (kind === 'wrinkle') return stroke(d, '#1c0504', w)
    if (kind === 'mouth') return stroke(d, '#080504', w) + fill(d, '#3d0a07')
    if (kind === 'tooth') return stroke(d, '#080504', w) + fill(d, '#f6e2b2')
    if (kind === 'star') return fill(d, '#fff3d0')
    return stroke(d, '#080504', w * 2.6) + stroke(d, '#ffa04a', w)
  },
  height: ({ kind, d, w, z, dark, facet, pupil }) => {
    if (kind === 'plate') return stroke(d, gray(z - .05), w * 2.5) + fill(d, gray(z)) + thread(d, z, w * 1.15)
    if (kind === 'shade' || kind === 'hatch' || facet || pupil) return ''
    if (kind === 'line') return dark ? stroke(d, gray(z - .04), w) : stroke(d, gray(z - .035), w * 2.1) + thread(d, z, w * 1.15)
    if (kind === 'gem') return stroke(d, gray(z - .04), w * 2.4) + fill(d, gray(z + .04)) + thread(d, z, w * 1.15)
    if (kind === 'star') return fill(d, gray(.5))
    if (kind === 'plane') return ''
    if (kind === 'contour') return thread(d, z, w * 1.15)
    if (kind === 'ink' || kind === 'mouth' || kind === 'tooth') return fill(d, gray(z))
    if (kind === 'strands') return thread(d, .58, w, .05)
    if (kind === 'wrinkle') return stroke(d, gray(.44), w)
    return stroke(d, gray(z - .05), w * 2.2)
  },
  // (black where a part hides the light behind it)
  light: ({ kind, d, w, hue, dark, eye, soft, throat, facet, pupil, lit, skin }) => {
    if (skin) return stroke(d, '#000', w * 2.5) + fill(d, '#1a0302') + stroke(d, '#7a2a10', w)
    if (kind === 'plane') return fill(d, { '-1': '#140201', 0: '#0a0101', 1: '#3a0805', 2: '#6a1409', 3: '#a83a18' }[lit])
    if (kind === 'contour') return stroke(d, '#7a2a10', w)
    if (kind === 'ink' || kind === 'tooth') return stroke(d, '#000', w) + fill(d, '#000')
    if (kind === 'strands' || kind === 'wrinkle') return stroke(d, kind === 'strands' ? '#4a1408' : '#000', w)
    if (kind === 'mouth') return stroke(d, '#000', w) + fill(d, '#3a0a04')
    if (kind === 'plate') return stroke(d, '#000', w * 2.5) + fill(d, throat ? '#7a1406' : '#000') + stroke(d, 'url(#under)', w)
    if (kind === 'shade' || kind === 'hatch' || facet) return ''
    if (kind === 'line') return stroke(d, '#000', w * 2.1) + (dark ? '' : stroke(d, 'url(#under)', w))
    if (kind === 'gem') return dark || pupil ? fill(d, '#000') : fill(d, '#000') + fill(d, eye ? '#ff8a1c' : HUES[hue], `opacity="${eye ? .8 : soft ? .34 : .6}"`)
    if (kind === 'star') return fill(d, '#ffdf9a')
    return stroke(d, '#ff3a14', w * 2.6, 'opacity=".5"') + stroke(d, '#ff7a24', w)
  },
}
/** One picture of a drawing, as SVG. */
export const paint = (kind, parts) => parts.map(part => part.at ? `<g transform="${part.at}">${pictures[kind](part)}</g>` : pictures[kind](part)).join('')
