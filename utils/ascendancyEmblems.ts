// The emblems of the four ascendancies, one drawing for every place they appear: the sigil of the
// page (components/ascendancy/AscendancyEmblem.vue) and the keystone carved over each door of the
// Labyrinth (utils/labyrinth3d/labyrinth.ts). Each is a list of layers in a 100 × 100 box, y down:
// - plate: a raised piece (enamel in the ascendancy's hue, gilded edge; lifted stone on a keystone),
// - line: an engraved gilded line,
// - gem: what burns in the ascendancy's colour (eyes, blood, the heart of a rune),
// - glow: a line of light.
// `fine` layers are details left out when the emblem is drawn small.
// Over the doors, the emblem's light lives (utils/labyrinth3d/labyrinth.ts, emblemLight): its gems
// beat or glint (channel r), `fx: 'g'` lines breathe, `fx: 'b'` layers carry the gesture of the
// ascendancy (the Vaal's tear running, the Gambler's lamps chasing round the wheel, the Karui
// ward rippling out, the light rising from the Explorer's book).
import type { AscendancyId } from '~/types/ascendancy'
import { glyphStrokes } from '~/utils/labyrinth3d/carving'

export type EmblemLayer = { kind: 'plate' | 'line' | 'gem' | 'glow', d: string, fine?: boolean, fx?: 'g' | 'b' }

const f = (n: number) => +n.toFixed(2)
const poly = (points: [number, number][], closed = false) => `M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')}${closed ? ' Z' : ''}`
const mirror = (points: [number, number][]) => points.map(([x, y]) => [100 - x, y] as [number, number])
const circle = (x: number, y: number, r: number) => `M${f(x - r)} ${f(y)} a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0 Z`

/** A koru, the unrolling fern frond of the Karui: a spiral whose outer end rises into a stem. */
function koru(cx: number, cy: number, r: number, turns: number, dir: 1 | -1, stem: [number, number], bend: [number, number]) {
  const points: [number, number][] = []
  const end = -Math.PI / 2, start = end - dir * turns * Math.PI * 2
  for (let k = 0; k <= 64; k++) {
    const t = k / 64, a = start + dir * t * turns * Math.PI * 2, rr = r * (.12 + .88 * t)
    points.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr])
  }
  return `${poly(points)} Q${bend[0]} ${bend[1]} ${stem[0]} ${stem[1]}`
}

// ---- Vaal Priest: the mask of the high priest, crowned by the stepped temple, weeping blood ----
const headdress: [number, number][] = [[20, 35], [20, 29], [28, 29], [28, 23], [36, 23], [36, 17], [44, 17], [44, 12], [56, 12], [56, 17], [64, 17], [64, 23], [72, 23], [72, 29], [80, 29], [80, 35]]
const face: [number, number][] = [[29, 35], [71, 35], [74, 47], [70, 66], [60, 79], [50, 85], [40, 79], [30, 66], [26, 47]]
const eye: [number, number][] = [[33, 49], [46, 46.5], [45, 53], [36, 53]]
const vaal: EmblemLayer[] = [
  { kind: 'plate', d: poly(headdress, true) },
  { kind: 'line', d: poly([[28, 35], [28, 29]]) + poly([[36, 29], [36, 23]]) + poly([[44, 23], [44, 17]]) + poly([[56, 23], [56, 17]]) + poly([[64, 29], [64, 23]]) + poly([[72, 35], [72, 29]]), fine: true },
  { kind: 'gem', d: poly([[50, 4], [54, 9], [50, 14], [46, 9]], true) },
  { kind: 'plate', d: poly(face, true) },
  { kind: 'plate', d: circle(24.5, 52, 3.6) + circle(75.5, 52, 3.6), fine: true },
  { kind: 'line', d: poly([[31, 42.5], [47, 40], [50, 43.5], [53, 40], [69, 42.5]]) },
  { kind: 'gem', d: poly(eye, true) + poly(mirror(eye), true) },
  { kind: 'line', d: poly([[50, 48], [46.5, 62], [53.5, 62], [50, 48]]), fine: true },
  { kind: 'line', d: poly([[41, 69], [59, 69], [56, 74], [44, 74]], true) },
  { kind: 'line', d: poly([[45.5, 69], [45.5, 74]]) + poly([[50, 69], [50, 74]]) + poly([[54.5, 69], [54.5, 74]]), fine: true },
  // The tear of blood under the left eye.
  { kind: 'gem', d: 'M39 55 C39 55 35 61.5 35 64.2 A4 4 0 0 0 43 64.2 C43 61.5 39 55 39 55 Z', fx: 'b' },
]

// ---- Perandus Gambler: the wheel of fortune struck as a Perandus coin, the gilded pointer ----
const WHEEL: [number, number] = [50, 56]
const spoke = (k: number, from: number, to: number) => {
  const a = k / 10 * Math.PI * 2 - Math.PI / 2
  return poly([[WHEEL[0] + Math.cos(a) * from, WHEEL[1] + Math.sin(a) * from], [WHEEL[0] + Math.cos(a) * to, WHEEL[1] + Math.sin(a) * to]])
}
const beads = Array.from({ length: 20 }, (_, k) => { const a = k / 20 * Math.PI * 2; return circle(WHEEL[0] + Math.cos(a) * 34.5, WHEEL[1] + Math.sin(a) * 34.5, 1.15) }).join('')
const gambler: EmblemLayer[] = [
  { kind: 'plate', d: circle(...WHEEL, 37) },
  { kind: 'line', d: circle(...WHEEL, 31) },
  { kind: 'gem', d: beads, fine: true, fx: 'b' },
  { kind: 'line', d: Array.from({ length: 10 }, (_, k) => spoke(k, 9, 31)).join('') },
  // The sectors of the house, one in two sunk a shade deeper.
  { kind: 'line', d: Array.from({ length: 5 }, (_, k) => {
    const a = (k * 2 + .5) / 10 * Math.PI * 2 - Math.PI / 2
    return circle(WHEEL[0] + Math.cos(a) * 22, WHEEL[1] + Math.sin(a) * 22, 2.2)
  }).join(''), fine: true },
  { kind: 'plate', d: circle(...WHEEL, 9) },
  { kind: 'gem', d: circle(...WHEEL, 3.6) },
  // The pointer, a spade of gold biting the rim, a ruby in it.
  { kind: 'plate', d: 'M50 30 L41.5 17 C39.5 13 42 6 50 4 C58 6 60.5 13 58.5 17 Z' },
  { kind: 'gem', d: poly([[50, 9], [53, 14], [50, 20], [47, 14]], true) },
]

// ---- Karui Guardian: the war shield of the ancestors, two korus facing, feathers below ----
/** The outline of the Karui shield, cubic segments from its top point (the 3D shield and its ward follow it too). */
export const karuiShieldOutline: [number, number][] = [[50, 8], [71, 18], [76, 38], [74, 53], [72, 70], [62, 82], [50, 91], [38, 82], [28, 70], [26, 53], [24, 38], [29, 18], [50, 8]]
/** Its inner line, segment for segment with the outline. */
export const karuiShieldInner: [number, number][] = [[50, 16], [67.6, 25], [71.5, 41.6], [69.7, 53.3], [67.9, 67.3], [59.4, 77.3], [50, 84.5], [40.6, 77.3], [32.1, 67.3], [30.3, 53.3], [28.5, 41.6], [32.4, 25], [50, 16]]
const cubicPath = (points: [number, number][]) => `M${points[0]!.join(' ')} ${Array.from({ length: (points.length - 1) / 3 }, (_, k) => `C${points.slice(k * 3 + 1, k * 3 + 4).map(point => point.join(' ')).join(' ')}`).join(' ')} Z`
export const karuiShieldPath = cubicPath(karuiShieldOutline)
const karui: EmblemLayer[] = [
  { kind: 'plate', d: 'M33 70 Q26 82 30 95 Q37 84 33 70 Z M67 70 Q74 82 70 95 Q63 84 67 70 Z', fine: true },
  { kind: 'line', d: poly([[32, 74], [30.5, 90]]) + poly([[68, 74], [69.5, 90]]), fine: true },
  { kind: 'plate', d: karuiShieldPath },
  { kind: 'line', d: cubicPath(karuiShieldInner), fx: 'b' },
  { kind: 'line', d: koru(40.5, 55, 8.5, 1.55, 1, [47, 22], [36, 34]) + koru(59.5, 55, 8.5, 1.55, -1, [53, 22], [64, 34]), fx: 'g' },
  { kind: 'line', d: poly([[50, 66], [50, 80]]) + poly([[46.5, 71], [50, 74.5], [53.5, 71]]), fine: true },
  { kind: 'gem', d: poly([[50, 40], [54, 47], [50, 54], [46, 47]], true) },
]

// ---- Kalguuran Explorer: the book of the expedition, open, a rune of light rising from it ----
const RUNE: [number, number] = [50, 31], R = 17
const hexagon = (r: number) => poly(Array.from({ length: 6 }, (_, k) => { const a = k / 6 * Math.PI * 2; return [RUNE[0] + Math.cos(a) * r, RUNE[1] + Math.sin(a) * r] as [number, number] }), true)
const rune = glyphStrokes[0]!.map(stroke => poly(stroke.map(([x, y]) => [RUNE[0] + (x - .5) * 14, RUNE[1] + (y - .5) * 15] as [number, number]))).join('')
const explorer: EmblemLayer[] = [
  { kind: 'plate', d: 'M50 64 C41 58.5 28 58.5 15 62 L15 87 C28 84 41 84 50 89.5 C59 84 72 84 85 87 L85 62 C72 58.5 59 58.5 50 64 Z' },
  { kind: 'line', d: 'M50 64 L50 89.5' },
  { kind: 'line', d: 'M21 69 C30 67 39 67 45 69.5 M21 75 C30 73 39 73 45 75.5 M21 81 C30 79 39 79 45 81.5 M79 69 C70 67 61 67 55 69.5 M79 75 C70 73 61 73 55 75.5 M79 81 C70 79 61 79 55 81.5', fine: true },
  { kind: 'glow', d: poly([[41, 57], [43.5, 51]]) + poly([[50, 58], [50, 52]]) + poly([[59, 57], [56.5, 51]]), fx: 'b' },
  { kind: 'plate', d: hexagon(R) },
  { kind: 'line', d: hexagon(R - 4), fine: true },
  { kind: 'glow', d: rune },
]

// ---- Unknown: the labyrinth of Izaro, broken rings around a dark heart ----
const ring = (r: number, from: number, to: number) => {
  const a = (t: number) => [50 + Math.cos(t) * r, 50 + Math.sin(t) * r]
  const [x1, y1] = a(from), [x2, y2] = a(to)
  return `M${f(x1!)} ${f(y1!)} A${r} ${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${f(x2!)} ${f(y2!)}`
}
const sealed: EmblemLayer[] = [
  { kind: 'plate', d: circle(50, 50, 36) },
  { kind: 'line', d: ring(29, -1.2, 4.3) + ring(22, 1.9, 7.4) + ring(15, -2.6, 2.9) + ring(8, .6, 5.6) },
]

export const emblems: Record<AscendancyId | 'sealed', EmblemLayer[]> = {
  vaal_priest: vaal, perandus_gambler: gambler, karui_guardian: karui, kalguuran_explorer: explorer, sealed,
}

/** Why each emblem looks as it does, for the design document and the docs. */
export const emblemNotes: Record<AscendancyId, string> = {
  vaal_priest: 'Le masque du grand prêtre Vaal, couronné de la pyramide à degrés, une larme de sang sous l’œil : le sang de Vaal et la spirale qui sauve une carte.',
  perandus_gambler: 'La roue de fortune frappée comme une pièce de Perandus, et son pointeur doré qui mord le bord : exactement la machine de la page.',
  karui_guardian: 'Le bouclier de guerre des ancêtres karuis, deux korus face à face et des plumes : il se lève devant le joueur.',
  kalguuran_explorer: 'Le livre de l’expédition, ouvert, d’où monte une rune de lumière : la même rune hexagonale que dans le sac de runes.',
}
