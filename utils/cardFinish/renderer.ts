import type { CardFinish } from '~/types/card'
import { FINISH_VERTEX, finishFragment } from './shaders'

// One WebGL context for every card with a finish on the page (a browser allows only a few): each
// frame it draws each visible card's art through its finish's shader, in a corner of its own
// canvas, then copies that corner onto the card's 2D canvas. Textures are loaded once per image.

export type FinishTarget = {
  canvas: HTMLCanvasElement
  image: HTMLImageElement
  finish: CardFinish
  seed: number
  pointer: { x: number, y: number }
  visible: boolean
}

const SIZE = 1024

class FinishRenderer {
  private canvas = document.createElement('canvas')
  private gl: WebGLRenderingContext
  private programs = new Map<CardFinish, { program: WebGLProgram, uniforms: Record<string, WebGLUniformLocation | null> }>()
  private textures = new WeakMap<HTMLImageElement, WebGLTexture>()
  private targets = new Set<FinishTarget>()
  private running = false
  private start = performance.now()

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
    const uniforms = Object.fromEntries(['uArt', 'uTime', 'uSeed', 'uPointer'].map(name => [name, gl.getUniformLocation(program, name)]))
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

  add(target: FinishTarget) {
    this.targets.add(target)
    if (!this.running) { this.running = true; requestAnimationFrame(this.frame) }
    return () => { this.targets.delete(target) }
  }

  private frame = (now: number) => {
    if (!this.targets.size) { this.running = false; return }
    const gl = this.gl
    const time = (now - this.start) / 1000
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    for (const target of this.targets) {
      if (!target.visible || !target.image.complete || !target.image.naturalWidth) continue
      const w = Math.min(target.canvas.width, SIZE), h = Math.min(target.canvas.height, SIZE)
      if (!w || !h) continue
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
      gl.uniform2f(uniforms.uPointer!, target.pointer.x, target.pointer.y)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      const ctx = target.canvas.getContext('2d')!
      ctx.clearRect(0, 0, target.canvas.width, target.canvas.height)
      ctx.drawImage(this.canvas, 0, SIZE - h, w, h, 0, 0, target.canvas.width, target.canvas.height)
    }
    requestAnimationFrame(this.frame)
  }
}

let shared: FinishRenderer | null | undefined
/** The page's renderer, or null without WebGL. */
export function finishRenderer() {
  if (shared === undefined) {
    try { shared = new FinishRenderer() } catch { shared = null }
  }
  return shared
}
