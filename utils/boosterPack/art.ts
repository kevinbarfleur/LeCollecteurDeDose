// The face of a booster, drawn once on two 2D canvases for the pack's shader (scene.ts):
// - `colour`: what is printed on the foil (the oxblood wrapper, the gilding, the seal and its logo);
// - `metal`: where the foil is gilded (red channel), and where it is printed matt (green channel:
//   the logo, the lettering's shadow), so that the shader lights gold as gold and paper as paper.
// The wrapper's own relief (its lattice, its crimps) and its shine are the shader's.

export const PACK_WIDTH = 512
export const PACK_HEIGHT = 800
export const CRIMP = 52

/** The words printed on the wrapper (from the dictionary: collection.opening.pack.*). */
export type PackWords = { name: string, subtitle: string, kind: string, line: string }

function image(src: string) {
  return new Promise<HTMLImageElement | null>(resolve => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** The outline of the wrapper: straight sides, fine zigzag crimps at both ends. */
function wrapperPath(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const teeth = 22, step = w / teeth, depth = 7
  ctx.beginPath()
  ctx.moveTo(0, depth)
  for (let i = 0; i < teeth; i++) { ctx.lineTo(i * step + step / 2, 0); ctx.lineTo((i + 1) * step, depth) }
  ctx.lineTo(w, h - depth)
  for (let i = teeth; i > 0; i--) { ctx.lineTo(i * step - step / 2, h); ctx.lineTo((i - 1) * step, h - depth) }
  ctx.closePath()
}

/** Draws the same shapes on both canvases: in colour on one, as metal on the other. */
type Pen = (ctx: CanvasRenderingContext2D, paint: string | CanvasGradient, metal: boolean) => void

export async function drawPackFace(words: PackWords): Promise<{ colour: HTMLCanvasElement, metal: HTMLCanvasElement }> {
  const w = PACK_WIDTH, h = PACK_HEIGHT
  const make = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
  const colour = make(), metal = make()
  const c = colour.getContext('2d')!, m = metal.getContext('2d')!
  const [logo] = await Promise.all([
    image('/images/logo.png'),
    document.fonts?.load('700 40px Cinzel').catch(() => undefined),
    document.fonts?.load('italic 400 24px "Crimson Text"').catch(() => undefined),
  ])
  m.fillStyle = '#000'
  m.fillRect(0, 0, w, h)

  for (const ctx of [c, m]) { ctx.save(); wrapperPath(ctx, w, h); ctx.clip() }

  // ---- The wrapper: oxblood foil, darker toward the crimps, an ember low on it ----
  const foil = c.createLinearGradient(0, 0, 0, h)
  foil.addColorStop(0, '#2a0b0c')
  foil.addColorStop(0.18, '#5a1414')
  foil.addColorStop(0.55, '#3d0d10')
  foil.addColorStop(0.85, '#250809')
  foil.addColorStop(1, '#140506')
  c.fillStyle = foil
  c.fillRect(0, 0, w, h)
  const ember = c.createRadialGradient(w / 2, h * 0.5, 20, w / 2, h * 0.5, w * 0.9)
  ember.addColorStop(0, 'rgba(190, 60, 30, .35)')
  ember.addColorStop(1, 'rgba(190, 60, 30, 0)')
  c.fillStyle = ember
  c.fillRect(0, 0, w, h)

  // Both canvases: a shape in its colour, and in the metal map (red = gilded)
  const both: (draw: Pen, paint: string | CanvasGradient, gilded?: boolean) => void = (draw, paint, gilded = true) => {
    draw(c, paint, false)
    draw(m, gilded ? '#ff0000' : '#00ff00', true)
  }
  const gold = c.createLinearGradient(0, 0, w, h)
  gold.addColorStop(0, '#f6dc9c')
  gold.addColorStop(0.35, '#c8955a')
  gold.addColorStop(0.6, '#f0c27e')
  gold.addColorStop(1, '#a8743f')

  // ---- The crimps: bands of gilded foil at both ends ----
  for (const y of [0, h - CRIMP]) {
    both((ctx, paint) => { ctx.fillStyle = paint; ctx.fillRect(0, y, w, CRIMP) }, gold)
    c.fillStyle = 'rgba(40, 14, 8, .35)'
    c.fillRect(0, y, w, CRIMP)
  }

  // ---- The frame: a double gilded border with cut corners ----
  const inset = 26, top = CRIMP + 18, bottom = h - CRIMP - 18
  const cut = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, k: number) => {
    ctx.beginPath()
    ctx.moveTo(x0 + k, y0); ctx.lineTo(x1 - k, y0); ctx.lineTo(x1, y0 + k); ctx.lineTo(x1, y1 - k)
    ctx.lineTo(x1 - k, y1); ctx.lineTo(x0 + k, y1); ctx.lineTo(x0, y1 - k); ctx.lineTo(x0, y0 + k); ctx.closePath()
  }
  both((ctx, paint) => { ctx.strokeStyle = paint; ctx.lineWidth = 4; cut(ctx, inset, top, w - inset, bottom, 22); ctx.stroke() }, gold)
  both((ctx, paint) => { ctx.strokeStyle = paint; ctx.lineWidth = 1.5; cut(ctx, inset + 11, top + 11, w - inset - 11, bottom - 11, 16); ctx.stroke() }, gold)
  // Diamonds at the corners and midpoints of the frame
  const diamond = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill()
  }
  for (const [x, y] of [[w / 2, top], [w / 2, bottom], [inset, (top + bottom) / 2], [w - inset, (top + bottom) / 2]]) {
    both((ctx, paint) => { ctx.fillStyle = paint; diamond(ctx, x, y, 9) }, gold)
  }

  // ---- The name, struck in gold ----
  c.textAlign = m.textAlign = 'center'
  c.textBaseline = m.textBaseline = 'middle'
  const letters = (text: string, y: number, font: string, spacing: number) => {
    for (const ctx of [c, m]) {
      ctx.font = font
      if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`
    }
    c.fillStyle = 'rgba(0, 0, 0, .7)'
    c.fillText(text, w / 2, y + 3)
    both((ctx, paint) => { ctx.fillStyle = paint; ctx.fillText(text, w / 2, y) }, gold)
  }
  letters(words.name, top + 62, '700 37px Cinzel, Georgia, serif', 2)
  letters(words.subtitle, top + 106, '700 25px Cinzel, Georgia, serif', 9)

  // ---- The seal: a gilded medallion, rays around it, the logo printed inside ----
  const cx = w / 2, cy = h * 0.53, r = 112
  both((ctx, paint) => {
    ctx.save(); ctx.translate(cx, cy); ctx.fillStyle = paint
    for (let i = 0; i < 36; i++) {
      ctx.rotate(Math.PI / 18)
      ctx.beginPath(); ctx.moveTo(-3, -(r + 14)); ctx.lineTo(0, -(r + (i % 2 ? 30 : 46))); ctx.lineTo(3, -(r + 14)); ctx.fill()
    }
    ctx.restore()
  }, gold)
  both((ctx, paint) => { ctx.beginPath(); ctx.arc(cx, cy, r + 12, 0, Math.PI * 2); ctx.fillStyle = paint; ctx.fill() }, gold)
  c.beginPath(); c.arc(cx, cy, r + 3, 0, Math.PI * 2); c.fillStyle = '#1a0607'; c.fill()
  m.beginPath(); m.arc(cx, cy, r + 3, 0, Math.PI * 2); m.fillStyle = '#000'; m.fill()
  const well = c.createRadialGradient(cx - r * 0.3, cy - r * 0.35, 4, cx, cy, r)
  well.addColorStop(0, '#4b1a14')
  well.addColorStop(1, '#0d0405')
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = well; c.fill()
  if (logo) {
    for (const ctx of [c, m]) { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2); ctx.clip() }
    const size = (r - 4) * 2
    c.drawImage(logo, cx - size / 2, cy - size / 2, size, size)
    m.fillStyle = '#00ff00'; m.fillRect(cx - size / 2, cy - size / 2, size, size)
    c.restore(); m.restore()
  }

  // ---- What it holds ----
  letters(words.kind, bottom - 84, '700 31px Cinzel, Georgia, serif', 12)
  c.font = 'italic 400 24px "Crimson Text", Georgia, serif'
  if ('letterSpacing' in c) (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px'
  c.fillStyle = '#e8c9a0'
  c.fillText(words.line, w / 2, bottom - 44)

  c.restore(); m.restore()
  return { colour, metal }
}
