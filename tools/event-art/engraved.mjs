// The relic drawn instead of rendered: the casket of offering in the language of the ascendancies' emblems
// (utils/ascendancyEmblems.ts, components/ui/StruckEmblem.vue): black outline, gold line, dark enamel, gems.
//   node tools/event-art/engraved.mjs <working folder>     then     python tools/event-art/engraved.py <working folder> <site folder>
// It is drawn in pieces, like a puppet: utils/cardFinish/eventPuppet.ts puts them together and moves them. All
// the pieces are laid on one sheet, of which there are three pictures: what is seen (art), how high each part
// stands (height, which gives the relief a light plays on), and what shines by itself (light).
// Each piece is drawn where it stands on the closed casket, in a box of 200 x 200, y down. Those that come in
// pairs are drawn once, on the left.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { box, circle, defs, diamond, f, flip, fret, paint, Piece, pictures, poly, range } from './enamel.mjs'

const out = process.argv[2]
if (!out) throw Error('node tools/event-art/engraved.mjs <working folder>')
mkdirSync(out, { recursive: true })

const pieces = [], piece = (...given) => pieces.push(new Piece(...given))
// ---------------------------------------------------------------- the casket
piece('body', g => {
  // the front, its panels, its two pillars
  g.plate(box(36, 108, 128, 73), { z: .44 })
  g.shade(box(36, 108, 128, 5), { amount: .55 })
  for (const side of [1, -1]) {
    const at = (x, w) => side > 0 ? x : 200 - x - w, X = x => side > 0 ? x : 200 - x
    g.hatch(box(at(54, 40), 112, 40, 68))
    g.plate(box(at(36, 17), 108, 17, 73), { z: .52, hue: 'gold' })
    g.hatch(box(at(side > 0 ? 47 : 36.9, 5.2), 109, 5.2, 71), { amount: .4 })
    for (const y of [112.5, 146.5]) g.line(fret(at(40, 9), y, 9, 11.5, side) + fret(at(40, 9), y + 27, 9, -11.5, side), { z: .52 })
    g.gem(diamond(X(44.5), 143, 2.3, 2.9), { z: .56, w: .7 })
    g.line(box(at(57.5, 28), 112.5, 28, 19.5) + box(at(57.5, 28), 154.5, 28, 21), { z: .44, w: .8 })
    g.line(fret(at(61, 9), 116.5, 9, 11.5, side) + fret(at(61, 9), 158.5, 9, 13, side), { z: .44, w: .9 })
    g.studs([[59.8, 114.8], [59.8, 129.6], [59.8, 156.8], [59.8, 173.2]].map(([x, y]) => [X(x), y]), .8, { z: .46 })
  }
  // the silk crossed over it
  g.plate(box(53, 136.5, 94, 13.5), { z: .56, hue: 'silk' })
  g.line(poly([[53, 139.6], [147, 139.6]], false) + poly([[53, 146.9], [147, 146.9]], false), { z: .56, w: .7 })
  // what stands under it: steps, a row of teeth
  g.plate(poly([[30, 180], [170, 180], [170, 188], [162, 188], [162, 195], [138, 195], [138, 188], [62, 188], [62, 195], [38, 195], [38, 188], [30, 188]]), { z: .5 })
  g.line(poly(range(41, k => [40 + k * 3, k % 2 ? 182.6 : 185.8]), false), { z: .5, w: .75 })
  g.studs([[34, 184.2], [166, 184.2]], 1.3, { z: .54 })
  for (const x of [50, 150]) g.gem(diamond(x, 191, 2.6, 1.9), { z: .54, w: .6 })
})
piece('strap', g => {
  g.plate(box(88, 107, 24, 74), { z: .58, hue: 'silk' })
  g.line(poly([[91.6, 108], [91.6, 180]], false) + poly([[108.4, 108], [108.4, 180]], false), { z: .58, w: .7 })
})
piece('strap-torn', g => {
  g.plate(poly([[88, 180], [88, 117], [91.5, 121], [95, 113], [99, 120], [103.5, 111.5], [107.5, 119], [112, 114], [112, 180]]), { z: .58, hue: 'silk' })
  g.line(poly([[91.6, 124], [91.6, 180]], false) + poly([[108.4, 124], [108.4, 180]], false), { z: .58, w: .7 })
})
piece('lid', g => {
  const steps = [[26, 108], [26, 92], [40, 92], [40, 80], [56, 80], [56, 69]]
  g.plate(poly([...steps, ...flip(steps).reverse()]), { z: .50 })
  g.shade(box(26, 104, 148, 4), {})
  g.hatch(box(41, 81, 118, 10.5), { amount: .4 }); g.hatch(box(57, 70, 86, 9.5), { amount: .4 })
  g.line(poly([[40, 92], [160, 92]], false) + poly([[56, 80], [144, 80]], false), { z: .5, w: 1.3 })
  for (const side of [1, -1]) {
    const x = v => side > 0 ? v : 200 - v
    for (let k = 0; k < 4; k++) g.line(fret(side > 0 ? 31.5 + k * 14 : 200 - 31.5 - k * 14 - 9.5, 95.6, 9.5, 8, side), { z: .5, w: .95 })
    for (let k = 0; k < 4; k++) g.line(poly([[x(50.5 + k * 9.5), 83], [x(50.5 + k * 9.5), 89]], false), { z: .5, w: .9 })
    for (let k = 0; k < 2; k++) g.line(poly([[x(70 + k * 9), 72], [x(70 + k * 9), 77]], false), { z: .5, w: .9 })
    g.gem(diamond(x(45.2), 86, 2.2, 3), { z: .54, w: .7 }); g.gem(circle(x(62.5), 74.5, 2), { z: .54, w: .7 })
    g.studs(range(3, k => [x(55.2 + k * 9.5), 86]), .75, { z: .52 })
  }
  g.plate(box(88, 69, 24, 39), { z: .60, hue: 'silk' })
  g.line(poly([[91.6, 69], [91.6, 108]], false) + poly([[108.4, 69], [108.4, 108]], false), { z: .6, w: .7 })
})
piece('bell', g => {
  g.line(poly([[29.5, 106], [29.5, 115]], false), { w: .9 })
  g.plate(circle(29.5, 121, 6.2), { z: .62, hue: 'gold', w: 1.3, glossy: true })
  g.line('M23.8 119.6 Q29.5 122 35.2 119.6', { z: .64, w: .8 })
  g.line('M29.5 122.6 L29.5 126', { z: .6, w: 1.3, dark: true })
  g.studs([[29.5, 122.3]], 1, { z: .6, dark: true })
})

// ---------------------------------------------------------------- the bow
piece('tail', g => {
  // cut like a swallow's, thrown over the lid
  g.plate('M96 62 C 84 68 70 80 63 96 C 59 106 57 116 56 128 L 63.5 122.5 L 71 130 C 72 116 76 104 83 94 C 89 85 96 76 100 70 Z', { z: .70, hue: 'silk' })
  g.hatch('M83 94 C 76 104 72 116 71 128 L 66 124 C 67 112 72 100 79 90 C 86 81 93 75 99 69 L 100 71 C 95 77 89 85 83 94 Z', { amount: .55 })
  g.line('M93 66.5 C 80 74 69 86 64.8 99 C 62 108 60.6 115 59.8 121.8 M97.6 71.4 C 89 80 80 90 75.6 100 C 71.6 109 69.6 116 68.6 123.6', { z: .7, w: .7 })
  for (const [x, y] of [[82.5, 81.8], [74.6, 91.4], [69.6, 102], [66.4, 113]]) g.gem(diamond(x, y, 1.8, 2.5), { z: .74, hue: 'gold', w: .5, soft: true })
})
piece('loop', g => {
  // its inside first, then the turn of the silk
  g.plate('M98 57 C 92 32 66 14 46 20 C 28 26 30 48 46 56 C 62 63 84 62 98 59 Z', { z: .74, hue: 'silk', w: 1.9 })
  g.plate('M86 53 C 78 40 64 30 53 32 C 43 35 45 46 54 50 C 64 54 76 54 86 53 Z', { z: .62, hue: 'silk', deep: true, w: 1.2 })
  g.hatch('M97 58.5 C 84 61 62 62 46 55 C 40 52 36 47 35 42 C 40 49 46 52 54 53 C 66 56 80 56 97 58.5 Z', { amount: .6 })
  g.line('M95 53 C 86 35 66 20 48 25 M95 59.5 C 82 60.5 62 60 48 53', { z: .74, w: .8 })
  g.line('M91 46 C 85 37 77 30 69 26 M37 41 C 38 46 41 50 45 52 M80 49 C 73 41 64 36 56 36 M76 51 C 70 46 62 42 55 41', { z: .74, w: .65 })
})
piece('knot', g => {
  g.plate('M88 50 Q100 44 112 50 L115 60 Q112 69 100 71 Q88 69 85 60 Z', { z: .84, hue: 'silk', w: 1.9 })
  g.hatch('M86 60 Q88 69 100 70.5 Q112 69 114 60 Q112 65 100 66 Q88 65 86 60 Z', { amount: .6 })
  g.line('M92 52 Q90 60 93 67 M108 52 Q110 60 107 67', { z: .84, w: .8 })
  g.gem(diamond(100, 59.5, 5.4, 7.4), { z: .88, w: 1 })
  g.line('M100 52.8 L 100 66.2 M94.8 59.5 L105.2 59.5', { z: .92, w: .35, facet: true })
})
// jade holly, ruby berries
piece('holly', g => {
  g.plate('M100 60 Q95 57 93.6 51.6 Q90.6 53.6 88 50.6 Q89.4 47 87 44.6 Q83.8 45.8 81.6 42.6 Q83.6 39.6 82 36.4 Q79 36.4 76.4 33 Q83 33.4 85.4 31.2 Q87.6 34 91 32.8 Q91.6 36.8 95 37.4 Q94.6 41 98 42.8 Q97.2 47 100.6 49.6 Q100 55 100 60 Z', { z: .78, hue: 'jade', w: 1.2 })
  g.line('M98.6 56 C 94 47 87 39 79.6 34.6 M94.4 48.6 L 90 48.4 M94.4 48.6 L 95.4 43.4 M89.4 42.6 L 85.2 42 M89.4 42.6 L 90 37.6', { z: .8, w: .65 })
})
piece('berry', g => g.gem(circle(100, 48, 3.3), { z: .9, w: .8 }))
// a quetzal's feather, planted behind the lid
piece('feather', g => {
  g.plate('M98.9 102 C 97 92 91 80 91.6 64 C 92 52 96 43 100 36 C 104 43 108 52 108.4 64 C 109 80 103 92 101.1 102 Z', { z: .3, hue: 'jade', w: 1.3 })
  g.hatch('M100 38 C 104 45 107.6 53 108 64 C 108.4 79 103 91 101 101 L100 101 Z', { amount: .6 })
  g.line(range(9, k => { const y = 91 - k * 4.4, w = 2.6 + Math.sin(Math.min(1, k / 6) * 1.5) * 3.6; return `M${f(100 - w)} ${f(y - 4.2)} L100 ${f(y)} L${f(100 + w)} ${f(y - 4.2)}` }).join(' '), { z: .3, w: .55 })
  g.line('M100 101 L 100 50', { z: .34, w: .9 })
  g.plate(circle(100, 49, 4.7), { z: .36, hue: 'gold', w: .9 })
  g.gem(circle(100, 49, 2.3), { z: .4, w: .6 })
})

// ---------------------------------------------------------------- the mask, set in its sun
const [cx, cy] = [100, 146], spin = (a, r) => [cx + Math.sin(a) * r, cy - Math.cos(a) * r]
piece('rays', g => {
  g.plate(poly(range(64, k => spin((k + .5) / 64 * Math.PI * 2, [38.6, 32, 35.4, 32][k % 4]))), { z: .72, hue: 'gold', w: 1.4 })
  g.line(range(16, k => poly([spin((k * 4 + .5) / 64 * Math.PI * 2, 31), spin((k * 4 + .5) / 64 * Math.PI * 2, 35.4)], false)).join(' '), { z: .73, w: .6 })
})
piece('ring', g => {
  g.plate(circle(cx, cy, 30), { z: .76, hue: 'gold', w: 1.5 })
  g.studs(range(24, k => spin(k / 24 * Math.PI * 2, 27.7)), .8, { z: .78 })
  for (const x of [-1, 1]) { g.plate(circle(cx + x * 27.5, cy + 1, 4.8), { z: .84, hue: 'gold', w: 1.4 }); g.gem(circle(cx + x * 27.5, cy + 1, 2), { z: .86, w: .7 }) }
})
piece('face', g => {
  g.plate(circle(cx, cy, 25), { z: .84, hue: 'jade', w: 1.7 })
  g.hatch('M100 170 A 24 24 0 0 0 123.6 142 A 29 29 0 0 1 77 154 A 24 24 0 0 0 100 170 Z', { amount: .55 })
  g.hatch('M77 138.6 Q88 133 97 140 L95.6 150.6 Q87 154 78.6 150 Z M123 138.6 Q112 133 103 140 L104.4 150.6 Q113 154 121.4 150 Z', { amount: .6 })
})
piece('crown', g => {
  // the band and the stepped crown over it
  g.line(poly([[80.5, 133.5], [84, 133.5], [84, 129.5], [89.5, 129.5], [89.5, 125.8], [110.5, 125.8], [110.5, 129.5], [116, 129.5], [116, 133.5], [119.5, 133.5]], false), { z: .86, w: 1.2 })
  g.line(poly([[95, 121.6], [95, 125.8]], false) + poly([[105, 121.6], [105, 125.8]], false) + poly([[89, 124], [89, 129]], false) + poly([[111, 124], [111, 129]], false), { z: .86, w: .8 })
  g.gem(diamond(100, 131, 3.3, 4.6), { z: .9, w: .9 })
})
piece('nose', g => {
  g.plate(poly([[98.2, 141.5], [101.8, 141.5], [105, 152.6], [95, 152.6]]), { z: .92, hue: 'jade', w: 1.1 })
  g.line('M80.4 151.6 Q81.4 155 84 156 M119.6 151.6 Q118.6 155 116 156', { z: .88, w: .7 })
})
piece('brow', g => g.line('M79.6 140.4 Q87.6 134.4 96.6 140.2', { z: .92, w: 2 }))
piece('brow-fierce', g => g.line('M79.6 135.2 L 96.8 142', { z: .92, w: 2.3 }))
piece('eye-shut', g => g.line('M81.5 145.5 Q88 151.5 94.5 146.5 M83.2 148.8 L 82 150.8 M87 150.2 L 86.6 152.4 M91 149.8 L 91.8 151.8', { z: .88, w: 1.3 }))
piece('eye', g => g.gem('M79.6 142 L 94.4 146 Q93.6 150.6 88 151.2 Q81.6 150.6 79.6 142 Z', { z: .88, hue: 'ember', w: 1, eye: true }))
piece('pupil', g => g.gem(poly([[87.4, 143.6], [89.3, 147.2], [87.4, 150.8], [85.5, 147.2]]), { z: .9, w: .1, pupil: true }))
// a nutcracker's mouth: the teeth above, those of the jaw below, the dark between them
const lip = 'M78.5 153 Q89 157.6 100 157.6 Q111 157.6 121.5 153'
piece('throat', g => g.plate(`${lip} Q119 171 100 171.4 Q81 171 78.5 153 Z`, { z: .7, throat: true, w: 1.2 }))
const teeth = (from, to, w) => range(7, k => { const x = 85.4 + k * 4.87, a = Math.sin((k + 1) / 8 * Math.PI); return poly([[x, from + a * w[0]], [100 + (x - 100) * .95, to + a * w[1]]], false) }).join(' ')
piece('teeth', g => {
  g.plate(`${lip} L 120 160 Q110 164.4 100 164.4 Q90 164.4 80 160 Z`, { z: .88, hue: 'ivory', w: 1.4, bright: true })
  g.line(teeth(155, 161.4, [2.4, 2.6]), { z: .88, w: .85, dark: true })
})
piece('jaw', g => {
  g.plate('M80 160 Q90 164.4 100 164.4 Q110 164.4 120 160 Q117 171.6 100 172 Q83 171.6 80 160 Z', { z: .9, hue: 'ivory', w: 1.4, bright: true })
  g.line(teeth(161.8, 165.6, [2.4, 5.2]), { z: .88, w: .85, dark: true })
})

// ---------------------------------------------------------------- what the sacrifice lets out
// A tendril laid straight, its root on the left: the puppet bends it
const TENDRIL = 124, thick = s => 5.6 * (1 - s) ** .72 + .55
piece('tendril', g => {
  const edge = side => range(61, k => [k / 60 * TENDRIL, side * thick(k / 60)])
  g.plate(poly([...edge(-1), ...edge(1).reverse()]), { z: .5, hue: 'flesh', w: 1 })
  g.hatch(poly([...range(41, k => [k / 60 * TENDRIL, thick(k / 60) * .25]), ...edge(1).slice(0, 41).reverse()]), { amount: .6 })
  g.line(poly(range(46, k => [k / 60 * TENDRIL + 2, -thick(k / 60) * .46]), false), { z: .54, w: .5 })
  range(13, k => { const s = .04 + k * .058; g.gem(circle(s * TENDRIL, thick(s) * .3, .3 + thick(s) * .24), { z: .56, hue: 'gold', w: .4, soft: true }) })
})
piece('blood', g => {
  g.gem('M56 107 L 144 107 L144 111 Q142.6 114.4 140 114 Q137 113.4 136 116.4 Q134.6 119.6 132 117.4 Q130.4 113.4 127 114.4 Q124 116.6 122 113.6 L 78 113.6 Q76.6 117.4 73.4 116.8 Q71 113.6 68.4 115 Q66 118.6 63.4 116 Q61.6 112.4 58.4 113 Q56 112.6 56 110 Z', { z: .54, w: .9, soft: true })
})
piece('drip', g => g.gem('M97.4 100 L 102.6 100 L 102.6 117 Q102.6 121 100 121 Q97.4 121 97.4 117 Z', { z: .55, w: .8, soft: true }))
piece('drop', g => g.gem('M100 95.4 Q103.4 100.6 103.2 102.6 Q102.8 105.6 100 105.6 Q97.2 105.6 96.8 102.6 Q96.6 100.6 100 95.4 Z', { z: .6, w: .7 }))
piece('cracks', g => {
  g.glow('M164 128 L 156 132.6 L 158 140 L 147 145.6 M 156 132.6 L 150 126 M 158 140 L 163.4 144 M 36 161 L 45 157 L 49 164.6 L 60 160.6 L 64.6 168 M 49 164.6 L 46 173 M 45 157 L 43 149.6 M 143 181 L 141 172 L 147 165.6 L 144 157 M 147 165.6 L 155 163 M 62 108 L 60 119 L 66 126 L 63 134', { z: .5 })
})
piece('chip-wood', g => { g.plate('M94 96 L 103 93.4 L 107 101 L 99 106 L 93.4 102 Z', { hue: 'wood', w: 1.2 }); g.line('M97 98.4 L 102.6 97 L 103.4 101', { w: .7 }) })
piece('chip-jade', g => g.plate('M96 94 L 104.4 98 L 100.6 106 L 95 101 Z', { hue: 'jade', w: 1.1 }))
piece('chip-gold', g => g.plate('M100 92.6 L 104 103 L 96 103 Z', { hue: 'gold', w: 1.1 }))
// a glint: four points, and nothing but light
piece('star', g => g.add('star', 'M100 90 Q100.6 99.4 110 100 Q100.6 100.6 100 110 Q99.4 100.6 90 100 Q99.4 99.4 100 90 Z', {}))

// The Vaal orb of the site (public/images/vaal-risitas.png), drawn: three laughing heads grown into one, the
// middle one in front. Same measures as that picture (475 x 526): flat reds, masses of black ink, a gold contour.
// Each head is a piece of its own, for each to laugh in its turn.
const head = (name, draw) => piece(name, g => g.group('scale(.4)', () => {
  const contours = []
  draw({
  skin: d => { contours.push(d); g.plate(d, { hue: 'flesh', w: 6.5, z: .5, skin: true }) },
  /** The planes of the face: `lit` 0 (in the shade) to 2 (full light). */
  plane: (lit, d) => g.add('plane', d, { lit }),
  hair: (d, strands) => { g.add('ink', d, { z: .56, w: 5, edge: true }); g.add('strands', strands, { w: 3.4 }) },
  ink: d => g.add('ink', d, { z: .58, w: 2.6 }),
  mouth: d => g.add('mouth', d, { z: .40, w: 4.5 }),
  tongue: d => g.add('plane', d, { lit: -1 }),
  tooth: d => g.add('tooth', d, { z: .52, w: 2 }),
  wrinkle: (d, w = 3.6) => g.add('wrinkle', d, { w }),
  /** What light is left in an eye creased by laughter: a lid, a glint. */
  glint: d => g.add('plane', d, { lit: 3 }),
  })
  for (const d of contours) g.add('contour', d, { w: 6.5, z: .5 })
}), { zoom: .42 })

head('head-left', ({ skin, plane, hair, ink, mouth, tongue, tooth, wrinkle, glint }) => {
  const eyes = () => glint('M30 252 C38 260 52 261 62 255 C52 258 40 258 30 252 Z M41 245.6 L45.4 244.8 L45 248.8 L41.4 249 Z M30 232 C40 226 52 230 60 238 C50 235 40 234 30 236 Z')
  skin('M142 80 L95 82.5 C80 83 66 92 54 102 C42 114 32 126 27 140 C19 160 17 190 19 225 C17 240 9 262 6.5 285 C8 305 17 325 22 342 C26 360 32 378 45 402 C50 412 56 420 61 427 C76 435 95 441 112 440 C124 440 132 436 150 430 L170 300 L160 120 Z')
  plane(0, 'M26 190 C28 160 40 138 60 132 C46 160 42 190 46 214 C36 212 28 216 24 224 Z M10 300 C20 330 40 380 58 406 C76 418 100 420 128 412 L140 430 C110 440 80 436 61 426 C40 400 24 350 10 300 Z M82 232 L112 236 L108 290 L88 262 Z')
  plane(1, 'M66 134 C76 140 84 146 90 146 C98 142 106 138 113 137 L108 224 C98 224 88 226 82 232 C74 224 66 216 50 210 C44 190 50 160 66 134 Z M28 268 C38 262 50 264 56 272 C52 284 42 294 34 304 C26 296 22 282 28 268 Z M58 366 C76 372 92 370 106 360 C112 376 110 392 102 398 C88 404 72 402 62 392 C58 384 56 374 58 366 Z')
  plane(2, 'M74 146 C84 154 98 150 106 146 L103 214 C92 216 84 220 78 214 C70 200 68 170 74 146 Z M70 262 C74 248 80 240 84 240 C82 258 84 276 94 288 C88 294 70 294 62 288 C62 278 66 270 70 262 Z M70 378 C82 380 94 378 100 374 C102 386 98 392 90 394 C80 394 72 390 70 378 Z')
  hair('M19 225 C15 190 18 160 29 134 C38 115 50 104 58 100 C70 88 82 83 95 82.5 L142 80 L150 130 L112 137 C104 137 96 142 88 148 C80 144 74 137 66 133 C56 131 46 138 40 146 C30 160 27 180 25 206 Z',
    'M46 128 C50 118 56 110 64 104 M60 122 C64 110 72 100 82 95 M74 126 C76 112 84 100 96 93 M88 134 C90 116 98 102 112 93 M102 126 C106 112 114 102 128 94 M28 172 C30 158 34 146 42 136')
  ink('M27 222 C31 212 38 211 47 215 C55 219 61 221 64 227 L69 241 C61 232 54 227 47 225 C40 222 33 220 27 222 Z'); ink('M85 227 C95 230 102 225 122 225 L122 237 C106 234 97 237 89 238 Z')
  ink('M25 246 C32 240 44 238 52 245 L68 252 C60 254 52 257 43 256 C36 256 31 252 25 246 Z')
  eyes()
  wrinkle('M26 256 C36 264 52 264 66 256 M39 206 L55 210 M54 278 C46 290 36 300 32 312 M27 312 C36 336 44 362 52 392 M54 406 C70 416 92 419 118 412', 4)
  wrinkle('M71 246 C70 262 56 276 56 286 C57 296 66 300 76 300 C86 301 98 299 100 288 C100 282 97 280 94 277', 5)
  mouth('M48 321 C66 319 90 320 124 328 L122 340 C108 350 94 353 82 352 C70 351 60 344 55 334 Z'); tongue('M66 343 C78 337 100 337 114 342 C102 350 92 351 82 350.6 C75 350 70 347 66 343 Z'); tooth('M57 326 L66 326.4 L65.4 336 L59.4 335.4 Z')
  ink('M52 299 C62 304 72 303 80 304 C90 304 98 301 112 300 L124 332 C108 326 92 323 76 322 C64 321 52 323 43 329 C38 324 34 318 36 313 C42 309 48 305 52 299 Z')
  wrinkle('M58 354 C70 364 88 364 104 353', 5)
})
head('head-right', ({ skin, plane, hair, ink, mouth, tongue, wrinkle, glint }) => {
  skin('M318 150 C340 128 356 125 372 125 L392 127 C404 131 414 131 422 134 C436 142 448 154 457 171 C466 188 471 200 471 212 C470 235 464 260 465 290 L468 301 C466 312 465 320 462 327 C458 338 452 348 449 357 C446 366 444 372 440 377 L430 393 L434 403 C426 414 418 426 410 435 C400 446 392 452 382 460 C372 470 362 480 350 484 C340 488 330 488 320 488 C304 488 296 485 288 481 C276 474 262 460 252 440 L280 250 Z')
  plane(0, 'M414 240 C408 262 414 290 416 320 C414 350 404 384 380 416 C356 444 326 456 290 450 L276 444 L272 466 C288 484 320 488 350 482 C384 460 412 432 433 404 L428 392 C424 376 424 366 424 356 Z M334 282 C326 296 330 312 338 322 L352 332 C346 316 336 304 340 296 Z')
  plane(1, 'M346 188 C362 180 392 178 412 184 C420 200 418 222 408 240 C404 256 402 262 396 268 C384 260 360 260 326 262 C322 240 330 206 346 188 Z M338 318 C352 324 374 322 388 306 C400 324 396 352 384 380 C376 366 362 346 338 318 Z M286 402 C304 408 328 404 348 384 C360 392 352 424 328 436 C312 444 292 444 280 438 Z')
  plane(2, 'M346 208 C366 200 390 200 400 196 C404 214 394 236 388 250 C368 254 346 254 330 252 C330 236 336 220 346 208 Z M318 286 C310 300 302 316 302 326 C306 334 324 334 330 328 C326 316 320 304 322 286 Z M352 326 C366 330 380 324 386 318 C388 332 382 344 374 352 C364 346 358 336 352 326 Z M292 414 C304 418 316 416 324 410 C322 426 314 434 300 434 C292 432 290 422 292 414 Z')
  hair('M326 180 C334 150 350 126 372 125 L392 127 C404 131 414 131 422 134 C436 142 448 154 457 171 C466 188 471 200 471 212 C470 235 463 250 465 290 C452 292 446 303 440 315 C432 330 428 345 423 358 L410 349 C418 325 416 300 414 285 C409 265 408 250 413 240 C421 222 422 200 416 185 C410 178 395 177 375 178 C362 178 352 180 346 188 C338 188 332 186 326 180 Z',
    'M346 172 C352 154 364 142 380 137 M364 168 C374 152 388 144 406 144 M384 168 C396 156 412 152 430 156 M404 170 C418 164 434 166 448 178 M424 190 C438 190 450 198 460 212 M428 212 C440 212 450 220 460 234 M422 234 C434 238 446 246 456 260 M420 258 C430 264 442 270 456 274')
  // the ear
  skin('M456 294 C464 296 463 306 460 316 C455 332 446 342 442 352 C439 364 434 372 429 369 C426 364 430 352 434 342 C440 330 446 318 450 306 Z'); wrinkle('M455 304 C452 318 440 334 436 352', 3.4)
  ink('M324 262 C332 266 338 269 346 267 C358 266 372 264 380 269 C388 276 394 286 397 299 C388 288 380 281 370 279 C356 276 344 279 333 278 C328 274 325 268 324 262 Z')
  ink('M334 297 C344 288 362 288 378 303 L390 304 C376 308 364 308 356 306 C348 305 340 302 334 297 Z')
  glint('M338 302 C348 312 364 314 378 308 C364 309 350 307 338 302 Z M349 295 L354 294.4 L354 299 L349.6 299 Z M344 284 C356 278 370 282 380 294 C368 288 356 286 344 288 Z')
  wrinkle('M338 306 C348 318 364 320 378 314 M326 217 L340 220 M329 231 L350 233.6 M412 211 C406 226 400 236 394 248 M382 317 C390 324 392 334 392 344', 4)
  wrinkle('M331 322 C342 334 356 352 361 368 M372 350 C376 376 366 404 334 436 C318 448 296 450 274 443 M402 398 C388 424 366 446 334 461', 5)
  wrinkle('M306 302 C300 312 296 324 297 332 C299 340 308 342 316 342 C326 342 332 338 333 330 C333 326 331 323 329 321', 5)
  mouth('M270 360 L292 366 C310 356 332 366 350 378 C340 388 326 392 312 392 C296 392 284 388 268 380 Z'); tongue('M276 380 C292 374 318 376 336 382 C328 388 320 390 310 390 C296 390 286 386 276 380 Z')
  ink('M280 352 C290 342 304 346 320 342 C328 342 334 345 340 350 C352 358 360 366 361 374 C360 380 356 382 351 381 C342 374 332 370 322 366 C310 360 298 362 288 372 L270 372 Z')
  wrinkle('M280 392 C296 402 316 402 332 393', 5)
})
head('head-front', ({ skin, plane, hair, ink, mouth, tongue, tooth, wrinkle, glint }) => {
  skin('M141 80 C132 108 126 140 123 170 C121 200 113 225 108 250 C103 275 102 300 106 325 C110 350 118 372 125 392 C133 420 146 448 162 465 C172 475 186 479 197 479 C210 479 220 475 227 472 C240 467 252 461 261 453 C274 434 280 405 285 380 C291 345 297 315 303 290 C308 262 311 235 315 205 C322 188 330 172 330 172 C338 155 352 130 362 102 L361 96 C355 84 342 70 325 60 C315 54 300 42 285 39.5 L227 39 C200 40 182 50 162 64 C152 66 146 70 141 80 Z')
  plane(0, 'M143 104 C134 118 128 150 128 176 C130 190 134 200 140 204 C138 176 146 140 160 124 C176 116 196 128 206 126 C222 112 256 108 284 112 C300 128 298 156 288 176 C296 206 290 250 292 280 C284 330 280 376 262 412 C246 446 214 460 184 456 C160 446 146 420 138 392 C126 372 112 340 110 316 C106 350 124 400 142 430 C152 452 166 468 190 474 C230 474 254 456 262 448 C276 424 284 376 292 330 C300 290 308 250 311 214 L298 190 C308 166 312 140 306 112 C280 100 236 102 222 108 L204 122 L190 112 Z M176 246 C168 266 160 280 162 292 L172 300 C170 284 180 268 184 256 Z')
  plane(1, 'M160 126 C178 122 192 132 206 130 C230 118 262 114 280 120 C296 136 292 160 280 186 C278 200 276 208 268 212 C254 210 232 216 202 214 C190 218 176 216 164 210 C152 204 146 204 144 198 C142 174 146 142 160 126 Z M114 270 C128 262 150 268 162 276 C156 290 140 304 128 318 C118 312 110 290 114 270 Z M222 296 C238 298 268 292 280 272 C290 290 284 330 268 372 C264 350 250 324 222 296 Z M150 384 C168 398 208 402 234 380 C250 372 256 376 252 396 C240 430 214 446 190 446 C166 444 152 414 150 384 Z')
  plane(2, 'M172 152 C200 148 230 134 258 126 C282 128 284 152 274 176 C268 192 258 202 246 206 C224 208 200 208 184 206 C166 200 156 196 154 186 C154 170 160 158 172 152 Z M184 232 C194 238 198 250 196 268 C198 282 206 290 212 300 C208 310 184 312 170 304 C162 294 176 280 180 264 C184 252 182 242 184 232 Z M122 280 C134 272 146 276 152 282 C146 292 138 302 130 308 C122 302 118 290 122 280 Z M236 296 C252 296 268 290 276 282 C278 296 272 310 264 318 C252 316 242 306 236 296 Z M174 410 C190 414 206 412 214 408 C216 424 210 434 196 438 C182 438 172 428 174 410 Z')
  plane(3, 'M128 236 C136 230 148 232 154 240 C146 238 136 238 128 242 Z M230 244 C240 238 252 240 258 248 L240 246 Z M168 298 C172 292 182 292 184 298 C182 304 172 304 168 298 Z')
  hair('M141 80 C146 70 152 66 162 64 C185 48 205 40 227 39 L285 39.5 C300 42 315 54 325 60 C342 70 355 84 361 96 L362 102 C352 130 338 155 330 172 C322 190 315 205 311 236 C306 215 300 203 297 190 C305 172 312 155 311 130 C309 115 303 105 296 102 C270 101 240 102 222 108 C214 112 209 118 204 124 L198 124 C190 114 184 107 175 104 C164 100 152 100 143 104 C136 112 130 124 126 142 C122 124 134 98 141 80 Z',
    'M152 92 C150 82 154 76 162 73 M168 94 C164 80 170 68 182 61 M184 100 C180 82 188 64 204 54 M198 106 C200 84 212 64 232 52 M212 100 C222 80 240 64 262 56 M230 94 C246 78 266 68 290 66 M254 92 C274 80 294 78 312 84 M284 92 C304 88 322 94 336 108 M306 108 C318 108 330 116 338 126 M314 128 C322 130 330 136 334 144 M314 148 C320 150 326 154 329 160 M308 172 C314 174 318 178 321 184')
  ink('M120 231 C122 214 128 205 134 204 C146 207 160 211 167 216 L173 230 C162 227 152 223 145 222 C135 221 128 224 120 231 Z'); ink('M199 250 C198 236 199 226 203 218 C212 221 228 223 240 219 C250 214 262 213 269 218 C277 226 283 236 287 248 C277 240 268 234 258 233 C244 232 230 235 219 235 C211 237 205 242 199 250 Z')
  ink('M118 246 C126 236 148 235 162 246 L174 251 C164 253 152 255 142 254 C132 254 124 251 118 246 Z'); ink('M208 259 C220 248 246 248 268 262 L286 264 C272 268 256 268 244 267 C230 267 218 264 208 259 Z')
  glint('M124 254 C136 262 154 262 166 254 C154 257 138 258 124 254 Z M138 243.6 L144 242.8 L143.6 248.6 L138.4 248.6 Z M216 265 C230 276 254 280 272 270 C254 272 232 270 216 265 Z M240 255 L246.4 254.4 L246 260.6 L240.4 260.4 Z')
  wrinkle('M118 257 C128 268 152 270 172 257 M214 267 C224 282 250 290 276 275 M282 261 L297 257 M279 270 L297 271 M278 284 C284 294 287 304 288 316', 4.2)
  wrinkle('M175 165 C190 170 206 170 222 166 M148 183 C164 181 174 190 188 190 C200 190 210 188 221 185 M143 195 L158 197.6 M286 152 C278 170 276 186 281 202', 4)
  wrinkle('M181 236 C182 256 160 278 159 292 C159 304 168 312 178 315 C188 318 206 318 213 312 C218 306 216 296 210 291 M162 282 C152 296 134 308 127 326 M211 291 C230 306 252 334 258 350 C262 372 258 384 254 394', 5.4)
  wrinkle('M168 402 C178 405 190 405 202 402 M140 428 C156 454 190 462 214 450 C240 436 262 396 274 340 M262 446 C278 420 284 384 292 346', 5)
  mouth('M148 342 C165 334 180 338 196 344 C212 348 226 350 242 361 C232 374 215 382 200 383 C184 383 168 376 159 365 C153 358 150 350 148 342 Z'); tongue('M168 371 C180 364 206 365 224 371 C214 379 206 381 198 381 C186 381 175 377 168 371 Z'); tooth('M158 350 L168 350.6 L167.4 362 L160.4 361 Z')
  ink('M156 305 C164 316 172 318 182 319 C196 320 208 318 217 312 C230 322 246 334 255 345 C259 353 259 360 255 366 C248 368 240 365 234 361 C222 354 206 352 196 348 C186 342 172 338 162 340 C150 343 141 348 133 354 C128 345 126 334 129 326 C138 318 150 314 156 305 Z')
  wrinkle('M160 380 C174 396 212 398 232 378', 5.4)
})

// ---------------------------------------------------------------- the sheet
const SIZE = 2048, GAP = 9
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 2 })
  await page.setContent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${pieces.map(p => `<g id="${p.name}">${p.parts.map(part => `<path d="${part.d}"${part.at ? ` transform="${part.at}"` : ''}/>`).join('')}</g>`).join('')}</svg>`)
  const boxes = await page.evaluate(() => [...document.querySelectorAll('svg > g')].map(g => { const b = g.getBBox(); return [b.x, b.y, b.width, b.height] }))
  pieces.forEach((p, k) => { const [x, y, w, h] = boxes[k], pad = p.name.startsWith('head-') ? 4 : 2.6; p.box = [x - pad, y - pad, w + 2 * pad, h + 2 * pad].map(f) })
  // the largest scale at which they all fit, on shelves, the tallest first
  const order = [...pieces].sort((a, b) => b.box[3] * b.zoom - a.box[3] * a.zoom)
  const lay = scale => {
    let x = GAP, y = GAP, shelf = 0
    for (const p of order) {
      const s = scale * p.zoom, w = Math.ceil(p.box[2] * s), h = Math.ceil(p.box[3] * s)
      if (x + w + GAP > SIZE) { x = GAP; y += shelf + GAP; shelf = 0 }
      if (y + h + GAP > SIZE || w + 2 * GAP > SIZE) return false
      Object.assign(p, { at: [x, y], scale: s }); x += w + GAP; shelf = Math.max(shelf, h)
    }
    return true
  }
  let scale = 14; while (!lay(scale)) scale -= .05
  console.log('scale', f(scale), 'pixels per unit,', pieces.length, 'pieces')
  for (const kind of Object.keys(pictures)) {
    // (a piece is cut to its own rectangle)
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">${defs(8, 196)}${pieces.map(p => `<svg x="${p.at[0]}" y="${p.at[1]}" width="${f(p.box[2] * p.scale)}" height="${f(p.box[3] * p.scale)}" viewBox="${p.box.join(' ')}" preserveAspectRatio="none">${paint(kind, p.parts)}</svg>`).join('')}</svg>`)
    await page.screenshot({ path: `${out}/sheet-${kind}.png`, omitBackground: true })
  }
  writeFileSync(`${out}/sheet.json`, JSON.stringify({ scale }))
  writeFileSync(new URL('../../utils/cardFinish/eventRelicSheet.ts', import.meta.url), `// Generated by tools/event-art/engraved.mjs: do not edit.
// Each piece of the engraved relic: its box in the drawing (200 x 200, y down), then its rectangle in the sheet (0 to 1).
export const RELIC_SHEET = {
${pieces.map(p => `  '${p.name}': [${[...p.box, ...[p.at[0], p.at[1], p.box[2] * p.scale, p.box[3] * p.scale].map(v => +(v / SIZE).toFixed(6))].join(', ')}],`).join('\n')}
} as const
export const TENDRIL_LENGTH = ${TENDRIL}
`)
} finally {
  await browser.close()
}
