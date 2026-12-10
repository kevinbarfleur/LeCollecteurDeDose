import * as THREE from 'three'
import gsap from 'gsap'
import { drawPackFace, PACK_HEIGHT, PACK_WIDTH, type PackWords } from './art'

// The booster in its own small WebGL scene: a pillow of foil that leans toward the pointer and
// catches the light, swells with light from within when it is about to give, then burns away from
// its seal outward (a noise-driven dissolve with a white-hot rim) in a shower of embers and a flash,
// leaving room for the cards (DOM, above the canvas). The face is drawn by art.ts.

const VERTEX = /* glsl */ `
  uniform float uBulge;
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vec3 p = position;
    // A pillow: the foil swells in the middle, flat at the crimps
    vec2 c = uv * 2.0 - 1.0;
    float swell = (1.0 - c.x * c.x) * (1.0 - pow(abs(c.y), 3.0));
    p.z += swell * uBulge;
    vec3 n = normalize(vec3(-2.0 * c.x * (1.0 - pow(abs(c.y), 3.0)) * uBulge * 0.9, 3.0 * sign(c.y) * c.y * c.y * (1.0 - c.x * c.x) * uBulge * 0.6, 1.0));
    vNormal = normalize(normalMatrix * n);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
    return v;
  }
`

const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime, uDissolve, uGlow, uSeed;
  uniform vec2 uPointer;
  varying vec2 vUv;
  varying vec3 vNormal;
  ${NOISE}
  void main() {
    vec4 base = texture2D(uMap, vUv);
    if (base.a < 0.02) discard;
    vec3 n = normalize(vNormal);
    // The foil's light: a soft key from the upper left and a sharp sheen that follows the pointer
    vec3 light = normalize(vec3(-0.4 + uPointer.x * 0.9, 0.5 + uPointer.y * 0.7, 1.0));
    float diffuse = 0.78 + 0.32 * max(dot(n, light), 0.0);
    float band = (vUv.x - 0.5) * 0.9 + (vUv.y - 0.5) * 0.55 - uPointer.x * 0.55 + uPointer.y * 0.3;
    float sheen = exp(-pow(band * 7.0, 2.0)) * 0.42 + pow(max(dot(reflect(-light, n), vec3(0.0, 0.0, 1.0)), 0.0), 24.0) * 0.35;
    vec3 iris = 0.5 + 0.5 * cos(6.2831 * (vUv.y * 1.4 + vUv.x * 0.6 + uPointer.x * 0.35 + vec3(0.0, 0.33, 0.67)));
    vec3 color = base.rgb * diffuse + sheen * mix(vec3(1.0, 0.84, 0.58), iris * vec3(1.0, 0.8, 0.75), 0.16);
    // Light leaking from within before it gives: through the seal first, then along the seams
    float seal = 1.0 - smoothstep(0.08, 0.34, distance(vUv * vec2(1.0, 1.56), vec2(0.5, 0.81)));
    float veins = pow(fbm(vUv * 7.0 + vec2(0.0, uTime * 0.6) + uSeed), 3.0) * 2.2;
    color += uGlow * vec3(1.0, 0.62, 0.28) * (seal * 0.9 + veins * 0.55);

    // The dissolve: from the seal outward, eaten by noise
    float field = fbm(vUv * vec2(4.0, 6.2) + uSeed) * 0.62 + distance(vUv * vec2(1.0, 1.56), vec2(0.5, 0.81)) * 0.9;
    float threshold = uDissolve * 1.45 - 0.02;
    if (field < threshold) discard;
    float rim = 1.0 - smoothstep(threshold, threshold + 0.075, field);
    vec3 hot = mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.96, 0.82), pow(rim, 3.0));
    color = mix(color, hot * 2.2, rim * step(0.001, uDissolve));
    color *= 1.0 - 0.55 * smoothstep(0.075, 0.2, field - threshold) * (1.0 - smoothstep(0.2, 0.32, field - threshold)) * step(0.001, uDissolve);
    gl_FragColor = vec4(color, base.a);
  }
`

const GLOW_FRAGMENT = /* glsl */ `
  uniform float uFlare, uGlow;
  varying vec2 vUv;
  void main() {
    float d = distance(vUv, vec2(0.5));
    float core = exp(-d * d * 30.0);
    float halo = exp(-d * d * 6.0);
    vec3 color = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.95, 0.85), core) * (core * (uFlare * 2.8 + uGlow * 0.6) + halo * (uFlare * 0.7 + uGlow * 0.12));
    gl_FragColor = vec4(color, max(color.r, max(color.g, color.b)));
  }
`

const EMBER_VERTEX = /* glsl */ `
  attribute float aLife;
  attribute float aSize;
  varying float vLife;
  uniform float uScale;
  void main() {
    vLife = aLife;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale * (0.4 + aLife) / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`
const EMBER_FRAGMENT = /* glsl */ `
  varying float vLife;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5 || vLife <= 0.0) discard;
    float soft = pow(1.0 - d * 2.0, 1.6);
    vec3 color = mix(vec3(0.85, 0.22, 0.06), vec3(1.0, 0.92, 0.7), smoothstep(0.35, 1.0, vLife));
    vec3 lit = color * soft * min(vLife * 1.6, 1.0);
    gl_FragColor = vec4(lit, max(lit.r, max(lit.g, lit.b)));
  }
`

// The same field as the shader, on the CPU, to throw embers from where the rim burns (an
// approximation is enough: the eye follows the rim, not the exact pixels).
const fract = (x: number) => x - Math.floor(x)
function hash(x: number, y: number) {
  let px = fract(x * 123.34), py = fract(y * 456.21)
  const d = px * (px + 45.32) + py * (py + 45.32)
  px += d; py += d
  return fract(px * py)
}
function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1)
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy
}
function fbm(x: number, y: number) {
  let v = 0, a = 0.5
  for (let i = 0; i < 5; i++) { v += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 17; a *= 0.5 }
  return v
}
const field = (u: number, v: number, seed: number) =>
  fbm(u * 4 + seed, v * 6.2 + seed) * 0.62 + Math.hypot(u - 0.5, (v - 0.519) * 1.56) * 0.9

const EMBERS = 700
// Light adds to what is behind it, colour and coverage alike, so that the canvas stays transparent
// where nothing shines (plain additive blending would write an opaque black).
const LIGHT = {
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
} as const

export type PackScene = Awaited<ReturnType<typeof createPackScene>>

export async function createPackScene(canvas: HTMLCanvasElement, words: PackWords, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50)
  camera.position.set(0, 0, 9)

  const face = await drawPackFace(words)
  const texture = new THREE.CanvasTexture(face)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy()

  const height = 3.2, width = height * PACK_WIDTH / PACK_HEIGHT
  const uniforms = {
    uMap: { value: texture }, uTime: { value: 0 }, uDissolve: { value: 0 }, uGlow: { value: 0 },
    uSeed: { value: Math.random() * 40 }, uPointer: { value: new THREE.Vector2() }, uBulge: { value: 0.16 },
  }
  const pack = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height, 48, 72),
    new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, transparent: true, side: THREE.DoubleSide }),
  )
  const holder = new THREE.Group()
  holder.add(pack)
  scene.add(holder)

  const glowUniforms = { uFlare: { value: 0 }, uGlow: { value: 0 } }
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: GLOW_FRAGMENT, uniforms: glowUniforms, transparent: true, depthWrite: false, ...LIGHT,
    }),
  )
  glow.position.z = -0.6
  scene.add(glow)

  // Embers: a fixed pool, recycled
  const positions = new Float32Array(EMBERS * 3)
  const velocities = new Float32Array(EMBERS * 3)
  const life = new Float32Array(EMBERS)
  const decay = new Float32Array(EMBERS)
  const sizes = new Float32Array(EMBERS)
  const embers = new THREE.BufferGeometry()
  embers.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  embers.setAttribute('aLife', new THREE.BufferAttribute(life, 1))
  embers.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  const emberUniforms = { uScale: { value: 300 } }
  const points = new THREE.Points(embers, new THREE.ShaderMaterial({
    vertexShader: EMBER_VERTEX, fragmentShader: EMBER_FRAGMENT, uniforms: emberUniforms,
    transparent: true, depthWrite: false, ...LIGHT,
  }))
  points.frustumCulled = false
  holder.add(points)
  let next = 0
  function emit(count: number, threshold: number) {
    const seed = uniforms.uSeed.value
    for (let made = 0, tries = 0; made < count && tries < count * 30; tries++) {
      const u = Math.random(), v = Math.random()
      const f = field(u, v, seed)
      if (Math.abs(f - threshold) > 0.06) continue
      const i = next++ % EMBERS
      const x = (u - 0.5) * width, y = (v - 0.5) * height
      positions.set([x, y, 0.15], i * 3)
      const out = Math.hypot(x, y) || 1
      const speed = 0.6 + Math.random() * 1.8
      velocities.set([x / out * speed + (Math.random() - 0.5) * 0.8, y / out * speed + 0.8 + Math.random() * 1.2, 0.6 + Math.random() * 1.6], i * 3)
      life[i] = 1
      decay[i] = 0.7 + Math.random() * 1.1
      sizes[i] = 6 + Math.random() * 16
      made++
    }
  }

  // ---- State, driven by the timelines below and read each frame ----
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  const motion = { y: 0, spin: 0, scale: 1, shake: 0, opacity: 1 }
  let previousDissolve = 0
  let running = true
  let last = performance.now()
  let width0 = 0, height0 = 0

  function resize() {
    const box = canvas.getBoundingClientRect()
    if (!box.width || !box.height || (box.width === width0 && box.height === height0)) return
    width0 = box.width; height0 = box.height
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(box.width, box.height, false)
    camera.aspect = box.width / box.height
    // Keep the pack whole on narrow screens
    camera.position.z = camera.aspect < 0.75 ? 9 / Math.max(camera.aspect / 0.75, 0.55) : 9
    camera.updateProjectionMatrix()
    emberUniforms.uScale.value = box.height * 0.55 * Math.min(window.devicePixelRatio || 1, 2)
  }

  function frame(now: number) {
    if (!running) return
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    resize()
    uniforms.uTime.value += dt
    pointer.x += (pointer.tx - pointer.x) * Math.min(dt * 7, 1)
    pointer.y += (pointer.ty - pointer.y) * Math.min(dt * 7, 1)
    uniforms.uPointer.value.set(pointer.x, pointer.y)
    const idle = reduced ? 0 : Math.sin(uniforms.uTime.value * 1.3) * 0.04
    const jitter = motion.shake
    holder.position.set((Math.random() - 0.5) * jitter * 0.12, motion.y + idle + (Math.random() - 0.5) * jitter * 0.08, 0)
    holder.rotation.set(-pointer.y * 0.28 + (Math.random() - 0.5) * jitter * 0.05, pointer.x * 0.38 + motion.spin, (Math.random() - 0.5) * jitter * 0.06 + pointer.x * -0.03)
    holder.scale.setScalar(motion.scale)
    glowUniforms.uGlow.value = uniforms.uGlow.value
    // Embers follow the rim while it moves
    const dissolve = uniforms.uDissolve.value
    if (dissolve > previousDissolve && dissolve < 1) emit(Math.ceil((dissolve - previousDissolve) * 2400), dissolve * 1.45 - 0.02)
    previousDissolve = dissolve
    for (let i = 0; i < EMBERS; i++) {
      if (life[i] <= 0) continue
      life[i] -= dt * decay[i]
      velocities[i * 3 + 1] -= dt * 1.1
      velocities[i * 3] *= 1 - dt * 0.8
      positions[i * 3] += velocities[i * 3] * dt
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt
    }
    embers.attributes.position!.needsUpdate = true
    embers.attributes.aLife!.needsUpdate = true
    pack.visible = dissolve < 1
    renderer.render(scene, camera)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  const tween = (target: object, vars: gsap.TweenVars) => new Promise<void>(resolve => { gsap.to(target, { ...vars, onComplete: resolve }) })

  return {
    /** Where the pointer is over the stage, each axis in -1..1. */
    setPointer(x: number, y: number) { pointer.tx = x; pointer.ty = y },
    /** A fresh pack drops in, turning to face the player. */
    async enter() {
      gsap.killTweensOf([motion, uniforms.uDissolve, uniforms.uGlow, glowUniforms.uFlare])
      uniforms.uDissolve.value = 0
      previousDissolve = 0
      uniforms.uGlow.value = 0
      glowUniforms.uFlare.value = 0
      uniforms.uSeed.value = Math.random() * 40
      if (reduced) { Object.assign(motion, { y: 0, spin: 0, scale: 1, shake: 0 }); return }
      Object.assign(motion, { y: 4.2, spin: -1.1, scale: 0.85, shake: 0 })
      await tween(motion, { y: 0, spin: 0, scale: 1, duration: 0.55, ease: 'back.out(1.5)' })
    },
    /** The pack strains: it shakes harder and lights up from within. */
    async charge(duration = 0.42) {
      if (reduced) return
      gsap.to(uniforms.uGlow, { value: 1, duration, ease: 'power2.in' })
      gsap.to(motion, { scale: 1.06, duration, ease: 'power2.in' })
      await tween(motion, { shake: 1, duration, ease: 'power2.in' })
    },
    /** It gives: a flash, then the foil burns away from the seal. Resolves when the cards may come out. */
    async burst(duration = 0.75) {
      motion.shake = 0
      if (reduced) { uniforms.uDissolve.value = 1; return }
      gsap.to(glowUniforms.uFlare, { value: 1, duration: 0.08, ease: 'power1.out', onComplete: () => { gsap.to(glowUniforms.uFlare, { value: 0, duration: 0.9, ease: 'power2.out' }) } })
      gsap.to(motion, { scale: 1.12, duration: duration, ease: 'power2.out' })
      gsap.to(uniforms.uGlow, { value: 0, duration: duration * 0.8 })
      gsap.to(uniforms.uDissolve, { value: 1, duration, ease: 'power1.in' })
      await new Promise(resolve => setTimeout(resolve, duration * 380))
    },
    resize,
    dispose() {
      running = false
      gsap.killTweensOf([motion, uniforms.uDissolve, uniforms.uGlow, glowUniforms.uFlare])
      texture.dispose()
      pack.geometry.dispose(); (pack.material as THREE.Material).dispose()
      glow.geometry.dispose(); (glow.material as THREE.Material).dispose()
      embers.dispose(); (points.material as THREE.Material).dispose()
      renderer.dispose()
    },
  }
}
