// Turns words of the page into letters a shader can light: each one stays a real element (its place, its
// font and its text are read from it), and becomes a map of how deep every pixel is inside its strokes.
// Per pixel: R the depth inside the stroke, G the closeness to it from outside, B the coverage, A 255
// for the words that never go out.

const FAR = 1e12

/** Squared distance to the nearest zero of `grid`, in place (Felzenszwalb and Huttenlocher). */
function distances(grid: Float32Array, width: number, height: number) {
  const size = Math.max(width, height)
  const line = new Float32Array(size), at = new Int32Array(size), edge = new Float32Array(size + 1)
  const pass = (start: number, step: number, count: number) => {
    for (let i = 0; i < count; i++) line[i] = grid[start + i * step]!
    let k = 0
    at[0] = 0; edge[0] = -FAR; edge[1] = FAR
    for (let q = 1; q < count; q++) {
      let s: number
      do {
        const v = at[k]!
        s = (line[q]! + q * q - line[v]! - v * v) / (2 * q - 2 * v)
      } while (s <= edge[k]! && --k > -1)
      k++
      at[k] = q; edge[k] = s; edge[k + 1] = FAR
    }
    k = 0
    for (let q = 0; q < count; q++) {
      while (edge[k + 1]! < q) k++
      const v = at[k]!
      grid[start + q * step] = (q - v) * (q - v) + line[v]!
    }
  }
  for (let x = 0; x < width; x++) pass(x, width, height)
  for (let y = 0; y < height; y++) pass(y * width, 1, width)
}

/** Draws `elements` as they lie over `box`, in a map of `width` x `height` pixels. */
export function reliefLetters(elements: HTMLElement[], box: DOMRect, width: number, height: number) {
  const map = new Uint8Array(width * height * 4)
  const scale = width / box.width
  // Drawn larger than shown: the ridges of the letters stay clean
  const fine = Math.max(2, Math.round(3 / scale))
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!ctx) return map
  for (const element of elements) {
    const style = getComputedStyle(element), size = parseFloat(style.fontSize)
    const node = element.firstChild
    if (!(node instanceof Text) || element.offsetWidth < 4) continue
    const range = document.createRange(), letters: Array<{ letter: string, x: number, y: number }> = []
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
    for (let i = 0; i < node.length; i++) {
      range.setStart(node, i)
      range.setEnd(node, i + 1)
      const rect = range.getBoundingClientRect()
      if (!rect.width || !node.data[i]!.trim()) continue
      letters.push({ letter: node.data[i]!, x: rect.left - box.left, y: rect.top - box.top })
      left = Math.min(left, rect.left - box.left); right = Math.max(right, rect.right - box.left)
      top = Math.min(top, rect.top - box.top); bottom = Math.max(bottom, rect.bottom - box.top)
    }
    if (!letters.length) continue
    const around = size * .3, k = scale * fine
    const x0 = Math.max(0, Math.floor((left - around) * scale)), y0 = Math.max(0, Math.floor((top - around) * scale))
    const w = Math.min(width, Math.ceil((right + around) * scale)) - x0, h = Math.min(height, Math.ceil((bottom + around) * scale)) - y0
    if (w <= 0 || h <= 0) continue
    const W = w * fine, H = h * fine
    ctx.canvas.width = W; ctx.canvas.height = H
    ctx.font = `${style.fontWeight} ${size * k}px ${style.fontFamily}`
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = ctx.strokeStyle = '#fff'
    ctx.lineJoin = 'miter'
    // A little heavier than on the page: metal needs its thickness
    ctx.lineWidth = size * k * .018
    const rise = ctx.measureText('H').fontBoundingBoxAscent
    for (const { letter, x, y } of letters) {
      ctx.fillText(letter, x * k - x0 * fine, y * k - y0 * fine + rise)
      ctx.strokeText(letter, x * k - x0 * fine, y * k - y0 * fine + rise)
    }
    const drawn = ctx.getImageData(0, 0, W, H).data
    const inside = new Float32Array(W * H), outside = new Float32Array(W * H)
    for (let i = 0; i < inside.length; i++) {
      const on = drawn[i * 4 + 3]! > 127
      inside[i] = on ? FAR : 0
      outside[i] = on ? 0 : FAR
    }
    distances(inside, W, H)
    distances(outside, W, H)
    const bevel = size * k * .085, shade = size * k * .26, always = element.dataset.relief === 'always' ? 255 : 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let deep = 0, near = 0, cover = 0
      for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) {
        const from = (y * fine + j) * W + x * fine + i
        deep += Math.min(1, Math.sqrt(inside[from]!) / bevel)
        near += Math.max(0, 1 - Math.sqrt(outside[from]!) / shade)
        cover += drawn[from * 4 + 3]!
      }
      const to = ((y + y0) * width + x + x0) * 4, all = fine * fine
      map[to] = Math.max(map[to]!, deep / all * 255)
      map[to + 1] = Math.max(map[to + 1]!, near / all * 255)
      map[to + 2] = Math.max(map[to + 2]!, cover / all)
      if (near) map[to + 3] = always
    }
  }
  return map
}
