// The light of the rare cards, as the Altar's seal sheds it around a card that turns foil: when the
// card turns, a shock of light runs out from it and rays break around it; then four soft pools of the
// tier's colour breathe around it, a soft ring of light with four glints gliding round, motes
// rising along the ring, and for the rarest, a slow crown of rays. Two 2D canvases in additive light:
// the burst (the shock, the rays that break, the flash) over every card, so that it is never cut by
// the cards around it; the lasting light behind them. They sleep when no rare card is shown.

import { frameDue } from '~/utils/frameRate'

export type AuraSource = { element: HTMLElement, tint: string, light: string, level: 1 | 2, since: number }

const MOTES = 16

function sprite() {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.3, 'rgba(255,255,255,.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return canvas
}

// Soft light, drawn once per colour and blurred, then only placed each frame: a starburst of rays,
// a ring for the shock, a long streak. Blurring once keeps it smooth without costing every frame.
const sprites = new Map<string, HTMLCanvasElement>()
function softSprite(kind: 'burst' | 'ring' | 'streak', rgb: string) {
  const key = kind + rgb
  const known = sprites.get(key)
  if (known) return known
  const size = 512, c = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.filter = kind === 'ring' ? 'blur(10px)' : 'blur(7px)'
  ctx.globalCompositeOperation = 'lighter'
  if (kind === 'burst') {
    ctx.translate(c, c)
    for (let k = 0; k < 18; k++) {
      ctx.rotate(Math.PI * 2 / 18 + (k % 3) * 0.05)
      const length = c * (k % 2 ? 0.62 : 0.92), width = k % 2 ? 7 : 12
      const ray = ctx.createLinearGradient(0, 0, 0, -length)
      ray.addColorStop(0, 'rgba(255, 255, 255, .95)')
      ray.addColorStop(0.18, `rgba(${rgb}, .7)`)
      ray.addColorStop(1, `rgba(${rgb}, 0)`)
      ctx.fillStyle = ray
      ctx.beginPath(); ctx.moveTo(-width, 0); ctx.quadraticCurveTo(0, -length * 0.5, 0, -length); ctx.quadraticCurveTo(0, -length * 0.5, width, 0); ctx.closePath(); ctx.fill()
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const core = ctx.createRadialGradient(c, c, 0, c, c, c * 0.42)
    core.addColorStop(0, 'rgba(255, 255, 255, 1)')
    core.addColorStop(0.25, `rgba(${rgb}, .7)`)
    core.addColorStop(1, `rgba(${rgb}, 0)`)
    ctx.fillStyle = core
    ctx.fillRect(0, 0, size, size)
  } else if (kind === 'ring') {
    const ring = ctx.createRadialGradient(c, c, c * 0.55, c, c, c * 0.9)
    ring.addColorStop(0, `rgba(${rgb}, 0)`)
    ring.addColorStop(0.55, `rgba(${rgb}, .55)`)
    ring.addColorStop(0.72, 'rgba(255, 255, 255, .6)')
    ring.addColorStop(1, `rgba(${rgb}, 0)`)
    ctx.fillStyle = ring
    ctx.fillRect(0, 0, size, size)
  } else {
    ctx.translate(c, c)
    ctx.scale(1, 0.06)
    const streak = ctx.createRadialGradient(0, 0, 0, 0, 0, c * 0.95)
    streak.addColorStop(0, 'rgba(255, 255, 255, .95)')
    streak.addColorStop(0.3, `rgba(${rgb}, .55)`)
    streak.addColorStop(1, `rgba(${rgb}, 0)`)
    ctx.fillStyle = streak
    ctx.fillRect(-c, -c, size, size)
  }
  sprites.set(key, canvas)
  return canvas
}

export function createAuras(canvas: HTMLCanvasElement, front: HTMLCanvasElement) {
  const back = canvas.getContext('2d')!
  const over = front.getContext('2d')!
  let ctx = back
  type Lit = AuraSource & { seeds: number[], box: { x: number, y: number, width: number, height: number } }
  let sources: Lit[] = []
  let canvasBox = canvas.getBoundingClientRect()
  /** Measures where the canvas and each lit card are (after a scroll, a resize, new cards). */
  function measure() {
    canvasBox = canvas.getBoundingClientRect()
    for (const source of sources) {
      const r = source.element.getBoundingClientRect()
      source.box = { x: r.left - canvasBox.left, y: r.top - canvasBox.top, width: r.width, height: r.height }
    }
  }
  let running = true
  let scheduled = false
  const dot = sprite()

  const glow = (x: number, y: number, rgb: string, opacity: number, size: number) => {
    if (opacity <= 0.005) return
    const g = ctx.createRadialGradient(x, y, 2, x, y, size)
    g.addColorStop(0, `rgba(${rgb}, ${opacity})`)
    g.addColorStop(0.43, `rgba(${rgb}, ${opacity * 0.32})`)
    g.addColorStop(1, `rgba(${rgb}, 0)`)
    ctx.fillStyle = g
    ctx.fillRect(x - size, y - size, size * 2, size * 2)
  }

  let drawn = 0
  function frame(now: number) {
    scheduled = false
    if (!running) return
    // At most 60 to 75 frames a second, whatever the screen's rate (utils/frameRate.ts)
    if (!frameDue(now, drawn)) { schedule(); return }
    drawn = now
    // Drawn at the screen's own resolution: light stretched from a coarser canvas looks pixelated
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.round(canvasBox.width * ratio), h = Math.round(canvasBox.height * ratio)
    if (!sources.length && canvas.width === w && canvas.height === h) return
    for (const [c, layer] of [[canvas, back], [front, over]] as const) {
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
      layer.setTransform(1, 0, 0, 1, 0, 0)
      layer.globalCompositeOperation = 'source-over'
      layer.clearRect(0, 0, w, h)
      layer.globalCompositeOperation = 'lighter'
      layer.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    if (!sources.length) return
    for (const [i, source] of sources.entries()) {
      const r = source.box
      if (!r.width) continue
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2
      const cw = r.width, ch = r.height
      const age = (now - source.since) / 1000
      if (age < 0) continue
      const arrival = Math.exp(-age * 2.15)
      const light = 1 - Math.exp(-age * 4.2)
      const strength = source.level === 2 ? 1 : 0.62
      const bloom = light * (1 + arrival * 1.8) * strength
      const breathe = 0.89 + 0.11 * Math.sin(age * 1.65 + i)
      // The burst, over the cards: a soft starburst that blooms and turns, a shock of light that runs
      // out, a long streak across it, a white core
      ctx = over
      if (age < 1.4) {
        const p = age / 1.4
        const fade = Math.pow(1 - p, 1.6)
        const power = source.level === 2 ? 1 : 0.7
        const burst = softSprite('burst', source.light)
        const reach = ch * (1.1 + 1.1 * Math.pow(p, 0.5)) * (source.level === 2 ? 1.25 : 1)
        ctx.save()
        ctx.translate(cx, cy)
        ctx.globalAlpha = fade * power
        ctx.rotate(i * 0.7 + age * 0.35)
        ctx.drawImage(burst, -reach, -reach, reach * 2, reach * 2)
        ctx.rotate(0.17 - age * 0.6)
        ctx.globalAlpha = fade * power * 0.55
        ctx.drawImage(burst, -reach * 0.75, -reach * 0.75, reach * 1.5, reach * 1.5)
        const ring = softSprite('ring', source.light)
        const radius = ch * (0.55 + 1.6 * (1 - Math.pow(1 - p, 2.2)))
        ctx.rotate(0)
        ctx.globalAlpha = Math.pow(1 - p, 2) * power
        ctx.drawImage(ring, -radius, -radius, radius * 2, radius * 2)
        ctx.setTransform(ctx.getTransform())
        ctx.restore()
        const streak = softSprite('streak', source.light)
        const span = cw * (2.4 + 2.2 * Math.pow(p, 0.6)) * (source.level === 2 ? 1.3 : 1)
        ctx.globalAlpha = Math.pow(1 - p, 2.2) * power * 0.9
        ctx.drawImage(streak, cx - span, cy - span, span * 2, span * 2)
        ctx.globalAlpha = 1
        glow(cx, cy, '255, 250, 235', arrival * (source.level === 2 ? 0.85 : 0.55), ch * 0.85)
      }
      // The crown of the rarest, behind the cards: the same soft rays, slow and faint
      if (source.level === 2 && light > 0.05) {
        ctx = back
        const crown = softSprite('burst', source.tint)
        const reach = ch * 1.15
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(age * 0.08 + i)
        ctx.globalAlpha = 0.32 * light * breathe
        ctx.drawImage(crown, -reach, -reach, reach * 2, reach * 2)
        ctx.restore()
        ctx.globalAlpha = 1
      }
      // The lasting light, behind the cards: four pools around the card
      ctx = back
      glow(cx, cy - ch * 0.52, source.tint, bloom * 0.42 * breathe, ch * 0.62)
      glow(cx - cw * 0.04, cy + ch * 0.55, source.tint, bloom * 0.48, ch * 0.64)
      glow(cx - cw * 0.66, cy + ch * 0.05, source.tint, bloom * 0.34, ch * 0.5)
      glow(cx + cw * 0.66, cy - ch * 0.07, source.tint, bloom * 0.36 * breathe, ch * 0.5)
      glow(cx, cy, source.light, bloom * 0.22, ch * 0.75)
      // A soft ring of light around it, four glints gliding round it
      const rx = cw * 0.78, ry = ch * 0.66
      const halo = softSprite('ring', source.light)
      ctx.globalAlpha = Math.min(1, bloom * 0.28 * breathe)
      ctx.drawImage(halo, cx - rx / 0.72, cy - ry / 0.72, rx * 2 / 0.72, ry * 2 / 0.72)
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + age * 0.6
        const size = cw * 0.16
        ctx.globalAlpha = Math.min(1, bloom * 0.55)
        ctx.drawImage(dot, cx + Math.cos(a) * rx - size, cy + Math.sin(a) * ry - size, size * 2, size * 2)
      }
      ctx.globalAlpha = 1
      // Motes rising along the ring
      for (let m = 0; m < MOTES; m++) {
        const seed = source.seeds[m]!
        const drift = (seed * 7.31) % 1
        const life = (age * 0.37 + seed) % 1
        const a = seed * Math.PI * 2
        const x = cx + Math.cos(a) * rx * (0.92 + drift * 0.2)
        const y = cy + Math.sin(a) * ry * (0.92 + drift * 0.2) - life * (10 + drift * 44) * (ch / 200)
        const alpha = Math.pow(Math.sin(life * Math.PI), 1.5) * light * 0.84 * strength
        const size = (3 + drift * 5) * (ch / 200) + 2
        ctx.globalAlpha = alpha
        ctx.drawImage(dot, x - size, y - size, size * 2, size * 2)
        ctx.globalAlpha = 1
      }
    }
    schedule()
  }
  function schedule() {
    if (!scheduled && running) { scheduled = true; requestAnimationFrame(frame) }
  }

  return {
    /** The rare cards to light, each from the moment it turned. */
    set(list: AuraSource[]) {
      sources = list.map(source => ({ ...source, seeds: Array.from({ length: MOTES }, () => Math.random()), box: { x: 0, y: 0, width: 0, height: 0 } }))
      measure()
      schedule()
    },
    /** The page scrolled or resized: measure again. */
    measure() { measure(); schedule() },
    dispose() { running = false },
  }
}
