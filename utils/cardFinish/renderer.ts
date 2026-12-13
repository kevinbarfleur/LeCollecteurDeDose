import type { CardFinish } from '~/types/card'
import { FINISH_VERTEX, finishFragment } from './shaders'

// One WebGL context for every card with a finish on the page (a browser allows only a few): it draws
// each visible card's art through its finish's shader, in a corner of one large canvas, then copies
// that corner onto the card's 2D canvas. Textures are loaded once per image.
// (Handing the picture over without a copy, OffscreenCanvas then "bitmaprenderer", was measured
// slower: the drawing buffer must then take each card's size, December 11, 2026.)
//
// A Coffre can show many finished cards at once, so the drawing is budgeted:
// - each card is drawn at the size it is shown (the box of its hidden <img>), not at the size of its
//   image: a card of the Coffre is about a quarter of the pixels of its picture;
// - a card under the pointer, or being branded, is drawn up to 30 times a second, at full speed;
//   a resting card lives at half speed (each card keeps its own clock, so it never jumps when the
//   pointer comes or goes) and is drawn up to 8 times a second, which its slow veins allow;
// - the resting cards share a budget of drawings, one per frame, those that waited longest first:
//   60 a second up to 8 cards on screen, then fewer (480 / cards, never under 20), so a page full of
//   them slows each one down instead of slowing the page. What costs is each update of a card's
//   canvas in the page, not the drawing itself (measured December 11, 2026, 36 cards on a 4x slower
//   processor: 81 frames a second without the finish, 42 with 60 updates a second, 56 with 15);
// - a card off screen is not drawn; with reduced motion, a card is drawn once and left still.

export type FinishTarget = {
  canvas: HTMLCanvasElement
  /** The card's own <img>, hidden under the canvas: its box says how large the art is shown. Its
   *  size never depends on the canvas, so drawing at that size cannot feed back into the layout. */
  measure: HTMLElement
  image: HTMLImageElement
  finish: CardFinish
  seed: number
  pointer: { x: number, y: number }
  visible: boolean
  /** Under the pointer, or opened: drawn more often. */
  active: boolean
  /** How far the finish has taken the art, 0 to 1 (1 at rest). */
  brand: number
  /** Last drawn, in ms; 0 asks for a drawing as soon as possible. */
  drawn: number
  /** The card's own clock, in seconds: full speed when active, half speed at rest. */
  clock?: number
  ticked?: number
}

const SIZE = 1024
const ACTIVE_MS = 1000 / 30
const RESTING_MS = 1000 / 8
const RESTING_SPEED = .5
// Pixels drawn per frame at most: about four Coffre cards, or one large card and a few small ones
const BUDGET = 420_000
// Resting cards drawn per frame, and per second, at most: with many on screen, each waits its turn
const RESTING_PER_FRAME = 1
const RESTING_PER_SECOND = (cards: number) => Math.max(20, Math.min(60, 480 / Math.max(1, cards)))

class FinishRenderer {
  private canvas = document.createElement('canvas')
  private gl: WebGLRenderingContext
  /** Drawings of resting cards the page may still spend: refilled at RESTING_PER_SECOND. */
  private restingCredit = 1
  private lastFrame = 0
  private programs = new Map<CardFinish, { program: WebGLProgram, uniforms: Record<string, WebGLUniformLocation | null> }>()
  private textures = new WeakMap<HTMLImageElement, WebGLTexture>()
  private targets = new Set<FinishTarget>()
  private byMeasure = new WeakMap<Element, FinishTarget>()
  private running = false
  private still = matchMedia('(prefers-reduced-motion: reduce)')
  private sizes = new ResizeObserver(entries => {
    for (const entry of entries) {
      const target = this.byMeasure.get(entry.target)
      if (target) this.fit(target, entry.contentRect.width, entry.contentRect.height)
    }
  })

  constructor() {
    this.canvas.width = SIZE
    this.canvas.height = SIZE
    const gl = this.canvas.getContext('webgl', { premultipliedAlpha: false, alpha: true, antialias: false })
    if (!gl) throw Error('WebGL unavailable')
    this.gl = gl
    const quad = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  }

  private program(finish: CardFinish) {
    const known = this.programs.get(finish)
    if (known) return known
    const gl = this.gl
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'shader')
      return shader
    }
    const program = gl.createProgram()!
    gl.attachShader(program, compile(gl.VERTEX_SHADER, FINISH_VERTEX))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, finishFragment(finish)))
    gl.bindAttribLocation(program, 0, 'aPosition')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? 'program')
    const uniforms = Object.fromEntries(['uArt', 'uTime', 'uSeed', 'uPointer', 'uBrand'].map(name => [name, gl.getUniformLocation(program, name)]))
    const made = { program, uniforms }
    this.programs.set(finish, made)
    return made
  }

  private texture(image: HTMLImageElement) {
    const known = this.textures.get(image)
    if (known) return known
    const gl = this.gl
    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.textures.set(image, texture)
    return texture
  }

  /** The drawing buffer: the art contained in the canvas's box, at the screen's density. */
  private fit(target: FinishTarget, boxWidth: number, boxHeight: number) {
    const { naturalWidth, naturalHeight } = target.image
    if (!naturalWidth || !boxWidth || !boxHeight) return
    const shown = Math.min(boxWidth / naturalWidth, boxHeight / naturalHeight)
    const density = Math.min(window.devicePixelRatio || 1, 2)
    const scale = Math.min(1, shown * density, SIZE / Math.max(naturalWidth, naturalHeight))
    const width = Math.max(1, Math.round(naturalWidth * scale)), height = Math.max(1, Math.round(naturalHeight * scale))
    // A pixel or two either way is not worth clearing and drawing the card again
    if (Math.abs(target.canvas.width - width) < 3 && Math.abs(target.canvas.height - height) < 3) return
    target.canvas.width = width
    target.canvas.height = height
    target.drawn = 0
    this.wake()
  }

  add(target: FinishTarget) {
    this.targets.add(target)
    this.byMeasure.set(target.measure, target)
    // At the art's own size until its box is known
    target.canvas.width = target.image.naturalWidth
    target.canvas.height = target.image.naturalHeight
    this.sizes.observe(target.measure)
    target.drawn = 0
    this.wake()
    return () => {
      this.targets.delete(target)
      this.sizes.unobserve(target.measure)
    }
  }

  /** Asks for a drawing of a card that changed while still (a new brand, a pointer). */
  touch(target: FinishTarget) {
    target.drawn = 0
    this.wake()
  }

  private wake() {
    if (!this.running) { this.running = true; requestAnimationFrame(this.frame) }
  }

  private draw(target: FinishTarget, now: number, still: boolean) {
    // still (reduced motion): one drawing, at a fixed moment
    const moving = target.active || target.brand < 1
    target.clock = still ? 4 : (target.clock ?? target.seed * 7) + Math.min(.25, (now - (target.ticked ?? now)) / 1000) * (moving ? 1 : RESTING_SPEED)
    target.ticked = now
    const time = target.clock
    const gl = this.gl
    const w = target.canvas.width, h = target.canvas.height
    const { program, uniforms } = this.program(target.finish)
    gl.useProgram(program)
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.texture(target.image))
    gl.uniform1i(uniforms.uArt!, 0)
    gl.uniform1f(uniforms.uTime!, time)
    gl.uniform1f(uniforms.uSeed!, target.seed)
    gl.uniform1f(uniforms.uBrand!, target.brand)
    gl.uniform2f(uniforms.uPointer!, target.pointer.x, target.pointer.y)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    const ctx = target.canvas.getContext('2d')!
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(this.canvas, 0, SIZE - h, w, h, 0, 0, w, h)
  }

  private frame = (now: number) => {
    // A frame that fails must not stop the loop for every card of the page (it would stay "running"
    // without drawing again): the next frame is asked for whatever happens in this one.
    let again = true
    try {
      again = this.drawDue(now)
    } catch (error) {
      if (!this.failed) console.error('[cardFinish]', error)
      this.failed = true
    }
    if (again) requestAnimationFrame(this.frame)
    else this.running = false
  }

  private failed = false

  /** Draws the cards whose turn it is; says whether a next frame is needed. */
  private drawDue(now: number) {
    const still = this.still.matches
    let shown = 0
    for (const target of this.targets) if (target.visible) shown++
    this.restingCredit = Math.min(RESTING_PER_FRAME * 2, this.restingCredit + (now - (this.lastFrame || now)) / 1000 * RESTING_PER_SECOND(shown))
    this.lastFrame = now
    const due: FinishTarget[] = []
    let waiting = false
    for (const target of this.targets) {
      if (!target.visible || !target.image.complete || !target.image.naturalWidth || !target.canvas.width) continue
      if (still) { if (!target.drawn) due.push(target); continue }
      waiting = true
      const moving = target.active || target.brand < 1
      if (!target.drawn || now - target.drawn >= (moving ? ACTIVE_MS : RESTING_MS)) due.push(target)
    }
    if (due.length) {
      const gl = this.gl
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
      // the cards in motion first, then those that waited longest
      due.sort((a, b) => Number(b.active || b.brand < 1) - Number(a.active || a.brand < 1) || a.drawn - b.drawn)
      let spent = 0, resting = 0
      for (const target of due) {
        const cost = target.canvas.width * target.canvas.height
        if (spent && spent + cost > BUDGET) break
        if (!(target.active || target.brand < 1)) {
          if (++resting > RESTING_PER_FRAME || this.restingCredit < 1) break
          this.restingCredit -= 1
        }
        spent += cost
        target.drawn = now
        try {
          this.draw(target, now, still)
        } catch (error) {
          // This card is skipped (it keeps its last drawing); the others go on
          if (!this.failed) console.error('[cardFinish]', error)
          this.failed = true
        }
      }
    }
    return waiting || due.length > 0
  }
}

let shared: FinishRenderer | null | undefined
/** The page's renderer, or null without WebGL. */
export function finishRenderer() {
  if (shared === undefined) {
    try { shared = new FinishRenderer() } catch { shared = null }
    // Dev only: the renderer's cards, to look into from the console
    if (import.meta.dev) Object.assign(window, { __finishRenderer: shared })
  }
  return shared
}
