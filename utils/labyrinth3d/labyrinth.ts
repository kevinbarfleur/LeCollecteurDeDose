import * as THREE from 'three';
import { arc, chamfered, circle, createEngraver, cracks, glyph, polygon, polyline, rect } from '~/utils/labyrinth3d/carving';
import { bronzeMaterial } from '~/utils/labyrinth3d/materials';
import { blockWallAsync, builtStone, grime, grimeCanvasAsync, random, slabFloorAsync, stoneSurface } from '~/utils/labyrinth3d/masonry';
import { prepareStone } from '~/utils/labyrinth3d/hall';
import { createStage, ease, glowTexture, tween, wait } from '~/utils/labyrinth3d/stage';
import { torch } from '~/utils/labyrinth3d/torch';
import { emblems } from '~/utils/ascendancyEmblems';
import type { AscendancyId } from '~/types/ascendancy';

// The Labyrinth of the ascendancies: four trial doors carved in the stone of the Altar, side by
// side in one wall. Each keystone bears the seal of its ascendancy (an unknown labyrinth while its
// feat is not done); three sigils on each arch light up as the feat advances (Izaro's three
// trials). A door whose feat is done lets its light leak through the seam of its leaves; the
// door of the ascendancy worn stands open on its light. Under the hand a door shudders
// and sheds a little dust, as the door of the Temple.
// Acts: pose (the states of the four doors, smoothly reached), tease (a door), push (a door),
// focus (lean toward a door, or none), enter (the camera crosses a door into its light), emerge
// (the camera comes back out of a door, to the hall). rect(i) tells where a door stands.

export type LabyrinthDoor = { id: string, hue: string, state: 'sealed' | 'open' | 'active', trials: number }

const HALF = .78, SPRING = 1.55, TOP = SPRING + HALF, FRAME = .3;
const SPACING = 3.3;
const at = (x0: number, top: number) => (x: number, y: number) => [x - x0, top - y] as [number, number];

/** The leaves of a trial door, carved once and shared by the four doors. */
function leafMaps() {
  const leafW = 2 * HALF, leafH = TOP;
  const carve = createEngraver(leafW, leafH, { resolution: 190, seed: 61 });
  const p = at(-HALF, leafH);
  const opening = new Path2D();
  opening.moveTo(...p(-HALF, 0)); opening.lineTo(...p(-HALF, SPRING));
  opening.arc(...p(0, SPRING), HALF, Math.PI, 0);
  opening.lineTo(...p(HALF, 0)); opening.closePath();
  carve.shape(opening);
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -HALF + .11 : .08;
    carve.socket(chamfered(...p(x0, 1.38), .6, 1.16, .09), 2.4);
    carve.engrave(chamfered(...p(x0 + .05, 1.33), .5, 1.06, .07), .01);
    for (let k = 0; k < 3; k++) carve.engrave(glyph(k + (side > 0 ? 3 : 0), ...p(x0 + .13 + k * .17, 1.7), .11), .009);
    for (const [sx, sy] of [[x0 + .05, .16], [x0 + .55, .16], [x0 + .05, 1.46], [x0 + .55, 1.46]]) carve.plate(circle(...p(sx!, sy!), .032), 3);
  }
  const diamond = (r: number) => polygon([p(0, .82 + r), p(r * .8, .82), p(0, .82 - r), p(-r * .8, .82)]);
  carve.engrave(diamond(.34), .012);
  carve.engrave(diamond(.2), .01);
  for (let i = 1; i < 10; i++) {
    const a = Math.PI * i / 10;
    carve.line(polyline([p(Math.cos(a) * .24, SPRING + .06 + Math.sin(a) * .24), p(Math.cos(a) * .66, SPRING + .06 + Math.sin(a) * .66)]), .015);
  }
  carve.engrave(arc(...p(0, SPRING + .06), .2, Math.PI, 0), .01);
  carve.line(polyline([p(0, 0), p(0, TOP)]), .026);
  carve.crack(cracks(91, 5, [0, 0, leafW, leafH], .35), .008);
  return carve.buildAsync();
}

/** The arch of a door: fillets, a band of glyphs, three sigil sockets, plinths. Shared too. */
async function archMaps() {
  const archW = 2 * (HALF + FRAME), archH = TOP + FRAME;
  const carve = createEngraver(archW, archH, { resolution: 190, seed: 73 });
  const p = at(-archW / 2, archH);
  const mid = HALF + FRAME / 2;
  const frame = new Path2D();
  frame.moveTo(...p(-HALF - FRAME, 0)); frame.lineTo(...p(-HALF - FRAME, SPRING));
  frame.arc(...p(0, SPRING), HALF + FRAME, Math.PI, 0);
  frame.lineTo(...p(HALF + FRAME, 0)); frame.lineTo(...p(HALF, 0)); frame.lineTo(...p(HALF, SPRING));
  frame.arc(...p(0, SPRING), HALF, 0, Math.PI, true);
  frame.lineTo(...p(-HALF, 0)); frame.closePath();
  carve.shape(frame);
  for (const r of [HALF + .05, HALF + FRAME - .05]) {
    const band = new Path2D();
    band.moveTo(...p(-r, .4)); band.lineTo(...p(-r, SPRING));
    band.arc(...p(0, SPRING), r, Math.PI, 0);
    band.lineTo(...p(r, .4));
    carve.engrave(band, .01);
  }
  const sockets = [Math.PI * 5 / 6, Math.PI / 2, Math.PI / 6];
  let k = 0;
  for (let a = Math.PI * .97; a > .03; a -= .11, k++) {
    if (sockets.some(s => Math.abs(s - a) < .17)) continue;
    carve.engrave(glyph(k, ...p(Math.cos(a) * mid, SPRING + Math.sin(a) * mid), .13, Math.PI / 2 - a), .01);
  }
  for (const s of sockets) carve.socket(circle(...p(Math.cos(s) * mid, SPRING + Math.sin(s) * mid), .085), 1.6);
  for (const side of [-1, 1]) {
    for (let y = SPRING - .22; y > .62; y -= .26, k++) carve.engrave(glyph(k, ...p(side * mid, y), .13), .01);
    carve.plate(chamfered(...p(side * mid - .13, .48), .26, .4, .05), 1.4);
    carve.engrave(polygon([p(side * mid, .4), p(side * mid + .07, .28), p(side * mid, .16), p(side * mid - .07, .28)]), .01);
  }
  carve.crack(cracks(17, 5, [0, 0, archW, archH], .4), .009);
  return { maps: await carve.buildAsync(), sockets, mid };
}

/** How much of its keystone an emblem covers (emblem units, 0..100, to the keystone's 0..1). */
const EMBLEM_SCALE = .0068;
/** The radius of a keystone. */
const KEY_R = .58;
const EMBLEM_KIND: Record<string, number> = { vaal_priest: 0, perandus_gambler: 1, karui_guardian: 2, kalguuran_explorer: 3 };

/**
 * The living light of an emblem, laid over its keystone: the emblem's own lines and gems drawn as
 * masks (r: gems, g: lines that breathe, b: the gesture of the ascendancy, a: a faint rim of every
 * plate so the emblem reads from the hall), lit by a shader in the ascendancy's hue.
 */
function emblemLight(id: string | null, hue: THREE.Color, size: number) {
  const N = 512, canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const g = canvas.getContext('2d')!;
  const k = EMBLEM_SCALE * N, o = (.5 - 50 * EMBLEM_SCALE) * N;
  const layers = emblems[(id ?? 'sealed') as AscendancyId | 'sealed'];
  const channel = (colour: string, pick: (layer: (typeof layers)[number]) => boolean, rim = false) => {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.setTransform(k, 0, 0, k, o, o);
    g.strokeStyle = g.fillStyle = colour;
    g.lineCap = g.lineJoin = 'round';
    for (const layer of layers.filter(pick)) {
      const path = new Path2D(layer.d);
      if (rim) { g.lineWidth = 1.4; g.stroke(path); continue; }
      if (layer.kind === 'gem') g.fill(path);
      else { g.lineWidth = layer.kind === 'glow' ? 3 : 2.2; g.stroke(path); }
    }
    g.restore();
  };
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  channel('#f00', layer => layer.kind === 'gem' && !layer.fx);
  channel('#0f0', layer => layer.fx === 'g' || (layer.kind === 'glow' && !layer.fx));
  channel('#00f', layer => layer.fx === 'b');
  // The rim goes in a second picture: the alpha of a canvas would not survive premultiplication.
  const rimCanvas = document.createElement('canvas');
  rimCanvas.width = rimCanvas.height = N;
  const masks = new THREE.CanvasTexture(canvas), rim = new THREE.CanvasTexture((() => {
    const h = rimCanvas.getContext('2d')!;
    h.fillStyle = '#000'; h.fillRect(0, 0, N, N);
    h.save(); h.setTransform(k, 0, 0, k, o, o); h.strokeStyle = '#fff'; h.lineWidth = 1.4; h.lineJoin = 'round';
    for (const layer of layers.filter(layer => layer.kind === 'plate')) h.stroke(new Path2D(layer.d));
    h.restore();
    return rimCanvas;
  })());
  const uniforms = {
    masks: { value: masks }, rim: { value: rim }, time: { value: 0 }, level: { value: 0 },
    kind: { value: id ? EMBLEM_KIND[id] ?? 4 : 4 }, hue: { value: hue.clone() },
    // Where the centre of the Gambler's wheel falls on the keystone (its lamps run round it).
    wheel: { value: new THREE.Vector2(.5, 1 - (.5 + 6 * EMBLEM_SCALE)) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D masks, rim; uniform float time, level, kind; uniform vec3 hue; uniform vec2 wheel;
      varying vec2 vUv;
      float soft(vec2 uv, int c) {
        // A little blur: the light spreads beyond the cut.
        vec2 d = vec2(1.6 / 512.0);
        vec4 s = texture2D(masks, uv) * .4 + (texture2D(masks, uv + d) + texture2D(masks, uv - d) + texture2D(masks, uv + vec2(d.x, -d.y)) + texture2D(masks, uv + vec2(-d.x, d.y))) * .15;
        return c == 0 ? s.r : c == 1 ? s.g : s.b;
      }
      void main() {
        float t = time, r = soft(vUv, 0), g = soft(vUv, 1), b = soft(vUv, 2);
        float light = 0.0;
        if (kind < .5) {
          // Vaal Priest: the eyes beat like a heart (a double beat), the tear of blood runs down.
          float ph = fract(t / 1.7);
          float beat = exp(-pow((ph - .08) * 26.0, 2.0)) + .7 * exp(-pow((ph - .25) * 26.0, 2.0));
          float run = fract(t / 3.4);
          float drop = soft(vUv + vec2(0.0, run * .07), 2) * (1.0 - run) * 1.4;
          light = r * (.45 + 1.4 * beat) + b * (.3 + .4 * beat) + drop;
        } else if (kind < 1.5) {
          // Perandus Gambler: lamps chase round the wheel, three at a time; the ruby and hub glint.
          vec2 p = vUv - wheel;
          float a = atan(p.y, p.x);
          float chase = pow(max(0.0, cos(3.0 * a + t * 3.2)), 14.0);
          light = b * (.18 + 1.9 * chase) + r * (.55 + .35 * pow(max(0.0, sin(t * 1.9)), 6.0));
        } else if (kind < 2.5) {
          // Karui Guardian: the korus breathe; a ward ripples out from the shield, again and again.
          float breath = .5 + .5 * sin(t * 1.25);
          float d = length(vUv - vec2(.5));
          float wave = fract(t / 2.6);
          float ring = exp(-pow((d - wave * .5) * 16.0, 2.0)) * (1.0 - wave);
          light = g * (.35 + .6 * breath) + b * (.3 + .25 * breath + 1.6 * ring) + r * (.5 + .6 * breath);
        } else if (kind < 3.5) {
          // Kalguuran Explorer: the rune burns like a flame, light rises from the book.
          float flame = .78 + .16 * sin(t * 11.0) * sin(t * 6.3) + .14 * sin(t * 1.9);
          float rise = pow(.5 + .5 * sin(vUv.y * 70.0 - t * 5.0), 3.0);
          light = g * flame * 1.25 + b * (.25 + 1.3 * rise) + r * .7;
        } else {
          // Sealed: the labyrinth of Izaro, barely there.
          light = (g + b) * .25;
        }
        light += texture2D(rim, vUv).r * .22;
        vec3 colour = mix(hue, vec3(1.0, .95, .85), .3);
        gl_FragColor = vec4(colour * light * level, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
  return { mesh, uniforms };
}

/** The emblem of an ascendancy carved in its keystone, glowing in its colour. */
async function keystoneMaterial(id: string | null, hue: THREE.ColorRepresentation) {
  const carve = createEngraver(1, 1, { resolution: 300, seed: 7 + (id?.length ?? 0) * 13 });
  carve.shape(circle(.5, .5, .48));
  carve.plate(circle(.5, .5, .36), 1.2);
  carve.engrave(circle(.5, .5, .36), .008);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; carve.engrave(glyph(i + 2, .5 + Math.cos(a) * .42, .5 + Math.sin(a) * .42, .055, a + Math.PI / 2), .006); }
  // The emblem of the ascendancy (utils/ascendancyEmblems.ts), the one the page draws, carved:
  // plates lifted, lines inlaid in bronze, gems and lights burning in its hue. Unknown: the
  // labyrinth of Izaro.
  const scale = EMBLEM_SCALE, offset = .5 - 50 * scale;
  const place = (d: string) => { const path = new Path2D(); path.addPath(new Path2D(d), new DOMMatrix([scale, 0, 0, scale, offset, offset])); return path; };
  for (const layer of emblems[(id ?? 'sealed') as AscendancyId | 'sealed']) {
    const path = place(layer.d);
    if (layer.kind === 'plate') { carve.plate(path, 1.5); carve.engrave(path, .006); }
    else if (layer.kind === 'line') carve.engrave(path, .009);
    else if (layer.kind === 'gem') carve.gem(path);
    else carve.glowLine(path, .013);
  }
  carve.crack(cracks(31 + (id?.length ?? 0), 3, [0, 0, 1, 1], .25), .006);
  return (await carve.buildAsync()).material({ glowColour: hue, glowIntensity: id ? 1.4 : .25 });
}

export async function createLabyrinth(canvas: HTMLCanvasElement, options: { doors: LabyrinthDoor[] }) {
  const stage = createStage(canvas, { fov: 30, bloom: .75 });
  await prepareStone();
  const { scene } = stage;
  const home = { position: new THREE.Vector3(0, 2.1, 11.6), look: new THREE.Vector3(0, 1.95, 0) };
  stage.frame(home.position.toArray(), home.look.toArray());
  scene.fog = new THREE.Fog(0x050304, 13, 30);
  scene.background = new THREE.Color(0x050304);

  // ---- Light: the warm key of the Altar page, a low fill, torches between the doors ----
  scene.add(new THREE.HemisphereLight(0x8a7060, 0x0a0606, .16));
  const key = new THREE.SpotLight(0xffd2a8, 70, 34, .62, .7, 1.5);
  key.position.set(-5, 10, 10);
  key.target.position.set(0, 1.6, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -.0003;
  scene.add(key, key.target);
  const fill = new THREE.SpotLight(0xffc89a, 26, 28, .8, .9, 1.5);
  fill.position.set(2, 4.5, 17);
  fill.target.position.set(0, 0, 3);
  scene.add(fill, fill.target);

  const xs = options.doors.map((_, i) => (i - (options.doors.length - 1) / 2) * SPACING);
  const wallStone = stoneSurface(12, { metres: 2.4 });
  const floorStone = stoneSurface(33, { metres: 2.4, polish: .5, chisel: .6, strata: .25 });
  const sideStone = new THREE.MeshStandardMaterial({ map: wallStone.map, normalMap: wallStone.normalMap, roughnessMap: wallStone.roughnessMap, color: 0x9a8a80, roughness: 1 });

  // ---- The wall: blocks cut around the four arches and their keystones, a frieze course ----
  const wallW = 26, wallH = 11, friezeY = TOP + FRAME + 1.62, friezeW = SPACING * 3 + 3, friezeH = .5;
  const archOut = HALF + FRAME + .025, medallion = { r: .62, y: TOP + FRAME + .46 };
  const floorOf = (x: number) => {
    let top = -Infinity;
    for (const cx of xs) {
      const dx = x - cx;
      if (Math.abs(dx) <= archOut) top = Math.max(top, SPRING + Math.sqrt(Math.max(0, archOut ** 2 - dx * dx)));
      if (Math.abs(dx) <= medallion.r) top = Math.max(top, medallion.y + Math.sqrt(medallion.r ** 2 - dx * dx));
    }
    return top;
  };
  const blocks = new THREE.Mesh(await blockWallAsync({
    key: 'labyrinth-hall', width: wallW, height: wallH, z: .15, seed: 31, surface: wallStone, floorOf,
    breaks: xs.flatMap(cx => [cx - archOut, cx + archOut, cx - medallion.r, cx + medallion.r]),
    bands: [{ y: friezeY - friezeH / 2, height: friezeH, clear: friezeW / 2 + .03 }],
  }), builtStone(wallStone, { normal: 1.4 }));
  blocks.castShadow = blocks.receiveShadow = true;
  scene.add(blocks);
  grime(blocks.material as THREE.MeshStandardMaterial, await grimeCanvasAsync(wallW, wallH, 31, (g, to) => {
    const x = (wx: number) => wx + wallW / 2;
    for (const tx of [-SPACING * 2, -SPACING, 0, SPACING, SPACING * 2]) {
      g.save();
      g.translate(...to(x(tx), 2.9));
      g.scale(1, 2.3);
      const soot = g.createRadialGradient(0, 0, 0, 0, 0, 30);
      soot.addColorStop(0, 'rgba(18, 13, 11, .85)'); soot.addColorStop(1, 'rgba(40, 30, 25, 0)');
      g.fillStyle = soot;
      g.fillRect(-36, -36, 72, 72);
      g.restore();
    }
    const foot = g.createLinearGradient(0, to(0, 0)[1], 0, to(0, 1.2)[1]);
    foot.addColorStop(0, 'rgba(58, 48, 40, .55)'); foot.addColorStop(1, 'rgba(128, 128, 128, 0)');
    g.fillStyle = foot;
    g.fillRect(0, to(0, 1.2)[1], g.canvas.width, to(0, 0)[1] - to(0, 1.2)[1]);
  }, 40, 'labyrinth-hall-wall'), [-wallW / 2, 0, wallW, wallH], 'xy');
  // Mortar behind the blocks, with an opening for each door.
  const backShape = new THREE.Shape();
  backShape.moveTo(-wallW / 2, 0);
  for (const cx of xs) {
    backShape.lineTo(cx - HALF - FRAME + .02, 0); backShape.lineTo(cx - HALF - FRAME + .02, SPRING);
    backShape.absarc(cx, SPRING, HALF + FRAME - .02, Math.PI, 0, true);
    backShape.lineTo(cx + HALF + FRAME - .02, 0);
  }
  backShape.lineTo(wallW / 2, 0); backShape.lineTo(wallW / 2, wallH); backShape.lineTo(-wallW / 2, wallH); backShape.lineTo(-wallW / 2, 0);
  const mortar = new THREE.MeshStandardMaterial({ map: wallStone.map, normalMap: wallStone.normalMap, color: 0x5a4c44, roughness: 1 });
  const back = new THREE.Mesh(new THREE.ExtrudeGeometry(backShape, { depth: .8, bevelEnabled: false, curveSegments: 40 }), mortar);
  back.position.z = -.85;
  scene.add(back);

  // ---- The frieze: a long carved slab above the four doors ----
  {
    const carve = createEngraver(friezeW, friezeH, { resolution: 170, seed: 44 });
    const p = at(-friezeW / 2, friezeY + friezeH / 2);
    carve.shape(rect(0, 0, friezeW, friezeH));
    carve.engrave(chamfered(...p(-friezeW / 2 + .07, friezeY + .17), friezeW - .14, .34, .06), .008);
    for (let k = 0, x = -friezeW / 2 + .35; x < friezeW / 2 - .3; k++) {
      if (k % 7 === 6) { carve.engrave(polygon([p(x, friezeY + .08), p(x + .06, friezeY), p(x, friezeY - .08), p(x - .06, friezeY)]), .008); x += .2; }
      else { carve.engrave(glyph(k * 5 + 1, ...p(x, friezeY), .1, (k % 3 - 1) * .08), .007); x += .14; }
    }
    carve.crack(cracks(23, 6, [0, 0, friezeW, friezeH], .3), .007);
    const maps = (await carve.buildAsync());
    const shape = new THREE.Shape();
    shape.moveTo(-friezeW / 2, friezeY - friezeH / 2); shape.lineTo(friezeW / 2, friezeY - friezeH / 2);
    shape.lineTo(friezeW / 2, friezeY + friezeH / 2); shape.lineTo(-friezeW / 2, friezeY + friezeH / 2); shape.lineTo(-friezeW / 2, friezeY - friezeH / 2);
    const material = maps.material();
    for (const map of [material.map, material.normalMap, material.aoMap, material.roughnessMap, material.metalnessMap, material.emissiveMap]) {
      if (!map) continue;
      map.repeat.set(1 / friezeW, 1 / friezeH); map.offset.set(.5, -(friezeY - friezeH / 2) / friezeH); map.needsUpdate = true;
    }
    const frieze = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .24, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: 2 }), [material, sideStone]);
    frieze.position.z = -.08;
    frieze.castShadow = frieze.receiveShadow = true;
    scene.add(frieze);
  }

  // ---- The floor ----
  const floorMaterial = builtStone(floorStone, { normal: 1.2 });
  const floor = new THREE.Mesh(await slabFloorAsync({ x: [-16, 16], z: [-.25, 17], seed: 52, surface: floorStone }), floorMaterial);
  floor.receiveShadow = true;
  scene.add(floor);

  // ---- Torches between the doors ----
  [-SPACING * 2, -SPACING, 0, SPACING, SPACING * 2].forEach((x, index) => torch(stage, [x, 2.3, .16], { seed: index * 17 + 3, intensity: 1.7, distance: 5, scale: .9, shadow: index === 1 || index === 3 }));

  // ---- The four doors ----
  const leaves = await leafMaps();
  const arch = await archMaps();
  const archW = 2 * (HALF + FRAME);
  const archShape = new THREE.Shape();
  archShape.moveTo(-HALF - FRAME, 0); archShape.lineTo(-HALF - FRAME, SPRING);
  archShape.absarc(0, SPRING, HALF + FRAME, Math.PI, 0, true);
  archShape.lineTo(HALF + FRAME, 0); archShape.lineTo(HALF, 0); archShape.lineTo(HALF, SPRING);
  archShape.absarc(0, SPRING, HALF, 0, Math.PI, false);
  archShape.lineTo(-HALF, 0); archShape.lineTo(-HALF - FRAME, 0);
  const archGeometry = new THREE.ExtrudeGeometry(archShape, { depth: .8, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 3, curveSegments: 60 });
  const archMaterial = arch.maps.material({ glowColour: 0xff7a3a, glowIntensity: .1 });
  for (const map of [archMaterial.map, archMaterial.normalMap, archMaterial.aoMap, archMaterial.roughnessMap, archMaterial.metalnessMap, archMaterial.emissiveMap]) {
    if (!map) continue;
    map.repeat.set(1 / archW, 1 / (TOP + FRAME)); map.offset.set(.5, 0); map.needsUpdate = true;
  }
  const leafMaterials = [-1, 1].map(side => {
    const material = leaves.material();
    for (const key of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap'] as const) {
      const map = material[key];
      if (!map) continue;
      const copy = map.clone();
      copy.repeat.set(1 / (2 * HALF), 1 / TOP);
      copy.offset.set(side < 0 ? 0 : 1, 0);
      copy.needsUpdate = true;
      material[key] = copy;
    }
    return material;
  });
  const leafGeometries = [-1, 1].map(side => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(-side * HALF, 0); shape.lineTo(-side * HALF, TOP);
    if (side < 0) shape.absarc(HALF, SPRING, HALF, Math.PI / 2, Math.PI, false);
    else shape.absarc(-HALF, SPRING, HALF, Math.PI / 2, 0, true);
    shape.lineTo(0, 0);
    return new THREE.ExtrudeGeometry(shape, { depth: .14, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 40 });
  });
  const unknownKeystone = await keystoneMaterial(null, 0xd08040);
  // The carved keystone of every door, made before the doors (a slice at a time).
  const knownKeystones: THREE.Material[] = [];
  for (const entry of options.doors) knownKeystones.push(await keystoneMaterial(entry.id, entry.hue));
  // The passage behind every door: the opening extruded deep into the wall, seen from inside.
  const passageGeometry = (() => {
    const shape = new THREE.Shape();
    shape.moveTo(-HALF, 0); shape.lineTo(-HALF, SPRING);
    shape.absarc(0, SPRING, HALF, Math.PI, 0, true);
    shape.lineTo(HALF, 0); shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 7, bevelEnabled: false, curveSegments: 32 });
    geometry.translate(0, 0, -7.45);
    return geometry;
  })();
  const hiddenCap = new THREE.MeshBasicMaterial({ visible: false });
  const passageMaterial = new THREE.MeshStandardMaterial({ map: floorStone.map, normalMap: floorStone.normalMap, roughnessMap: floorStone.roughnessMap, color: 0x8a7a70, roughness: 1, side: THREE.DoubleSide });

  type Door = {
    id: string, x: number, hue: THREE.Color, state: LabyrinthDoor['state'], trials: number,
    pivots: THREE.Group[], keystone: THREE.Mesh, known: THREE.Material, lights: Record<'known' | 'sealed', ReturnType<typeof emblemLight>>, gems: { mesh: THREE.Mesh, light: THREE.PointLight }[],
    inside: THREE.PointLight,
    open: number, light: number, lit: number, tremor: number, focus: number,
  };
  const doors: Door[] = options.doors.map((entry, index) => {
    const x = xs[index]!;
    const hue = new THREE.Color(entry.hue);
    const archMesh = new THREE.Mesh(archGeometry, [archMaterial, sideStone]);
    archMesh.position.set(x, 0, -.55);
    archMesh.castShadow = archMesh.receiveShadow = true;
    scene.add(archMesh);
    const pivots = [-1, 1].map((side, k) => {
      const pivot = new THREE.Group();
      pivot.position.set(x + side * HALF, 0, -.16);
      const leaf = new THREE.Mesh(leafGeometries[k]!, [leafMaterials[k]!, sideStone]);
      leaf.position.z = -.07;
      leaf.castShadow = leaf.receiveShadow = true;
      pivot.add(leaf);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.075, .016, 10, 28), bronzeMaterial(index + k));
      ring.position.set(-side * .2, .82, .1);
      pivot.add(ring);
      scene.add(pivot);
      return pivot;
    });
    const known = knownKeystones[index]!;
    const keystoneShape = new THREE.CylinderGeometry(KEY_R, KEY_R + .02, .16, 64);
    // Turned on its axis so the carving stands upright once the disc faces the hall.
    keystoneShape.rotateY(Math.PI / 2);
    const keystone = new THREE.Mesh(keystoneShape, [sideStone, unknownKeystone, sideStone]);
    keystone.rotation.x = Math.PI / 2;
    keystone.position.set(x, medallion.y, .14);
    keystone.castShadow = true;
    scene.add(keystone);
    // The emblem's light over it, and the sealed labyrinth's, as the door is known or not.
    const lights = { known: emblemLight(entry.id, hue, 2 * KEY_R), sealed: emblemLight(null, new THREE.Color(0xd08040), 2 * KEY_R) };
    for (const light of [lights.known, lights.sealed]) {
      light.mesh.position.set(x, medallion.y, .14 + .08 + .012);
      scene.add(light.mesh);
    }
    const gems = arch.sockets.map(a => {
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(.045), new THREE.MeshStandardMaterial({ color: 0x241612, emissive: hue, emissiveIntensity: 0, roughness: .25, metalness: .2 }));
      mesh.scale.set(1, .75, .55);
      mesh.position.set(x + Math.cos(a) * arch.mid, SPRING + Math.sin(a) * arch.mid, .28);
      const light = new THREE.PointLight(hue, 0, 1.2, 1.8);
      light.position.copy(mesh.position).setZ(.55);
      scene.add(mesh, light);
      return { mesh, light };
    });
    // Behind the door, a vaulted passage of the same stone running into the dark, lit near its
    // mouth by a fire of the ascendancy's colour: it shows through the seam of a door known, lights
    // the inner faces of the leaves and spills on the floor of the hall when the door stands open.
    const passage = new THREE.Mesh(passageGeometry, [hiddenCap, passageMaterial]);
    passage.position.x = x;
    passage.receiveShadow = true;
    scene.add(passage);
    const inside = new THREE.PointLight(hue, 0, 7, 1.3);
    inside.position.set(x, SPRING + .35, -1.5);
    scene.add(inside);
    return {
      id: entry.id, x, hue, state: entry.state, trials: entry.trials, pivots, keystone, known, lights, gems, inside,
      open: 0, light: 0, lit: 0, tremor: 0, focus: 0,
    };
  });

  // ---- Dust: shed by a door under the hand ----
  const DUST = 300;
  const dustPositions = new Float32Array(DUST * 3), dustColours = new Float32Array(DUST * 3);
  const dustVelocity = new Float32Array(DUST * 3), dustLife = new Float32Array(DUST), dustSpan = new Float32Array(DUST);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeometry.setAttribute('color', new THREE.BufferAttribute(dustColours, 3));
  const dustCloud = new THREE.Points(dustGeometry, new THREE.PointsMaterial({
    size: .026, map: stage.keep(glowTexture(64, .2)), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  dustCloud.frustumCulled = false;
  scene.add(dustCloud);
  let dustCursor = 0;
  const rand = random(9);
  function shed(door: Door, count: number, force: number) {
    for (let k = 0; k < count; k++) {
      const i = dustCursor;
      dustCursor = (dustCursor + 1) % DUST;
      const seam = rand() < .55;
      const x = door.x + (seam ? (rand() - .5) * .05 : (rand() - .5) * HALF * 1.9);
      const y = seam ? .2 + rand() * (SPRING + HALF * .6) : SPRING + Math.sqrt(Math.max(0, HALF * HALF - (x - door.x) ** 2)) - .03;
      dustPositions.set([x, y, .03 + rand() * .05], i * 3);
      dustVelocity.set([(rand() - .5) * .1 * force, -(.05 + rand() * .18) * force, (.03 + rand() * .1) * force], i * 3);
      dustLife[i] = dustSpan[i] = 1.1 + rand() * 1.5;
    }
  }

  // ---- Each frame: every door eases toward its state ----
  let focused = -1;
  // The camera through a door (0 → 1): from the hall, lined up with the door, over the threshold
  // and down the passage until the dark closes over it.
  let flight: { door: Door, t: number } | null = null;
  const fog = scene.fog as THREE.Fog;
  const smooth = (from: number, to: number, t: number) => { const k = Math.max(0, Math.min(1, (t - from) / (to - from))); return k * k * (3 - 2 * k); };
  /** The pace of a crossing: from rest, then a steady walk that does not slow at the end, so the
   *  scene beyond takes it over still moving. Played backward, a step back that comes to rest. */
  const stride = (t: number) => t * t * (2 - t);
  function takeOff(door: Door, t: number) { flight = { door, t }; }
  /** The way through a door, from where the camera rests now (it follows the size of the screen). */
  function pathThrough(door: Door) {
    return new THREE.CatmullRomCurve3([
      home.position.clone(),
      new THREE.Vector3(door.x * .55 + home.position.x * .45, 1.55, Math.min(6.2, home.position.z - 3)),
      new THREE.Vector3(door.x, 1.32, 2.6),
      new THREE.Vector3(door.x, 1.22, .3),
      new THREE.Vector3(door.x, 1.16, -2.8),
    ], false, 'centripetal');
  }
  stage.onTick((time, delta) => {
    const ease = (rate: number) => 1 - Math.exp(-delta * rate);
    for (const [index, door] of doors.entries()) {
      const open = door.state === 'active' ? 1.2 : door.state === 'open' ? .07 : 0;
      const light = door.state === 'active' ? 1 : door.state === 'open' ? .4 : 0;
      door.open += (open - door.open) * ease(flight?.door === door ? 2.8 : door.state === 'active' ? 1.6 : 3);
      door.light += (light - door.light) * ease(2);
      door.lit += (door.trials - door.lit) * ease(3);
      door.focus += ((index === focused ? 1 : 0) - door.focus) * ease(5);
      door.tremor = Math.max(0, door.tremor - delta * 1.8);
      const shiver = Math.sin(time * 61 + index) * door.tremor * .01;
      door.pivots[0]!.rotation.y = door.open + shiver;
      door.pivots[1]!.rotation.y = -door.open - shiver;
      // The keystone reveals the seal once the door is known.
      const materials = door.keystone.material as THREE.Material[];
      materials[1] = door.state === 'sealed' ? unknownKeystone : door.known;
      const keyMaterial = materials[1] as THREE.MeshStandardMaterial;
      keyMaterial.emissiveIntensity = (door.state === 'sealed' ? .35 : .9 + door.light * .8) * (1 + Math.sin(time * 2.2 + index) * .15) + door.focus * .4;
      // The emblem lives: brighter on the door worn and under the hand.
      const known = door.state !== 'sealed';
      door.lights.known.mesh.visible = known;
      door.lights.sealed.mesh.visible = !known;
      const live = known ? door.lights.known : door.lights.sealed;
      live.uniforms.time.value = time + index * 1.3;
      live.uniforms.level.value = known ? .75 + door.light * .35 + door.focus * .5 : .5 + door.focus * .4;
      door.gems.forEach((gem, k) => {
        const on = Math.max(0, Math.min(1, door.lit - k));
        (gem.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = on * (2.6 + Math.sin(time * 3 + k) * .3);
        gem.light.intensity = on * .6;
      });
      // The fire in the passage breathes; a door known glows at its seam, the door worn spills it.
      door.inside.intensity = (door.light * 34 + door.focus * 3) * (1 + Math.sin(time * 7.3 + index) * .05 + Math.sin(time * 2.1 + index * 2) * .07);
    }
    for (let i = 0; i < DUST; i++) {
      if (dustLife[i]! <= 0) { dustColours.set([0, 0, 0], i * 3); continue; }
      dustLife[i]! -= delta;
      dustVelocity[i * 3 + 1]! -= delta * .18;
      for (let a = 0; a < 3; a++) dustVelocity[i * 3 + a]! *= Math.exp(-delta * 1.4);
      for (let a = 0; a < 3; a++) dustPositions[i * 3 + a]! += dustVelocity[i * 3 + a]! * delta;
      const t = Math.max(0, dustLife[i]! / dustSpan[i]!);
      const g = Math.sin(Math.PI * t) * .55;
      dustColours.set([.85 * g, .66 * g, .48 * g], i * 3);
    }
    dustGeometry.attributes.position!.needsUpdate = true;
    dustGeometry.attributes.color!.needsUpdate = true;
    // The four doors always fit the width of the screen: the camera stands back on narrow formats.
    const across = Math.tan(THREE.MathUtils.degToRad(stage.camera.fov / 2)) * stage.camera.aspect;
    const stand = Math.max(11.6, (SPACING * 2 + HALF + FRAME + 1.1) / across);
    home.position.z = stand;
    home.position.y = 2.1 + (stand - 11.6) * .06;
    home.look.y = 1.95 - (stand - 11.6) * .09;
    if (flight) {
      // Along the curve; the eyes leave the hall for the depth of the passage early, and past the
      // threshold the dark closes in (the fog shrinks onto the camera) until nothing is left.
      const t = flight.t, x = flight.door.x;
      const position = pathThrough(flight.door).getPointAt(t);
      const look = home.look.clone().lerp(new THREE.Vector3(x, 1.12, -12), smooth(0, .55, t));
      stage.frame(position.toArray(), look.toArray());
      const dark = smooth(.6, .97, t);
      fog.near = 13 * (1 - dark);
      fog.far = 30 * (1 - dark) + .3 * dark;
      return;
    }
    fog.near = 13; fog.far = 30;
    // The camera leans a little toward the door in focus.
    const target = focused < 0 ? 0 : doors[focused]!.x * .18;
    home.position.x += (target - home.position.x) * ease(2);
    home.look.x += (target * .9 - home.look.x) * ease(2);
    stage.frame(home.position.toArray(), home.look.toArray());
  });

  /** The camera walks to a door and through it, its leaves swinging wide before it, down the
   *  passage lit by its fire, into the dark: the page then raises the scene beyond out of it. */
  async function enter(door: Door) {
    stage.setLean(0);
    focused = -1;
    door.state = 'active';
    door.tremor = .6;
    stage.shake(.2);
    shed(door, 50, 1);
    takeOff(door, 0);
    await tween(stage, 3.2, t => { flight!.t = stride(t); }, t => t);
  }
  /** The camera stands at once in the dark of a door's passage, its leaves wide (before coming out). */
  function threshold(door: Door) {
    stage.setLean(0);
    focused = -1;
    door.state = 'active';
    door.open = 1.2;
    door.light = 1;
    takeOff(door, 1);
  }
  /** The camera backs out of the passage, over the threshold, into the hall. */
  async function emerge(door: Door) {
    stage.setLean(0);
    if (!flight) takeOff(door, 1);
    await tween(stage, 3, t => { flight!.t = stride(1 - t); }, t => t);
    flight = null;
    stage.setLean(1);
  }

  /** Where a door stands on the canvas, from 0 to 1 on both axes. */
  function doorRect(index: number) {
    const door = doors[index];
    if (!door) return null;
    const corner = (x: number, y: number) => new THREE.Vector3(x, y, 0).project(stage.camera);
    const a = corner(door.x - HALF - FRAME, 0), b = corner(door.x + HALF + FRAME, medallion.y + medallion.r);
    return { left: (a.x + 1) / 2, right: (b.x + 1) / 2, top: (1 - b.y) / 2, bottom: (1 - a.y) / 2 };
  }

  await stage.compile();
  await wait(stage, .05);
  return {
    stage,
    act(name: string, payload?: unknown) {
      if (name === 'pose') {
        for (const [index, entry] of (payload as LabyrinthDoor[]).entries()) {
          const door = doors[index];
          if (!door) continue;
          if (entry.state === 'active' && door.state !== 'active') stage.shake(.25);
          door.state = entry.state;
          door.trials = entry.trials;
        }
        return;
      }
      const door = doors[payload as number];
      if (name === 'focus') { focused = typeof payload === 'number' ? payload : -1; return; }
      if (name === 'rest') { flight = null; stage.setLean(1); return; }
      if (!door) return;
      if (name === 'enter') return enter(door);
      if (name === 'threshold') return threshold(door);
      if (name === 'emerge') return emerge(door);
      if (name === 'tease' && door.state !== 'active') { door.tremor = Math.max(door.tremor, .5); shed(door, 16, .6); }
      if (name === 'push') { door.tremor = 1; stage.shake(.3); shed(door, 60, 1.2); }
    },
    rect: doorRect,
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}

export type Labyrinth = Awaited<ReturnType<typeof createLabyrinth>>;
