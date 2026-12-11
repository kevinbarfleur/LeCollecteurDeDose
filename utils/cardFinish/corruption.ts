// The living layer of a corrupted card opened in the detailed view (components/card/CorruptionLayer.vue).
// Only one card is open at a time, so the layer has its own small WebGL context, freed when it
// closes. Each frame it draws, over the card's body and under its plates:
// - the corrupted engraving (public/images/card-frame-corrupted.svg), writhing slowly, its light
//   running along the rules;
// - a crust of rot eating the card from its edges, its ragged front glowing like embers, a few
//   spots of it breaking out on the body, and veins crawling inward from it.
// The corruption spreads when the card opens (uGrow, 0 to 1).

const VERTEX = /* glsl */ `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    // vUv: 0,0 at the card's top left
    vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }`

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uFrame;
  uniform float uTime, uGrow, uAspect, uSeed;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    float t = uTime;
    // the card in units of its width, so the rot is as thick along every side
    vec2 card = vec2(uv.x, uv.y * uAspect);
    float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y) * uAspect);

    // ---- the rot: a crust from the edges, its front slowly breathing ----
    float n = fbm(card * 7.0 + vec2(t * 0.035, -t * 0.02));
    float big = fbm(card * 2.2 - t * 0.01);
    float front = (0.012 + 0.05 * n + 0.055 * smoothstep(0.5, 0.85, big)) * uGrow;
    float crust = 1.0 - smoothstep(front - 0.006, front + 0.002, edge);
    // a few spots break out across the body, away from the illustration
    bool inWindow = uv.x > 0.055 && uv.x < 0.945 && uv.y > 0.13 && uv.y < 0.56;
    float spotField = fbm(card * 4.5 + 3.3 + t * 0.015);
    float spotEdge = 0.74 - 0.06 * uGrow;
    float spot = inWindow ? 0.0 : smoothstep(spotEdge, spotEdge + 0.02, spotField) * uGrow;
    float rot = max(crust, spot);
    // the glowing front of the rot, flickering
    float rimDistance = min(abs(edge - front), inWindow ? 1.0 : abs(spotField - spotEdge) * 0.6);
    float flicker = 0.65 + 0.35 * sin(t * 2.6 + n * 18.0);
    float rim = exp(-rimDistance * 260.0) * flicker * uGrow;

    // ---- veins crawling inward from the rot ----
    float field = fbm(card * 3.0 + vec2(0.0, t * 0.05));
    float line = abs(fract(field * 7.0) - 0.5);
    float reach = 1.0 - smoothstep(front, front + 0.16 * uGrow, edge);
    float vein = (1.0 - smoothstep(0.015, 0.05, line)) * reach * (inWindow ? 0.25 : 1.0);
    float pulse = 0.5 + 0.5 * sin(t * 2.2 - field * 14.0);

    // ---- the engraving, writhing, its light running along it ----
    vec2 warp = (vec2(fbm(card * 5.0 + t * 0.11), fbm(card * 5.0 - t * 0.09 + 4.0)) - 0.5) * 0.012;
    float frame = texture2D(uFrame, uv + warp).a;
    float halo = 0.0;
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 1.5708 + 0.785;
      halo += texture2D(uFrame, uv + warp + vec2(cos(a), sin(a) / uAspect) * 0.006).a;
    }
    halo *= 0.25;
    float run = 0.55 + 0.45 * sin(t * 1.7 - (uv.x + uv.y * uAspect) * 9.0);

    // ---- together, from the back to the front ----
    vec3 color = vec3(0.0);
    float alpha = 0.0;
    // the veins
    vec3 veinColor = vec3(0.95, 0.12, 0.06);
    float veinA = vein * (0.35 + 0.5 * pulse);
    color = veinColor;
    alpha = veinA * 0.8;
    // the engraving and its glow
    vec3 engraving = mix(vec3(0.55, 0.04, 0.02), vec3(1.0, 0.32, 0.18), run);
    float frameA = max(frame, halo * 0.45 * run);
    color = mix(color, engraving, frameA);
    alpha = max(alpha, frameA);
    // the crust: blackened, pitted with dark red, eating what is under it
    float pits = fbm(card * 38.0);
    vec3 crustColor = mix(vec3(0.03, 0.01, 0.01), vec3(0.22, 0.02, 0.01), smoothstep(0.45, 0.8, pits));
    color = mix(color, crustColor, rot * 0.97);
    alpha = max(alpha, rot * 0.96);
    // the embers of its front
    vec3 ember = mix(vec3(0.9, 0.08, 0.02), vec3(1.0, 0.55, 0.2), rim * 0.6);
    color = mix(color, ember, min(1.0, rim));
    alpha = max(alpha, min(1.0, rim));
    gl_FragColor = vec4(color, alpha);
  }`

async function loadImage(src: string) {
  const image = new Image()
  image.decoding = 'async'
  image.src = src
  await image.decode()
  return image
}

export type CorruptionLayer = { resize(): void, destroy(): void }

/** Starts the layer on a canvas, or returns null without WebGL. */
export async function startCorruption(canvas: HTMLCanvasElement, { still = false } = {}): Promise<CorruptionLayer | null> {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: false, alpha: true, antialias: false })
  if (!gl) return null
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'shader')
    return shader
  }
  const program = gl.createProgram()!
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT))
  gl.bindAttribLocation(program, 0, 'aPosition')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? 'program')
  gl.useProgram(program)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const quad = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const frameImage = await loadImage('/images/card-frame-corrupted.svg')
  const texture = (unit: number, source: TexImageSource) => {
    const made = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, made)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return made
  }
  // The engraving drawn at the canvas's size, so its fine rules stay sharp
  const engraving = document.createElement('canvas')
  let frameTexture: WebGLTexture | null = null
  const resize = () => {
    const box = canvas.getBoundingClientRect()
    const scale = Math.min(window.devicePixelRatio || 1, 1.5)
    canvas.width = Math.max(1, Math.round(box.width * scale))
    canvas.height = Math.max(1, Math.round(box.height * scale))
    engraving.width = canvas.width
    engraving.height = canvas.height
    const ctx = engraving.getContext('2d')!
    ctx.clearRect(0, 0, engraving.width, engraving.height)
    ctx.drawImage(frameImage, 0, 0, engraving.width, engraving.height)
    if (frameTexture) gl.deleteTexture(frameTexture)
    frameTexture = texture(0, engraving)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform1f(uniform('uAspect'), canvas.height / canvas.width)
  }
  resize()
  gl.uniform1i(uniform('uFrame'), 0)
  gl.uniform1f(uniform('uSeed'), Math.random() * 10)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

  const start = performance.now()
  let last = 0
  let request = 0
  const draw = (now: number) => {
    const time = (now - start) / 1000
    // the spread on opening, then the layer at rest
    const grow = still ? 1 : 1 - Math.pow(1 - Math.min(1, time / 1.6), 3)
    gl.uniform1f(uniform('uTime'), still ? 12 : time)
    gl.uniform1f(uniform('uGrow'), grow)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  const frame = (now: number) => {
    request = requestAnimationFrame(frame)
    // 30 frames a second are enough for something this slow
    if (now - last < 32) return
    last = now
    draw(now)
  }
  if (still) draw(performance.now())
  else request = requestAnimationFrame(frame)

  return {
    resize() { resize(); if (still) draw(performance.now()) },
    destroy() {
      cancelAnimationFrame(request)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
