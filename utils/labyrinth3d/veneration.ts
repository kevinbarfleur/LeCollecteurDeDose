import * as THREE from 'three';
import { emblems } from '~/utils/ascendancyEmblems';
import { altarPalette, chamfered, circle, createEngraver, cracks, glyph, polyline, rect, type Palette } from '~/utils/labyrinth3d/carving';
import { keyLight, masonryWall, sideStoneMaterial, slabFloor, prepareStone } from '~/utils/labyrinth3d/hall';
import { bronzeMaterial } from '~/utils/labyrinth3d/materials';
import { builtStone, grime, grimeCanvas, random, slabs, stoneSurface } from '~/utils/labyrinth3d/masonry';
import { torch } from '~/utils/labyrinth3d/torch';
import { createStage, glowTexture, motes, wait, type Stage } from '~/utils/labyrinth3d/stage';

// The Vaal Priest's hall: the altar of veneration. A stepped altar of dark stone, carved like
// the Altar of the site, the mask of the high priest on its face, runes of blood either side,
// blood run down from its table. Two horns of black bronze rise from the table and hold up, without
// touching it, a single Vaal Orb (the site's own picture of it, facing the one who looks) that
// floats and turns a little in its sleep. From the vault, out of sight, a red beam falls on it:
// it lights the orb from above, throws its shadow on the table, and beats slowly, like a heart.
// Candles of red and black wax, burnt down, crowd the steps: the faithful are never far.
// Nothing to handle here: the Priest's power acts at the Altar.

const RED = new THREE.Color(0xff2a18);
const vaalPalette: Palette = { ...altarPalette, dark: '#1d1514', mid: '#332622', gem: '#ff3a24', warm: '#8a3a2c' };

// The altar, its centre on the floor at (0, Z).
const Z = -.7;
const STEPS = [
  { x: 2.45, back: -1.9, front: 1.3, top: .2 },
  { x: 1.9, back: -1.6, front: .9, top: .4 },
  { x: 1.4, back: -1.3, front: .5, top: .6 },
];
const BODY = { width: 1.64, height: 1.06, depth: 1.02, bottom: .6 };
const TABLE = { x: 1.02, back: Z - .72, front: Z + .55, top: BODY.bottom + BODY.height + .18 };
const ORB = { y: TABLE.top + 1.16, width: 1.24 };

/** The heartbeat of the beam: two knocks, then a rest. */
function beat(time: number) {
  const p = time % 1.9;
  return Math.exp(-(((p - .05) / .08) ** 2)) + .55 * Math.exp(-(((p - .32) / .1) ** 2));
}

/** The mask of the Vaal high priest carved at (x, y), `scale` units per emblem unit. */
function carveMask(carve: ReturnType<typeof createEngraver>, x: number, y: number, scale: number) {
  const matrix = new DOMMatrix([scale, 0, 0, scale, x - 50 * scale, y - 50 * scale]);
  const path = (d: string) => { const p = new Path2D(); p.addPath(new Path2D(d), matrix); return p; };
  const width = scale * .62;
  for (const layer of emblems.vaal_priest) {
    const shape = path(layer.d);
    if (layer.kind === 'plate') { carve.plate(shape, layer.fine ? .7 : 1.2); carve.engrave(shape, width * .7); }
    else if (layer.kind === 'gem') { carve.engrave(shape, width * .5); carve.gem(shape); }
    else carve.engrave(shape, layer.fine ? width * .7 : width);
  }
}

/** The face of the altar: the mask in a sunk panel, columns of blood runes, the blood run down. */
function altarFace() {
  const { width: W, height: H } = BODY;
  const carve = createEngraver(W, H, { resolution: 420, seed: 610, palette: vaalPalette });
  carve.shape(rect(0, 0, W, H));
  carve.engrave(chamfered(.035, .035, W - .07, H - .07, .05), .006);
  carve.socket(chamfered(.32, .1, W - .64, H - .2, .06), 1.1);
  carve.engrave(chamfered(.32, .1, W - .64, H - .2, .06), .005);
  carveMask(carve, W / 2, H / 2 + .01, .0092);
  // The steps of the pyramid either side of the panel, and a column of blood runes in each.
  for (const side of [-1, 1]) {
    const cx = side < 0 ? .17 : W - .17;
    for (let k = 0; k < 4; k++) carve.glowLine(glyph(k * 3 + (side < 0 ? 1 : 4), cx, .24 + k * .19, .085, (k % 2 - .5) * .12), .0055);
    carve.engrave(polyline([[cx - .09, .12], [cx - .09, H - .12]]), .004);
    carve.engrave(polyline([[cx + .09, .12], [cx + .09, H - .12]]), .004);
  }
  // A band of chevrons under the table.
  for (let x = .1; x < W - .08; x += .07) carve.line(polyline([[x, .055], [x + .035, .08], [x + .07, .055]]), .004);
  carve.crack(cracks(611, 6, [0, 0, W, H], .3), .004);
  // The blood: run down from the table in drips, darker where it dried, a wash under the edge.
  const g = carve.colour, rand = random(612);
  const wash = g.createLinearGradient(0, 0, 0, .3);
  wash.addColorStop(0, 'rgba(58, 5, 4, .7)'); wash.addColorStop(1, 'rgba(58, 5, 4, 0)');
  g.fillStyle = wash;
  g.fillRect(.25, 0, W - .5, .3);
  for (let k = 0; k < 26; k++) {
    const x = .2 + rand() * (W - .4), length = .08 + rand() ** 1.6 * (H * .85), width = .008 + rand() * .014;
    const drip = g.createLinearGradient(0, 0, 0, length);
    const shade = 40 + rand() * 40;
    drip.addColorStop(0, `rgba(${shade + 20}, 4, 3, .9)`); drip.addColorStop(.85, `rgba(${shade}, 3, 2, .85)`); drip.addColorStop(1, `rgba(${shade}, 3, 2, .4)`);
    g.fillStyle = drip;
    g.beginPath();
    g.moveTo(x - width, 0);
    let wander = 0;
    for (let y = 0; y <= length; y += .02) { wander += (rand() - .5) * .004; g.lineTo(x - width * (1 - y / length * .4) + wander, y); }
    g.arc(x + wander, length, width * .85, Math.PI, 0, true);
    for (let y = length; y >= 0; y -= .02) g.lineTo(x + width * (1 - y / length * .4) + wander * (y / length), y);
    g.closePath();
    g.fill();
  }
  return carve.buildAsync();
}

/** The ring carved in the table under the orb: runes of blood around the spiral of the Vaal. */
function tableRing() {
  const S = 1.1, c = S / 2;
  const carve = createEngraver(S, S, { resolution: 380, seed: 640, palette: vaalPalette });
  carve.shape(circle(c, c, .52));
  carve.engrave(circle(c, c, .5), .006);
  carve.engrave(circle(c, c, .38), .005);
  for (let k = 0; k < 14; k++) {
    const a = k / 14 * Math.PI * 2;
    carve.glowLine(glyph(k * 5 + 2, c + Math.cos(a) * .44, c + Math.sin(a) * .44, .07, a + Math.PI / 2), .005);
  }
  // The spiral at the heart.
  const spiral: [number, number][] = [];
  for (let k = 0; k <= 120; k++) { const t = k / 120, a = t * Math.PI * 5.2, r = .02 + t * .27; spiral.push([c + Math.cos(a) * r, c + Math.sin(a) * r]); }
  carve.glowLine(polyline(spiral), .007);
  carve.crack(cracks(641, 3, [0, 0, S, S], .2), .004);
  return carve.buildAsync();
}

/** A tube that thins to a point: a horn. */
function horn(curve: THREE.Curve<THREE.Vector3>, radius: number) {
  const tubular = 48, radial = 14;
  const geometry = new THREE.TubeGeometry(curve, tubular, radius, radial, false);
  const position = geometry.attributes.position!, centre = new THREE.Vector3(), point = new THREE.Vector3();
  for (let ring = 0; ring <= tubular; ring++) {
    const t = ring / tubular;
    curve.getPointAt(t, centre);
    const taper = (1 - t) ** .8 * .92 + .08;
    for (let k = 0; k <= radial; k++) {
      const i = ring * (radial + 1) + k;
      point.fromBufferAttribute(position, i).sub(centre).multiplyScalar(taper).add(centre);
      position.setXYZ(i, point.x, point.y, point.z);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

// ---------- The beam ----------

const beamVertex = /* glsl */ `
  varying vec2 vUv; varying vec3 vNormalView; varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vView = normalize(-view.xyz);
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * view;
  }`;
const beamFragment = /* glsl */ `
  uniform vec3 uColour; uniform float uTime, uLevel, uBeat, uSeed, uGrain;
  varying vec2 vUv; varying vec3 vNormalView; varying vec3 vView;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.07; a *= 0.5; } return v; }
  void main() {
    // Seen through its middle the beam is thick; at its edges, thin.
    float body = pow(abs(dot(vNormalView, vView)), 2.8);
    // Streaks that run down it, slowly, and a finer grain.
    float around = vUv.x * 6.2831;
    vec2 ring = vec2(cos(around), sin(around)) * uGrain;
    float streaks = fbm(vec2(ring.x + uSeed, ring.y + vUv.y * 2.2 + uTime * 0.28));
    float fine = fbm(vec2(ring.x * 3.0 - uSeed, ring.y * 3.0 + vUv.y * 9.0 + uTime * 0.9));
    float matter = 0.25 + pow(streaks, 2.2) * 1.9 + (fine - 0.5) * 0.3;
    // Softly born where it meets the table; fading into the dark of the vault.
    float foot = smoothstep(0.0, 0.025, vUv.y), vault = 1.0 - smoothstep(0.55, 1.0, vUv.y) * 0.6;
    float light = body * matter * foot * vault * uLevel * (1.0 + uBeat * 0.22);
    vec3 colour = mix(uColour, vec3(1.0, 0.22, 0.14) * length(uColour), clamp(light * 0.5, 0.0, 0.5));
    gl_FragColor = vec4(colour * light, 1.0);
  }`;

function beam(stage: Stage, top: number, bottom: number) {
  const length = top - bottom;
  const time = { value: 0 }, level = { value: 1 }, pulse = { value: 0 };
  const sheet = (radiusTop: number, radiusBottom: number, strength: number, seed: number, grain: number) => {
    const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 64, 1, true);
    geometry.translate(0, length / 2, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: { uColour: { value: RED.clone().multiplyScalar(strength) }, uTime: time, uLevel: level, uBeat: pulse, uSeed: { value: seed }, uGrain: { value: grain } },
      vertexShader: beamVertex, fragmentShader: beamFragment, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 4;
    return mesh;
  };
  const group = new THREE.Group();
  group.position.y = bottom;
  // A broad haze, the beam itself, and a thin core.
  group.add(sheet(.72, 1.08, .09, 3, 1.6), sheet(.42, .64, .2, 11, 2.4), sheet(.11, .17, .4, 23, 3.2));
  stage.scene.add(group);
  return { group, time, level, pulse };
}

// ---------- The orb ----------

const orbVertex = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const orbFragment = /* glsl, wording-ignore: shader code */ `
  uniform sampler2D uMap; uniform vec3 uRed; uniform float uBeat, uLevel;
  varying vec2 vUv;
  void main() {
    vec4 picture = texture2D(uMap, vUv);
    if (picture.a < 0.5) discard;
    // The light falls from above: what has nothing above it catches the beam on its rim.
    float open = 0.0, under = 0.0;
    for (int k = 1; k <= 5; k++) {
      open += 1.0 - texture2D(uMap, vUv + vec2(0.0, float(k) * 0.011)).a;
      under += 1.0 - texture2D(uMap, vUv - vec2(0.0, float(k) * 0.011)).a;
    }
    open /= 5.0; under /= 5.0;
    float high = smoothstep(0.1, 0.95, vUv.y);
    vec3 colour = picture.rgb * mix(vec3(0.5, 0.4, 0.38), vec3(1.15, 0.95, 0.9), high * (0.55 + 0.45 * uLevel));
    colour += uRed * open * (1.2 + uBeat * 0.7) * uLevel;
    // A faint glow from the runes of the table below.
    colour += uRed * under * 0.28;
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export async function createVeneration(canvas: HTMLCanvasElement) {
  const stage = createStage(canvas, { fov: 30, bloom: .85 });
  await prepareStone();
  const { scene } = stage;
  stage.frame([0, 3.2, 10.8], [0, 1.95, 0]);
  scene.fog = new THREE.Fog(0x040203, 12, 27);
  scene.background = new THREE.Color(0x040203);
  // The hall is dark: the beam rules it, and the torches only show the walls.
  keyLight(stage, [0, 1.4, 0], 16);
  await masonryWall(stage, { width: 28, height: 12, z: -3.4, frieze: 6.9, seed: 47, soot: [-5, 5] });
  await slabFloor(stage, { from: -3.6, seed: 52 });
  for (const [index, x] of [-5, 5].entries()) torch(stage, [x, 3.1, -3.25], { seed: index * 31 + 7, intensity: 1.2, shadow: false });
  const bronze = bronzeMaterial(23);
  bronze.color.setScalar(.38);
  bronze.roughness = .34;

  // ---- The steps and the table, of the hall's stone, stained where the blood ran ----
  const surface = stoneSurface(12, { metres: 2.4 });
  const box = (x: number, back: number, front: number): [number, number][] => [[-x, back], [x, back], [x, front], [-x, front]];
  const stoneWork = builtStone(surface, { normal: 1.3 });
  const steps = new THREE.Mesh(slabs([
    ...STEPS.map(step => ({ contour: box(step.x, Z + step.back, Z + step.front), top: step.top, thickness: .2 })),
    { contour: box(TABLE.x, TABLE.back, TABLE.front), top: TABLE.top, thickness: .18 },
  ], 71, surface), stoneWork);
  steps.castShadow = steps.receiveShadow = true;
  scene.add(steps);
  const rand = random(733);
  grime(stoneWork, grimeCanvas(6, 4.4, 74, (g, to) => {
    // Blood fallen from the table, pooled and dried on the steps below its face.
    const stain = (x: number, z: number, radius: number, alpha: number) => {
      const [cx, cy] = to(x + 3, z - (Z - 2.6));
      const pool = g.createRadialGradient(cx, cy, 0, cx, cy, radius * 40);
      pool.addColorStop(0, `rgba(70, 14, 10, ${alpha})`); pool.addColorStop(.7, `rgba(80, 22, 16, ${alpha * .6})`); pool.addColorStop(1, 'rgba(128, 128, 128, 0)');
      g.fillStyle = pool;
      g.beginPath();
      g.ellipse(cx, cy, radius * 40 * (1 + rand() * .4), radius * 40 * (.6 + rand() * .3), rand() * 3, 0, Math.PI * 2);
      g.fill();
    };
    for (let k = 0; k < 14; k++) stain((rand() - .5) * 1.5, Z + .5 + rand() * .75, .08 + rand() * .2, .55 + rand() * .3);
    stain(0, TABLE.front - .05, .35, .7);
  }), [-3, Z - 2.6, 6, 4.4], 'xz');

  // The body of the altar, its carved face toward the one who looks.
  const face = (await altarFace()).material({ glowColour: RED, glowIntensity: 1.2, normalScale: 1.5 });
  face.alphaTest = 0;
  const side = sideStoneMaterial();
  side.color.setHex(0x6a5c56);
  const body = new THREE.Mesh(new THREE.BoxGeometry(BODY.width, BODY.height, BODY.depth), [side, side, side, side, face, side]);
  body.position.set(0, BODY.bottom + BODY.height / 2, Z + .45 - BODY.depth / 2);
  body.castShadow = body.receiveShadow = true;
  scene.add(body);

  // The ring in the table, under the orb.
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), (await tableRing()).material({ glowColour: RED, glowIntensity: .9, normalScale: 1.4 }));
  const ringMaterial = ring.material as THREE.MeshStandardMaterial;
  ringMaterial.polygonOffset = true;
  ringMaterial.polygonOffsetFactor = -2;
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, TABLE.top + .003, Z);
  ring.receiveShadow = true;
  scene.add(ring);

  // ---- The two horns of black bronze, holding the orb up without touching it ----
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * .62, TABLE.top - .02, Z + .02),
      new THREE.Vector3(s * .8, TABLE.top + .45, Z - .02),
      new THREE.Vector3(s * .84, ORB.y - .1, Z - .05),
      new THREE.Vector3(s * .66, ORB.y + .5, Z - .04),
      new THREE.Vector3(s * .36, ORB.y + .78, Z),
    ]);
    const mesh = new THREE.Mesh(horn(curve, .09), bronze);
    mesh.castShadow = true;
    // Their foot: a collar sunk in the table.
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(.12, .15, .07, 20), bronze);
    collar.position.set(s * .62, TABLE.top + .03, Z + .02);
    collar.castShadow = true;
    scene.add(mesh, collar);
  }

  // ---- The orb: the site's picture, always facing the one who looks ----
  const picture = stage.keep(await new THREE.TextureLoader().loadAsync('/images/vaal-risitas.png'));
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  const aspect = picture.image.height / picture.image.width;
  const orbUniforms = { uMap: { value: picture }, uRed: { value: RED.clone() }, uBeat: { value: 0 }, uLevel: { value: 1 } };
  const orb = new THREE.Mesh(new THREE.PlaneGeometry(ORB.width, ORB.width * aspect), new THREE.ShaderMaterial({
    uniforms: orbUniforms, vertexShader: orbVertex, fragmentShader: orbFragment,
  }));
  // Drawn after the beam: the orb stands inside the light, not behind a veil of it.
  (orb.material as THREE.ShaderMaterial).transparent = true;
  orb.renderOrder = 10;
  scene.add(orb);
  // What casts its shadow on the table: an orb that draws nothing but stands in the beam.
  const caster = new THREE.Mesh(new THREE.SphereGeometry(ORB.width * .4, 24, 16), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  caster.castShadow = true;
  scene.add(caster);
  // The red that gathers around it.
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.keep(glowTexture(128)), color: RED, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(2.4, 2.4, 1);
  scene.add(halo);

  // Where the beam strikes the table: a pool of red light on the ring.
  const poolMap = stage.keep(glowTexture(128, .1));
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: poolMap, color: RED, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, TABLE.top + .01, Z);
  pool.renderOrder = 3;
  scene.add(pool);

  // ---- The beam from the vault ----
  const ray = beam(stage, 16, TABLE.top);
  ray.group.position.z = Z;
  // Its light: narrow on the orb and the table, with shadows; a wider spill on the steps.
  const spot = new THREE.SpotLight(RED, 260, 0, .085, .55, 1.5);
  spot.position.set(0, 14, Z);
  spot.target.position.set(0, TABLE.top, Z);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -.0004;
  spot.shadow.camera.near = 6;
  spot.shadow.camera.far = 16;
  const spill = new THREE.SpotLight(RED, 70, 0, .3, .9, 1.5);
  spill.position.set(0, 13, Z + .4);
  spill.target.position.set(0, 0, Z + .6);
  const glowOnOrb = new THREE.PointLight(RED, 4, 4, 1.6);
  glowOnOrb.position.set(0, ORB.y + .2, Z + .9);
  scene.add(spot, spot.target, spill, spill.target, glowOnOrb);
  // Ash falling slowly through the beam.
  const ASH = 70;
  const ash = motes(stage, ASH, { size: .035, colour: 0xff5a40, opacity: .7 });
  const ashSeeds = Array.from({ length: ASH }, () => [rand() * Math.PI * 2, Math.sqrt(rand()) * .55, rand(), .3 + rand() * .7]);
  scene.add(ash.points);

  // ---- The candles of the faithful, burnt down, crowding the steps ----
  const topAt = (x: number, z: number) => {
    let top = 0;
    for (const step of STEPS) if (Math.abs(x) < step.x - .06 && z > Z + step.back && z < Z + step.front - .05) top = step.top;
    return top;
  };
  const spots: { x: number, z: number, height: number, radius: number, wax: number }[] = [];
  const clusters: [number, number, number, number, number][] = [
    // x from, x to, z from, z to, how many (each side)
    [1.95, 2.35, Z + .95, Z + 1.22, 4], [1.45, 1.8, Z + .4, Z + .8, 4], [1.0, 1.3, Z + .02, Z + .4, 3],
    [2.55, 3.1, Z + 1.4, Z + 1.9, 4],
  ];
  for (const s of [-1, 1]) {
    for (const [x0, x1, z0, z1, count] of clusters) {
      for (let k = 0, tries = 0; k < count && tries < 60; tries++) {
        const x = s * (x0 + rand() * (x1 - x0)), z = z0 + rand() * (z1 - z0), radius = .035 + rand() * .03;
        if (spots.some(other => Math.hypot(other.x - x, other.z - z) < other.radius + radius + .025)) continue;
        spots.push({ x, z, height: .08 + rand() ** 1.4 * .42, radius, wax: rand() });
        k++;
      }
    }
  }
  const candleGeometry = new THREE.CylinderGeometry(.94, 1, 1, 16);
  candleGeometry.translate(0, .5, 0);
  const candles = new THREE.InstancedMesh(candleGeometry, new THREE.MeshStandardMaterial({ roughness: .48, color: 0xffffff }), spots.length);
  const puddles = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.08, 1, 18), new THREE.MeshStandardMaterial({ roughness: .4, color: 0xffffff }), spots.length);
  candles.castShadow = true;
  candles.receiveShadow = puddles.receiveShadow = true;
  const flameMap = (() => {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 64;
    const g = c.getContext('2d')!;
    const glow = g.createRadialGradient(16, 44, 0, 16, 40, 30);
    glow.addColorStop(0, 'rgba(255,255,235,1)'); glow.addColorStop(.25, 'rgba(255,200,110,.9)'); glow.addColorStop(.6, 'rgba(255,110,40,.35)'); glow.addColorStop(1, 'rgba(255,60,20,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.moveTo(16, 2); g.bezierCurveTo(24, 22, 28, 40, 16, 60); g.bezierCurveTo(4, 40, 8, 22, 16, 2);
    g.fill();
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    return stage.keep(map);
  })();
  const matrix = new THREE.Matrix4(), colour = new THREE.Color();
  const flames = spots.map((spot, i) => {
    const y = topAt(spot.x, spot.z);
    matrix.makeScale(spot.radius, spot.height, spot.radius).setPosition(spot.x, y, spot.z);
    candles.setMatrixAt(i, matrix);
    colour.setHex(spot.wax < .6 ? 0x5e0c0a : spot.wax < .93 ? 0x1c1414 : 0x8a7c66);
    candles.setColorAt(i, colour);
    matrix.makeScale(spot.radius * (1.6 + spot.wax * .8), .012, spot.radius * (1.5 + spot.wax)).setPosition(spot.x, y + .006, spot.z);
    puddles.setMatrixAt(i, matrix);
    puddles.setColorAt(i, colour.multiplyScalar(.85));
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    flame.center.set(.5, .1);
    flame.position.set(spot.x, y + spot.height + .005, spot.z);
    scene.add(flame);
    return { flame, seed: rand() * 20 };
  });
  scene.add(candles, puddles);
  const candleLights = [-1, 1].map(s => {
    const light = new THREE.PointLight(0xff8a40, 2.2, 4.5, 1.7);
    light.position.set(s * 1.9, .85, Z + 1.1);
    scene.add(light);
    return light;
  });

  // ---- Life ----
  const facing = new THREE.Quaternion(), roll = new THREE.Quaternion(), forward = new THREE.Vector3(0, 0, 1);
  stage.onTick((time, delta) => {
    const pulse = beat(time);
    ray.time.value = time;
    ray.pulse.value = pulse;
    // The orb floats in its sleep, and turns a little.
    const y = ORB.y + Math.sin(time * .9) * .06 + Math.sin(time * 2.3) * .012;
    orb.position.set(0, y, Z);
    caster.position.set(0, y, Z);
    halo.position.set(0, y, Z - .25);
    facing.copy(stage.camera.quaternion);
    roll.setFromAxisAngle(forward, Math.sin(time * .55) * .06);
    orb.quaternion.copy(facing).multiply(roll);
    orbUniforms.uBeat.value = pulse;
    halo.material.opacity = .24 + pulse * .1;
    pool.material.opacity = .4 + pulse * .25;
    spot.intensity = 260 * (1 + pulse * .2);
    spill.intensity = 70 * (1 + pulse * .15);
    glowOnOrb.intensity = 4 * (1 + pulse * .3);
    face.emissiveIntensity = 1 + pulse * .9;
    ringMaterial.emissiveIntensity = .8 + pulse * 1.1;
    ashSeeds.forEach(([angle, radius, phase, speed], i) => {
      const h = 1 - ((phase! + time * .045 * speed!) % 1);
      const a = angle! + time * .1 * speed!;
      ash.positions.set([Math.cos(a) * radius! * (.7 + h * .4), TABLE.top + .05 + h * 4.6, Z + Math.sin(a) * radius! * (.7 + h * .4)], i * 3);
    });
    ash.update();
    for (const { flame, seed } of flames) {
      const flicker = Math.sin(time * 11 + seed) * .5 + Math.sin(time * 23 + seed * 3) * .3;
      flame.scale.set(.05 + flicker * .004, .12 + flicker * .012, 1);
    }
    for (const [k, light] of candleLights.entries()) light.intensity = 2.2 + Math.sin(time * 9 + k * 4) * .18 + Math.sin(time * 21 + k) * .1;
    void delta;
  });

  await stage.compile();
  await wait(stage, .05);
  return {
    stage,
    act(_name: string) {},
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
