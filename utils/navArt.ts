// Shared drawing of the « Jouer » illustrations (components/nav/art/): the masonry of the walls
// as the 3D scenes build it (rows of ashlar blocks, each its own tone, bevelled, set in dark
// mortar), and the carved glyphs of the Labyrinth (the strokes of utils/labyrinth3d/carving.ts,
// copied here so that the menu never loads three.js).

/** A seeded random in [0, 1): the same seed draws the same wall on the server and in the browser. */
export function seeded(seed: number) {
  let state = seed >>> 0 || 1
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

const f = (value: number) => Number(value.toFixed(1))

export type Block = { x: number, y: number, w: number, h: number, tone: number }

/** Rows of blocks over `width × height`, each row its own height, each block its own length. */
export function ashlar(width: number, height: number, seed: number, rowHeight = 30): Block[] {
  const rand = seeded(seed)
  const blocks: Block[] = []
  let y = 0
  while (y < height) {
    const h = Math.min(rowHeight * (0.82 + rand() * 0.36), height - y)
    let x = -rand() * 40
    while (x < width) {
      const w = 38 + rand() * 46
      blocks.push({ x: f(x), y: f(y), w: f(Math.min(w, width - x)), h: f(h), tone: rand() })
      x += w
    }
    y += h
  }
  return blocks
}

/** The joints of the blocks (one path), and the lit upper-left lip of each block (another). */
export function ashlarPaths(blocks: Block[]) {
  const joints = blocks.map(b => `M${b.x} ${b.y}h${b.w}v${b.h}h${-b.w}Z`).join('')
  const lips = blocks.map(b => `M${f(b.x + 1.6)} ${f(b.y + b.h - 2)}V${f(b.y + 1.6)}H${f(b.x + b.w - 2)}`).join('')
  const shades = blocks.map(b => `M${f(b.x + b.w - 1.4)} ${f(b.y + 2)}V${f(b.y + b.h - 1.4)}H${f(b.x + 2)}`).join('')
  return { joints, lips, shades }
}

/** Carved glyphs of the Labyrinth, strokes in a unit box (utils/labyrinth3d/carving.ts). */
const glyphStrokes: [number, number][][][] = [
  [[[.5, 0], [.5, 1]], [[.5, .3], [.15, .05]], [[.5, .3], [.85, .05]]],
  [[[.2, 0], [.2, 1]], [[.2, 0], [.8, .25]], [[.8, .25], [.2, .5]]],
  [[[.1, .1], [.9, .9]], [[.9, .1], [.1, .9]], [[.5, 0], [.5, 1]]],
  [[[.2, .1], [.8, .5]], [[.8, .5], [.2, .9]], [[.2, .1], [.2, .9]]],
  [[[.5, 0], [.1, .5]], [[.1, .5], [.5, 1]], [[.5, 1], [.9, .5]], [[.9, .5], [.5, 0]]],
  [[[.1, 0], [.1, 1]], [[.1, .5], [.9, .5]], [[.9, 0], [.9, 1]]],
  [[[.1, 1], [.5, 0]], [[.5, 0], [.9, 1]], [[.3, .55], [.7, .55]]],
  [[[.2, 0], [.8, 0]], [[.5, 0], [.5, 1]], [[.2, 1], [.8, 1]]],
]

/** One glyph as a path, centred on (x, y), `size` high, turned by `angle` (radians). */
export function glyph(index: number, x: number, y: number, size: number, angle = 0) {
  const c = Math.cos(angle), s = Math.sin(angle)
  return glyphStrokes[index % glyphStrokes.length]!.map(stroke => stroke.map(([gx, gy], i) => {
    const lx = (gx - .5) * size * .7, ly = (gy - .5) * size
    return `${i ? 'L' : 'M'}${f(x + lx * c - ly * s)} ${f(y + lx * s + ly * c)}`
  }).join('')).join('')
}

/** A line of glyphs from (x0, y) to (x1, y). */
export function inscription(x0: number, x1: number, y: number, size: number, seed: number) {
  const rand = seeded(seed)
  const step = size * 0.95
  const count = Math.floor((x1 - x0) / step)
  const start = x0 + ((x1 - x0) - (count - 1) * step) / 2
  return Array.from({ length: count }, (_, i) => glyph(Math.floor(rand() * 8), start + i * step, y, size)).join('')
}

/** Glyphs along an arc of centre (cx, cy), radii (rx, ry), between two angles (degrees, 0 = right). */
export function arcInscription(cx: number, cy: number, rx: number, ry: number, from: number, to: number, count: number, size: number, seed: number) {
  const rand = seeded(seed)
  return Array.from({ length: count }, (_, i) => {
    const deg = from + (to - from) * (i + 0.5) / count
    const a = deg * Math.PI / 180
    return glyph(Math.floor(rand() * 8), cx + rx * Math.cos(a), cy + ry * Math.sin(a), size, a + Math.PI / 2)
  }).join('')
}

/** A diamond centred on (x, y). */
export const diamond = (x: number, y: number, rx: number, ry: number) => `M${x} ${y - ry}L${x + rx} ${y}L${x} ${y + ry}L${x - rx} ${y}Z`
