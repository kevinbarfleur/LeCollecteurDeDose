// The backdrop of an opening: the site's own wall (its stone, its engraved tracery, its cracks) in the
// dark, and something wrong in the air. A fog the colour of old blood drifts and coils across it, lit
// from below by a glow that beats like a heart; a torch wavers above; a few embers climb through the
// dark. The cracks only deepen the stone: the light is in the air, not in the wall. Drawn at half
// resolution and thirty frames a second (it moves slowly), from the site's textures
// (/textures/stone.webp, /textures/craquelure.webp). Without WebGL, the page's CSS backdrop stays.

// wording-ignore: GLSL source, not text for people
const VERTEX = `
  attribute vec2 aPosition;
  void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`

// wording-ignore: GLSL source, not text for people
const FRAGMENT = `
  precision highp float;
  uniform sampler2D uStone, uCracks;
  uniform vec2 uResolution;
  uniform float uTime, uSurge;

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fog(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 - 3.1) * 0.15; }

  // The fog: a slow field folded over itself, so that it coils rather than scrolls
  float coil(vec2 p, float t) {
    vec2 q = vec2(fog(p + vec2(0.0, t * 0.05)), fog(p + vec2(5.2, -t * 0.04) + 1.3));
    return fog(p + 1.6 * q + vec2(t * 0.02, 0.0));
  }

  void main() {
    vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;   // -0.5..0.5 vertically
    float t = uTime;

    // The wall: stone, very dark and warm; its cracks only deepen it
    float grain = dot(texture2D(uStone, p * 1.4 + 0.5).rgb, vec3(0.33));
    vec3 color = vec3(0.06, 0.046, 0.04) * (0.6 + 1.0 * grain);
    float cracks = max(texture2D(uCracks, p * 0.9 + vec2(0.31, 0.17)).a, texture2D(uCracks, p * 0.45 + vec2(0.7, 0.4)).a * 0.8);
    color *= 1.0 - cracks * 0.55;

    // The tracery engraved in it, left only in patches
    vec2 cell = fract(p * 9.0) - 0.5;
    float lozenge = abs(abs(cell.x) + abs(cell.y) - 0.5);
    float circles = abs(length(abs(cell) - vec2(0.0, 0.17)) - 0.17);
    float line = 1.0 - smoothstep(0.0, 0.035, min(lozenge, circles));
    float patch = smoothstep(0.52, 0.78, fog(p * 1.6 + 11.0));
    color += vec3(0.77, 0.53, 0.33) * line * patch * 0.05;

    // The heart below: a glow that beats twice, then rests
    float beat = pow(0.5 + 0.5 * sin(t * 2.2), 12.0) + 0.55 * pow(0.5 + 0.5 * sin(t * 2.2 - 0.6), 16.0);
    float low = smoothstep(0.75, -0.55, p.y);
    float heart = (0.55 + 0.45 * beat + uSurge) * low * low;

    // The fog of old blood, coiling, lit by the heart and darker where it thickens
    float mist = coil(p * vec2(1.3, 1.8), t);
    float veil = smoothstep(0.32, 0.8, mist);
    float folds = smoothstep(0.55, 0.95, coil(p * vec2(2.6, 3.4) + 3.0, t * 1.3));
    vec3 blood = mix(vec3(0.2, 0.022, 0.03), vec3(0.56, 0.08, 0.05), heart);
    color = mix(color, blood, veil * (0.45 + 0.45 * heart));
    // Brighter folds where the fog curls on itself, darker hollows between
    color += vec3(0.42, 0.06, 0.04) * folds * veil * (0.25 + 0.6 * heart);
    color *= 0.82 + 0.18 * smoothstep(0.2, 0.6, mist);
    color += vec3(0.5, 0.07, 0.04) * heart * 0.3 * (0.4 + mist);

    // A torch above, wavering
    float flicker = 0.82 + 0.1 * sin(t * 7.3) * sin(t * 3.1) + 0.08 * noise(vec2(t * 4.0, 0.0));
    color += vec3(0.62, 0.36, 0.15) * 0.17 * exp(-dot(p - vec2(0.0, 0.62), p - vec2(0.0, 0.62)) * 3.2) * flicker * (1.0 - veil * 0.5);

    // Embers climbing through the dark: points on a coarse grid, each rising and fading on its own clock
    vec2 e = p * vec2(16.0, 9.0) + vec2(0.0, -t * 0.35);
    vec2 id = floor(e);
    float rnd = hash(id);
    // Each lit cell holds one ember somewhere in it, drifting sideways as it climbs
    vec2 spot = fract(e) - vec2(0.2 + 0.6 * fract(rnd * 13.7) + 0.12 * sin(t * 0.9 + rnd * 40.0), 0.15 + 0.7 * fract(rnd * 29.3));
    float life = fract(rnd * 7.0 + t * 0.12);
    float size = 0.025 + 0.045 * fract(rnd * 3.1);
    float ember = step(0.9, rnd) * smoothstep(size, 0.0, length(spot * vec2(1.0, 1.6))) * pow(sin(life * 3.1416), 2.0);
    color += vec3(1.0, 0.45, 0.15) * ember * 0.9;

    // The dark closing in at the edges
    color *= 1.0 - smoothstep(0.3, 0.92, length(p * vec2(0.85, 1.15)));
    gl_FragColor = vec4(color, 1.0);
  }
`

export type Backdrop = { surge: (amount: number) => void, dispose: () => void }

function texture(gl: WebGLRenderingContext, src: string) {
  const handle = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, handle)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]))
  const image = new Image()
  image.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, handle)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
  }
  image.src = src
  return handle
}

export function createBackdrop(canvas: HTMLCanvasElement): Backdrop | null {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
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
  gl.activeTexture(gl.TEXTURE0)
  const stone = texture(gl, '/textures/stone.webp')
  gl.activeTexture(gl.TEXTURE1)
  const cracks = texture(gl, '/textures/craquelure.webp')
  gl.uniform1i(gl.getUniformLocation(program, 'uStone'), 0)
  gl.uniform1i(gl.getUniformLocation(program, 'uCracks'), 1)
  const resolution = gl.getUniformLocation(program, 'uResolution')
  const time = gl.getUniformLocation(program, 'uTime')
  const surgeAt = gl.getUniformLocation(program, 'uSurge')
  let running = true, surge = 0, last = 0
  let measured = { width: canvas.clientWidth, height: canvas.clientHeight }
  const observer = new ResizeObserver(([entry]) => { if (entry) measured = { width: entry.contentRect.width, height: entry.contentRect.height } })
  observer.observe(canvas)
  const start = performance.now()
  const frame = (now: number) => {
    if (!running) return
    requestAnimationFrame(frame)
    // Thirty frames a second is plenty for a slow wall
    if (now - last < 32) return
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    const w = Math.max(1, Math.round(measured.width / 2)), h = Math.max(1, Math.round(measured.height / 2))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h)
    surge *= Math.exp(-dt * 2.2)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, stone)
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, cracks)
    gl.uniform2f(resolution, w, h)
    gl.uniform1f(time, (now - start) / 1000)
    gl.uniform1f(surgeAt, surge)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  requestAnimationFrame(frame)
  return {
    /** A jolt of the corruption (a pack giving, a rare card turning over). */
    surge(amount: number) { surge = Math.min(1, surge + amount) },
    dispose() { running = false; observer.disconnect() },
  }
}
