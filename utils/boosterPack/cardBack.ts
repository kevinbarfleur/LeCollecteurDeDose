import type { CardTier } from '~/types/card'

// The Collecteur's card back, as GameCard draws it in CSS (components/card/GameCard.vue,
// .game-card--back): a near-black plate, a double fillet and corner runes tinted by the tier, the orb
// in the middle, a fine line above and below it. Drawn once per tier on a canvas, so that the
// opening's WebGL scene can make it materialize and the page can show it as a plain image: fifty
// backs cost fifty images, not fifty components.

const TIER_RGB: Record<CardTier, string> = { T0: '216, 169, 58', T1: '160, 127, 208', T2: '111, 159, 196', T3: '140, 140, 146' }
export const BACK_WIDTH = 400
export const BACK_HEIGHT = 560

function image(src: string) {
  return new Promise<HTMLImageElement | null>(resolve => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}

async function draw(tier: CardTier) {
  const w = BACK_WIDTH, h = BACK_HEIGHT, s = w / 200, rgb = TIER_RGB[tier]
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')!
  const orb = await image('/images/orb.png')
  // The plate
  roundRect(ctx, 0, 0, w, h, 10 * s)
  ctx.save(); ctx.clip()
  const plate = ctx.createLinearGradient(0, 0, w * 0.6, h)
  plate.addColorStop(0, '#0a0908'); plate.addColorStop(0.3, '#060505'); plate.addColorStop(0.6, '#030303'); plate.addColorStop(1, '#080706')
  ctx.fillStyle = plate
  ctx.fillRect(0, 0, w, h)
  const hollow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h * 0.5)
  hollow.addColorStop(0, 'rgba(20, 15, 12, .3)'); hollow.addColorStop(1, 'rgba(20, 15, 12, 0)')
  ctx.fillStyle = hollow
  ctx.fillRect(0, 0, w, h)
  // Its fillets, tinted by the tier
  ctx.lineWidth = 1.2 * s
  ctx.strokeStyle = `rgba(${rgb}, .15)`; roundRect(ctx, 4 * s, 4 * s, w - 8 * s, h - 8 * s, 8 * s); ctx.stroke()
  ctx.strokeStyle = `rgba(${rgb}, .42)`; roundRect(ctx, 8 * s, 8 * s, w - 16 * s, h - 16 * s, 6 * s); ctx.stroke()
  ctx.strokeStyle = `rgba(${rgb}, .18)`; roundRect(ctx, 12 * s, 12 * s, w - 24 * s, h - 24 * s, 4 * s); ctx.stroke()
  const inner = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.6)
  inner.addColorStop(0, `rgba(${rgb}, 0)`); inner.addColorStop(1, `rgba(${rgb}, .07)`)
  ctx.fillStyle = inner
  ctx.fillRect(0, 0, w, h)
  // Corner runes
  ctx.fillStyle = `rgba(${rgb}, .6)`
  ctx.font = `${12 * s}px serif`
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  if (tier === 'T0' || tier === 'T1') { ctx.shadowColor = `rgba(${rgb}, .6)`; ctx.shadowBlur = 6 * s }
  for (const [x, y] of [[20, 20], [180, 20], [20, 260], [180, 260]]) ctx.fillText('✧', x! * s, y! * s)
  ctx.shadowBlur = 0
  // The orb, between two fine lines
  if (orb) {
    const size = 74 * s
    ctx.globalAlpha = 0.92
    ctx.drawImage(orb, w / 2 - size / 2, h / 2 - size / 2, size, size)
    ctx.globalAlpha = 1
  }
  for (const y of [h / 2 - 58 * s, h / 2 + 58 * s]) {
    const line = ctx.createLinearGradient(w * 0.25, 0, w * 0.75, 0)
    line.addColorStop(0, `rgba(${rgb}, 0)`); line.addColorStop(0.5, `rgba(${rgb}, .45)`); line.addColorStop(1, `rgba(${rgb}, 0)`)
    ctx.fillStyle = line
    ctx.fillRect(w * 0.25, y, w * 0.5, 1.2 * s)
  }
  ctx.restore()
  return canvas
}

const drawn = new Map<CardTier, Promise<HTMLCanvasElement>>()
/** The back of a tier, drawn once. */
export function cardBack(tier: CardTier) {
  if (!drawn.has(tier)) drawn.set(tier, draw(tier))
  return drawn.get(tier)!
}
/** The backs of every tier as image addresses, for the page. */
export async function cardBackUrls() {
  const tiers: CardTier[] = ['T0', 'T1', 'T2', 'T3']
  const urls = await Promise.all(tiers.map(async tier => (await cardBack(tier)).toDataURL('image/webp', 0.92)))
  return Object.fromEntries(tiers.map((tier, i) => [tier, urls[i]!])) as Record<CardTier, string>
}
