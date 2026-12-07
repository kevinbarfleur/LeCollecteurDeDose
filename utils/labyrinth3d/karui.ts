import * as THREE from 'three';
import { circle, createEngraver, cracks, polygon, polyline, type Carving, type Palette } from '~/utils/labyrinth3d/carving';
import { keyLight, masonryWall, sideStoneMaterial, slabFloor, torches } from '~/utils/labyrinth3d/hall';
import { random } from '~/utils/labyrinth3d/masonry';
import { createStage, ease, glowTexture, motes, tween, wait, type Stage } from '~/utils/labyrinth3d/stage';

// The Karui Guardian: the shield of the ancestors, which guards the player (the one who looks at
// the screen) against the next blow of fate, a destruction or a lost shine.
// - Two pou, poles of dark wood carved in deep relief (real displaced geometry): stacked
//   ancestors with brows, eyes of paua shell, the tongue of the haka, koru on the cheeks, hands on
//   the belly; red ochre in the wood, white feathers at the top.
// - Between them, on its stand, the war shield of Tukohama: an oval of carved wood, domed, red
//   ochre with black and bone patterns, a face of the ancestor, a border of teeth, bound with cord.
// Raised: the eyes of the ancestors light from the ground up, their spirit flows into the
// shield, which rises from its stand and wakes; a wave of jade leaves it toward the one who looks,
// and stays around the edges of their view: they stand inside its protection. A blow breaks it:
// the ward shatters in red, the shield falls back on its stand, the eyes go out.
// Actions: raise, strike, reset.

const JADE = new THREE.Color(0x3fe0b0);
const woodPalette: Palette = {
  dark: '#1e100b', mid: '#3a2014', light: '#5c341f', edge: '#7a4a2c',
  warm: '#6a2a18', inlay: ['#8a3018', '#6a2412', '#7a2a16'], groove: '#0a0504', gem: '#5fe8c8',
};
const shieldPalette: Palette = { ...woodPalette, inlay: ['#e6dcc6', '#cdbf9e', '#efe6d2'] };

/** A koru: a spiral that unrolls from its eye, as a polyline. */
function koru(x: number, y: number, radius: number, turns: number, direction = 1): [number, number][] {
  const points: [number, number][] = [];
  for (let k = 0; k <= 60; k++) {
    const t = k / 60, a = direction * t * turns * Math.PI * 2, r = radius * (.15 + t * .85);
    points.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  return points;
}

/** Grain of wood painted over a carving: long wavy fibres along `vertical` or across. */
function grain(carve: ReturnType<typeof createEngraver>, width: number, height: number, seed: number) {
  const g = carve.colour, rand = random(seed);
  for (let k = 0; k < width * 90; k++) {
    const x = rand() * width, dark = rand() < .6;
    g.strokeStyle = dark ? `rgba(10, 4, 2, ${.08 + rand() * .14})` : `rgba(170, 110, 70, ${.04 + rand() * .07})`;
    g.lineWidth = .002 + rand() * .006;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= height; y += .05) g.lineTo(x + Math.sin(y * (3 + rand() * .5) + k) * .006 + (rand() - .5) * .002, y);
    g.stroke();
  }
}

/** The relief of a carving as a displacement map (heights, from 0 to the deepest lift). */
function displacement(maps: Carving) {
  const canvas = document.createElement('canvas');
  canvas.width = maps.W; canvas.height = maps.H;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(maps.W, maps.H);
  for (let i = 0; i < maps.heights.length; i++) {
    const v = Math.max(0, Math.min(255, maps.heights[i]! / Math.max(.001, maps.max) * 255));
    image.data.set([v, v, v, 255], i * 4);
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

/** One ancestor, carved at (cx, cy), `s` wide; `pose` changes the face. Returns nothing: it carves. */
function ancestor(carve: ReturnType<typeof createEngraver>, cx: number, cy: number, s: number, pose: number) {
  const p = (x: number, y: number) => [cx + x * s, cy + y * s] as [number, number];
  // The head: a raised mass, the brow ridge above the eyes.
  carve.plate(polygon([p(-.5, -.62), p(.5, -.62), p(.56, -.1), p(.44, .3), p(-.44, .3), p(-.56, -.1)]), 2.6);
  carve.plate(polygon([p(-.52, -.42), p(0, -.5), p(.52, -.42), p(.46, -.3), p(0, -.36), p(-.46, -.3)]), 2.2);
  for (let k = 0; k < 4; k++) carve.engrave(polyline([p(-.4, -.6 + k * .045), p(0, -.66 + k * .045), p(.4, -.6 + k * .045)]), .006 * s);
  // The eyes: deep sockets, a ring, the paua shell.
  for (const side of [-1, 1]) {
    carve.socket(circle(...p(side * .23, -.16), .15 * s), 2.6);
    carve.plate(circle(...p(side * .23, -.16), .1 * s), 1.8);
    carve.engrave(circle(...p(side * .23, -.16), .12 * s), .006 * s);
    carve.gem(circle(...p(side * .23, -.16), .06 * s));
    // Koru on the cheeks.
    carve.engrave(polyline(koru(...p(side * .36, .1), .09 * s, 1.6, side)), .007 * s);
  }
  // The nose, wide, its nostrils curled.
  carve.plate(polygon([p(0, -.18), p(.12, .06), p(.08, .12), p(-.08, .12), p(-.12, .06)]), 2.2);
  // The mouth of the haka: open, a figure of eight, the tongue out (or the teeth, for the elder).
  carve.socket(polygon([p(-.3, .17), p(-.12, .15), p(0, .2), p(.12, .15), p(.3, .17), p(.2, .3), p(0, .27), p(-.2, .3)]), 2.4);
  if (pose === 1) {
    for (let i = 0; i < 6; i++) carve.plate(polygon([p(-.22 + i * .088, .18), p(-.18 + i * .088, .18), p(-.2 + i * .088, .24)]), 1.6);
  } else {
    carve.plate(polygon([p(-.07, .2), p(.07, .2), p(.06, .46), p(0, .52), p(-.06, .46)]), 2.8);
    carve.engrave(polyline([p(0, .24), p(0, .46)]), .005 * s);
  }
  // The body: shoulders, arms folded, three-fingered hands on the belly.
  carve.plate(polygon([p(-.62, .38), p(.62, .38), p(.56, .98), p(-.56, .98)]), 1.6);
  for (const side of [-1, 1]) {
    carve.plate(polygon([p(side * .56, .42), p(side * .42, .44), p(side * .2, .7), p(side * .3, .78)]), 2.2);
    for (let f = 0; f < 3; f++) carve.plate(polygon([p(side * (.08 + f * .07), .66), p(side * (.13 + f * .07), .66), p(side * (.12 + f * .07), .82), p(side * (.08 + f * .07), .82)]), 2.6);
    carve.engrave(polyline(koru(...p(side * .4, .86), .07 * s, 1.4, -side)), .006 * s);
  }
  carve.engrave(polyline(koru(...p(0, .84), .07 * s, 1.8, 1)), .006 * s);
}

/** A band of teeth (niho taniwha) across, between the ancestors. */
function teeth(carve: ReturnType<typeof createEngraver>, x0: number, x1: number, y: number, size: number) {
  for (let x = x0; x < x1; x += size) {
    carve.plate(polygon([[x, y + size * .5], [x + size / 2, y - size * .5], [x + size, y + size * .5]]), 1.2);
    carve.engrave(polyline([[x, y + size * .5], [x + size / 2, y - size * .5], [x + size, y + size * .5]]), size * .05);
  }
}

/** A pou: a pole of carved wood with stacked ancestors, its feathers, its stone foot. */
function pou(stage: Stage, seed: number) {
  const R = .36, HEIGHT = 4.1, C = Math.PI * 2 * R;
  const carve = createEngraver(C, HEIGHT, { resolution: 170, seed, palette: woodPalette });
  carve.shape(polygon([[0, 0], [C, 0], [C, HEIGHT], [0, HEIGHT]]));
  grain(carve, C, HEIGHT, seed);
  const front = C / 2;
  // Three ancestors from the top; teeth between them; spirals all around the back.
  const figures = [[.75, 0], [2.0, 1], [3.25, 0]] as const;
  for (const [y, pose] of figures) ancestor(carve, front, y, .78, pose);
  for (const y of [.08, 1.38, 2.63, 3.95]) teeth(carve, front - .42, front + .4, y, .08);
  for (let y = .4; y < HEIGHT - .2; y += .42) {
    for (const x of [front - .78, front + .78]) carve.engrave(polyline(koru(x, y, .13, 2, y % .84 > .4 ? 1 : -1)), .007);
    carve.engrave(polyline(koru(.12, y + .2, .1, 1.8, 1)), .006);
  }
  carve.crack(cracks(seed + 2, 6, [0, 0, C, HEIGHT], .5), .006);
  // Red ochre rubbed into the wood, darker where hands have not reached.
  const g = carve.colour;
  const ochre = g.createLinearGradient(front - .7, 0, front + .7, 0);
  ochre.addColorStop(0, 'rgba(120, 30, 14, 0)'); ochre.addColorStop(.3, 'rgba(120, 32, 16, .16)'); ochre.addColorStop(.7, 'rgba(120, 32, 16, .16)'); ochre.addColorStop(1, 'rgba(120, 30, 14, 0)');
  g.fillStyle = ochre;
  g.fillRect(0, 0, C, HEIGHT);
  const maps = carve.build();
  const material = maps.material({ glowColour: JADE, glowIntensity: 0, normalScale: 1.3 });
  material.displacementMap = stage.keep(displacement(maps));
  material.displacementScale = .11;
  material.displacementBias = -.02;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.04, HEIGHT, 180, 340, true, Math.PI), material);
  pole.position.y = HEIGHT / 2 + .3;
  pole.castShadow = pole.receiveShadow = true;
  const group = new THREE.Group();
  group.add(pole);
  // The head of the pole, and a fan of white feathers tipped with black.
  const wood = new THREE.MeshStandardMaterial({ map: maps.colour, roughness: .85, color: 0x9a7a6a });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(R * .7, R, .22, 40), wood);
  cap.position.y = HEIGHT + .41;
  group.add(cap);
  const feather = featherMaterial(stage);
  for (let k = 0; k < 7; k++) {
    const a = (k - 3) * .2;
    const plume = new THREE.Mesh(featherGeometry(), feather);
    plume.position.set(Math.sin(a) * .08, HEIGHT + .48, -.02 + Math.abs(k - 3) * -.02);
    plume.rotation.set(-.12, 0, -a * 1.1);
    plume.castShadow = true;
    group.add(plume);
  }
  // The stone foot it is set in.
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(.58, .64, .3, 40), sideStoneMaterial());
  foot.position.y = .15;
  foot.castShadow = foot.receiveShadow = true;
  group.add(foot);
  return { group, material, top: HEIGHT + .3 };
}

let featherMap: THREE.Texture | undefined;
function featherMaterial(stage: Stage) {
  if (!featherMap) {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 256;
    const g = canvas.getContext('2d')!;
    g.clearRect(0, 0, 64, 256);
    // The vane: white, tipped with black, barbs slanting from the shaft.
    for (let y = 8; y < 248; y += 2) {
      const half = 26 * Math.sin(Math.min(1, (y - 8) / 230) * Math.PI) ** .7;
      const tip = y < 60 ? 1 - y / 60 : 0;
      const shade = Math.round(235 - tip * 215 - (y % 6 === 0 ? 20 : 0));
      g.strokeStyle = `rgb(${shade}, ${shade - 6}, ${shade - 14})`;
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(32, y + 6); g.lineTo(32 - half, y); g.moveTo(32, y + 6); g.lineTo(32 + half, y); g.stroke();
    }
    g.strokeStyle = '#d8ccb4'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(32, 4); g.lineTo(32, 256); g.stroke();
    featherMap = new THREE.CanvasTexture(canvas);
    featherMap.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshStandardMaterial({ map: stage.keep(featherMap.clone()), alphaTest: .4, transparent: false, side: THREE.DoubleSide, roughness: .9 });
}
function featherGeometry() {
  const geometry = new THREE.PlaneGeometry(.16, .62, 1, 8);
  geometry.translate(0, .31, 0);
  // A little curve backward, as a real feather.
  const position = geometry.attributes.position!;
  for (let i = 0; i < position.count; i++) position.setZ(i, -Math.pow(position.getY(i), 2) * .35);
  geometry.computeVertexNormals();
  return geometry;
}

/** The war shield of Tukohama: an oval of carved wood, domed, painted, bound with cord. */
function shield(stage: Stage) {
  const A = .78, B = 1.05, D = 2 * B;
  const carve = createEngraver(2 * A, D, { resolution: 260, seed: 211, palette: shieldPalette });
  const p = (x: number, y: number) => [A + x, B + y] as [number, number];
  const oval = (rx: number, ry: number) => { const path = new Path2D(); path.ellipse(A, B, rx, ry, 0, 0, Math.PI * 2); return path; };
  carve.shape(oval(A, B));
  grain(carve, 2 * A, D, 212);
  // The field painted with red ochre, a black ring and a band of bone-white teeth along the rim.
  const g = carve.colour;
  g.fillStyle = 'rgba(150, 36, 16, .62)';
  g.fill(oval(A - .14, B - .14));
  g.lineWidth = .1;
  g.strokeStyle = 'rgba(12, 6, 4, .85)';
  g.stroke(oval(A - .1, B - .1));
  carve.plate(oval(A - .06, B - .06), 1.2);
  carve.engrave(oval(A - .02, B - .02), .008);
  carve.engrave(oval(A - .15, B - .15), .008);
  for (let k = 0; k < 44; k++) {
    const a0 = k / 44 * Math.PI * 2, a1 = (k + .5) / 44 * Math.PI * 2, a2 = (k + 1) / 44 * Math.PI * 2;
    const at = (a: number, inset: number) => p(Math.cos(a) * (A - inset), Math.sin(a) * (B - inset));
    const tooth = polygon([at(a0, .145), at(a1, .055), at(a2, .145)]);
    carve.plate(tooth, 1);
    g.fillStyle = 'rgba(230, 220, 196, .55)';
    g.fill(tooth);
  }
  // The face of the ancestor, large, in the middle; koru clusters around it.
  ancestor(carve, A, B - .14, .84, 0);
  for (const side of [-1, 1]) {
    for (const [x, y, r] of [[.4, -.7, .1], [.42, .72, .1]] as const) {
      carve.plate(circle(...p(side * x, y), r + .02), 1.2);
      carve.engrave(polyline(koru(...p(side * x, y), r, 2.2, side)), .009);
      g.strokeStyle = 'rgba(232, 222, 200, .5)'; g.lineWidth = .012;
      g.beginPath(); koru(...p(side * x, y), r, 2.2, side).forEach(([x2, y2], i) => i ? g.lineTo(x2, y2) : g.moveTo(x2, y2)); g.stroke();
    }
  }
  carve.crack(cracks(214, 5, [0, 0, 2 * A, D], .4), .006);
  const maps = carve.build();
  const material = maps.material({ glowColour: JADE, glowIntensity: 0, normalScale: 1.4 });
  material.displacementMap = stage.keep(displacement(maps));
  material.displacementScale = .07;
  material.side = THREE.FrontSide;
  // A domed oval: the plane is bent before its relief is pushed out.
  const geometry = new THREE.PlaneGeometry(2 * A, D, 200, 260);
  const position = geometry.attributes.position!;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / A, y = position.getY(i) / B;
    position.setZ(i, Math.max(0, 1 - x * x - y * y) ** .8 * .2);
  }
  geometry.computeVertexNormals();
  const group = new THREE.Group();
  const face = new THREE.Mesh(geometry, material);
  face.castShadow = face.receiveShadow = true;
  const back = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ map: maps.colour, color: 0x5a4030, roughness: .9 }));
  back.scale.set(A, B, 1);
  back.rotation.y = Math.PI;
  back.position.z = -.005;
  // The rim bound with cord.
  const rim = new THREE.CatmullRomCurve3(Array.from({ length: 64 }, (_, k) => { const a = k / 64 * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * A, Math.sin(a) * B, .01); }), true);
  const cord = new THREE.Mesh(new THREE.TubeGeometry(rim, 200, .035, 8, true), new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: .95 }));
  cord.castShadow = true;
  group.add(face, back, cord);
  // Three feathers hanging under it.
  const plume = featherMaterial(stage);
  for (const x of [-.22, 0, .22]) {
    const string = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .22, 4), cord.material);
    string.position.set(x, -B - .08, .02);
    const hanging = new THREE.Mesh(featherGeometry(), plume);
    hanging.scale.setScalar(.8);
    hanging.rotation.z = Math.PI;
    hanging.position.set(x, -B - .16, .03);
    group.add(string, hanging);
  }
  return { group, material, height: D };
}

/** The ward seen from inside: jade at the edges of the view, a wave that runs to them. */
function ward(stage: Stage) {
  const uniforms = { uTime: { value: 0 }, uLevel: { value: 0 }, uWave: { value: -1 }, uBreak: { value: 0 }, uAspect: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uLevel, uWave, uBreak, uAspect; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.0;
        float r = length(q / vec2(uAspect, 1.0));
        float a = atan(q.y, q.x);
        // Koru-like swirls drifting along the edge.
        float swirl = sin(a * 9.0 + r * 14.0 - uTime * 0.8) * 0.5 + 0.5;
        float grain = noise(vec2(a * 6.0, r * 8.0 - uTime * 0.4));
        float edge = smoothstep(0.62, 1.18, r);
        float veil = edge * (0.45 + 0.55 * swirl * grain) * uLevel;
        // The wave running from the middle to the edges when the ward rises.
        float wave = uWave < 0.0 ? 0.0 : exp(-pow((r - uWave * 1.4) * 9.0, 2.0)) * (1.0 - uWave * 0.6);
        vec3 jade = vec3(0.25, 0.95, 0.72);
        vec3 colour = mix(jade, vec3(1.0, 0.2, 0.1), uBreak);
        float alpha = (veil * 0.38 + wave * 0.9) * (1.0 - uBreak * 0.3) + uBreak * edge * 0.8 * (0.5 + 0.5 * noise(q * 12.0));
        gl_FragColor = vec4(colour * (0.8 + wave), alpha);
      }`,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  plane.renderOrder = 999;
  plane.frustumCulled = false;
  plane.position.z = -.3;
  stage.scene.add(stage.camera);
  stage.camera.add(plane);
  stage.onTick(time => {
    const camera = stage.camera as THREE.PerspectiveCamera;
    const height = 2 * .3 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    plane.scale.set(height * camera.aspect, height, 1);
    uniforms.uTime.value = time;
    uniforms.uAspect.value = camera.aspect;
  });
  return uniforms;
}

export async function createKarui(canvas: HTMLCanvasElement) {
  const stage = createStage(canvas, { fov: 30, bloom: .8 });
  const { scene } = stage;
  stage.frame([0, 3, 13.2], [0, 2.05, 0]);
  scene.fog = new THREE.Fog(0x050304, 12, 26);
  scene.background = new THREE.Color(0x050304);
  keyLight(stage, [0, 1.8, 0], 44);
  masonryWall(stage, { width: 26, height: 9, z: -2.4, frieze: 6.6, seed: 18, soot: [-4.6, 4.6] });
  slabFloor(stage, { from: -2.6, seed: 36 });
  torches(stage, [[-4.6, 3.1, -2.25], [4.6, 3.1, -2.25]]);
  const ancestral = new THREE.PointLight(JADE, 0, 9, 1.5);
  ancestral.position.set(0, 2.4, 1.6);
  scene.add(ancestral);

  // The two pou, either side.
  const poles = [-1, 1].map((side, index) => {
    const built = pou(stage, 300 + index * 17);
    built.group.position.set(side * 2.55, 0, -.9);
    built.group.rotation.y = -side * .22;
    built.group.userData.action = 'raise';
    scene.add(built.group);
    return built;
  });

  // The stand: two carved posts and a crossbar; the shield rests against it.
  const standWood = new THREE.MeshStandardMaterial({ color: 0x3a2216, roughness: .8 });
  const stand = new THREE.Group();
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .075, 1.7, 16), standWood);
    post.position.set(side * .7, .85, -.45);
    post.castShadow = true;
    stand.add(post);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), standWood);
    knob.position.set(side * .7, 1.74, -.45);
    stand.add(knob);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1.5, 12), standWood);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.3, -.45);
  stand.add(bar);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.8, .18, .7), sideStoneMaterial());
  sill.position.set(0, .09, -.25);
  sill.castShadow = sill.receiveShadow = true;
  stand.add(sill);
  scene.add(stand);
  const guard = shield(stage);
  const rest = { y: 1.22, tilt: -.2 }, lifted = { y: 2.35, tilt: 0 };
  guard.group.position.set(0, rest.y, -.28);
  guard.group.rotation.x = rest.tilt;
  guard.group.userData.action = 'raise';
  scene.add(guard.group);

  // The spirit of the ancestors: jade motes flowing from the poles into the shield, then around it.
  const SPIRIT = 260;
  const spirit = motes(stage, SPIRIT, { size: .055, colour: JADE, opacity: 0 });
  const spiritSeeds = Array.from({ length: SPIRIT }, (_, i) => ({ pole: i % 2, phase: Math.random(), height: Math.random(), swirl: Math.random() * Math.PI * 2 }));
  scene.add(spirit.points);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.keep(glowTexture(128)), color: JADE, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(3.4, 4, 1);
  scene.add(halo);
  const veil = ward(stage);
  const debris: { mesh: THREE.Mesh, v: THREE.Vector3 }[] = [];

  let raised = false, busy = false, level = 0, flow = 0, lift = 0;
  stage.onTick((time, delta) => {
    // The shield between its rest and its height, breathing when awake.
    const y = rest.y + (lifted.y - rest.y) * lift + Math.sin(time * 1.3) * .05 * lift;
    guard.group.position.y = y;
    guard.group.position.z = -.28 + lift * .55;
    guard.group.rotation.x = rest.tilt * (1 - lift);
    guard.group.rotation.y = Math.sin(time * .5) * .12 * lift;
    halo.position.set(0, y, guard.group.position.z - .2);
    halo.material.opacity = level * (.22 + Math.sin(time * 2) * .05);
    guard.material.emissiveIntensity = level * (1.4 + Math.sin(time * 2.4) * .3);
    for (const [index, pole] of poles.entries()) pole.material.emissiveIntensity = Math.max(0, Math.min(1, level * 1.6 - index * .2)) * (1.8 + Math.sin(time * 3 + index) * .3);
    ancestral.intensity = level * 1.4;
    // The spirit: up along the poles, then across into the shield, then around it.
    spiritSeeds.forEach((seed, i) => {
      const t = (time * .18 + seed.phase) % 1;
      const pole = poles[seed.pole]!.group.position;
      const from = new THREE.Vector3(pole.x, .5 + seed.height * 3.6, pole.z + .3);
      const to = new THREE.Vector3(Math.cos(seed.swirl + time) * .9, y + Math.sin(seed.swirl * 2 + time) * 1.1, guard.group.position.z + .1);
      const point = from.clone().lerp(to, ease.inOut(t));
      point.y += Math.sin(t * Math.PI) * .6;
      spirit.positions.set(point.toArray(), i * 3);
    });
    spirit.update();
    spirit.material.opacity = flow * .8;
    veil.uLevel.value = level;
    for (const piece of debris) {
      piece.v.y -= 6 * delta;
      piece.mesh.position.addScaledVector(piece.v, delta);
      if (piece.mesh.position.y < .03) { piece.mesh.position.y = .03; piece.v.set(0, 0, 0); }
      piece.mesh.rotation.x += piece.v.length() * delta;
    }
  });

  async function raise() {
    if (raised || busy) return;
    busy = true;
    // The ancestors wake: their eyes light, their spirit flows into the shield.
    await tween(stage, 1.4, t => { level = t * .55; flow = t; }, ease.out);
    stage.shake(.3);
    // The shield rises from its stand and wakes.
    await tween(stage, 1.6, t => { lift = t; level = .55 + t * .45; }, ease.inOut);
    // The ward leaves it toward the one who looks, and stays around their view.
    veil.uWave.value = 0;
    await tween(stage, 1.3, t => { veil.uWave.value = t; }, ease.out);
    veil.uWave.value = -1;
    await tween(stage, .8, t => { flow = 1 - t * .6; });
    raised = true;
    busy = false;
  }

  async function strike() {
    if (busy) return;
    if (!raised) await raise();
    busy = true;
    const flash = new THREE.PointLight(0xff4a30, 40, 10, 1.4);
    flash.position.set(0, lifted.y, 1);
    scene.add(flash);
    stage.shake(1.2);
    veil.uBreak.value = 1;
    // Chips of wood fly from the shield as it falls back.
    const chip = new THREE.BoxGeometry(.06, .04, .05);
    const chipMaterial = new THREE.MeshStandardMaterial({ color: 0x4a2a18, roughness: .9 });
    for (let k = 0; k < 26; k++) {
      const mesh = new THREE.Mesh(chip, chipMaterial);
      mesh.position.set((Math.random() - .5) * 1.2, lifted.y + (Math.random() - .5) * 1.6, .4);
      mesh.castShadow = true;
      scene.add(mesh);
      debris.push({ mesh, v: new THREE.Vector3((Math.random() - .5) * 2.4, Math.random() * 1.8, Math.random() * 1.6) });
    }
    await tween(stage, 1.6, t => {
      flash.intensity = 40 * (1 - t);
      veil.uBreak.value = 1 - t;
      lift = 1 - ease.in(t);
      level = 1 - t;
      flow = .4 * (1 - t);
    });
    scene.remove(flash);
    raised = false;
    busy = false;
  }

  function reset() {
    if (busy) return;
    raised = false;
    level = flow = lift = 0;
    veil.uBreak.value = 0;
    veil.uWave.value = -1;
    for (const piece of debris.splice(0)) scene.remove(piece.mesh);
  }

  await wait(stage, .05);
  return {
    stage,
    act(name: string) {
      if (name === 'raise') return raise();
      if (name === 'strike') return strike();
      if (name === 'reset') return reset();
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
