// The backdrop of an opening: a slow vortex of thick paint, black, blood and ember, that twists
// harder toward its heart and breathes; drawn on coarse pixels at half resolution, so that it reads
// as a painted nightmare behind the cards rather than a smooth gradient. One small WebGL program on
// its own canvas; without WebGL, the page's CSS backdrop stays.

// wording-ignore: GLSL source, not text for people
const VERTEX = `
  attribute vec2 aPosition;
  void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`

// wording-ignore: GLSL source, not text for people
const FRAGMENT = `
  precision highp float;
  uniform vec2 uResolution;
  uniform float uTime, uSurge;
  void main() {
    float cellSize = max(uResolution.x, uResolution.y) / 300.0;
    vec2 at = floor(gl_FragCoord.xy / cellSize) * cellSize;
    vec2 uv = (at - 0.5 * uResolution) / max(uResolution.x, uResolution.y);
    float r = length(uv);
    // The vortex: the closer to its heart, the more it twists
    float angle = atan(uv.y, uv.x) + uTime * 0.045 + (2.6 + uSurge * 1.5) / (r * 5.5 + 0.9);
    vec2 p = vec2(cos(angle), sin(angle)) * r * 24.0;
    // Thick paint: the plane folded over itself a few times
    float t = uTime * (0.22 + uSurge * 0.6);
    for (int i = 0; i < 6; i++) {
      float k = float(i);
      p += 0.75 * vec2(sin(p.y * 0.85 + t + k), cos(p.x * 0.8 - t * 0.8 + k * 1.3));
      p = mat2(0.8, -0.6, 0.6, 0.8) * p * 1.015;
    }
    // Banded paint: mostly abyss, streaks of blood, a few threads of ember
    float swirl = 0.5 + 0.5 * sin(length(p) * 1.1);
    float vein = 0.5 + 0.5 * sin(p.x * 0.7 + p.y * 0.45);
    vec3 abyss = vec3(0.022, 0.008, 0.01);
    vec3 dried = vec3(0.12, 0.012, 0.018);
    vec3 blood = vec3(0.36, 0.03, 0.04);
    vec3 ember = vec3(0.7, 0.3, 0.09);
    vec3 color = mix(abyss, dried, smoothstep(0.35, 0.6, swirl));
    color = mix(color, blood, smoothstep(0.72, 0.86, swirl) * (0.55 + 0.45 * vein));
    color = mix(color, ember, smoothstep(0.93, 0.995, swirl * vein) * 0.8);
    // Dark at the edges, a pulse like breathing
    color *= 0.4 + 0.6 * smoothstep(0.95, 0.1, r * 1.35);
    color *= 0.88 + 0.12 * sin(uTime * 0.9) + uSurge * 0.5;
    gl_FragColor = vec4(color, 1.0);
  }
`

export type Backdrop = { surge: (amount: number) => void, dispose: () => void }

export function createBackdrop(canvas: HTMLCanvasElement): Backdrop | null {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false })
  if (!gl) return null
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null
  }
  const vertex = compile(gl.VERTEX_SHADER, VERTEX), fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT)
  if (!vertex || !fragment) return null
  const program = gl.createProgram()!
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.bindAttribLocation(program, 0, 'aPosition')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const resolution = gl.getUniformLocation(program, 'uResolution')
  const time = gl.getUniformLocation(program, 'uTime')
  const surgeAt = gl.getUniformLocation(program, 'uSurge')
  let running = true, surge = 0
  const start = performance.now()
  const frame = (now: number) => {
    if (!running) return
    const box = canvas.getBoundingClientRect()
    const w = Math.max(1, Math.round(box.width / 2)), h = Math.max(1, Math.round(box.height / 2))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h)
    surge *= 0.94
    gl.uniform2f(resolution, w, h)
    gl.uniform1f(time, (now - start) / 1000)
    gl.uniform1f(surgeAt, surge)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  return {
    /** A jolt of the vortex (a pack giving, a rare card turning over). */
    surge(amount: number) { surge = Math.min(1, surge + amount) },
    dispose() { running = false },
  }
}
