// Square sparks on a 2D canvas laid over the whole stage: the pack's crumbs while it strains, its
// burst when it gives, the sparks of each card that materializes. Squares that spin and shrink, in
// flat colours, rather than soft glows: crisp like the dissolve's bands.

type Spark = { x: number, y: number, vx: number, vy: number, size: number, spin: number, turn: number, life: number, decay: number, colour: string }

export type Sparks = ReturnType<typeof createSparks>

export function createSparks(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const sparks: Spark[] = []
  let running = true
  let last = performance.now()
  let ratio = 1

  let measured = { width: canvas.clientWidth, height: canvas.clientHeight }
  const observer = new ResizeObserver(([entry]) => { if (entry) measured = { width: entry.contentRect.width, height: entry.contentRect.height } })
  observer.observe(canvas)
  function resize() {
    const box = measured
    ratio = Math.min(window.devicePixelRatio || 1, 1.5)
    const w = Math.round(box.width * ratio), h = Math.round(box.height * ratio)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
  }

  function frame(now: number) {
    if (!running) return
    requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    // No spark alive: one last clear, then nothing to draw
    if (!sparks.length) { if (!cleared) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); cleared = true } return }
    cleared = false
    resize()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.scale(ratio, ratio)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]!
      s.life -= dt * s.decay
      if (s.life <= 0) { sparks.splice(i, 1); continue }
      s.vx *= 1 - dt * 2.2
      s.vy = s.vy * (1 - dt * 2.2) + dt * 140
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.turn += s.spin * dt
      const size = s.size * Math.min(1, s.life * 1.6)
      ctx.save()
      ctx.translate(s.x, s.y)
      ctx.rotate(s.turn)
      ctx.globalAlpha = Math.min(1, s.life * 2)
      ctx.fillStyle = s.colour
      ctx.fillRect(-size / 2, -size / 2, size, size)
      ctx.restore()
    }
  }
  let cleared = true
  requestAnimationFrame(frame)

  /** Sparks thrown from a rectangle (stage pixels): from its edge, or from anywhere inside (`fill`). */
  function emit(rect: { x: number, y: number, width: number, height: number }, options: {
    count: number, colours: string[], speed: number, size: number, lifespan: number, fill?: boolean,
  }) {
    const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2
    for (let i = 0; i < options.count; i++) {
      let x: number, y: number
      if (options.fill) {
        x = rect.x + Math.random() * rect.width
        y = rect.y + Math.random() * rect.height
      } else {
        const side = Math.random() * 2 * (rect.width + rect.height)
        if (side < rect.width) { x = rect.x + side; y = rect.y }
        else if (side < 2 * rect.width) { x = rect.x + side - rect.width; y = rect.y + rect.height }
        else if (side < 2 * rect.width + rect.height) { x = rect.x; y = rect.y + side - 2 * rect.width }
        else { x = rect.x + rect.width; y = rect.y + side - 2 * rect.width - rect.height }
      }
      const angle = Math.atan2(y - cy, x - cx) + (Math.random() - 0.5) * 0.9
      const speed = options.speed * (0.35 + Math.random() * 0.9)
      sparks.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - options.speed * 0.15,
        size: options.size * (0.5 + Math.random() * 0.8), spin: (Math.random() - 0.5) * 14, turn: Math.random() * 6,
        life: 1, decay: 1 / (options.lifespan * (0.6 + Math.random() * 0.7)),
        colour: options.colours[Math.floor(Math.random() * options.colours.length)]!,
      })
    }
  }

  return { emit, dispose() { running = false; observer.disconnect(); sparks.length = 0 } }
}
