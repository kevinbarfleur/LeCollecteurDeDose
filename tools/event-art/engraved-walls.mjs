// The two idols of the gift's room, drawn like the casket (engraved.mjs): the one of the card's mask, colossal,
// asleep on the left, awake on the right with the Vaal orb between its teeth.
//   CLEAN=1 OUT=<working folder> python tools/event-art/walls.py      the channels and the shrines
//   node tools/event-art/engraved-walls.mjs <working folder>          this drawing
//   python tools/event-art/engraved_walls.py <working folder> <site folder>
// A wall is 400 x 500, y down. The eyes, the mouth and the plates are where utils/giftWalls.ts looks for them.
import { chromium } from '@playwright/test'
import { box, circle, defs, diamond, f, fret, paint, Piece, pictures, poly, range } from './enamel.mjs'

const out = process.argv[2]
if (!out) throw Error('node tools/event-art/engraved-walls.mjs <working folder>')
const AXIS = 148
const mirror = `translate(${2 * AXIS} 0) scale(-1 1)`
const both = (g, draw) => { draw(1); g.group(mirror, () => draw(-1)) }

function feather(g, angle, long, awake) {
  const hue = awake ? 'flesh' : 'jade', y = part => -long * part
  g.group(`translate(${AXIS} 196) rotate(${angle})`, () => {
    g.plate(`M-2.4 -40 C -6 ${f(y(.50))} -13 ${f(y(.60))} -12.4 ${f(y(.76))} C -11.8 ${f(y(.88))} -5 ${f(y(.96))} 0 ${-long} C 5 ${f(y(.96))} 11.8 ${f(y(.88))} 12.4 ${f(y(.76))} C 13 ${f(y(.60))} 6 ${f(y(.50))} 2.4 -40 Z`, { z: .30, hue, w: 1.7 })
    g.hatch(`M0 ${-long + 3} C 5 ${f(y(.95))} 11.6 ${f(y(.88))} 12 ${f(y(.76))} C 12.6 ${f(y(.60))} 6 ${f(y(.50))} 2.4 -42 L 0 -42 Z`, { amount: .6 })
    g.line(range(Math.floor((long * .68 - 50) / 6), k => { const at = -52 - k * 6, w = 4 + Math.min(1, k / 5) * 4.6; return `M${f(-w)} ${f(at - 5)} L0 ${f(at)} L${f(w)} ${f(at - 5)}` }).join(' '), { z: .3, w: .7 })
    g.line(`M0 -42 L0 ${f(y(.74))}`, { z: .34, w: 1.2 })
    g.plate(circle(0, y(.80), 6.6), { z: .38, hue: 'gold', w: 1.2 })
    g.gem(circle(0, y(.80), 3.2), { z: .42, w: .8, hue: awake ? 'ember' : 'blood' })
  })
}

function dress(g, awake) {
  const FEATHERS = [[101, 106], [85, 113], [68, 115], [51, 120], [34, 130], [17, 130]]
  for (const [k, [angle, long]] of FEATHERS.entries()) both(g, side => feather(g, -angle, awake && k === (side > 0 ? 1 : 4) ? long * .80 : long, awake))
  feather(g, 0, 134, awake)
  // the collar: three rows of beads
  range(3, row => {
    const r = [128, 117, 106][row], n = [35, 32, 29][row]
    range(n, k => {
      const a = (k - (n - 1) / 2) * 11.4 / r, x = AXIS + Math.sin(a) * r * 1.06, y = 217 + Math.cos(a) * r
      if (y < 276 || Math.abs(x - AXIS) > 112) return
      g.gem(circle(x, y, 4.6), { z: .30 + row * .05, w: 1, hue: row === 1 ? (awake ? 'flesh' : 'jade') : 'gold', soft: true })
    })
  })
  // ears: great discs, and what hangs from them
  both(g, () => {
    for (const x of [58, 69, 80]) {
      const low = x === 69 ? 284 : 276
      range(4, k => g.plate(box(x - 3.4, 232 + k * (low - 244) / 4, 6.8, (low - 244) / 4 - 1.4), { z: .40, hue: 'gold', w: .9 }))
      g.gem(diamond(x, low - 6, 3.4, 5), { z: .44, w: .8, hue: awake ? 'blood' : 'jade' })
    }
    g.plate(circle(69, 211, 20), { z: .52, hue: 'gold', w: 2 })
    g.gem(range(16, k => circle(69 + Math.sin(k / 8 * Math.PI) * 16.2, 211 + Math.cos(k / 8 * Math.PI) * 16.2, 1)).join(' '), { z: .54, hue: 'gold', w: .5, soft: true })
    g.line(circle(69, 211, 12), { z: .54, w: 1.4 })
    g.gem(circle(69, 211, 7), { z: .58, w: 1.2, hue: awake ? 'blood' : 'jade' })
  })
}

function crown(g, awake) {
  const steps = [[95, 156], [95, 128], [110, 128], [110, 115], [127, 115], [127, 102]]
  g.plate(poly([...steps, ...steps.map(([x, y]) => [2 * AXIS - x, y]).reverse()]), { z: .66, hue: 'gold', w: 2.2 })
  g.hatch(box(97, 130, 102, 22), { amount: .45 })
  both(g, () => {
    g.line(fret(100, 133, 12, 13) + fret(115, 133, 12, 13), { z: .66, w: 1.2 })
    g.line('M114 119 L114 125 M119.5 119 L119.5 125 M125 119 L125 125 M131 106 L131 111 M137 106 L137 111', { z: .66, w: 1.1 })
  })
  g.plate(circle(AXIS, 126, 15), { z: .72, hue: 'gold', w: 1.9 })
  g.line(range(12, k => { const a = k / 6 * Math.PI, at = r => `${f(AXIS + Math.sin(a) * r)} ${f(126 - Math.cos(a) * r)}`; return `M${at(10.5)} L${at(12.8)}` }).join(' '), { z: .73, w: 1 })
  g.gem(circle(AXIS, 126, 7.6), { z: .78, w: 1.4, hue: awake ? 'ember' : 'blood' })
  // the band and its frets
  const bow = x => 5 * (1 - ((x - AXIS) / 72) ** 2)
  g.plate('M76 148 Q148 158 220 148 L220 172 Q148 182 76 172 Z', { z: .76, hue: 'gold', w: 2.2 })
  range(8, k => { const x = 82 + k * 16.9, y = 153 + bow(x + 6.5); g.line(fret(x, y, 13, 13.4, k < 4 ? 1 : -1), { z: .77, w: 1.4 }) })
}

const spiral = 'M104 226 Q92 240 100 255 Q111 267 121 257 Q126 247 117 243 Q109 242 110 250'

function asleep(g) {
  dress(g, false)
  g.plate('M91 170 C 84 204 84 250 98 279 C 110 303 130 316 148 316 C 166 316 186 303 198 279 C 212 250 212 204 205 170 Q148 182 91 170 Z', { z: .60, hue: 'jade', w: 2.4 })
  g.hatch('M205 172 C 212 204 212 250 198 279 C 186 303 166 315 148 315 C 130 315 110 303 98 279 C 118 298 172 300 188 262 C 198 236 198 200 197 173 Z', { amount: .6 })
  both(g, () => {
    g.hatch('M98 202 Q118 184 139 203 L137 209 Q118 224 99 208 Z', { amount: .55 })
    g.plate('M99 204 Q118 188 138 205 Q118 219 99 204 Z', { z: .68, hue: 'jade', w: 1.7 })
    g.line('M106 202 Q118 193.6 131 202.4', { z: .7, w: .9 })
    g.line('M104 211.6 L101.4 216 M111 214.6 L109.6 219.6 M118.6 215.8 L118.6 221 M126 214.6 L127.6 219.6 M132.6 211.4 L135.6 215.4', { z: .66, w: 1.4 })
    g.line('M98 190 Q117 176 139 190', { z: .72, w: 3 })
    g.line(spiral, { z: .64, w: 1.4 })
    g.gem([[92.5, 212], [92, 220], [93, 228]].map(([x, y]) => circle(x, y, 1.5)).join(' '), { z: .64, hue: 'gold', w: .6, soft: true })
  })
  // the nose and its ring, a mouth that knows something
  g.plate('M142 192 L154 192 L161 233 Q165 243 157 245 L139 245 Q131 243 135 233 Z', { z: .76, hue: 'jade', w: 1.8 })
  g.hatch('M150 194 L154 194 L161 234 Q164 242 157 244 L150 244 Z', { amount: .55 })
  g.line('M138.6 246 A 10.4 10.4 0 1 0 157.4 246', { z: .86, w: 3 })
  g.gem(circle(138.6, 246, 2.6) + circle(157.4, 246, 2.6), { z: .88, w: .8 })
  g.plate('M113 270 Q131 266 143 268.6 L148 271 L153 268.6 Q165 266 183 270 Q170 291 148 291 Q126 291 113 270 Z', { z: .72, hue: 'gold', w: 1.7 })
  g.line('M113 270 Q131 277.6 148 276.6 Q165 277.6 183 270 M108 265 Q109 270 113 270 M188 265 Q187 270 183 270', { z: .72, w: 1.6 })
  g.gem(circle(148, 301, 3.6), { z: .74, w: 1 })
  g.line('M130 300 Q135 306 141 307 M166 300 Q161 306 155 307', { z: .64, w: 1.2 })
  g.gem(diamond(148, 185, 4.4, 6), { z: .74, w: 1 })
  crown(g, false)
}

function awake(g) {
  dress(g, true)
  g.plate('M91 170 C 84 204 86 236 91 258 C 96 294 113 331 148 332 C 183 331 200 294 205 258 C 210 236 212 204 205 170 Q148 182 91 170 Z', { z: .60, hue: 'jade', w: 2.4 })
  g.hatch('M205 172 C 212 204 210 236 205 258 C 200 294 183 330 148 331 C 113 330 96 294 91 258 C 104 300 122 318 148 319 C 176 318 192 294 196 256 C 199 232 199 200 197 173 Z', { amount: .6 })
  both(g, () => {
    g.hatch('M95 186 L141 202 L139 214 Q120 228 100 214 Z', { amount: .6 })
    g.plate('M98 188 L139.4 202 Q138 218 119.6 219 Q101 217 98 188 Z', { z: .50, throat: true, w: 2 })
    g.line('M94 178 L 142 196', { z: .78, w: 4.4 })
    g.line('M97 170.5 L 112 176 M99 223 Q110 230 124 226', { z: .66, w: 1.3 })
    g.line('M100 232 Q93 244 98 256 Q103 263 108 258 Q110 251 104 249', { z: .64, w: 1.4 })
    g.line('M97 274 Q101 296 114 312', { z: .64, w: 1.3 })
  })
  g.plate('M142.6 199 L153.4 199 L163 238 L155 243 L148 239 L141 243 L133 238 Z', { z: .76, hue: 'jade', w: 1.9 })
  g.hatch('M149 201 L153 201 L162 237 L155 242 L149 239 Z', { amount: .55 })
  // the jaws, and what they hold
  const ellipse = (rx, ry) => `M${AXIS - rx} 283.3 a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`
  g.plate(ellipse(37, 34), { z: .70, hue: 'gold', w: 1.9 })
  g.plate(ellipse(32.4, 29.4), { z: .30, throat: true, w: 1.6 })
  range(18, k => {
    const a = (k + .5) / 18 * Math.PI * 2, wide = .125, up = Math.cos(a), long = Math.abs(up) < .3 ? .16 : k === 1 || k === 16 || k === 7 || k === 10 ? .46 : .30
    const at = (angle, r) => [AXIS + Math.sin(angle) * 33 * r, 283.3 - Math.cos(angle) * 30 * r]
    g.plate(poly([at(a - wide, 1.0), at(a + wide, 1.0), at(a, 1 - long)]), { z: .74, hue: 'ivory', w: .9, bright: true })
  })
  // blood over the lip
  g.gem('M124 308 Q129 316 135 316.4 L135 322 Q135 325 137.4 325 Q139.8 325 139.8 322 L139.8 317.4 L146 318 L146 333 Q146 337 149 337 Q152 337 152 333 L152 318 L158 317 L158 325 Q158 328 160.4 328 Q162.8 328 162.8 325 L162.8 315.4 Q168 313 172 308 Q162 317 148 317 Q134 317 124 308 Z', { z: .78, w: 1, soft: true })
  g.gem(diamond(148, 185, 4.4, 6), { z: .74, w: 1, hue: 'ember' })
  crown(g, true)
  // it broke as it woke
  g.glow('M205 214 L 190 222 L 194 236 L 180 248 M190 222 L 180 214 M194 236 L 203 244 M92 246 L 104 270 L 100 284 M126 156 L 131 170 L 124 182 L 128 190 M131 170 L 142 176 M170 110 L 164 122 L 172 134 L 166 150', { z: .6, w: 1.5 })
}

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 2000 }, deviceScaleFactor: 2 })
  for (const [name, draw] of [['left', asleep], ['right', awake]]) {
    const { parts } = new Piece(name, draw)
    for (const kind of [...Object.keys(pictures).filter(kind => kind !== 'light'), 'crack']) {
      const drawn = kind === 'crack' ? parts.filter(part => part.kind === 'glow').map(({ d }) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/>`).join('') : paint(kind, parts)
      await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="1600" height="2000" viewBox="0 0 400 500">${defs(60, 350)}${drawn}</svg>`)
      await page.screenshot({ path: `${out}/wall-${name}-${kind}.png`, omitBackground: true })
    }
  }
} finally {
  await browser.close()
}
