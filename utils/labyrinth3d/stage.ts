import { freezeTextureTransforms } from '~/utils/freezeTextureTransforms';
import * as THREE from 'three';
import { breathe } from '~/utils/cooperative';
import { FRAME_MS } from '~/utils/frameRate';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// The common stage of the Labyrinth lab: a renderer with a soft studio environment, bloom for
// the lights of the ascendancies, a camera that leans with the pointer, small tweens, and a
// clean dispose. Every scene of utils/labyrinth3d builds on it.

export type Stage = ReturnType<typeof createStage>;
export type Tick = (time: number, delta: number) => void;

/** A hidden scene only moves its clock, four times a second. */
const HIDDEN_FRAME_MS = 250;

export function createStage(canvas: HTMLCanvasElement, options: { fov?: number, distance?: number, background?: number, bloom?: number, transparent?: boolean } = {}) {
  // Transparent: what the scene leaves empty shows the page underneath (no bloom then, it would
  // paint the empty pixels).
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: Boolean(options.transparent) });
  if (options.transparent) renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .92;
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap is gone from Three.js (it falls back to this one on the first frame, after the
  // shaders were compiled for the other: they would all compile again).
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = options.transparent ? null : new THREE.Color(options.background ?? 0x07060a);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .3;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(options.fov ?? 32, 1, .05, 200);
  const rest = new THREE.Vector3(0, 0, options.distance ?? 9);
  const look = new THREE.Vector3();
  camera.position.copy(rest);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // Only what shines past white blooms: emissive glows, not lit stone or gold.
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), options.bloom ?? .9, .5, .92);
  if (!options.transparent) composer.addPass(bloom);
  const output = new OutputPass();
  composer.addPass(output);

  /**
   * The programs of the composer's passes (the bloom's filters, the output's tone mapping), made
   * ready from stand-ins as they will be drawn.
   */
  function compilePasses() {
    const quads = new THREE.Scene();
    // The passes draw a single triangle with a position and uv only (FullScreenQuad).
    const plane = keep(new THREE.BufferGeometry());
    plane.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
    plane.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
    const bloomPass = bloom as unknown as { materialHighPassFilter: THREE.Material, separableBlurMaterials: THREE.Material[], compositeMaterial: THREE.Material, blendMaterial: THREE.Material };
    const materials = options.transparent ? [] : [bloomPass.materialHighPassFilter, ...bloomPass.separableBlurMaterials, bloomPass.compositeMaterial, bloomPass.blendMaterial];
    // The output pass sets its defines on its first frame, from the renderer: set them now.
    const out = output as unknown as { material: THREE.RawShaderMaterial, _outputColorSpace: string, _toneMapping: THREE.ToneMapping };
    out.material.defines = { SRGB_TRANSFER: '', ACES_FILMIC_TONE_MAPPING: '' };
    out._outputColorSpace = renderer.outputColorSpace;
    out._toneMapping = renderer.toneMapping;
    for (const material of [...materials, out.material]) {
      quads.add(new THREE.Mesh(plane, material));
    }
    return renderer.compileAsync(quads, camera);
  }

  const disposables: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(item: T) => (disposables.push(item), item);
  const ticks = new Set<Tick>();
  const pointer = new THREE.Vector2();
  const leaning = new THREE.Vector2();
  let shake = 0;
  let lean = 1;
  // How far the camera stands on its line of sight, from its target (0) to its rest (1): the
  // travelling in and out of a scene through a door.
  let reach = 1;
  let frame = 0;
  let last = performance.now();
  let running = true;
  // Nothing is drawn until the shaders are ready (`compile`): a first frame that compiles them
  // would hold the whole page for a second or more.
  let held = true;

  function resize() {
    const width = canvas.clientWidth || 1, height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    bloom.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  function loop(now: number) {
    if (!running) return;
    frame = requestAnimationFrame(loop);
    // A scene hidden by its page (display: none, or the page put aside by KeepAlive) keeps its
    // clock, slowly (its tweens still end), but draws nothing.
    const hidden = !canvas.getClientRects().length;
    if (now - last < (hidden ? HIDDEN_FRAME_MS : FRAME_MS)) return;
    // A slow device skips time rather than slowing the animations (the lab captures run at a few
    // frames per second without a GPU).
    const delta = Math.min(hidden ? HIDDEN_FRAME_MS / 1000 : (window as { __labMaxDelta?: number }).__labMaxDelta ?? .1, (now - last) / 1000);
    last = now;
    const time = now / 1000;
    leaning.lerp(pointer.clone().multiplyScalar(lean), 1 - Math.exp(-delta * 3));
    camera.position.set(
      look.x + (rest.x - look.x) * reach + leaning.x * .45 * reach,
      look.y + (rest.y - look.y) * reach - leaning.y * .3 * reach,
      look.z + (rest.z - look.z) * reach);
    if (shake > 0) {
      shake = Math.max(0, shake - delta * 1.6);
      const amount = shake * shake * .08;
      camera.position.x += (Math.random() - .5) * amount;
      camera.position.y += (Math.random() - .5) * amount;
    }
    camera.lookAt(look);
    for (const tick of ticks) tick(time, delta);
    if (!hidden && !held) composer.render(delta);
  }
  frame = requestAnimationFrame(loop);

  return {
    THREE, renderer, scene, camera, bloom, keep,
    /** Where the camera rests and looks. */
    frame(position: [number, number, number], target: [number, number, number] = [0, 0, 0]) {
      rest.set(...position);
      look.set(...target);
    },
    onTick(tick: Tick) { ticks.add(tick); return () => ticks.delete(tick); },
    /**
     * Prepares every shader of the scene in the background, as the frames will draw it (through
     * the composer, and into the shadow maps), then lets the stage draw. Call it once the scene is
     * built; whatever is added later compiles on its first frame.
     */
    async compile() {
      // The scene is built: its textures keep their transforms (utils/freezeTextureTransforms.ts).
      freezeTextureTransforms(scene);
      // The composer draws the scene into its own target: the programs differ from those drawn on
      // the screen (no tone mapping, linear colour), so they are compiled with a target bound.
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(composer.readBuffer);
      // The shadow maps draw what casts a shadow with depth materials: their programs are made
      // ready too, from stand-ins that share their parameters (programs are shared by key).
      const shadows = new THREE.Scene();
      const pointShadows = scene.getObjectsByProperty('isPointLight', true).some(light => (light as THREE.PointLight).castShadow);
      const depth = new Map<string, THREE.Material>();
      const stand = (key: string, make: () => THREE.Material) => {
        let material = depth.get(key);
        if (!material) { material = keep(make()); depth.set(key, material); }
        return material;
      };
      scene.traverse(object => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh || !mesh.castShadow) return;
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          const side = material.shadowSide ?? (material.side === THREE.FrontSide ? THREE.BackSide : material.side === THREE.BackSide ? THREE.FrontSide : THREE.DoubleSide);
          const textured = (material as THREE.MeshStandardMaterial).map && material.alphaTest > 0;
          const variant = (base: () => THREE.Material, kind: string) => stand(`${kind}:${side}:${textured ? 'a' : ''}`, () => {
            const made = base();
            made.side = side;
            if (textured) { (made as THREE.MeshDepthMaterial).map = (material as THREE.MeshStandardMaterial).map; made.alphaTest = material.alphaTest; }
            return made;
          });
          const casters = [mesh.customDepthMaterial ?? variant(() => new THREE.MeshDepthMaterial(), 'depth')];
          if (pointShadows) casters.push(mesh.customDistanceMaterial ?? variant(() => new THREE.MeshDistanceMaterial(), 'distance'));
          for (const caster of casters) {
            // Instanced casters compile with instancing (and their colours).
            const instanced = (mesh as THREE.InstancedMesh).isInstancedMesh;
            const proxy = instanced ? new THREE.InstancedMesh(mesh.geometry, caster, 1) : new THREE.Mesh(mesh.geometry, caster);
            if (instanced && (mesh as THREE.InstancedMesh).instanceColor) (proxy as THREE.InstancedMesh).setColorAt(0, new THREE.Color());
            shadows.add(proxy);
          }
        }
      });
      // The stand-ins are compiled under the lights of the scene (the programs of the shadow maps
      // count them too) but without its fog (the shadow maps are drawn without it).
      const compiled = renderer.compileAsync(scene, camera);
      const fog = scene.fog;
      scene.fog = null;
      const shadowed = renderer.compileAsync(shadows, camera, scene);
      scene.fog = fog;
      const ready = Promise.all([compiled, shadowed, compilePasses()]);
      renderer.setRenderTarget(previous);
      await ready.catch(() => undefined);
      // The textures go to the graphics card one per frame, not all on the first frame.
      const textures = new Set<THREE.Texture>();
      scene.traverse(object => {
        const mesh = object as THREE.Mesh;
        for (const material of !mesh.material ? [] : Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          for (const value of Object.values(material)) if (value instanceof THREE.Texture && !(value as THREE.CubeTexture).isCubeTexture) textures.add(value);
          for (const uniform of Object.values((material as THREE.ShaderMaterial).uniforms ?? {})) if (uniform?.value instanceof THREE.Texture) textures.add(uniform.value);
        }
      });
      for (const texture of textures) {
        renderer.initTexture(texture);
        await breathe();
      }
      held = false;
    },
    pointer(x: number, y: number) { pointer.set(x, y); },
    /** How much the camera follows the pointer (0 holds it still, for exact framings). */
    setLean(amount: number) { lean = amount; },
    /** Puts the camera at once at a fraction of its distance to its target (1: its rest). */
    setReach(value: number) { reach = value; },
    /** Moves the camera along its line of sight, to a fraction of its distance (1: its rest). */
    travel(to: number, seconds: number, curve: (t: number) => number = ease.inOut): Promise<void> {
      const from = reach;
      let elapsed = 0;
      return new Promise(resolve => {
        const step: Tick = (_, delta) => {
          elapsed += delta;
          const t = Math.min(1, elapsed / seconds);
          reach = from + (to - from) * curve(t);
          if (t >= 1) { ticks.delete(step); resolve(); }
        };
        ticks.add(step);
      });
    },
    shake(amount = 1) { shake = Math.max(shake, amount); },
    dispose() {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse(object => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const material of materials) {
          for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
          material.dispose();
        }
      });
      for (const item of disposables) item.dispose();
      scene.environment?.dispose();
      // The composer frees its own two targets only: the bloom's chain of targets and the passes'
      // programs are the passes' own.
      bloom.dispose();
      output.dispose();
      composer.dispose();
      renderer.dispose();
      // The canvas leaves with its page: give its context back now rather than at the next
      // collection (a browser keeps only a few contexts alive at once).
      renderer.forceContextLoss();
    },
  };
}

// ---------- Time ----------

export const ease = {
  inOut: (t: number) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  in: (t: number) => t * t * t,
  back: (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2),
  elastic: (t: number) => t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI / 3)) + 1,
};

/** Runs `step(progress)` over `seconds` on the stage clock; resolves at the end. */
export function tween(stage: Stage, seconds: number, step: (t: number) => void, curve: (t: number) => number = ease.inOut) {
  return new Promise<void>(resolve => {
    let elapsed = 0;
    const stop = stage.onTick((_, delta) => {
      elapsed += delta;
      const t = Math.min(1, elapsed / seconds);
      step(curve(t));
      if (t >= 1) { stop(); resolve(); }
    });
  });
}

export const wait = (stage: Stage, seconds: number) => tween(stage, seconds, () => {});

// ---------- Sprites and particles ----------

/** A soft round sprite, for glows and motes. */
export function glowTexture(size = 128, hardness = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(Math.min(.9, .2 + hardness), 'rgba(255,255,255,.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * A cloud of additive motes. `spawn(i)` places each mote; `drift(position, velocity, i, delta)`
 * moves it every frame. Returns the points and a function to recolour or fade them.
 */
export function motes(stage: Stage, count: number, options: { size?: number, colour?: THREE.ColorRepresentation, opacity?: number }) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    size: options.size ?? .05, map: stage.keep(glowTexture(64)), color: options.colour ?? 0xffd9a0, transparent: true,
    opacity: options.opacity ?? .8, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, positions, geometry, material, update() { geometry.attributes.position!.needsUpdate = true; } };
}

/** A cone of light that fades along its length (additive, no lighting). */
export function lightCone(radiusTop: number, radiusBottom: number, length: number, colour: THREE.ColorRepresentation, opacity = .35) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 48, 1, true);
  geometry.translate(0, -length / 2, 0);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColour: { value: new THREE.Color(colour) }, uOpacity: { value: opacity }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vNormalView; varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vView = normalize(-view.xyz);
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour; uniform float uOpacity, uTime;
      varying vec2 vUv; varying vec3 vNormalView; varying vec3 vView;
      void main() {
        float rim = pow(abs(dot(vNormalView, vView)), 1.6);
        float along = smoothstep(0.0, 0.25, vUv.y) * (0.35 + 0.65 * vUv.y);
        float flicker = 0.85 + 0.15 * sin(uTime * 1.7 + vUv.x * 18.0) * sin(uTime * 0.9 + vUv.x * 7.0);
        gl_FragColor = vec4(uColour, uOpacity * rim * along * flicker);
      }`,
  });
  return new THREE.Mesh(geometry, material);
}
