import { RELIC_SHEET, TENDRIL_LENGTH } from './eventRelicSheet'

// The engraved relic of an event card, as a puppet: its pieces lie on one sheet (tools/event-art/engraved.mjs),
// they are put together again for each drawing, each with its own movement, into three pictures that the
// scene then lights like any relic (eventScene.ts): what is seen, its relief, the light it gives.
// - The offering sleeps: feathers and ribbons breathe, the sun turns behind the idol, bells swing. Now and
//   then something knocks from inside: the lid jumps, gold light leaks out, one of the idol's eyes opens.
// - The sacrifice is awake: the Vaal orb has thrown the lid off; its three heads laugh one after the other,
//   then all together, and it beats. Its tendrils writhe, blood drips, the idol follows the hand and laughs.
// Everything is a function of the card's clock, so a drawing can be made at any moment, in any order.

type PieceName = keyof typeof RELIC_SHEET
/** x' = a x + c y + e, y' = b x + d y + f */
type Matrix = [number, number, number, number, number, number]
type Point = [number, number]
/** `orb`: the Vaal orb alone (components/event/VaalOrb.vue). */
export type PuppetKind = 'offering' | 'sacrifice' | 'orb'
export type PuppetPose = { kind: PuppetKind, time: number, seed: number, reach: number, hand: Point }
/** Where the light inside comes out, in the puppet's picture (0 to 1), and how strong it is. */
export type PuppetBurst = [number, number, number]

/** The picture shows more than the drawing's 200 units, for what flies out of it: this many times its side. */
export const PUPPET_SPREAD = 1.24
const SIZE = 1024
const VIEW = 200 * PUPPET_SPREAD, EDGE = (200 - VIEW) / 2

// ---------------------------------------------------------------- placing
const NONE: Matrix = [1, 0, 0, 1, 0, 0]
const by = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
]
const chain = (...all: Matrix[]) => all.reduce(by)
const move = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y]
const scale = (x: number, y: number, [cx, cy]: Point): Matrix => [x, 0, 0, y, cx - x * cx, cy - y * cy]
function turn(angle: number, [cx, cy]: Point): Matrix {
  const c = Math.cos(angle), s = Math.sin(angle)
  return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]
}
const MIRROR: Matrix = [-1, 0, 0, 1, 200, 0]
const put = (m: Matrix, [x, y]: Point): Point => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]

// ---------------------------------------------------------------- time
const { sin, cos, exp, max, min, PI, abs, floor } = Math
const clamp = (x: number) => min(1, max(0, x))
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const fract = (x: number) => x - floor(x)
const bump = (x: number, at: number, width: number) => exp(-(((x - at) / width) ** 2))
const chance = (n: number) => fract(sin(n * 127.1 + 11.7) * 43758.5453)
/** Two thumps and a rest: the beat of the scene's blood (eventScene.ts). */
const beat = (t: number) => exp(-7 * fract(t)) + .6 * exp(-9 * fract(t - .17))
/** What a blow leaves behind: a spring that settles. */
const spring = (since: number, speed = 15, rest = 4.2) => since < 0 ? 0 : exp(-rest * since) * sin(speed * since)

// ---------------------------------------------------------------- the pieces, as triangles
const FLOATS = 10   // where on the picture (2), on the sheet (2), how it is turned (4), light, opacity
class Pieces {
  data = new Float32Array(FLOATS * 24000)
  count = 0
  hand: Point = [0, 0]
  private vertex(x: number, y: number, u: number, v: number, m: ArrayLike<number>, light: number, opacity: number) {
    const at = this.count++ * FLOATS, d = this.data
    d[at] = x; d[at + 1] = y; d[at + 2] = u; d[at + 3] = v
    d[at + 4] = m[0]!; d[at + 5] = m[1]!; d[at + 6] = m[2]!; d[at + 7] = m[3]!
    d[at + 8] = light; d[at + 9] = opacity
  }
  private quad(corners: Array<Parameters<Pieces['vertex']>>) {
    if ((this.count + 6) * FLOATS > this.data.length) return
    for (const k of [0, 1, 2, 2, 1, 3]) this.vertex(...corners[k]!)
  }
  /**
   * One piece. `depth`: how near it stands, which the hand slides. `bend`: turns it more and more with the
   * distance to its root (radians at the far end), `wave` runs along it. `warp`: moves any point of it, in the drawing's own measures.
   */
  add(name: PieceName, m: Matrix, { depth = 0, light = 1, opacity = 1, bend, warp }: { depth?: number, light?: number, opacity?: number, bend?: { root: Point, length: number, by: number, wave?: (s: number) => number }, warp?: (at: Point) => Point } = {}) {
    if (opacity <= .004) return
    const [x, y, w, h, u, v, du, dv] = RELIC_SHEET[name], slide: Point = [this.hand[0] * depth * 3.4, this.hand[1] * depth * 2.6]
    const columns = warp ? 6 : bend ? 5 : 1, rows = warp ? 16 : bend ? 9 : 1
    const flat = Math.hypot(m[0], m[1]) || 1, tall = Math.hypot(m[2], m[3]) || 1
    const corner = (i: number, j: number): Parameters<Pieces['vertex']> => {
      const s = i / columns, t = j / rows
      let at: Point = [x + s * w, y + t * h], angle = 0
      if (warp) at = warp(at)
      if (bend) {
        const far = Math.hypot(at[0] - bend.root[0], at[1] - bend.root[1]) / bend.length
        angle = bend.by * far ** 1.4 + (bend.wave?.(far) ?? 0)
        at = put(turn(angle, bend.root), at)
      }
      const [px, py] = put(m, at), c = cos(angle), n = sin(angle)
      const axis = [m[0] / flat, m[1] / flat, m[2] / tall, m[3] / tall] as const
      return [px + slide[0], py + slide[1], u + s * du, v + t * dv,
        [axis[0] * c + axis[2] * n, axis[1] * c + axis[3] * n, -axis[0] * n + axis[2] * c, -axis[1] * n + axis[3] * c], light, opacity]
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) this.quad([corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)])
  }
  /** A tendril: the straight one of the sheet, laid along a curve. `heading(s)`: where it points, from its root to its tip. */
  tendril(m: Matrix, root: Point, length: number, thickness: number, heading: (s: number) => number, depth: number, light: number) {
    const [bx, by_, bw, bh, u, v, du, dv] = RELIC_SHEET.tendril, STEPS = 44
    const slide: Point = [this.hand[0] * depth * 3.4, this.hand[1] * depth * 2.6], mirrored = m[0] * m[3] - m[1] * m[2] < 0
    const half = bh / 2
    let [x, y] = root, before: Array<Parameters<Pieces['vertex']>> | null = null
    for (let k = 0; k <= STEPS; k++) {
      const s = k / STEPS, angle = heading(s), c = cos(angle), n = sin(angle)
      if (k) { x += c * length / STEPS; y += n * length / STEPS }
      // (no wider than the drawing needs: the strip must not fold over itself in the curl)
      const wide = min(half, 6.2 * (1 - s) ** .72 + 1.7)
      const sheetU = u + ((s * TENDRIL_LENGTH - bx) / bw) * du
      const pair = [-1, 1].map((side): Parameters<Pieces['vertex']> => {
        const [px, py] = put(m, [x - n * side * wide * thickness, y + c * side * wide * thickness])
        const t = put([m[0], m[1], m[2], m[3], 0, 0], [c, n]), size = Math.hypot(...t) || 1, tx = t[0] / size, ty = t[1] / size
        return [px + slide[0], py + slide[1], sheetU, v + ((side * wide - by_) / bh) * dv, mirrored ? [tx, ty, ty, -tx] : [tx, ty, -ty, tx], light, 1]
      })
      if (before) this.quad([before[0]!, before[1]!, pair[0]!, pair[1]!])
      before = pair
    }
  }
}

const KNOT: Point = [100, 60], MASK: Point = [100, 146]
/** The middle of the orb in its drawing, and how large it is on the casket. */
const ORB: Point = [95, 104], ORB_SCALE = .40

/** The idol in its sun. `eyes`: how open each is, 0 to 1. `laugh`: how far its jaw hangs. */
function idol(p: Pieces, m: Matrix, { time, hand, eyes, laugh, light, fierce, sun }: { time: number, hand: Point, eyes: Point, laugh: number, light: number, fierce: boolean, sun: number }) {
  p.add('rays', by(m, turn(sun, MASK)), { depth: .5, light })
  p.add('ring', m, { depth: .62, light })
  // the head turns in its ring: what is nearest on it moves most
  p.add('face', by(m, move(hand[0] * .5, hand[1] * .4)), { depth: .78, light })
  p.add('crown', by(m, move(hand[0] * .8, hand[1] * .6)), { depth: .86, light })
  p.add('throat', by(m, scale(1, 1 + laugh * .22, [100, 155])), { depth: .84, light: light * (.6 + laugh * 1.6) })
  p.add('jaw', by(m, move(hand[0] * .6, laugh * 5.6)), { depth: .92, light })
  p.add('teeth', by(m, move(hand[0] * .6, 0)), { depth: .92, light })
  for (const [k, side] of [NONE, MIRROR].entries()) {
    const at = by(m, side), open = eyes[k]!, middle: Point = [87, 147]
    if (open > .06) {
      const lids = by(at, scale(1, open, middle))
      p.add('eye', lids, { depth: .84, light: 1.35 })
      const gaze: Point = [(k ? -1 : 1) * (hand[0] * 3 + sin(floor(time * .7) * 9.1) * .9 * (1 - min(1, abs(hand[0]) * 3))), hand[1] * 1.5]
      p.add('pupil', by(lids, move(...gaze)), { depth: .86 })
    } else p.add('eye-shut', at, { depth: .84, light })
    p.add(fierce ? 'brow-fierce' : 'brow', by(at, move(0, (fierce ? .8 : 0) - open * (fierce ? .8 : 1.6))), { depth: .92, light })
  }
  p.add('nose', by(m, move(hand[0] * 1.1, hand[1] * .5)), { depth: 1, light })
}

/** A glint that is born, turns and dies on a gem, each in its turn. */
function glint(p: Pieces, m: Matrix, at: Point, time: number, turnOf: number, size: number, depth: number) {
  const k = fract(time / 4.6 + turnOf), life = sin(clamp(k / .20) * PI)
  if (life < .02) return
  p.add('star', chain(m, move(at[0] - 100, at[1] - 100), turn(k * 5, [100, 100]), scale(size * life, size * life, [100, 100])), { depth, light: life * 1.2, opacity: life })
}

/** The bow, on its lid. `jolt`: what the last blow left in it. `apart`: how far its tails are thrown. */
function bow(p: Pieces, m: Matrix, time: number, jolt: number, apart: number, stir: number, light: number) {
  for (const [k, side] of [NONE, MIRROR].entries()) {
    const at = by(m, side), late = k * 1.3
    p.add('tail', at, { depth: .34, light, bend: { root: [97, 66], length: 74, by: apart + sin(time * 1.25 + late) * .055 * stir - jolt * .30, wave: s => sin(time * 2.1 - s * 4.2 + late) * .05 * stir * s } })
  }
  for (const [k, side] of [NONE, MIRROR].entries()) {
    const at = by(m, side), breath = sin(time * 1.25 + k * .5)
    p.add('loop', chain(at, turn(breath * .022 * stir + jolt * .20, [97, 57]), scale(1 + breath * .012 * stir, 1 - breath * .02 * stir + jolt * .10, [97, 57])), { depth: .42, light, bend: { root: [97, 57], length: 70, by: breath * .03 * stir + jolt * .16 } })
  }
  for (const side of [NONE, MIRROR]) p.add('holly', chain(m, side, turn(sin(time * 1.1) * .03 * stir - jolt * .25, KNOT), move(-1.5, -8.5)), { depth: .5, light })
  p.add('knot', by(m, scale(1 + jolt * .05, 1 - jolt * .06, KNOT)), { depth: .56, light })
  for (const [x, y] of [[-5, .8], [5, .8], [0, -3.8]] as Point[]) p.add('berry', by(m, move(x, y - jolt * 1.4)), { depth: .62, light })
}

// ---------------------------------------------------------------- the offering
/** The feathers of one side, from the bow down: where each points, how long it is. */
const FEATHERS: Point[] = [[-.62, 1.42], [-.94, 1.38], [-1.26, 1.24], [-1.57, 1.02]]
function offering(p: Pieces, { time, seed, reach, hand }: PuppetPose): PuppetBurst {
  // something knocks: twice, then waits; more often and harder when a hand comes near
  const every = 6.2, since = fract(time / every + seed * .37) * every, round = floor(time / every + seed * .37)
  const force = .75 + .55 * reach, way = chance(round) > .5 ? 1 : -1
  const lift = (bump(since, .18, .10) * 5.2 + bump(since, .56, .11) * 7.6) * force
  const tilt = (bump(since, .18, .11) * .030 - bump(since, .56, .13) * .052) * way * force
  const jolt = (spring(since - .14) * .5 + spring(since - .52) * .9) * force
  const breath = sin(time * 1.25)
  const rest = scale(1 - breath * .003, 1 + breath * .006, [100, 195])
  const all = by(rest, turn(jolt * .012 * way, [100, 195]))
  const lid = chain(all, move(0, -lift - .5 * (1 + breath) * .5), turn(tilt, [100, 108]))
  const light = (.13 + .42 * reach) * (.9 + .1 * sin(time * 2.3)) + lift * .05

  for (let k = 0; k < 4; k++) for (const [n, side] of [NONE, MIRROR].entries()) {
    const [angle, long] = FEATHERS[k]!, late = k * .8 + n * 1.7
    p.add('feather', chain(lid, side, move(-14 - k * 8, k * 2.4), turn(angle, [100, 100]), scale(1.12, long, [100, 100])), {
      depth: -.55 + k * .08, light: light * .6, bend: { root: [100, 100], length: 66, by: -.10 + sin(time * 1.05 - late) * .075 * (1 + reach * .5) - jolt * .28, wave: s => sin(time * 1.9 - s * 3 - late) * .03 * s },
    })
  }
  p.add('body', all, { light }); p.add('strap', all, { depth: .1, light })
  for (const [k, side] of [NONE, MIRROR].entries()) p.add('bell', chain(lid, side, turn(sin(time * 2.2 + k) * .10 * (.6 + reach * .7) + jolt * .75 * (k ? -1 : 1), [29.5, 106])), { depth: .2, light: light + .1 })
  p.add('lid', lid, { depth: .16, light })
  bow(p, lid, time, jolt, 0, 1 + reach * .5, light)

  // the idol sleeps; the knocks make it look, and so does a hand that stays
  const startled = smooth(.25, .40, since) * (1 - smooth(1.7, 1.95, since)), curious = smooth(.45, .75, reach) * (1 - bump(fract(time / 3.7), .5, .02))
  const one = max(startled * .72, curious)
  idol(p, by(all, turn(jolt * .05 + sin(time * .8) * .012, MASK)), { time, hand, eyes: [one, startled * .30], laugh: jolt * .20 + startled * .10, light, fierce: false, sun: time * .10 + jolt * .10 })

  glint(p, lid, [100, 58], time, 0, .95, .6); glint(p, all, [100, 130.5], time, .37, .7, .9)
  glint(p, lid, [45.2, 86], time, .62, .6, .2); glint(p, lid, [154.8, 86], time, .20, .6, .2)
  glint(p, all, [44.5, 143], time, .81, .5, .1); glint(p, all, [155.5, 143], time, .50, .5, .1)
  return [100, 107 - lift * .5, lift / 9 + .05 * reach]
}

// ---------------------------------------------------------------- the sacrifice
/**
 * The Vaal orb, as on the site: three heads grown into one, the middle one in front. They laugh one after the
 * other, passing it on, then all at once: the jaw drops, the head shakes and rocks; they never come apart.
 */
const HEADS: Array<{ name: PieceName, root: Point, mouth: number, chin: number, middle: number, half: number, out: number, depth: number }> = [
  // root: where it is held; mouth, chin: where its jaw starts to drop, and where it ends
  { name: 'head-left', root: [62, 150], mouth: 133, chin: 141, middle: 34, half: 34, out: -1, depth: 0 },
  { name: 'head-right', root: [118, 160], mouth: 149, chin: 157, middle: 146, half: 44, out: 1, depth: .08 },
  { name: 'head-front', root: [84, 176], mouth: 142, chin: 151, middle: 84, half: 46, out: 0, depth: .26 },
]
function vaalOrb(p: Pieces, m: Matrix, { time, seed, hand }: PuppetPose, depth: number, light: number) {
  const every = 7.2, t = fract(time / every + seed * .31) * every
  const all = smooth(4.1, 4.4, t) * (1 - smooth(6.1, 6.7, t))
  for (const [k, head] of HEADS.entries()) {
    const from = [1.3, 2.5, 0][k]!, own = smooth(from, from + .22, t) * (1 - smooth(from + 1.15, from + 1.5, t)), laugh = max(own, all)
    const ha = abs(sin(time * 9.5 + k * .9)), late = k * 2.1
    const drop = laugh * (2.6 + 5.0 * ha) + .5 * (1 + sin(time * 1.3 + late)), up = laugh * (1.0 + 1.6 * ha)
    const lean = sin(time * .9 + late) * .022 + head.out * laugh * .055 + laugh * sin(time * 19 + late) * .012 - (head.out ? 0 : laugh * .035)
    // its features slide a little to the side it looks at, its outline does not
    const look = (hand[0] * .8 + sin(time * .62 + late) * .55) * 3.2
    p.add(head.name, chain(m, move(head.out * laugh * 1.8, -up), turn(lean, head.root)), {
      depth: depth + head.depth, light: light * (1 + .7 * laugh),
      warp: ([x, y]) => {
        const across = clamp(1 - ((x - head.middle) / head.half) ** 2)
        return [x + look * across, y + drop * smooth(head.mouth - 2, head.chin, y) + (hand[1] * 1.6 - up * .35) * across * (1 - smooth(head.mouth - 4, head.mouth, y))]
      },
    })
  }
  return all
}

function sacrifice(p: Pieces, { time, seed, reach, hand }: PuppetPose): PuppetBurst {
  const pulse = beat(time * .80), light = .26 + .16 * reach + .34 * pulse
  const whole = fract(time / 7.2 + seed * .31) * 7.2, laughing = smooth(4.1, 4.4, whole) * (1 - smooth(6.1, 6.7, whole))
  const shiver = laughing * sin(time * 21) * (.5 + .4 * reach)

  const low = by(scale(.87, .87, [100, 195]), move(sin(time * 31) * .35 * pulse, 0))
  const orb: Point = [100 + sin(time * .9) * 1.6, 85 + sin(time * 1.6) * 1.8 - pulse * 1.3 + shiver * .7]

  // behind: tendrils that climb, the lid thrown off, still tied to its bow
  const writhe = (from: number, curl: number, late: number, wild: number) => {
    const tight = curl * (1 + .20 * sin(time * .85 + late) + .10 * reach)
    return (s: number) => from - 1.0 * s - tight * s ** 3.4 + sin(time * 1.7 - s * 5.2 + late) * wild * s ** .8 + pulse * .05 * s
  }
  const BACK: Array<[Point, number, number, number, number, number]> = [
    // root, length, thickness, heading, curl, lateness
    [[86, 124], 96, .92, -1.72, 6.4, 0], [[74, 126], 104, 1.0, -2.12, 6.8, 1.9], [[60, 128], 92, .92, -2.52, 6.2, 3.7],
  ]
  for (const side of [NONE, MIRROR]) BACK.forEach(([root, length, thick, from, curl, late], n) =>
    p.tendril(side, root, length * (1 + .03 * pulse), thick, writhe(from, curl, late + (side === MIRROR ? 2.4 : 0), .20 + .06 * reach), -.55 + n * .1, light * .7))

  const thrown = spring(fract(time * .80) / .80, 13, 3.4)
  const lid = chain(move(6 + sin(time * .7) * 1.2, -37 + sin(time * 1.15 + 1) * 2.0 - thrown * 2.6), turn(-.19 + sin(time * .83) * .035 + thrown * .030, [100, 90]), scale(.80, .80, [100, 108]))
  chips(p, time, orb, light, false)
  for (const [n, side] of [NONE, MIRROR].entries()) p.add('bell', chain(lid, side, turn((n ? -1 : 1) * (.19 + sin(time * 1.7 + n) * .22 + thrown * .3), [29.5, 106])), { depth: -.1, light })
  p.add('lid', lid, { depth: -.1, light: light * 1.1 })
  bow(p, lid, time * 1.35, thrown * .5, .46, 1.7, light)

  const size = ORB_SCALE * (1 + pulse * .035)
  vaalOrb(p, chain(move(orb[0] - ORB[0], orb[1] - ORB[1]), turn(sin(time * 1.1) * .045 + shiver * .02, ORB), scale(size, size, ORB)), { kind: 'sacrifice', time, seed, reach, hand }, .06, .16 + .42 * pulse)

  p.add('body', low, { depth: .16, light }); p.add('strap-torn', low, { depth: .24, light })
  p.add('cracks', low, { depth: .22, light: .35 + 1.1 * pulse + .25 * sin(time * 9.3) * sin(time * 5.1) })
  // blood over the edge: it runs down, lets go, falls
  for (const [n, [x, length, every_]] of ([[64, 26, 4.1], [73.4, 15, 5.3], [134, 22, 4.7], [140.6, 12, 6.1]] as Array<[number, number, number]>).entries()) {
    const t = fract(time / every_ + chance(n + 3)), grown = smooth(0, .62, t) * (1 - smooth(.66, .86, t) * .55)
    const end = 112 + (length + 6) * (.35 + .65 * grown)
    p.add('drip', chain(low, move(x - 100, 10), scale(.92, (end - 110) / 21, [100, 100])), { depth: .26, light: light * 1.2 })
    const fall = (t - .66) / .30
    if (fall > 0 && fall < 1) p.add('drop', chain(low, move(x - 100, 112 + length + 2 - 100 + fall * fall * (74 - length)), scale(.72, .72 + fall * .25, [100, 100])), { depth: .28, light: light * 1.4, opacity: 1 - smooth(.86, 1, fall) })
  }
  p.add('blood', low, { depth: .26, light: light * 1.2 })

  // in front: two that hold the edge of the casket
  for (const side of [NONE, MIRROR]) {
    const late = side === MIRROR ? 1.2 : 4.4
    p.tendril(side, [77, 124], 88, .86, s => -2.0 - 3.0 * s - (4.2 + .8 * sin(time * .85 + late)) * s ** 3.6 + sin(time * 1.5 - s * 4.4 + late) * .17 * s, .42, light * .8)
  }
  chips(p, time, orb, light, true)

  // the idol is awake: it blinks, follows the hand, laughs with the orb
  const blink = 1 - max(bump(fract(time / 4.3 + seed), .5, .017), bump(fract(time / 4.3 + seed), .56, .013))
  idol(p, chain(low, turn(sin(time * 1.1) * .02 + shiver * .02, MASK), move(0, shiver * .3)), {
    time, hand, eyes: [blink, blink], laugh: laughing * (.42 + .40 * abs(sin(time * 10.5))) + .10 * pulse, light, fierce: true, sun: -time * .16 - pulse * .03,
  })
  const [bx, by_] = orb
  return [bx, by_, .55 + .45 * pulse + .25 * reach]
}
/** The orb alone, as large as the picture allows. */
function alone(p: Pieces, pose: PuppetPose): PuppetBurst {
  const { time } = pose, pulse = beat(time * .80), size = 1.06 * (1 + pulse * .02)
  vaalOrb(p, chain(move(100 - ORB[0], 100 - ORB[1] + sin(time * 1.6) * 1.5), turn(sin(time * 1.1) * .035, ORB), scale(size, size, ORB)), pose, .4, .20 + .5 * pulse)
  return [100, 100, 0]
}
/** Splinters of the lid that go round the orb. */
function chips(p: Pieces, time: number, [x, y]: Point, light: number, front: boolean) {
  for (let k = 0; k < 9; k++) {
    const a = time * (.42 + chance(k) * .22) + k * 2.399, near = sin(a)
    if (front !== near > 0) continue
    const far = 48 + chance(k + 20) * 30, at: Point = [x + cos(a) * far, y + (front ? 6 : -4) + near * far * (front ? .66 : .30) + (chance(k + 40) - .5) * (front ? 14 : 52) + sin(time * 1.3 + k) * 2]
    const size = (.50 + chance(k + 60) * .45) * (1 + near * .28)
    p.add((['chip-wood', 'chip-jade', 'chip-gold'] as const)[k % 3]!, chain(move(at[0] - 100, at[1] - 100), turn(time * (.8 + chance(k + 80)) * (k % 2 ? 1 : -1) + k, [100, 100]), scale(size, size, [100, 100])), { depth: near * .9, light })
  }
}

/** The orb alone, as a finish of the shared renderer: the puppet's pictures, under one lamp. */
export const ORB_ALONE = /* glsl */ `
  uniform sampler2D uRelief, uLight;
  void main() {
    vec4 art = texture2D(uArt, vUv, -0.4);
    vec3 color = art.rgb / max(art.a, 0.004), form = texture2D(uRelief, vUv).rgb;
    vec2 slope = vec2(form.x * 2.0 - 1.0, 1.0 - form.y * 2.0);
    vec3 n = vec3(slope, sqrt(max(0.02, 1.0 - dot(slope, slope))));
    vec3 lamp = normalize(vec3(-0.45, -0.70, 0.62));
    float spark = pow(max(dot(n, normalize(lamp + vec3(0.0, 0.0, 1.0))), 0.0), 34.0);
    float metal = smoothstep(0.10, 0.34, color.r - color.b) * smoothstep(0.10, 0.22, color.g - color.b);
    color = color * (0.80 + 0.45 * max(dot(n, lamp), 0.0)) + vec3(1.0, 0.80, 0.54) * spark * metal * 0.35 + texture2D(uLight, vUv, -0.4).rgb;
    gl_FragColor = vec4(color, art.a);
  }
`

// ---------------------------------------------------------------- drawing
const VERTEX = /* glsl */ `
  attribute vec2 aAt, aSheet; attribute vec4 aTurn; attribute vec2 aMore;
  varying vec2 vSheet, vMore; varying vec4 vTurn;
  void main() {
    vSheet = aSheet; vTurn = aTurn; vMore = aMore;
    // (the first row of the picture is its top, as in a picture that was loaded)
    gl_Position = vec4((aAt - ${EDGE.toFixed(1)}) / ${VIEW.toFixed(1)} * 2.0 - 1.0, 0.0, 1.0);
  }
`
const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uArt, uRelief, uLight;
  uniform float uPass;            // 0: what is seen, 1: relief, 2: light
  varying vec2 vSheet, vMore; varying vec4 vTurn;
  vec2 encode(vec2 n) { return vec2(0.5 + 0.5 * n.x, 0.5 - 0.5 * n.y); }

  void main() {
    float alpha = texture2D(uArt, vSheet, -0.5).a * vMore.y;
    if (alpha < 0.004) discard;
    if (uPass < 0.5) gl_FragColor = vec4(texture2D(uArt, vSheet, -0.5).rgb, alpha);
    else if (uPass < 1.5) {
      vec3 form = texture2D(uRelief, vSheet).rgb;
      vec2 n = vec2(form.x * 2.0 - 1.0, 1.0 - form.y * 2.0);
      gl_FragColor = vec4(encode(vTurn.xy * n.x + vTurn.zw * n.y), form.b, alpha);
    } else gl_FragColor = vec4(texture2D(uLight, vSheet).rgb * vMore.x, alpha);
  }
`

export class EventPuppet {
  /** What the scene reads: what is seen, relief, light. */
  readonly pictures: [WebGLTexture, WebGLTexture, WebGLTexture]
  private targets: WebGLFramebuffer[]
  private program: WebGLProgram
  private buffer: WebGLBuffer
  private places: Record<string, WebGLUniformLocation | null>
  private pieces = new Pieces()

  constructor(private gl: WebGLRenderingContext) {
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'shader')
      return shader
    }
    this.program = gl.createProgram()!
    gl.attachShader(this.program, compile(gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(this.program, compile(gl.FRAGMENT_SHADER, FRAGMENT))
    for (const [k, name] of ['aAt', 'aSheet', 'aTurn', 'aMore'].entries()) gl.bindAttribLocation(this.program, k, name)
    gl.linkProgram(this.program)
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(this.program) ?? 'program')
    this.places = Object.fromEntries(['uArt', 'uRelief', 'uLight', 'uPass'].map(name => [name, gl.getUniformLocation(this.program, name)]))
    this.buffer = gl.createBuffer()!
    this.pictures = [0, 1, 2].map(() => {
      const texture = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      return texture
    }) as [WebGLTexture, WebGLTexture, WebGLTexture]
    this.targets = this.pictures.map(texture => {
      const target = gl.createFramebuffer()!
      gl.bindFramebuffer(gl.FRAMEBUFFER, target)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
      return target
    })
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  /** Puts the relic together for this moment. `sheet`: the three pictures of its pieces. `quad`: the renderer's own buffer, set back afterwards. */
  pose(pose: PuppetPose, sheet: { art: WebGLTexture, relief: WebGLTexture, light: WebGLTexture }, quad: WebGLBuffer): PuppetBurst {
    const { gl, pieces, places } = this
    pieces.count = 0
    pieces.hand = pose.hand
    const burst = { offering, sacrifice, orb: alone }[pose.kind](pieces, pose)

    gl.useProgram(this.program)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, pieces.data.subarray(0, pieces.count * FLOATS), gl.DYNAMIC_DRAW)
    let from = 0
    for (const [k, size] of [2, 2, 4, 2].entries()) {
      gl.enableVertexAttribArray(k)
      gl.vertexAttribPointer(k, size, gl.FLOAT, false, FLOATS * 4, from * 4)
      from += size
    }
    for (const [k, texture] of [sheet.art, sheet.relief, sheet.light].entries()) {
      gl.activeTexture(gl.TEXTURE0 + k)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.uniform1i(places[['uArt', 'uRelief', 'uLight'][k]!]!, k)
    }
    gl.viewport(0, 0, SIZE, SIZE)
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    for (const [k, target] of this.targets.entries()) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target)
      if (k === 1) gl.clearColor(.5, .5, .5, 0)
      else gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(places.uPass!, k)
      gl.drawArrays(gl.TRIANGLES, 0, pieces.count)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.BLEND)
    gl.activeTexture(gl.TEXTURE0)
    for (const picture of this.pictures) {
      gl.bindTexture(gl.TEXTURE_2D, picture)
      gl.generateMipmap(gl.TEXTURE_2D)
    }
    // as the renderer left it
    for (const k of [1, 2, 3]) gl.disableVertexAttribArray(k)
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    return [(burst[0] - EDGE) / VIEW, (burst[1] - EDGE) / VIEW, burst[2]]
  }
}
