// The light of the rare cards, as the Altar's seal sheds it around a card that turns foil: four soft
// pools of the tier's colour around the card that breathe, a ring of short arcs around it with four
// glints running round, motes rising along the ring, and a flare when the card turns that settles
// into a steady glow. One 2D canvas behind every card of the opening, drawn in additive light; it
// sleeps when no rare card is shown.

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

export function createAuras(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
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

  function frame(now: number) {
    scheduled = false
    if (!running) return
    const w = Math.round(canvasBox.width), h = Math.round(canvasBox.height)
    if (!sources.length && canvas.width === w && canvas.height === h) return
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, w, h)
    if (!sources.length) return
    ctx.globalCompositeOperation = 'lighter'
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
      // Four pools of light around the card
      glow(cx, cy - ch * 0.52, source.tint, bloom * 0.42 * breathe, ch * 0.62)
      glow(cx - cw * 0.04, cy + ch * 0.55, source.tint, bloom * 0.48, ch * 0.64)
      glow(cx - cw * 0.66, cy + ch * 0.05, source.tint, bloom * 0.34, ch * 0.5)
      glow(cx + cw * 0.66, cy - ch * 0.07, source.tint, bloom * 0.36 * breathe, ch * 0.5)
      glow(cx, cy, source.light, bloom * 0.22, ch * 0.75)
      // A ring of short arcs, four glints running round it
      const rx = cw * 0.78, ry = ch * 0.66
      ctx.lineWidth = Math.max(1.2, cw * 0.016)
      for (let k = 0; k < 38; k++) {
        const a0 = (k / 38) * Math.PI * 2, a1 = a0 + (Math.PI * 2 / 38) * 0.62
        const glint = Math.pow(Math.max(0, Math.sin(a0 * 4 - age * 2.4)), 3)
        ctx.strokeStyle = `rgba(${source.light}, ${Math.min(1, bloom * (0.13 + glint * 0.58))})`
        ctx.beginPath()
        ctx.ellipse(cx, cy, rx, ry, 0, a0, a1)
        ctx.stroke()
      }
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
