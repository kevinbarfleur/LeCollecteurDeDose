import * as THREE from 'three'
import gsap from 'gsap'
import { drawPackFace, PACK_HEIGHT, PACK_WIDTH, type PackWords } from './art'

// The booster in its own small WebGL scene. At rest the foil shimmers: bands of light that interfere
// and drift over it, following the pointer as the pack leans toward it. Opened, it strains: it
// trembles harder and harder, chaotically, swells, and its edges start to crumble; then it gives at
// once, the rest of it gone in a tenth of the time. The crumbling is a dissolve on a coarse grid of
// cells, eaten from the edges inward and by a slowly moving field, with two flat bands of colour at
// its rim (white-hot, then gold) rather than a soft glow. The sparks are the page's (particles.ts),
// thrown from `packRect()`.

// wording-ignore: GLSL source, not text for people
const VERTEX = /* glsl */ `
  uniform float uBulge;
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vec3 p = position;
    vec2 c = uv * 2.0 - 1.0;
    p.z += (1.0 - c.x * c.x) * (1.0 - pow(abs(c.y), 4.0)) * uBulge;
    vNormal = normalize(normalMatrix * normalize(vec3(-c.x * uBulge * 1.6, -c.y * uBulge * 0.4, 1.0)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

// wording-ignore: GLSL source, not text for people
const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime, uDissolve, uSeed, uStrain;
  uniform vec2 uPointer, uGrid;
  uniform vec3 uBurnInner, uBurnOuter;
  varying vec2 vUv;
  varying vec3 vNormal;

  // A slow field of overlapping ripples from three drifting centres: smooth, large blobs.
  float ripples(vec2 p, float t) {
    vec2 a = vec2(sin(t * 0.21 + uSeed), cos(t * 0.17 + uSeed * 1.3)) * 0.9;
    vec2 b = vec2(cos(t * 0.13 - uSeed), sin(t * 0.19 + uSeed * 0.7)) * 1.1;
    vec2 c = vec2(sin(t * 0.11 + uSeed * 2.1), sin(t * 0.23 - uSeed)) * 0.8;
    float v = cos(length(p - a) * 4.1) + sin(length(p - b) * 3.3) * cos((p.y - b.y) * 5.2) + cos(length(p - c) * 2.7) * sin((p.x - c.x) * 4.6);
    return 0.5 + v / 6.0;
  }

  void main() {
    vec4 base = texture2D(uMap, vUv);
    if (base.a < 0.02) discard;

    // ---- The foil's shimmer: interfering bands, stronger where the foil is bright ----
    float t = uTime + uPointer.x * 1.4 + uPointer.y * 0.9;
    float b1 = sin(vUv.x * 12.0 + vUv.y * 5.0 + t * 1.7 + cos(vUv.y * 4.6 - vUv.x * 3.8 + t * 0.9));
    float b2 = sin(vUv.x * 7.5 - vUv.y * 8.5 - t * 1.2 + sin(vUv.x * 6.0 + t * 0.6));
    float b3 = sin(vUv.x * 3.5 + vUv.y * 11.0 + t * 0.8);
    float bands = max(0.0, b1 * 0.55 + b2 * 0.35 + b3 * 0.3);
    float lum = dot(base.rgb, vec3(0.299, 0.587, 0.114));
    vec3 light = normalize(vec3(-0.35 + uPointer.x * 0.8, 0.45 + uPointer.y * 0.6, 1.0));
    float diffuse = 0.82 + 0.26 * max(dot(normalize(vNormal), light), 0.0);
    vec3 shine = mix(vec3(1.0, 0.78, 0.48), vec3(1.0, 0.93, 0.78), b3 * 0.5 + 0.5);
    // Thin bright crests where the bands meet, warmer and stronger on the gilding (bright texels)
    float crest = smoothstep(0.62, 0.95, bands);
    vec3 color = base.rgb * diffuse * (1.0 + crest * 0.35) + shine * crest * (0.05 + lum * 0.4);
    // Straining, the light swells from within
    color += uStrain * vec3(1.0, 0.7, 0.35) * (0.15 + 0.6 * pow(bands, 1.5)) * (0.4 + lum);

    // ---- The crumbling: cells of a coarse grid, from the edges inward and by the field ----
    if (uDissolve > 0.001) {
      vec2 cell = (floor(vUv * uGrid) + 0.5) / uGrid;
      float d = uDissolve * uDissolve * (3.0 - 2.0 * uDissolve) * 1.02 - 0.01;
      float field = ripples((cell - 0.5) * vec2(2.0, 3.1), uTime * 0.6);
      float edge = max(0.0, cell.x - 0.8) + max(0.0, 0.2 - cell.x) + max(0.0, cell.y - 0.85) + max(0.0, 0.15 - cell.y);
      float rest = field - edge * (5.0 + 5.0 * uDissolve) * uDissolve;
      if (rest < d) discard;
      float band = 0.5 - abs(d - 0.5);
      if (rest < d + 0.16 * band) color = uBurnInner;
      else if (rest < d + 0.38 * band) color = uBurnOuter;
    }
    gl_FragColor = vec4(color, base.a);
    #include <colorspace_fragment>
  }
`

export type PackScene = Awaited<ReturnType<typeof createPackScene>>

export async function createPackScene(canvas: HTMLCanvasElement, words: PackWords, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50)
  camera.position.set(0, 0, 9)

  const texture = new THREE.CanvasTexture(await drawPackFace(words))
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy()

  const height = 3.2, width = height * PACK_WIDTH / PACK_HEIGHT
  const uniforms = {
    uMap: { value: texture }, uTime: { value: 0 }, uDissolve: { value: 0 }, uStrain: { value: 0 },
    uSeed: { value: Math.random() * 6 }, uPointer: { value: new THREE.Vector2() }, uBulge: { value: 0.12 },
    uGrid: { value: new THREE.Vector2(58, 58 * PACK_HEIGHT / PACK_WIDTH) },
    uBurnInner: { value: new THREE.Color('#fff6e2') }, uBurnOuter: { value: new THREE.Color('#e8a764') },
  }
  const pack = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height, 40, 60),
    new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, transparent: true, side: THREE.DoubleSide }),
  )
  const holder = new THREE.Group()
  holder.add(pack)
  scene.add(holder)

  // ---- State, driven by the timelines below and read each frame ----
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  const motion = { y: 0, spin: 0, scale: 1, quake: 0 }
  // A punch: a quick swell that rings down (the pack being struck, or giving)
  const punch = { at: -1, amount: 0 }
  let running = true
  let last = performance.now()
  let clock = 0
  let shownWidth = 0, shownHeight = 0

  function resize() {
    const box = canvas.getBoundingClientRect()
    if (!box.width || !box.height || (box.width === shownWidth && box.height === shownHeight)) return
    shownWidth = box.width; shownHeight = box.height
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(box.width, box.height, false)
    camera.aspect = box.width / box.height
    camera.position.z = camera.aspect < 0.75 ? 9 / Math.max(camera.aspect / 0.75, 0.55) : 9
    camera.updateProjectionMatrix()
  }

  function frame(now: number) {
    if (!running) return
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    clock += dt
    resize()
    uniforms.uTime.value = clock
    pointer.x += (pointer.tx - pointer.x) * Math.min(dt * 8, 1)
    pointer.y += (pointer.ty - pointer.y) * Math.min(dt * 8, 1)
    uniforms.uPointer.value.set(pointer.x, pointer.y)
    // The chaotic tremble: three incommensurate frequencies, scaled by how hard it strains
    const q = motion.quake
    const tremble = 0.06 * (Math.sin(5 * clock) + Math.cos(0.33 + 41.2 * clock) + Math.cos(67.1 * clock)) * q
    let swell = 0, twist = 0
    if (punch.at >= 0) {
      const age = clock - punch.at, span = 0.42
      if (age > span) punch.at = -1
      else {
        const fall = Math.pow(1 - age / span, 3)
        swell = punch.amount * Math.sin(50.8 * age) * fall
        twist = punch.amount * 0.5 * Math.sin(40.8 * age) * Math.pow(1 - age / span, 2)
      }
    }
    const idle = reduced ? 0 : Math.sin(clock * 1.3) * 0.035
    holder.position.set(0, motion.y + idle, 0)
    holder.rotation.set(-pointer.y * 0.26, pointer.x * 0.34 + motion.spin, tremble + twist)
    holder.scale.setScalar(motion.scale + swell)
    pack.visible = uniforms.uDissolve.value < 0.999
    renderer.render(scene, camera)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  const tween = (target: object, vars: gsap.TweenVars) => new Promise<void>(resolve => { gsap.to(target, { ...vars, onComplete: resolve }) })
  const corners = [[-width / 2, -height / 2], [width / 2, -height / 2], [-width / 2, height / 2], [width / 2, height / 2]] as const
  const point = new THREE.Vector3()

  return {
    /** Where the pointer is over the stage, each axis in -1..1. */
    setPointer(x: number, y: number) { pointer.tx = x; pointer.ty = y },
    /** The pack's box on the canvas, in CSS pixels. */
    packRect() {
      holder.updateMatrixWorld()
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
      for (const [x, y] of corners) {
        point.set(x, y, 0).applyMatrix4(holder.matrixWorld).project(camera)
        const px = (point.x * 0.5 + 0.5) * shownWidth, py = (-point.y * 0.5 + 0.5) * shownHeight
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py)
      }
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
    },
    /** A fresh pack drops in, turning to face the player, and lands with a little bounce. */
    async enter() {
      gsap.killTweensOf([motion, uniforms.uDissolve, uniforms.uStrain])
      uniforms.uDissolve.value = 0
      uniforms.uStrain.value = 0
      uniforms.uSeed.value = Math.random() * 6
      motion.quake = 0
      if (reduced) { Object.assign(motion, { y: 0, spin: 0, scale: 1 }); return }
      Object.assign(motion, { y: 4.4, spin: -0.9, scale: 0.9 })
      await tween(motion, { y: 0, spin: 0, scale: 1, duration: 0.42, ease: 'power3.out' })
      punch.at = clock; punch.amount = 0.05
    },
    /** A touch on the pack: a small jolt. */
    poke() { if (!reduced) { punch.at = clock; punch.amount = 0.06 } },
    /**
     * The opening: it strains for `duration` (trembling, swelling, its edges crumbling, `onStrain`
     * called each frame for the crumbs), then gives. Resolves at the moment it gives.
     */
    async open(duration = 0.95, onStrain?: (progress: number) => void) {
      if (reduced) { uniforms.uDissolve.value = 1; return }
      const strain = { p: 0 }
      gsap.to(uniforms.uDissolve, { value: 0.3, duration: duration * 0.95, ease: 'sine.inOut' })
      await tween(strain, {
        p: 1, duration, ease: 'none',
        onUpdate: () => {
          motion.quake = strain.p
          motion.scale = 1 + 0.15 * strain.p
          uniforms.uStrain.value = strain.p * strain.p
          onStrain?.(strain.p)
        },
      })
      motion.quake = 0
      uniforms.uStrain.value = 0
      punch.at = clock; punch.amount = 0.14
      gsap.to(uniforms.uDissolve, { value: 1, duration: duration * 0.11, ease: 'none' })
      gsap.to(motion, { scale: 1.2, duration: 0.25, ease: 'power2.out' })
    },
    resize,
    dispose() {
      running = false
      gsap.killTweensOf([motion, uniforms.uDissolve, uniforms.uStrain])
      texture.dispose()
      pack.geometry.dispose(); (pack.material as THREE.Material).dispose()
      renderer.dispose()
    },
  }
}
