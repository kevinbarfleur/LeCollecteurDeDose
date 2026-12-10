import * as THREE from 'three'
import gsap from 'gsap'
import { CRIMP, drawPackFace, PACK_HEIGHT, PACK_WIDTH, type PackWords } from './art'
import { cardBack } from './cardBack'
import type { CardTier } from '~/types/card'

// Every booster of an opening, in one WebGL scene laid over the page: each pack stands on the place
// its cards will take (setSlots, in page pixels). A pack is a pillow of foil: oxblood with a fine
// embossed lattice, gilded where art.ts says so; a studio light lies across it as a bright stripe
// that slides as it leans toward the pointer, and the bare foil turns iridescent at grazing angles.
// Opened, all strain together (a chaotic tremble that grows, a swell, light from within, edges that
// crumble), then each gives: the rest of it is gone in a tenth of the time. The crumbling eats a
// coarse grid of cells from the edges inward and by a slow field, with two flat bands of colour at
// its rim. The cards then materialize here too, face down, by the same crumbling run backwards with
// bands of their tier's colour (cheaper than any filter on the page's cards), before the page shows
// the real ones in their place. The scene draws only while something moves. The sparks are the
// page's (particles.ts), thrown from `packRect(i)`.

// wording-ignore: GLSL source, not text for people
const VERTEX = /* glsl */ `
  uniform float uBulge;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vec3 p = position;
    vec2 c = uv * 2.0 - 1.0;
    float rim = 1.0 - pow(abs(c.y), 5.0);
    p.z += (1.0 - c.x * c.x) * rim * uBulge;
    vec3 n = normalize(vec3(-2.0 * c.x * rim * uBulge * 1.4, 0.0, 1.0));
    vNormal = normalize(normalMatrix * n);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    vView = normalize(-view.xyz);
    gl_Position = projectionMatrix * view;
  }
`

// wording-ignore: GLSL source, not text for people
const FRAGMENT = /* glsl */ `
  uniform sampler2D uColour, uMetal;
  uniform float uTime, uDissolve, uSeed, uStrain, uCrimp;
  uniform vec2 uGrid;
  uniform vec3 uBurnInner, uBurnOuter;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;

  // A slow field of overlapping ripples from three drifting centres: smooth, large blobs.
  float ripples(vec2 p, float t) {
    vec2 a = vec2(sin(t * 0.21 + uSeed), cos(t * 0.17 + uSeed * 1.3)) * 0.9;
    vec2 b = vec2(cos(t * 0.13 - uSeed), sin(t * 0.19 + uSeed * 0.7)) * 1.1;
    vec2 c = vec2(sin(t * 0.11 + uSeed * 2.1), sin(t * 0.23 - uSeed)) * 0.8;
    float v = cos(length(p - a) * 4.1) + sin(length(p - b) * 3.3) * cos((p.y - b.y) * 5.2) + cos(length(p - c) * 2.7) * sin((p.x - c.x) * 4.6);
    return 0.5 + v / 6.0;
  }

  void main() {
    vec4 base = texture2D(uColour, vUv);
    if (base.a < 0.02) discard;
    vec3 metalMap = texture2D(uMetal, vUv).rgb;
    float gilded = metalMap.r, matt = metalMap.g;
    bool crimp = vUv.y < uCrimp || vUv.y > 1.0 - uCrimp;

    // ---- Relief: the wrapper's embossed lattice, the crimps' ridges ----
    float height;
    // Fine relief fades out when the pack is small on screen, rather than shimmer
    if (crimp) {
      float x = vUv.x * 120.0;
      height = mix(0.5 + 0.5 * sin(x), 0.5, smoothstep(0.25, 0.6, fwidth(x)));
    } else {
      vec2 q = vUv * vec2(9.0, 14.0);
      float lattice = min(abs(fract(q.x + q.y) - 0.5), abs(fract(q.x - q.y) - 0.5));
      height = mix(0.35 + 0.65 * smoothstep(0.0, 0.14, lattice), 0.7, smoothstep(0.05, 0.14, fwidth(q.x))) * (1.0 - gilded) * (1.0 - matt);
    }
    vec3 n = normalize(vNormal + vec3(-dFdx(height), -dFdy(height), 0.0) * (crimp ? 0.6 : 0.35));
    vec3 v = normalize(vView);

    // ---- Light: a soft key, a sharp highlight, a studio stripe in the reflection ----
    vec3 key = normalize(vec3(-0.45, 0.6, 0.9));
    float diffuse = 0.5 + 0.5 * max(dot(n, key), 0.0);
    vec3 h = normalize(key + v);
    float gloss = gilded > 0.5 ? 70.0 : 28.0;
    float spec = pow(max(dot(n, h), 0.0), gloss);
    vec3 r = reflect(-v, n);
    float stripe = smoothstep(0.16, 0.0, abs(r.x * 0.8 + r.y * 0.55 + 0.05));
    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.0);

    vec3 color;
    if (gilded > 0.5) {
      vec3 goldTint = vec3(1.0, 0.8, 0.5);
      color = base.rgb * (0.5 + 0.6 * diffuse) + goldTint * (spec * 0.8 + stripe * 0.4);
    } else if (matt > 0.5) {
      color = base.rgb * (0.85 + 0.2 * diffuse) + spec * 0.08;
    } else {
      // Bare foil: deep, with a thin-film sheen at grazing angles and on the lattice's crests
      vec3 film = 0.5 + 0.5 * cos(6.2831 * (fresnel * 1.6 + height * 0.25 + uTime * 0.03 + vec3(0.0, 0.33, 0.67)));
      color = base.rgb * (0.62 + 0.55 * diffuse) + vec3(1.0, 0.72, 0.55) * (spec * 0.25 + stripe * 0.16)
        + film * vec3(1.0, 0.75, 0.6) * fresnel * 0.08 * (0.4 + height);
    }
    // Straining, light swells from within, through the seal and the lattice
    color += uStrain * vec3(1.0, 0.62, 0.3) * (0.25 + 0.75 * (1.0 - height)) * (0.35 + 0.65 * uStrain);

    // ---- The crumbling ----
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

// wording-ignore: GLSL source, not text for people
const CARD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
// wording-ignore: GLSL source, not text for people
const CARD_FRAGMENT = /* glsl */ `
  uniform sampler2D uBack;
  uniform float uDissolve, uSeed;
  uniform vec3 uInner, uOuter;
  varying vec2 vUv;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  void main() {
    vec4 back = texture2D(uBack, vUv);
    if (back.a < 0.02) discard;
    vec3 color = back.rgb;
    vec2 cell = (floor(vUv * vec2(24.0, 34.0)) + 0.5) / vec2(24.0, 34.0);
    float d = uDissolve * uDissolve * (3.0 - 2.0 * uDissolve) * 1.02 - 0.01;
    float field = noise(cell * 4.0 + uSeed) * 0.7 + noise(cell * 9.0 - uSeed) * 0.3;
    float edge = max(0.0, cell.x - 0.8) + max(0.0, 0.2 - cell.x) + max(0.0, cell.y - 0.85) + max(0.0, 0.15 - cell.y);
    float rest = field - edge * (5.0 + 5.0 * uDissolve) * uDissolve;
    if (rest < d) discard;
    float band = 0.5 - abs(d - 0.5);
    if (rest < d + 0.2 * band) color = uInner;
    else if (rest < d + 0.45 * band) color = uOuter;
    gl_FragColor = vec4(color, back.a);
    #include <colorspace_fragment>
  }
`

type Box = { x: number, y: number, width: number, height: number, rotation?: number, offsetX?: number, offsetY?: number }
export type Materializing = { x: number, y: number, width: number, height: number, rotation: number, tier: CardTier, inner: string, outer: string, delay: number }
type Pack = {
  holder: THREE.Group
  mesh: THREE.Mesh
  uniforms: Record<string, THREE.IUniform>
  motion: { drop: number, spin: number, scale: number, quake: number }
  punch: { at: number, amount: number }
  phase: number
  slot: Box
}

export type PacksScene = Awaited<ReturnType<typeof createPacksScene>>

export async function createPacksScene(canvas: HTMLCanvasElement, words: PackWords, count: number, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5)
  renderer.setClearColor(0x000000, 0)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const scene = new THREE.Scene()
  // A perspective camera whose plane z = 0 is the page, one unit per CSS pixel
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 20000)

  const faces = await drawPackFace(words)
  const colour = new THREE.CanvasTexture(faces.colour)
  colour.colorSpace = THREE.SRGBColorSpace
  colour.anisotropy = renderer.capabilities.getMaxAnisotropy()
  const metal = new THREE.CanvasTexture(faces.metal)
  const geometry = new THREE.PlaneGeometry(1, PACK_HEIGHT / PACK_WIDTH, 32, 48)
  // The card backs, one per tier (cardBack.ts)
  const backs = new Map<CardTier, THREE.Texture>()
  await Promise.all((['T0', 'T1', 'T2', 'T3'] as CardTier[]).map(async tier => {
    const texture = new THREE.CanvasTexture(await cardBack(tier))
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy()
    backs.set(tier, texture)
  }))
  const back = backs.get('T3') ?? null
  const cardGeometry = new THREE.PlaneGeometry(1, 1.4)
  const cardMaterial = new THREE.ShaderMaterial({ vertexShader: CARD_VERTEX, fragmentShader: CARD_FRAGMENT, transparent: true, depthTest: false })
  const cards = new Set<THREE.Mesh>()
  // Compiled now, not at the burst (a compile holds the page for a moment)
  if (back) {
    const warm = new THREE.Mesh(cardGeometry, cardMaterial)
    cardMaterial.uniforms = { uBack: { value: back }, uDissolve: { value: 1 }, uSeed: { value: 0 }, uInner: { value: new THREE.Color() }, uOuter: { value: new THREE.Color() } }
    const warmScene = new THREE.Scene()
    warmScene.add(warm)
    renderer.compile(warmScene, camera)
  }
  const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, side: THREE.DoubleSide })

  const packs: Pack[] = Array.from({ length: count }, (_, i) => {
    const uniforms = {
      uColour: { value: colour }, uMetal: { value: metal }, uTime: { value: 0 }, uDissolve: { value: 0 }, uStrain: { value: 0 },
      uSeed: { value: Math.random() * 6 }, uBulge: { value: 0.1 }, uCrimp: { value: CRIMP / PACK_HEIGHT },
      uGrid: { value: new THREE.Vector2(42, 42 * PACK_HEIGHT / PACK_WIDTH) },
      uBurnInner: { value: new THREE.Color('#fff6e2') }, uBurnOuter: { value: new THREE.Color('#e8a764') },
    }
    const mesh = new THREE.Mesh(geometry, material.clone())
    ;(mesh.material as THREE.ShaderMaterial).uniforms = uniforms
    // A heap: each pack lies on the ones that fell before it, whatever their tilt (drawn in order,
    // without the depth test that would let a tilted pack cut through its neighbour)
    ;(mesh.material as THREE.ShaderMaterial).depthTest = false
    mesh.renderOrder = i
    const holder = new THREE.Group()
    holder.add(mesh)
    scene.add(holder)
    return { holder, mesh, uniforms, motion: { drop: 0, spin: 0, scale: 1, quake: 0 }, punch: { at: -1, amount: 0 }, phase: i * 1.7, slot: { x: 0, y: 0, width: 0, height: 0 } }
  })

  const pointer = { x: -1, y: -1 }
  let running = true
  let last = performance.now()
  let clock = 0
  let shownWidth = 0, shownHeight = 0

  // The canvas's size, followed rather than measured every frame
  let measured = { width: 0, height: 0 }
  const observer = new ResizeObserver(([entry]) => { if (entry) measured = { width: entry.contentRect.width, height: entry.contentRect.height } })
  observer.observe(canvas)
  measured = { width: canvas.clientWidth, height: canvas.clientHeight }
  function resize() {
    const box = measured
    if (!box.width || !box.height || (box.width === shownWidth && box.height === shownHeight)) return
    shownWidth = box.width; shownHeight = box.height
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(box.width, box.height, false)
    camera.aspect = box.width / box.height
    camera.position.set(0, 0, box.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
    camera.updateProjectionMatrix()
  }

  let quiet = 0
  function frame(now: number) {
    if (!running) return
    requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    clock += dt
    // Nothing to draw (every pack gone, no card appearing): one last clear, then rest
    const visible = packs.some(pack => pack.uniforms.uDissolve!.value < 0.999) || cards.size > 0
    if (!visible) { if (quiet++ > 2) return } else quiet = 0
    resize()
    for (const pack of packs) {
      const { slot, motion, punch, holder, uniforms } = pack
      uniforms.uTime!.value = clock
      // The pack fits the height of its place, centred on it
      const size = Math.min(slot.height * 1.02 / (PACK_HEIGHT / PACK_WIDTH), slot.width * 0.9)
      const cx = slot.x + slot.width / 2 + (slot.offsetX ?? 0), cy = slot.y + slot.height / 2 + (slot.offsetY ?? 0)
      // It leans toward the pointer
      const lean = pointer.x < 0 ? { x: 0, y: 0 } : {
        x: THREE.MathUtils.clamp((pointer.x - cx) / Math.max(shownWidth * 0.35, 1), -1, 1),
        y: THREE.MathUtils.clamp((pointer.y - cy) / Math.max(shownHeight * 0.35, 1), -1, 1),
      }
      const q = motion.quake
      const tremble = 0.07 * (Math.sin(5 * clock + pack.phase) + Math.cos(0.33 + 41.2 * clock + pack.phase) + Math.cos(67.1 * clock)) * q
      let swell = 0, twist = 0
      if (punch.at >= 0) {
        const age = clock - punch.at, span = 0.42
        if (age > span) punch.at = -1
        else {
          swell = punch.amount * Math.sin(50.8 * age) * Math.pow(1 - age / span, 3)
          twist = punch.amount * 0.5 * Math.sin(40.8 * age) * Math.pow(1 - age / span, 2)
        }
      }
      const idle = reduced ? 0 : Math.sin(clock * 1.4 + pack.phase) * 0.012
      holder.position.set(cx - shownWidth / 2, shownHeight / 2 - cy + motion.drop * shownHeight, 0)
      holder.rotation.set(lean.y * 0.3 + idle * 4, lean.x * 0.42 + motion.spin, tremble + twist + idle - THREE.MathUtils.degToRad(slot.rotation ?? 0))
      holder.scale.setScalar(size * (motion.scale + swell))
      pack.mesh.visible = uniforms.uDissolve!.value < 0.999 && size > 0
    }
    renderer.render(scene, camera)
  }
  requestAnimationFrame(frame)

  const tween = (target: object, vars: gsap.TweenVars) => new Promise<void>(resolve => { gsap.to(target, { ...vars, onComplete: resolve }) })
  const corners = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([x, y]) => [x!, y! * PACK_HEIGHT / PACK_WIDTH] as const)
  const point = new THREE.Vector3()
  const kill = () => packs.forEach(pack => gsap.killTweensOf([pack.motion, pack.uniforms.uDissolve, pack.uniforms.uStrain]))

  return {
    /** The place of each pack (and of its cards), in canvas pixels. */
    setSlots(slots: Box[]) { slots.forEach((slot, i) => { if (packs[i]) packs[i]!.slot = slot }) },
    /** The pointer over the canvas, in its pixels (negative: away). */
    setPointer(x: number, y: number) { pointer.x = x; pointer.y = y },
    /** A pack's box on the canvas, in its pixels. */
    packRect(i: number) {
      const holder = packs[i]?.holder
      if (!holder) return { x: 0, y: 0, width: 0, height: 0 }
      holder.updateMatrixWorld()
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
      for (const [x, y] of corners) {
        point.set(x, y, 0).applyMatrix4(holder.matrixWorld).project(camera)
        const px = (point.x * 0.5 + 0.5) * shownWidth, py = (-point.y * 0.5 + 0.5) * shownHeight
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py)
      }
      return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
    },
    /** The packs drop in one after the other and land with a little bounce. */
    async enter() {
      kill()
      for (const pack of packs) {
        pack.uniforms.uDissolve!.value = 0
        pack.uniforms.uStrain!.value = 0
        Object.assign(pack.motion, reduced ? { drop: 0, spin: 0, scale: 1, quake: 0 } : { drop: 0.9, spin: -0.7, scale: 0.9, quake: 0 })
      }
      if (reduced) return
      await Promise.all(packs.map((pack, i) => tween(pack.motion, { drop: 0, spin: 0, scale: 1, duration: 0.5, delay: i * 0.05, ease: 'power3.out' })
        .then(() => { pack.punch.at = clock; pack.punch.amount = 0.04 })))
    },
    /**
     * All strain together for `duration` (`onStrain` each frame, for the crumbs), then each gives
     * within a short spread; `onBurst(i)` when pack i gives. Resolves when the last has given.
     */
    async open(duration = 0.95, onStrain?: (progress: number) => void, onBurst?: (i: number) => void) {
      if (reduced) { packs.forEach((pack, i) => { pack.uniforms.uDissolve!.value = 1; onBurst?.(i) }); return }
      const strain = { p: 0 }
      for (const pack of packs) gsap.to(pack.uniforms.uDissolve!, { value: 0.3, duration: duration * 0.95, ease: 'sine.inOut' })
      await tween(strain, {
        p: 1, duration, ease: 'none',
        onUpdate: () => {
          for (const pack of packs) {
            pack.motion.quake = strain.p
            pack.motion.scale = 1 + 0.15 * strain.p
            pack.uniforms.uStrain!.value = strain.p * strain.p
          }
          onStrain?.(strain.p)
        },
      })
      await Promise.all(packs.map((pack, i) => new Promise<void>(done => setTimeout(() => {
        pack.motion.quake = 0
        pack.uniforms.uStrain!.value = 0
        onBurst?.(i)
        pack.punch.at = clock; pack.punch.amount = 0.14
        gsap.to(pack.uniforms.uDissolve!, { value: 1, duration: duration * 0.11, ease: 'none' })
        gsap.to(pack.motion, { scale: 1.2, duration: 0.25, ease: 'power2.out' })
        done()
      }, Math.random() * 90))))
    },
    /**
     * Cards appear face down where the page will show them, crumbling in reverse with bands of their
     * colours; `onLanded(i)` when card i has fully appeared (the page then shows the real one).
     */
    materialize(items: Materializing[], onLanded: (i: number) => void) {
      items.forEach((item, i) => {
        const texture = backs.get(item.tier) ?? back
        if (!texture) { setTimeout(() => onLanded(i), item.delay); return }
        const uniforms = {
          uBack: { value: texture }, uDissolve: { value: 1 }, uSeed: { value: Math.random() * 20 },
          uInner: { value: new THREE.Color(item.inner) }, uOuter: { value: new THREE.Color(item.outer) },
        }
        const material = cardMaterial.clone()
        material.uniforms = uniforms
        const mesh = new THREE.Mesh(cardGeometry, material)
        mesh.position.set(item.x + item.width / 2 - shownWidth / 2, shownHeight / 2 - (item.y + item.height / 2), 1)
        mesh.rotation.z = -THREE.MathUtils.degToRad(item.rotation)
        mesh.renderOrder = 100 + i
        mesh.scale.setScalar(item.width)
        mesh.visible = false
        scene.add(mesh)
        cards.add(mesh)
        gsap.to(uniforms.uDissolve, {
          value: 0, duration: reduced ? 0.01 : 0.42, delay: item.delay / 1000, ease: 'power1.out',
          onStart: () => { mesh.visible = true },
          onComplete: () => {
            onLanded(i)
            // The real card is shown under it: leave the quad one frame more, then remove it
            requestAnimationFrame(() => { scene.remove(mesh); cards.delete(mesh); material.dispose() })
          },
        })
      })
    },
    dispose() {
      running = false
      observer.disconnect()
      kill()
      for (const texture of backs.values()) texture.dispose()
      cardGeometry.dispose(); cardMaterial.dispose()
      for (const mesh of cards) (mesh.material as THREE.Material).dispose()
      colour.dispose(); metal.dispose(); geometry.dispose()
      for (const pack of packs) (pack.mesh.material as THREE.Material).dispose()
      renderer.dispose()
    },
  }
}
