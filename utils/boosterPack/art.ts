// The face of a booster, drawn once on a 2D canvas and handed to the pack's shader as its texture:
// a wrapper of dark bronze foil crimped at both ends, a gilded frame, the Collecteur's seal at its
// heart and its name above. Drawn rather than painted so that it needs no asset but the logo, and
// stays sharp at any size. The wrapper's shine and its light are the shader's (scene.ts).

export const PACK_WIDTH = 512
export const PACK_HEIGHT = 800
const CRIMP = 46

function image(src: string) {
  return new Promise<HTMLImageElement | null>(resolve => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** The outline of the wrapper: straight sides, zigzag crimps at the top and the bottom. */
function wrapperPath(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const teeth = 16, step = w / teeth, depth = 9
  ctx.beginPath()
  ctx.moveTo(0, depth)
  for (let i = 0; i < teeth; i++) {
    ctx.lineTo(i * step + step / 2, 0)
    ctx.lineTo((i + 1) * step, depth)
  }
  ctx.lineTo(w, h - depth)
  for (let i = teeth; i > 0; i--) {
    ctx.lineTo(i * step - step / 2, h)
    ctx.lineTo((i - 1) * step, h - depth)
  }
  ctx.closePath()
}

function crimp(ctx: CanvasRenderingContext2D, y: number, w: number, flip: boolean) {
  const band = ctx.createLinearGradient(0, y, 0, y + CRIMP)
  band.addColorStop(0, flip ? '#1d140e' : '#5a3d24')
  band.addColorStop(0.5, '#3b2818')
  band.addColorStop(1, flip ? '#5a3d24' : '#1d140e')
  ctx.fillStyle = band
  ctx.fillRect(0, y, w, CRIMP)
  // The pressed ridges of the seal
  ctx.globalAlpha = 0.5
  for (let x = 3; x < w; x += 7) {
    ctx.fillStyle = 'rgba(0, 0, 0, .55)'
    ctx.fillRect(x, y + 10, 2, CRIMP - 20)
    ctx.fillStyle = 'rgba(255, 214, 160, .18)'
    ctx.fillRect(x + 2, y + 10, 1, CRIMP - 20)
  }
  ctx.globalAlpha = 1
}

/** A gilded corner flourish, at the origin, pointing into the frame. */
function flourish(ctx: CanvasRenderingContext2D) {
  ctx.beginPath()
  ctx.moveTo(0, 58); ctx.lineTo(0, 12); ctx.quadraticCurveTo(0, 0, 12, 0); ctx.lineTo(58, 0)
  ctx.moveTo(10, 36); ctx.lineTo(10, 18); ctx.quadraticCurveTo(10, 10, 18, 10); ctx.lineTo(36, 10)
  ctx.stroke()
  ctx.beginPath(); ctx.arc(20, 20, 4.5, 0, Math.PI * 2); ctx.fill()
}

/** The words printed on the wrapper (from the dictionary: collection.opening.pack.*). */
export type PackWords = { name: string, subtitle: string, kind: string, line: string }

export async function drawPackFace(words: PackWords): Promise<HTMLCanvasElement> {
  const w = PACK_WIDTH, h = PACK_HEIGHT
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const [logo] = await Promise.all([
    image('/images/logo.png'),
    document.fonts?.load('700 40px Cinzel').catch(() => undefined),
    document.fonts?.load('italic 400 24px "Crimson Text"').catch(() => undefined),
  ])

  ctx.save()
  wrapperPath(ctx, w, h)
  ctx.clip()

  // The foil: dark bronze, lit from the upper left, brushed on the diagonal
  const foil = ctx.createLinearGradient(0, 0, w, h)
  foil.addColorStop(0, '#4a3220')
  foil.addColorStop(0.35, '#241811')
  foil.addColorStop(0.6, '#2f2016')
  foil.addColorStop(1, '#120c08')
  ctx.fillStyle = foil
  ctx.fillRect(0, 0, w, h)
  ctx.globalAlpha = 0.07
  for (let i = -h; i < w + h; i += 3) {
    ctx.strokeStyle = i % 9 === 0 ? '#ffd9a6' : '#000'
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - h * 0.6, h); ctx.stroke()
  }
  ctx.globalAlpha = 1
  // The Vaal's red, smouldering low on the wrapper
  const ember = ctx.createRadialGradient(w / 2, h * 0.86, 10, w / 2, h * 0.86, w * 0.75)
  ember.addColorStop(0, 'rgba(150, 30, 22, .55)')
  ember.addColorStop(1, 'rgba(150, 30, 22, 0)')
  ctx.fillStyle = ember
  ctx.fillRect(0, 0, w, h)

  crimp(ctx, 0, w, false)
  crimp(ctx, h - CRIMP, w, true)

  // The gilded frame and its corners
  const inset = 30, top = CRIMP + 16, bottom = h - CRIMP - 16
  ctx.strokeStyle = 'rgba(0, 0, 0, .6)'
  ctx.lineWidth = 4
  ctx.strokeRect(inset + 1, top + 2, w - inset * 2, bottom - top)
  const gold = ctx.createLinearGradient(0, top, 0, bottom)
  gold.addColorStop(0, '#e9c486')
  gold.addColorStop(0.5, '#a8743f')
  gold.addColorStop(1, '#d6a565')
  ctx.strokeStyle = gold
  ctx.fillStyle = gold
  ctx.lineWidth = 2
  ctx.strokeRect(inset, top, w - inset * 2, bottom - top)
  ctx.lineWidth = 1
  ctx.strokeRect(inset + 8, top + 8, w - inset * 2 - 16, bottom - top - 16)
  ctx.lineWidth = 2.2
  for (const [x, y, sx, sy] of [[inset + 14, top + 14, 1, 1], [w - inset - 14, top + 14, -1, 1], [inset + 14, bottom - 14, 1, -1], [w - inset - 14, bottom - 14, -1, -1]]) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy); flourish(ctx); ctx.restore()
  }

  // The name, engraved
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const engrave = (text: string, y: number, font: string, fill: string | CanvasGradient, spacing = 0) => {
    ctx.font = font
    if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`
    ctx.fillStyle = 'rgba(0, 0, 0, .8)'
    ctx.fillText(text, w / 2, y + 2)
    ctx.fillStyle = fill
    ctx.fillText(text, w / 2, y)
  }
  engrave(words.name, top + 66, '700 38px Cinzel, Georgia, serif', gold, 2)
  engrave(words.subtitle, top + 116, '700 30px Cinzel, Georgia, serif', gold, 8)

  // The seal: a gilded ring around the logo, half sunk in the foil
  const cx = w / 2, cy = h * 0.52, r = 118
  const halo = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 1.7)
  halo.addColorStop(0, 'rgba(232, 167, 100, .22)')
  halo.addColorStop(1, 'rgba(232, 167, 100, 0)')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, w, h)
  ctx.beginPath(); ctx.arc(cx, cy + 4, r + 12, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0, 0, 0, .55)'; ctx.fill()
  ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, Math.PI * 2); ctx.fillStyle = gold; ctx.fill()
  ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2); ctx.fillStyle = '#140d09'; ctx.fill()
  const disc = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, 4, cx, cy, r)
  disc.addColorStop(0, '#4a3322')
  disc.addColorStop(1, '#120c08')
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = disc; ctx.fill()
  if (logo) {
    ctx.save()
    ctx.beginPath(); ctx.arc(cx, cy, r - 6, 0, Math.PI * 2); ctx.clip()
    const size = (r - 6) * 2
    ctx.drawImage(logo, cx - size / 2, cy - size / 2, size, size)
    ctx.restore()
  }
  // Runes around the ring
  ctx.save()
  ctx.translate(cx, cy)
  ctx.fillStyle = 'rgba(233, 196, 134, .75)'
  for (let i = 0; i < 24; i++) {
    ctx.rotate(Math.PI / 12)
    ctx.fillRect(-1.5, -(r + 24), 3, i % 3 === 0 ? 10 : 5)
  }
  ctx.restore()

  engrave(words.kind, bottom - 92, '700 34px Cinzel, Georgia, serif', gold, 10)
  engrave(words.line, bottom - 50, 'italic 400 25px "Crimson Text", Georgia, serif', '#c9b08a')
  ctx.restore()

  // The edge of the wrapper catches the light
  ctx.save()
  wrapperPath(ctx, w, h)
  ctx.strokeStyle = 'rgba(255, 220, 170, .35)'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()
  return canvas
}
