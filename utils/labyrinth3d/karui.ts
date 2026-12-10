import * as THREE from 'three';
import { emblems, karuiShieldInner, karuiShieldOutline, karuiShieldPath } from '~/utils/ascendancyEmblems';
import { altarPalette, createEngraver, cracks, polygon, polyline, rect, type Palette } from '~/utils/labyrinth3d/carving';
import { keyLight, masonryWall, place, sideStoneMaterial, slabFloor, torches, prepareStone } from '~/utils/labyrinth3d/hall';
import { bronzeMaterial, goldMaterial, woodMaterial } from '~/utils/labyrinth3d/materials';
import { builtStone, random, slabs, stoneSurface } from '~/utils/labyrinth3d/masonry';
import { createStage, ease, glowTexture, tween, wait, type Stage } from '~/utils/labyrinth3d/stage';

// The Karui Guardian: the shield of the ancestors, which guards the player (the one who looks at
// the screen) against the next blow of fate, a destruction or a lost shine.
// - Two stelae of dark stone, carved like the Altar: the emblem of the Karui at their head, a spine
//   of jade running down them, korus unrolling from it, the teeth of the taniwha along their
//   edges. On each, a bronze bowl where the fire of the ancestors sleeps.
// - Between them, in a bronze cradle on its plinth, the shield itself: the emblem of the
//   ascendancy made real (utils/ascendancyEmblems.ts), polished pounamu inlaid with gold, the
//   teeth of the taniwha around its rim, a cut jade at its heart, two huia feathers hanging.
// Raised: the jade climbs the stelae, the fire of the ancestors lights in jade, their spirit
// runs in two threads to the shield, which rises from its cradle; then the shield casts its ward
// toward the one who looks: shards of light fly from it and lock into a lattice that fills the
// whole view (the teeth of the taniwha), blazing, then calming to a veil you barely see, energy
// drifting through it.
// A blow shatters it: the lattice burns red from the point of impact, the shards fly apart and
// fall, the shield drops back into its cradle, the fires go out.
// Actions: raise, raised (already up, no animation), strike, reset.

type Point = [number, number];
type Engraver = ReturnType<typeof createEngraver>;

const JADE = new THREE.Color(0x3fe0b0);
const PALE = new THREE.Color(0xc8fff0);
const BLOOD = new THREE.Color(0xff4a2a);
/** Polished greenstone, inlaid with gold. */
const pounamu: Palette = {
  dark: '#0b1814', mid: '#143128', light: '#21493c', edge: '#3f7a66',
  warm: '#29503f', inlay: ['#e0b46a', '#b9843f', '#cf9d54'], groove: '#030806', gem: '#5ff0c6',
};
const stelePalette: Palette = { ...altarPalette, gem: '#52e6be' };

/** A path of cubic segments (start, then three points per segment), sampled by `t` in [0, 1]. */
function cubicPath(points: Point[]) {
  const segments = (points.length - 1) / 3;
  return (t: number): Point => {
    const u = Math.min(segments - 1e-6, Math.max(0, t * segments)), k = Math.floor(u), s = u - k, m = 1 - s;
    const [a, b, c, d] = [points[k * 3]!, points[k * 3 + 1]!, points[k * 3 + 2]!, points[k * 3 + 3]!];
    return [0, 1].map(i => m * m * m * a[i]! + 3 * m * m * s * b[i]! + 3 * m * s * s * c[i]! + s * s * s * d[i]!) as Point;
  };
}

/** A koru: a spiral that unrolls from its eye, as a polyline. */
function koru(x: number, y: number, radius: number, turns: number, direction = 1, start = 0): Point[] {
  const points: Point[] = [];
  for (let k = 0; k <= 72; k++) {
    const t = k / 72, a = start + direction * t * turns * Math.PI * 2, r = radius * (.12 + t * .88);
    points.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  return points;
}

/** The emblem of the Karui carved at (x, y) of a drawing, `scale` units per emblem unit. */
function carveEmblem(carve: Engraver, x: number, y: number, scale: number, options: { lift?: number, gem?: 'gem' | 'socket', shield?: boolean } = {}) {
  const matrix = new DOMMatrix([scale, 0, 0, scale, x - 50 * scale, y - 50 * scale]);
  const path = (d: string) => { const p = new Path2D(); p.addPath(new Path2D(d), matrix); return p; };
  const width = scale * .62;
  for (const layer of emblems.karui_guardian) {
    const shape = path(layer.d);
    if (layer.d === karuiShieldPath) {
      if (options.shield === false) continue;
      carve.plate(shape, options.lift ?? 1.4);
      carve.engrave(shape, width * .8);
    } else if (layer.kind === 'plate') {
      carve.plate(shape, (options.lift ?? 1.4) * .7);
      carve.engrave(shape, width * .7);
    } else if (layer.kind === 'gem') {
      if (options.gem === 'socket') carve.socket(shape, 1.4);
      else { carve.engrave(shape, width * .7); carve.gem(shape); }
    } else if (layer.fx === 'g') {
      // The korus: gold, a thread of jade in their heart that lights.
      carve.engrave(shape, width * 1.3);
      carve.glowLine(shape, width * .5);
    } else carve.engrave(shape, width);
  }
}

/** Emissive light that climbs a carving from its foot: `rise` 0 (dark) to 1 (lit to the top). */
function climbing(material: THREE.MeshStandardMaterial, idle = .1) {
  const uniforms = { uRise: { value: 0 }, uIdle: { value: idle } };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = 'uniform float uRise, uIdle;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `
      #include <emissivemap_fragment>
      #ifdef USE_EMISSIVEMAP
        float climbed = smoothstep(uRise + 0.004, uRise - 0.03, vEmissiveMapUv.y);
        float front = exp(-pow((vEmissiveMapUv.y - uRise) * 40.0, 2.0)) * step(0.002, uRise) * step(uRise, 0.995);
        totalEmissiveRadiance *= mix(uIdle, 1.0, climbed) + front * 3.0;
      #endif`);
  };
  return uniforms;
}

// ---------- The stelae ----------

const SW = .7, SH = 2.6, CUT = .1;

function steleCarving() {
  const carve = createEngraver(SW, SH, { resolution: 300, seed: 340, palette: stelePalette });
  carve.shape(rect(-.06, -.06, SW + .12, SH + .12));
  const frame = (inset: number) => polygon([[inset, CUT + inset * .4], [CUT + inset * .4, inset], [SW - CUT - inset * .4, inset], [SW - inset, CUT + inset * .4], [SW - inset, SH - inset], [inset, SH - inset]]);
  carve.engrave(frame(.04), .007);
  carve.line(frame(.072), .005);
  const cx = SW / 2;
  // The emblem at the head.
  carveEmblem(carve, cx, .4, .0066);
  // The spine of jade, from under the emblem to the foot.
  const top = .8, bottom = SH - .24;
  carve.engrave(polyline([[cx, top], [cx, bottom]]), .016);
  carve.glowLine(polyline([[cx, top], [cx, bottom]]), .0075);
  // Its nodes: diamonds of stone, a jade in each.
  const nodes = [.1, .37, .64, .91].map(f => top + (bottom - top) * f);
  for (const y of nodes) {
    const diamond = (w: number, h: number) => polygon([[cx, y - h], [cx + w, y], [cx, y + h], [cx - w, y]]);
    carve.plate(diamond(.055, .08), 1.6);
    carve.engrave(diamond(.055, .08), .005);
    carve.gem(diamond(.027, .042));
  }
  // Between the nodes, korus unroll from the spine on both sides.
  for (let k = 0; k < nodes.length - 1; k++) {
    const y = (nodes[k]! + nodes[k + 1]!) / 2;
    for (const side of [-1, 1]) {
      const spiral = koru(cx + side * .14, y + .015, .068, 1.55, -side, side > 0 ? Math.PI : 0);
      const end = spiral[spiral.length - 1]!;
      carve.plate(polygon(koru(cx + side * .14, y + .015, .03, 1, -side)), .9);
      carve.engrave(polyline(spiral), .0065);
      // The stem that joins the spiral to the spine.
      const stem = new Path2D();
      stem.moveTo(...end);
      stem.quadraticCurveTo(end[0], y - .12, cx + side * .016, y - .14);
      carve.engrave(stem, .0065);
    }
  }
  // The teeth of the taniwha along both edges.
  for (const side of [-1, 1]) {
    const x = side < 0 ? .086 : SW - .086, zigzag: Point[] = [];
    for (let y = .74; y < SH - .14; y += .064) {
      const tooth: Point[] = [[x, y], [x, y + .064], [x - side * .044, y + .032]];
      carve.plate(polygon(tooth), 1.1);
      zigzag.push([x, y], [x - side * .044, y + .032]);
    }
    carve.engrave(polyline(zigzag), .0045);
  }
  // Chevrons at the foot.
  for (let k = 0; k < 3; k++) carve.engrave(polyline([[cx - .13, SH - .2 + k * .045], [cx, SH - .16 + k * .045], [cx + .13, SH - .2 + k * .045]]), .006);
  carve.crack(cracks(341, 5, [0, 0, SW, SH], .32), .005);
  // Soot of the fire above, darker toward the top.
  const g = carve.colour, soot = g.createLinearGradient(0, 0, 0, .9);
  soot.addColorStop(0, 'rgba(8, 6, 5, .45)'); soot.addColorStop(1, 'rgba(8, 6, 5, 0)');
  g.fillStyle = soot;
  g.fillRect(0, 0, SW, .9);
  return carve.buildAsync();
}

/** The fire of the ancestors: a tongue of jade, white at its heart. */
const flameFragment = /* glsl */ `
  uniform float uTime, uSeed, uPower;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }
  void main() {
    float y = vUv.y / max(0.05, uPower);
    if (y > 1.0) discard;
    float sway = (fbm(vec2(y * 1.4 - uTime * 0.7, uSeed)) - 0.5) * 0.36 * y * y;
    float x = vUv.x - 0.5 + sway;
    float rising = fbm(vec2(vUv.x * 4.0 + uSeed, y * 3.0 - uTime * 2.2));
    float fine = fbm(vec2(vUv.x * 9.0 - uSeed, y * 7.0 - uTime * 3.8));
    float width = 0.3 * pow(max(0.0, 1.0 - y), 0.6) * smoothstep(0.0, 0.14, y);
    float edge = abs(x) / max(width, 0.001) + (rising - 0.5) * 0.9 + (fine - 0.5) * 0.35;
    float body = 1.0 - smoothstep(0.55, 1.0, edge);
    float tip = 1.0 - smoothstep(0.4, 0.95, y + (rising - 0.5) * 0.45);
    float shape = body * tip * smoothstep(0.0, 0.2, uPower);
    float heat = shape * (1.15 - y * 0.9) * (1.0 - smoothstep(0.0, 0.9, edge) * 0.55);
    vec3 deep = vec3(0.02, 0.26, 0.22), jade = vec3(0.18, 0.88, 0.64), pale = vec3(0.62, 1.0, 0.86), white = vec3(0.92, 1.0, 0.97);
    vec3 colour = mix(deep, jade, smoothstep(0.05, 0.4, heat));
    colour = mix(colour, pale, smoothstep(0.4, 0.78, heat));
    colour = mix(colour, white, smoothstep(0.8, 1.05, heat));
    float alpha = shape * smoothstep(0.0, 0.25, heat + 0.1);
    gl_FragColor = vec4(colour * (1.0 + heat * 1.3) * alpha, 1.0);
  }`;

function ancestralFire(stage: Stage, seed: number) {
  const group = new THREE.Group();
  const uniforms = { uTime: { value: 0 }, uSeed: { value: seed }, uPower: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: flameFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const tongue = new THREE.PlaneGeometry(.5, .95);
  tongue.translate(0, .45, 0);
  const tongues = new THREE.Group();
  const front = new THREE.Mesh(tongue, material);
  const inner = new THREE.Mesh(tongue, material.clone());
  (inner.material as THREE.ShaderMaterial).uniforms = { uTime: uniforms.uTime, uSeed: { value: seed + 17 }, uPower: uniforms.uPower };
  inner.scale.set(.7, .8, 1);
  inner.rotation.y = Math.PI / 2.6;
  tongues.add(front, inner);
  group.add(tongues);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.keep(glowTexture(128)), color: JADE, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(1.3, 1.5, 1);
  halo.position.y = .35;
  group.add(halo);
  const light = new THREE.PointLight(JADE, 0, 7, 1.6);
  light.position.set(0, .4, .25);
  group.add(light);
  // Sparks of jade rising from it.
  const SPARKS = 16, rand = random(seed * 7 + 3);
  const positions = new Float32Array(SPARKS * 3), colours = new Float32Array(SPARKS * 3), life = new Float32Array(SPARKS), velocity = new Float32Array(SPARKS * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const sparks = new THREE.Points(geometry, new THREE.PointsMaterial({ size: .03, map: stage.keep(glowTexture(32, .3)), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false;
  group.add(sparks);
  for (let i = 0; i < SPARKS; i++) life[i] = -rand() * 2;
  const world = new THREE.Vector3();
  stage.onTick((time, delta) => {
    uniforms.uTime.value = time;
    const power = uniforms.uPower.value;
    const breath = Math.sin(time * 1.7 + seed) * .35 + Math.sin(time * 6.1 + seed * 2) * .25 + Math.sin(time * 12.7 + seed * 3) * .15;
    light.intensity = power * 5.5 * (1 + breath * .16);
    halo.material.opacity = power * (.3 + breath * .05);
    tongues.scale.set(1 + breath * .04, 1 + breath * .06, 1);
    tongues.getWorldPosition(world);
    tongues.rotation.y = Math.atan2(stage.camera.position.x - world.x, stage.camera.position.z - world.z) - group.parent!.rotation.y;
    for (let i = 0; i < SPARKS; i++) {
      life[i]! -= delta;
      if (life[i]! <= -1 && power > .3) {
        life[i] = .9 + rand() * 1.2;
        positions.set([(rand() - .5) * .1, .15 + rand() * .15, (rand() - .5) * .1], i * 3);
        velocity.set([(rand() - .5) * .14, .4 + rand() * .45, (rand() - .5) * .14], i * 3);
      }
      if (life[i]! > 0) {
        velocity[i * 3]! += Math.sin(time * 3 + i) * .2 * delta;
        for (let a = 0; a < 3; a++) positions[i * 3 + a]! += velocity[i * 3 + a]! * delta;
        const glow = Math.min(1, life[i]! * 1.4) * power;
        colours.set([glow * .45, glow, glow * .78], i * 3);
      } else colours.set([0, 0, 0], i * 3);
    }
    geometry.attributes.position!.needsUpdate = true;
    geometry.attributes.color!.needsUpdate = true;
  });
  return { group, uniforms };
}

/** A stele on its plinth, a bronze bowl at its head where the fire sleeps. */
function stele(stage: Stage, material: THREE.MeshStandardMaterial, metal: THREE.MeshStandardMaterial, seed: number) {
  const group = new THREE.Group();
  const outline = new THREE.Shape([[-SW / 2, 0], [SW / 2, 0], [SW / 2, SH - CUT], [SW / 2 - CUT, SH], [-SW / 2 + CUT, SH], [-SW / 2, SH - CUT]].map(([x, y]) => new THREE.Vector2(x, y)));
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: .26, bevelEnabled: true, bevelThickness: .022, bevelSize: .022, bevelSegments: 3 });
  // Tapering toward the head.
  const position = geometry.attributes.position!;
  for (let i = 0; i < position.count; i++) position.setX(i, position.getX(i) * (1 - .1 * position.getY(i) / SH));
  geometry.translate(0, 0, -.13);
  geometry.computeVertexNormals();
  const body = new THREE.Mesh(geometry, [material, sideStoneMaterial()]);
  body.position.y = .34;
  body.castShadow = body.receiveShadow = true;
  group.add(body);
  // The plinth and the capital: slabs of the hall's stone.
  const surface = stoneSurface(12, { metres: 2.4 });
  const box = (w: number, d: number): [number, number][] => [[-w, -d], [w, -d], [w, d], [-w, d]];
  const blocks = new THREE.Mesh(slabs([
    { contour: box(.55, .42), top: .14, thickness: .14 },
    { contour: box(.45, .32), top: .34, thickness: .2 },
    { contour: box(.36, .23), top: SH + .42, thickness: .09 },
  ], seed, surface), builtStone(surface, { normal: 1.3 }));
  blocks.castShadow = blocks.receiveShadow = true;
  group.add(blocks);
  // The bowl of bronze.
  const profile = [[0, 0], [.12, 0], [.15, .03], [.24, .13], [.29, .2], [.3, .23], [.27, .235], [.21, .15], [.1, .1], [0, .1]].map(([x, y]) => new THREE.Vector2(x, y));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), metal);
  bowl.position.y = SH + .42;
  bowl.castShadow = true;
  group.add(bowl);
  const fire = ancestralFire(stage, seed * .37);
  fire.group.position.y = SH + .5;
  group.add(fire.group);
  return { group, fire };
}

// ---------- The shield ----------

const S = .026, FW = 1.4, FH = 2.3;
/** The shield's surface: domed toward the one who looks. */
const dome = (x: number, y: number) => Math.max(0, 1 - (x / .64) ** 2 - (y / 1.1) ** 2) ** .7 * .1;

let featherMap: THREE.Texture | undefined;
/** A huia feather: black with a sheen, its tip white. */
function featherTexture() {
  if (featherMap) return featherMap;
  const canvas = document.createElement('canvas');
  canvas.width = 96; canvas.height = 384;
  const g = canvas.getContext('2d')!, rand = random(91);
  g.clearRect(0, 0, 96, 384);
  // Barbs: fine strands slanting from the shaft, the vane widest in its middle.
  for (let y = 10; y < 376; y += 1.4) {
    const t = (y - 10) / 366, half = 40 * Math.sin(Math.min(1, t * 1.05) * Math.PI) ** .55 * (1 - t * .15);
    const white = t > .78 ? Math.min(1, (t - .78) / .05) : 0;
    for (const side of [-1, 1]) {
      if (rand() < .04) continue; // A split in the vane.
      const shade = 22 + rand() * 26, sheen = rand() * 30;
      const r = shade + (236 - shade) * white, gr = shade + sheen * .4 * (1 - white) + (232 - shade) * white, b = shade + sheen * (1 - white) + (222 - shade) * white;
      g.strokeStyle = `rgba(${r | 0}, ${gr | 0}, ${b | 0}, ${.85 + rand() * .15})`;
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(48, y);
      g.quadraticCurveTo(48 + side * half * .6, y + 3, 48 + side * half * (.9 + rand() * .1), y + 9 + rand() * 3);
      g.stroke();
    }
  }
  g.strokeStyle = '#2a2622'; g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(48, 0); g.lineTo(48, 372); g.stroke();
  featherMap = new THREE.CanvasTexture(canvas);
  featherMap.colorSpace = THREE.SRGBColorSpace;
  featherMap.anisotropy = 8;
  return featherMap;
}

function feather(stage: Stage, cord: THREE.Material, bead: THREE.Material) {
  const group = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(.12, .48, 1, 12);
  geometry.translate(0, -.24, 0);
  const position = geometry.attributes.position!;
  for (let i = 0; i < position.count; i++) position.setZ(i, Math.pow(position.getY(i), 2) * .3);
  geometry.computeVertexNormals();
  const vane = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: stage.keep(featherTexture().clone()), alphaTest: .35, side: THREE.DoubleSide, roughness: .55, metalness: .1 }));
  vane.position.y = -.07;
  vane.castShadow = true;
  // The quill bound with cord, a bead of jade above it.
  const binding = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .06, 8), cord);
  binding.position.y = -.05;
  const jade = new THREE.Mesh(new THREE.SphereGeometry(.022, 16, 12), bead);
  jade.position.y = -.005;
  group.add(vane, binding, jade);
  return group;
}

async function shield(stage: Stage) {
  const carve = createEngraver(FW, FH, { resolution: 420, seed: 211, palette: pounamu });
  const toCanvas = ([ex, ey]: Point): Point => [(ex - 50) * S + FW / 2, (ey - 50) * S + FH / 2];
  const outline = new Path2D();
  outline.addPath(new Path2D(karuiShieldPath), new DOMMatrix([S, 0, 0, S, FW / 2 - 50 * S, FH / 2 - 50 * S]));
  carve.shape(outline);
  // The teeth of the taniwha, all around between the rim and the inner line.
  const outer = cubicPath(karuiShieldOutline), inner = cubicPath(karuiShieldInner);
  const across = (t: number, k: number) => { const [ox, oy] = outer(t), [ix, iy] = inner(t); return toCanvas([ox + (ix - ox) * k, oy + (iy - oy) * k]); };
  const TEETH = 60, zigzag: Point[] = [];
  for (let i = 0; i < TEETH; i++) {
    const t0 = i / TEETH, t1 = (i + 1) / TEETH, middle = (i + .5) / TEETH;
    carve.plate(polygon([across(t0, .16), across(t1, .16), across(middle, .74)]), 1.1);
    zigzag.push(across(t0, .16), across(middle, .74));
  }
  zigzag.push(zigzag[0]!);
  carve.engrave(polyline(zigzag), .0055);
  carve.engrave(polyline(Array.from({ length: 241 }, (_, i) => across(i / 240, .06))), .006);
  // The emblem itself, its jade heart a real stone set above.
  carveEmblem(carve, FW / 2, FH / 2, S, { shield: false, gem: 'socket' });
  // Light polishing toward the heart.
  const g = carve.colour, polish = g.createRadialGradient(FW * .42, FH * .36, 0, FW * .42, FH * .36, .8);
  polish.addColorStop(0, 'rgba(140, 230, 200, .12)'); polish.addColorStop(1, 'rgba(140, 230, 200, 0)');
  g.fillStyle = polish;
  g.fillRect(0, 0, FW, FH);
  const maps = (await carve.buildAsync());
  const material = maps.material({ glowColour: JADE, glowIntensity: 0, normalScale: 1.25 });
  material.roughness = .5;
  const geometry = new THREE.PlaneGeometry(FW, FH, 140, 230);
  const position = geometry.attributes.position!;
  for (let i = 0; i < position.count; i++) position.setZ(i, dome(position.getX(i), position.getY(i)));
  geometry.computeVertexNormals();
  const group = new THREE.Group();
  const face = new THREE.Mesh(geometry, material);
  face.castShadow = face.receiveShadow = true;
  group.add(face);
  // Its body behind, and the rim of gold.
  const shape = new THREE.Shape(Array.from({ length: 240 }, (_, i) => { const [ex, ey] = outer(i / 240); return new THREE.Vector2((ex - 50) * S, (50 - ey) * S); }));
  const back = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .04, bevelEnabled: true, bevelThickness: .02, bevelSize: .015, bevelSegments: 3 }), woodMaterial(23, [52, 34, 24]));
  back.position.z = -.075;
  back.castShadow = true;
  const gold = goldMaterial(5, 0xd8aa5e, .34);
  const rimCurve = new THREE.CatmullRomCurve3(shape.getPoints().map(p => new THREE.Vector3(p.x, p.y, .006)), true);
  const rim = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 360, .03, 10, true), gold);
  rim.castShadow = true;
  group.add(back, rim);
  // The jade at its heart, in a bezel of gold.
  const heart = new THREE.Group();
  heart.position.set(0, (50 - 47) * S, dome(0, (50 - 47) * S) + .012);
  const gemMaterial = new THREE.MeshPhysicalMaterial({ color: 0x1d8f70, emissive: JADE, emissiveIntensity: .3, roughness: .1, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, flatShading: true });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), gemMaterial);
  gem.scale.set(.085, .15, .045);
  const bezelShape = new THREE.Shape([[0, .19], [.112, 0], [0, -.19], [-.112, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  bezelShape.holes.push(new THREE.Path([[0, .155], [-.088, 0], [0, -.155], [.088, 0]].map(([x, y]) => new THREE.Vector2(x, y))));
  const bezel = new THREE.Mesh(new THREE.ExtrudeGeometry(bezelShape, { depth: .02, bevelEnabled: true, bevelThickness: .006, bevelSize: .006, bevelSegments: 2 }), gold);
  bezel.position.z = -.012;
  heart.add(gem, bezel);
  group.add(heart);
  // Two huia feathers hanging from its flanks, on rings of gold.
  const cord = new THREE.MeshStandardMaterial({ color: 0x7a1e14, roughness: .9 });
  const bead = new THREE.MeshPhysicalMaterial({ color: 0x2aa682, roughness: .2, clearcoat: 1 });
  const feathers: THREE.Group[] = [];
  for (const t of [.38, .62]) {
    const [ex, ey] = outer(t);
    const x = (ex - 50) * S + (t < .5 ? .015 : -.015), y = (50 - ey) * S;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.025, .006, 8, 20), gold);
    ring.position.set(x, y, .02);
    const hanging = feather(stage, cord, bead);
    hanging.position.set(x, y - .02, .03);
    group.add(ring, hanging);
    feathers.push(hanging);
  }
  return { group, material, gemMaterial, heart, feathers };
}

/** The cradle of bronze the shield rests in, on its plinth with a carved band. */
async function plinth(stage: Stage, bronze: THREE.Material) {
  const group = new THREE.Group();
  const surface = stoneSurface(12, { metres: 2.4 });
  const box = (x: number, z0: number, z1: number): [number, number][] => [[-x, z0], [x, z0], [x, z1], [-x, z1]];
  const blocks = new THREE.Mesh(slabs([
    { contour: box(.98, -.9, .2), top: .16, thickness: .16 },
    { contour: box(.74, -.74, .02), top: .52, thickness: .36 },
  ], 51, surface), builtStone(surface, { normal: 1.3 }));
  blocks.castShadow = blocks.receiveShadow = true;
  group.add(blocks);
  // The band carved in its face: korus running toward an emblem.
  const BW = 1.3, BH = .26;
  const carve = createEngraver(BW, BH, { resolution: 360, seed: 77, palette: stelePalette });
  carve.shape(rect(.01, .01, BW - .02, BH - .02));
  carve.engrave(rect(.035, .035, BW - .07, BH - .07), .005);
  carveEmblem(carve, BW / 2, BH / 2, .0024);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const x = BW / 2 + side * (.2 + k * .115);
      carve.engrave(polyline(koru(x, BH / 2, .042, 1.5, k % 2 ? 1 : -1, k % 2 ? 0 : Math.PI)), .005);
    }
  }
  carve.crack(cracks(78, 2, [0, 0, BW, BH], .12), .004);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), (await carve.buildAsync()).material({ glowColour: JADE, glowIntensity: 0 }));
  band.position.set(0, .34, .025);
  group.add(band);
  // Two prongs of bronze that hold the foot of the shield.
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * .1, .5, -.34), new THREE.Vector3(side * .2, .6, -.3), new THREE.Vector3(side * .3, .76, -.2), new THREE.Vector3(side * .33, .86, -.1),
    ]);
    const prong = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .028, 10, false), bronze);
    prong.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.045, 16, 12), bronze);
    knob.position.set(side * .33, .87, -.1);
    group.add(prong, knob);
  }
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(.16, .2, .06, 24), bronze);
  socket.position.set(0, .55, -.32);
  group.add(socket);
  return { group, band: band.material as THREE.MeshStandardMaterial };
}

// ---------- The threads of the ancestors ----------

/** A thread of light from `from` to `to`, drawn in the vertex shader from its bezier. */
function thread() {
  const SEGMENTS = 96;
  const geometry = new THREE.BufferGeometry();
  const t = new Float32Array((SEGMENTS + 1) * 2), side = new Float32Array((SEGMENTS + 1) * 2), index: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    t[i * 2] = t[i * 2 + 1] = i / SEGMENTS;
    side[i * 2] = -1; side[i * 2 + 1] = 1;
    if (i < SEGMENTS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEGMENTS + 1) * 6), 3));
  geometry.setAttribute('t', new THREE.BufferAttribute(t, 1));
  geometry.setAttribute('side', new THREE.BufferAttribute(side, 1));
  geometry.setIndex(index);
  const uniforms = {
    uP0: { value: new THREE.Vector3() }, uP1: { value: new THREE.Vector3() }, uP2: { value: new THREE.Vector3() }, uP3: { value: new THREE.Vector3() },
    uTime: { value: 0 }, uLevel: { value: 0 }, uReach: { value: 0 }, uSeed: { value: Math.random() * 10 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float t; attribute float side;
      uniform vec3 uP0, uP1, uP2, uP3; uniform float uTime, uSeed;
      varying float vT; varying float vSide;
      vec3 bezier(float s) { float m = 1.0 - s; return m * m * m * uP0 + 3.0 * m * m * s * uP1 + 3.0 * m * s * s * uP2 + s * s * s * uP3; }
      void main() {
        vT = t; vSide = side;
        vec4 here = viewMatrix * vec4(bezier(t), 1.0);
        vec4 ahead = viewMatrix * vec4(bezier(min(1.0, t + 0.01)), 1.0), behind = viewMatrix * vec4(bezier(max(0.0, t - 0.01)), 1.0);
        vec2 along = normalize(ahead.xy - behind.xy), across = vec2(-along.y, along.x);
        // The spirit winds as it runs; the thread is thinnest at its ends.
        float ends = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.9, t);
        here.xy += across * (sin(t * 13.0 - uTime * 3.2 + uSeed) * 0.05 * ends + side * (0.012 + 0.014 * ends));
        gl_Position = projectionMatrix * here;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLevel, uReach, uSeed;
      varying float vT; varying float vSide;
      void main() {
        if (vT > uReach) discard;
        float core = pow(1.0 - abs(vSide), 1.6);
        float flow = 0.3 + 0.7 * pow(0.5 + 0.5 * sin(vT * 22.0 - uTime * 6.0 + uSeed), 8.0);
        float tip = exp(-pow((vT - uReach) * 22.0, 2.0)) * step(uReach, 0.995) * 2.5;
        float glow = core * uLevel * (flow * 0.9 + tip) * smoothstep(0.0, 0.05, vT);
        gl_FragColor = vec4(mix(vec3(0.25, 0.95, 0.72), vec3(0.85, 1.0, 0.95), core * 0.6) * glow, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// ---------- The ward ----------

const wardVertex = /* glsl */ `
  attribute vec3 centre; attribute vec3 bary; attribute vec2 rest; attribute float seed; attribute vec2 cornerA, cornerB, cornerC;
  uniform float uBuild, uBreak, uCrack, uReach, uTime; uniform vec3 uOrigin; uniform vec2 uImpact;
  varying vec3 vBary; varying vec2 vRest, vA, vB, vC; varying float vSeed, vAppear, vHeat, vGone;
  mat3 turn(vec3 axis, float angle) {
    axis = normalize(axis);
    float s = sin(angle), c = cos(angle), o = 1.0 - c;
    return mat3(o * axis.x * axis.x + c, o * axis.x * axis.y + axis.z * s, o * axis.z * axis.x - axis.y * s,
                o * axis.x * axis.y - axis.z * s, o * axis.y * axis.y + c, o * axis.y * axis.z + axis.x * s,
                o * axis.z * axis.x + axis.y * s, o * axis.y * axis.z - axis.x * s, o * axis.z * axis.z + c);
  }
  void main() {
    vBary = bary; vRest = rest; vSeed = seed; vA = cornerA; vB = cornerB; vC = cornerC;
    // Cast: each shard flies from the shield's heart to its place, the nearest first, until the
    // lattice fills the whole view.
    float appear = clamp((uBuild * 1.08 - min(1.0, length(centre.xy - uOrigin.xy) / uReach) * 0.78 - seed * 0.04) / 0.26, 0.0, 1.0);
    float a = 1.0 - pow(1.0 - appear, 3.0);
    vec3 local = turn(vec3(sin(seed * 41.0), cos(seed * 23.0), 0.6), (1.0 - a) * 2.8) * ((position - centre) * mix(0.05, 1.0, a));
    vec3 at = mix(uOrigin, centre, a);
    at.z += sin(a * 3.14159) * 0.8;
    // A blow: the lattice burns from the point struck, then flies apart toward the one who looks.
    float far = length(centre.xy - uImpact);
    vHeat = clamp((uCrack * 9.0 - far) / 0.6, 0.0, 1.0);
    float gone = clamp((uBreak - far / 9.0 * 0.35) / 0.65, 0.0, 1.0);
    vec2 away = centre.xy - uImpact;
    at += vec3(away / max(0.25, length(away)) * (0.8 + seed * 1.6), 1.0 + seed * 2.4) * gone + vec3(0.0, -4.5, 0.0) * gone * gone;
    local = turn(vec3(cos(seed * 17.0), sin(seed * 29.0), 0.4), gone * (3.0 + seed * 9.0)) * local * (1.0 - gone * 0.45);
    vAppear = appear; vGone = gone;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(at + local, 1.0);
  }`;

const wardFragment = /* glsl */ `
  uniform float uTime, uLevel, uCalm; uniform vec2 uHalf, uView; uniform vec3 uJade, uPale, uRed;
  varying vec3 vBary; varying vec2 vRest, vA, vB, vC; varying float vSeed, vAppear, vHeat, vGone;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    vec2 p = vRest;
    // The lattice: the teeth of the taniwha, edge to edge.
    float e = min(min(vBary.x, vBary.y), vBary.z);
    float fw = fwidth(e);
    float line = 1.0 - smoothstep(fw * 0.5, fw * 1.6, e);
    // Each stroke its own: found by the middle of the edge it belongs to (the same for the two cells
    // that share it), and each knot by its place.
    vec2 middle = vBary.x <= vBary.y && vBary.x <= vBary.z ? vB + vC : vBary.y <= vBary.z ? vA + vC : vA + vB;
    vec2 key = floor(middle * 40.0 + 0.5);
    float id = hash(key), id2 = hash(key + 17.0);
    vec2 knot = vBary.x >= vBary.y && vBary.x >= vBary.z ? vA : vBary.y >= vBary.z ? vB : vC;
    float knotId = hash(floor(knot * 40.0 + 0.5) + 5.0);
    float node = smoothstep(0.9, 0.985, max(max(vBary.x, vBary.y), vBary.z));
    // Most strokes barely there, a few stronger, each breathing at its own pace.
    float presence = mix(0.06, 1.0, pow(id, 3.0)) * (0.5 + 0.5 * sin(uTime * (0.3 + id2 * 1.2) + id * 40.0));
    float knotPresence = pow(knotId, 4.0) * (0.5 + 0.5 * sin(uTime * (0.5 + knotId) + knotId * 30.0));
    // Freshly cast, it blazes; then it calms to a veil you barely see.
    float blaze = line * (0.12 + 0.3 * presence) + node * (0.12 + knotPresence * 0.3) + 0.012;
    float cloud = noise(p * 0.42 + vec2(uTime * 0.16, sin(uTime * 0.05) * 0.6)) * 0.6 + noise(p * 0.9 + vec2(-uTime * 0.23, uTime * 0.04)) * 0.4;
    float energy = smoothstep(0.5, 0.86, cloud);
    float edge = max(smoothstep(uView.x * 0.55, uView.x, abs(p.x)), smoothstep(uView.y * 0.5, uView.y, abs(p.y)));
    float calm = line * presence * (0.018 + energy * 0.09 + edge * 0.03) + node * knotPresence * (0.03 + energy * 0.1) + energy * 0.004;
    float glow = mix(blaze, calm, uCalm);
    float forming = vAppear * (1.0 - vAppear) * 4.0;
    glow += forming * (line * 0.9 + 0.06);
    vec3 colour = mix(uJade, uPale, clamp(forming * 0.6 + knotPresence * node * 0.6 + (1.0 - uCalm) * line * 0.3, 0.0, 1.0));
    colour = mix(colour, uRed, vHeat);
    glow += vHeat * (line * 1.4 + node * 0.7 + 0.1);
    // Past the edges of the view it fades, never showing its border.
    float border = smoothstep(0.0, 1.2, min(uHalf.x - abs(p.x), uHalf.y - abs(p.y)));
    glow *= smoothstep(0.0, 0.2, vAppear) * uLevel * (1.0 - vGone) * border;
    if (glow < 0.002) discard;
    gl_FragColor = vec4(colour * glow * (1.0 + vHeat * 0.6), 1.0);
  }`;

/** The ward the Karui casts toward the one who looks: a lattice of light over the whole view. */
function ward() {
  // Wide enough to fill the view from the farthest the camera stands, on the widest screens.
  const HALF: Point = [8.5, 4.2], SIDE = .2;
  const bend = (x: number, y: number) => -(x * x * .012 + y * y * .01);
  const h = SIDE * Math.sqrt(3) / 2, rows = Math.ceil(2 * HALF[1] / h) + 1, cols = Math.ceil(2 * HALF[0] / SIDE) + 2;
  const at = (r: number, c: number): Point => [-HALF[0] - SIDE + c * SIDE + (r % 2) * SIDE / 2, -HALF[1] + r * h];
  const triangles: Point[][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r % 2 === 0) triangles.push([at(r, c), at(r, c + 1), at(r + 1, c)], [at(r, c + 1), at(r + 1, c + 1), at(r + 1, c)]);
      else triangles.push([at(r, c), at(r, c + 1), at(r + 1, c + 1)], [at(r, c), at(r + 1, c + 1), at(r + 1, c)]);
    }
  }
  const n = triangles.length * 3, rand = random(77);
  const position = new Float32Array(n * 3), centre = new Float32Array(n * 3), bary = new Float32Array(n * 3), rest = new Float32Array(n * 2), seed = new Float32Array(n);
  const cornerOf = [0, 1, 2].map(() => new Float32Array(n * 2));
  const corners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  triangles.forEach((points, k) => {
    const cx = (points[0]![0] + points[1]![0] + points[2]![0]) / 3, cy = (points[0]![1] + points[1]![1] + points[2]![1]) / 3, s = rand();
    points.forEach(([x, y], v) => {
      const i = k * 3 + v;
      position.set([x, y, bend(x, y)], i * 3);
      centre.set([cx, cy, bend(cx, cy)], i * 3);
      bary.set(corners[v]!, i * 3);
      rest.set([x, y], i * 2);
      for (let q = 0; q < 3; q++) cornerOf[q]!.set(points[q]!, i * 2);
      seed[i] = s;
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('centre', new THREE.BufferAttribute(centre, 3));
  geometry.setAttribute('bary', new THREE.BufferAttribute(bary, 3));
  geometry.setAttribute('rest', new THREE.BufferAttribute(rest, 2));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  ['cornerA', 'cornerB', 'cornerC'].forEach((name, q) => geometry.setAttribute(name, new THREE.BufferAttribute(cornerOf[q]!, 2)));
  const uniforms = {
    uTime: { value: 0 }, uLevel: { value: 0 }, uCalm: { value: 0 }, uBuild: { value: 0 }, uBreak: { value: 0 }, uCrack: { value: 0 },
    uReach: { value: Math.hypot(...HALF) }, uHalf: { value: new THREE.Vector2(...HALF) }, uView: { value: new THREE.Vector2(4.3, 2.4) },
    uOrigin: { value: new THREE.Vector3() }, uImpact: { value: new THREE.Vector2() },
    uJade: { value: JADE.clone() }, uPale: { value: PALE.clone() }, uRed: { value: BLOOD.clone() },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: wardVertex, fragmentShader: wardFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return { mesh, uniforms };
}

export async function createKarui(canvas: HTMLCanvasElement) {
  const stage = createStage(canvas, { fov: 30, bloom: .8 });
  await prepareStone();
  const { scene } = stage;
  stage.frame([0, 3, 13.2], [0, 2.05, 0]);
  scene.fog = new THREE.Fog(0x050304, 12, 26);
  scene.background = new THREE.Color(0x050304);
  keyLight(stage, [0, 1.8, 0], 44);
  await masonryWall(stage, { width: 26, height: 9, z: -2.4, frieze: 6.6, seed: 18, soot: [-4.6, 4.6] });
  await slabFloor(stage, { from: -2.6, seed: 36 });
  torches(stage, [[-4.6, 3.1, -2.25], [4.6, 3.1, -2.25]]);
  const bronze = bronzeMaterial(14);

  // The two stelae, either side, turned a little toward the shield.
  const steleMaps = await steleCarving();
  const steleMaterial = place(steleMaps.material({ glowColour: JADE, glowIntensity: 0, normalScale: 1.4 }), -SW / 2, 0, SW, SH);
  // The geometry draws the outline: the face is whole to its edges.
  steleMaterial.alphaTest = 0;
  const rise = climbing(steleMaterial, .12);
  const stelae = [-1, 1].map((side, index) => {
    const built = stele(stage, steleMaterial, bronze, 300 + index * 17);
    built.group.position.set(side * 2.55, 0, -1.05);
    built.group.rotation.y = -side * .2;
    built.group.userData.action = 'raise';
    scene.add(built.group);
    return built;
  });

  // The plinth, its cradle, and the shield resting in it.
  const base = await plinth(stage, bronze);
  base.group.position.z = -.25;
  scene.add(base.group);
  const guard = await shield(stage);
  const rest = { y: 1.62, z: -.5, tilt: -.14 }, lifted = { y: 2.45, z: .2, tilt: 0 };
  guard.group.position.set(0, rest.y, rest.z);
  guard.group.rotation.x = rest.tilt;
  guard.group.userData.action = 'raise';
  scene.add(guard.group);

  // The threads from the fires to the shield.
  const threads = stelae.map(() => thread());
  for (const { mesh } of threads) scene.add(mesh);

  // The ward, between the hall and the one who looks.
  const veil = ward();
  const wardGroup = new THREE.Group();
  wardGroup.position.set(0, 2.45, 4.3);
  wardGroup.lookAt(0, 3, 13.2);
  wardGroup.add(veil.mesh);
  scene.add(wardGroup);
  const wardLight = new THREE.PointLight(JADE, 0, 11, 1.4);
  wardLight.position.set(0, 2.3, 3.2);
  scene.add(wardLight);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.keep(glowTexture(128)), color: BLOOD, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  flash.scale.set(1.6, 1.6, 1);
  wardGroup.add(flash);
  const blowLight = new THREE.PointLight(BLOOD, 0, 10, 1.4);
  scene.add(blowLight);

  let raised = false, busy = false, lift = 0, glow = 0, fall = 0;
  const heart = new THREE.Vector3(), from = new THREE.Vector3(), local = new THREE.Vector3();
  stage.onTick((time, delta) => {
    // The shield between its cradle and its height, breathing when awake; a small bounce when it falls back.
    const bounce = fall > 0 ? Math.sin(fall * Math.PI * 3) * (1 - fall) * .06 : 0;
    guard.group.position.set(0, rest.y + (lifted.y - rest.y) * lift + Math.sin(time * 1.1) * .035 * lift + bounce, rest.z + (lifted.z - rest.z) * lift);
    guard.group.rotation.x = rest.tilt * (1 - lift) + Math.sin(time * .7) * .02 * lift;
    guard.group.rotation.y = Math.sin(time * .45) * .07 * lift;
    guard.material.emissiveIntensity = glow * (1.5 + Math.sin(time * 2.1) * .25);
    guard.gemMaterial.emissiveIntensity = .3 + glow * (2.4 + Math.sin(time * 2.1) * .4);
    base.band.emissiveIntensity = glow * 1.2;
    steleMaterial.emissiveIntensity = 1.8 + Math.sin(time * 1.6) * .25;
    for (const [k, hanging] of guard.feathers.entries()) hanging.rotation.z = Math.sin(time * 1.2 + k * 2) * .05 * (.3 + lift) + bounce * (k ? -2 : 2);
    // The threads follow the shield.
    guard.heart.getWorldPosition(heart);
    for (const [k, { uniforms }] of threads.entries()) {
      const fire = stelae[k]!.fire.group;
      fire.getWorldPosition(from);
      from.y += .35;
      const side = k ? 1 : -1;
      uniforms.uP0.value.copy(from);
      uniforms.uP1.value.set(from.x - side * .2, from.y + 1.1, from.z + .6);
      uniforms.uP2.value.set(heart.x + side * 1.1, heart.y + 1.2, heart.z + .5);
      uniforms.uP3.value.copy(heart);
      uniforms.uTime.value = time;
    }
    // The ward is cast from the shield's heart.
    veil.uniforms.uTime.value = time;
    veil.uniforms.uOrigin.value.copy(wardGroup.worldToLocal(local.copy(heart)));
    veil.mesh.visible = veil.uniforms.uLevel.value > 0;
    wardLight.intensity = veil.uniforms.uLevel.value * (1 - veil.uniforms.uBreak.value) * Math.min(1, veil.uniforms.uBuild.value * 1.5) * (1 - veil.uniforms.uCalm.value * .65) * (3 + Math.sin(time * 1.3) * .4);
    // What the view shows of it, for its brighter edges.
    const camera = stage.camera as THREE.PerspectiveCamera, half = camera.position.distanceTo(wardGroup.position) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    veil.uniforms.uView.value.set(half * camera.aspect, half);
    if (fall > 0) fall = Math.min(1, fall + delta * 1.4);
  });

  async function raise() {
    if (raised || busy) return;
    busy = true;
    fall = 0;
    // The jade climbs the stelae; the fires of the ancestors light at their heads.
    stage.shake(.15);
    await tween(stage, 1.7, t => { rise.uRise.value = t; }, ease.inOut);
    await tween(stage, .7, t => { for (const { fire } of stelae) fire.uniforms.uPower.value = t; }, ease.out);
    // Their spirit runs to the shield, which wakes and rises from its cradle.
    await tween(stage, .8, t => { for (const { uniforms } of threads) { uniforms.uReach.value = t; uniforms.uLevel.value = 1; } }, ease.inOut);
    await tween(stage, 1.5, t => { lift = t; glow = Math.min(1, t * 1.6); }, ease.inOut);
    // The ward: shards fly from the shield and lock into place before the one who looks.
    veil.uniforms.uLevel.value = 1;
    veil.uniforms.uCalm.value = 0;
    await tween(stage, 2.2, t => { veil.uniforms.uBuild.value = t; }, t => t);
    stage.shake(.25);
    // Then it calms to a veil, alive with energy.
    await tween(stage, 2.4, t => { veil.uniforms.uCalm.value = t; }, ease.inOut);
    raised = true;
    busy = false;
  }

  /** The shield already up, at once: a page opened while the ward still holds plays nothing. */
  function standRaised() {
    if (busy) return;
    raised = true;
    fall = 0;
    lift = glow = 1;
    rise.uRise.value = 1;
    for (const { fire } of stelae) fire.uniforms.uPower.value = 1;
    for (const { uniforms } of threads) { uniforms.uReach.value = 1; uniforms.uLevel.value = 1; }
    veil.uniforms.uLevel.value = veil.uniforms.uBuild.value = veil.uniforms.uCalm.value = 1;
    veil.uniforms.uBreak.value = veil.uniforms.uCrack.value = 0;
  }

  async function strike() {
    if (busy) return;
    if (!raised) await raise();
    busy = true;
    const rand = Math.random;
    const impact = new THREE.Vector2((rand() < .5 ? -1 : 1) * (.6 + rand() * 1.4), -.2 + rand() * 1.2);
    veil.uniforms.uImpact.value.copy(impact);
    flash.position.set(impact.x, impact.y, .1);
    blowLight.position.copy(wardGroup.localToWorld(new THREE.Vector3(impact.x, impact.y, .5)));
    stage.shake(1.2);
    // The lattice burns from the point struck...
    await tween(stage, .38, t => {
      veil.uniforms.uCrack.value = t;
      flash.material.opacity = 1 - t * .4;
      blowLight.intensity = 30 * (1 - t * .3);
    }, ease.out);
    // ...then flies apart; the threads snap, the shield falls back, the fires go out.
    for (const { uniforms } of threads) uniforms.uLevel.value = 0;
    await tween(stage, 1.7, t => {
      veil.uniforms.uBreak.value = t;
      flash.material.opacity = .6 * (1 - Math.min(1, t * 3));
      blowLight.intensity = 21 * (1 - Math.min(1, t * 2));
      lift = 1 - ease.in(Math.min(1, t * 1.8));
      if (lift <= 0 && !fall) fall = .001;
      glow = 1 - t;
      for (const { fire } of stelae) fire.uniforms.uPower.value = 1 - Math.min(1, t * 1.4);
      rise.uRise.value = 1 - t;
    }, t => t);
    reset(true);
  }

  function reset(force = false) {
    if (busy && !force) return;
    raised = busy = false;
    lift = glow = fall = 0;
    rise.uRise.value = 0;
    for (const { fire } of stelae) fire.uniforms.uPower.value = 0;
    for (const { uniforms } of threads) { uniforms.uLevel.value = 0; uniforms.uReach.value = 0; }
    veil.uniforms.uLevel.value = veil.uniforms.uBuild.value = veil.uniforms.uBreak.value = veil.uniforms.uCrack.value = veil.uniforms.uCalm.value = 0;
    flash.material.opacity = 0;
    blowLight.intensity = 0;
  }

  await stage.compile();
  await wait(stage, .05);
  return {
    stage,
    act(name: string) {
      if (name === 'raise') return raise();
      if (name === 'raised') return standRaised();
      if (name === 'strike') return strike();
      // A shield that broke while the player was away: it stands as they left it, then shatters.
      if (name === 'shatter') { standRaised(); return strike(); }
      if (name === 'reset') return reset();
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
