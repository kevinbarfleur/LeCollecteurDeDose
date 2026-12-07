import * as THREE from 'three';
import { arc, chamfered, circle, createEngraver, cracks, glyph, polygon, polyline, rect } from '~/utils/labyrinth3d/carving';
import { bronzeMaterial, goldMaterial } from '~/utils/labyrinth3d/materials';
import { blockWall, builtStone, grime, grimeCanvas, random, slabFloor, stoneSurface } from '~/utils/labyrinth3d/masonry';
import { createStage, ease, glowTexture, tween, wait } from '~/utils/labyrinth3d/stage';

// The Labyrinth of the ascendancies: four trial doors carved in the stone of the Altar, side by
// side in one wall. Each keystone bears the seal of its ascendancy (an unknown labyrinth while its
// feat is not done); three sigils on each arch light up as the feat advances (Izaro's three
// trials). A door whose feat is done lets its light leak through the seam of its leaves; the
// door of the ascendancy worn stands open on its light, crowned. Under the hand a door shudders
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
  return carve.build();
}

/** The arch of a door: fillets, a band of glyphs, three sigil sockets, plinths. Shared too. */
function archMaps() {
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
  return { maps: carve.build(), sockets, mid };
}

/** The seal of an ascendancy carved in its keystone, glowing in its colour. */
function keystoneMaterial(id: string | null, hue: THREE.ColorRepresentation) {
  const carve = createEngraver(1, 1, { resolution: 300, seed: 7 + (id?.length ?? 0) * 13 });
  carve.shape(circle(.5, .5, .48));
  carve.plate(circle(.5, .5, .36), 1.2);
  carve.engrave(circle(.5, .5, .36), .008);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; carve.engrave(glyph(i + 2, .5 + Math.cos(a) * .42, .5 + Math.sin(a) * .42, .055, a + Math.PI / 2), .006); }
  const ring = (r: number, from: number, to: number) => carve.glowLine(arc(.5, .5, r, from, to), .012);
  if (id === 'vaal_priest') {
    // A Vaal ziggurat and its eye.
    const steps: [number, number][] = [[.24, .7], [.24, .63], [.3, .63], [.3, .55], [.36, .55], [.36, .47], [.42, .47], [.42, .38], [.58, .38], [.58, .47], [.64, .47], [.64, .55], [.7, .55], [.7, .63], [.76, .63], [.76, .7]];
    carve.glowLine(polyline([...steps, [.24, .7]]), .014);
    carve.engrave(polyline([[.36, .63], [.64, .63]]), .008);
    carve.glowLine(circle(.5, .3, .045), .012);
    carve.gem(circle(.5, .3, .02));
  } else if (id === 'perandus_gambler') {
    // A sun: a disc, its rays, the coin of Perandus at its heart.
    carve.glowLine(circle(.5, .5, .15), .014);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, long = i % 2 ? .27 : .31;
      carve.glowLine(polyline([[.5 + Math.cos(a) * .19, .5 + Math.sin(a) * .19], [.5 + Math.cos(a) * long, .5 + Math.sin(a) * long]]), .012);
    }
    carve.engrave(circle(.5, .5, .09), .008);
    carve.gem(circle(.5, .5, .04));
  } else if (id === 'karui_guardian') {
    // A koru unrolling from its eye, and a fern leaf.
    const koru: [number, number][] = [];
    for (let k = 0; k <= 60; k++) { const t = k / 60, a = t * 2.4 * Math.PI * 2, r = .27 * (.12 + t * .88); koru.push([.5 + Math.cos(a) * r, .5 + Math.sin(a) * r]); }
    carve.glowLine(polyline(koru), .015);
    carve.gem(circle(.5, .5, .03));
  } else if (id === 'kalguuran_explorer') {
    // A compass star in a hexagon of runes.
    const hexagon = polygon(Array.from({ length: 6 }, (_, k) => { const a = k / 6 * Math.PI * 2 + Math.PI / 6; return [.5 + Math.cos(a) * .27, .5 + Math.sin(a) * .27] as [number, number]; }));
    carve.engrave(hexagon, .009);
    const star: [number, number][] = [];
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2 - Math.PI / 2, r = k % 2 ? .08 : k % 4 === 0 ? .25 : .16; star.push([.5 + Math.cos(a) * r, .5 + Math.sin(a) * r]); }
    carve.glowLine(polyline([...star, star[0]!]), .012);
    carve.gem(circle(.5, .5, .03));
  } else {
    // Unknown: the labyrinth of Izaro, broken rings around a dark heart.
    ring(.28, -1.2, 4.3); ring(.21, 1.9, 7.4); ring(.14, -2.6, 2.9); ring(.07, .6, 5.6);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; carve.engrave(polyline([[.5 + Math.cos(a) * .07, .5 + Math.sin(a) * .07], [.5 + Math.cos(a) * .14, .5 + Math.sin(a) * .14]]), .007); }
  }
  carve.crack(cracks(31 + (id?.length ?? 0), 3, [0, 0, 1, 1], .25), .006);
  return carve.build().material({ glowColour: hue, glowIntensity: id ? 1.4 : .25 });
}

/** A soft radial light, for what shines behind an open door. */
function beyondTexture(hue: THREE.Color) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 256;
  const context = canvas.getContext('2d')!;
  // The doorway filled with light, brighter low and in the middle, fading to its edges.
  const c = (a: number) => `rgba(${Math.round(hue.r * 255)}, ${Math.round(hue.g * 255)}, ${Math.round(hue.b * 255)}, ${a})`;
  context.save();
  context.scale(1, 2.1);
  const gradient = context.createRadialGradient(64, 76, 2, 64, 76, 76);
  gradient.addColorStop(0, c(1));
  gradient.addColorStop(.45, c(.7));
  gradient.addColorStop(1, c(0));
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  context.restore();
  const floorGlow = context.createLinearGradient(0, 256, 0, 150);
  floorGlow.addColorStop(0, 'rgba(255, 240, 210, .55)');
  floorGlow.addColorStop(1, 'rgba(255, 240, 210, 0)');
  context.fillStyle = floorGlow;
  context.fillRect(0, 150, 128, 106);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export async function createLabyrinth(canvas: HTMLCanvasElement, options: { doors: LabyrinthDoor[] }) {
  const stage = createStage(canvas, { fov: 30, bloom: .75 });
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
  const archOut = HALF + FRAME + .025, medallion = { r: .4, y: TOP + FRAME + .28 };
  const floorOf = (x: number) => {
    let top = -Infinity;
    for (const cx of xs) {
      const dx = x - cx;
      if (Math.abs(dx) <= archOut) top = Math.max(top, SPRING + Math.sqrt(Math.max(0, archOut ** 2 - dx * dx)));
      if (Math.abs(dx) <= medallion.r) top = Math.max(top, medallion.y + Math.sqrt(medallion.r ** 2 - dx * dx));
    }
    return top;
  };
  const blocks = new THREE.Mesh(blockWall({
    width: wallW, height: wallH, z: .15, seed: 31, surface: wallStone, floorOf,
    breaks: xs.flatMap(cx => [cx - archOut, cx + archOut, cx - medallion.r, cx + medallion.r]),
    bands: [{ y: friezeY - friezeH / 2, height: friezeH, clear: friezeW / 2 + .03 }],
  }), builtStone(wallStone, { normal: 1.4 }));
  blocks.castShadow = blocks.receiveShadow = true;
  scene.add(blocks);
  grime(blocks.material as THREE.MeshStandardMaterial, grimeCanvas(wallW, wallH, 31, (g, to) => {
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
  }), [-wallW / 2, 0, wallW, wallH], 'xy');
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
  // Darkness behind the doors: nothing but what their light will show.
  const void_ = new THREE.Mesh(new THREE.PlaneGeometry(wallW, 6), new THREE.MeshBasicMaterial({ color: 0x030202 }));
  void_.position.set(0, 3, -1.9);
  scene.add(void_);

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
    const maps = carve.build();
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
  const floor = new THREE.Mesh(slabFloor({ x: [-16, 16], z: [-.25, 17], seed: 52, surface: floorStone }), floorMaterial);
  floor.receiveShadow = true;
  scene.add(floor);

  // ---- Torches between the doors ----
  const flameMap = stage.keep(glowTexture(128, .15));
  const torchList = [-SPACING * 2, -SPACING, 0, SPACING, SPACING * 2].map((x, index) => {
    const sconce = new THREE.Group();
    sconce.position.set(x, 2.25, .12);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.03, .04, .45, 12), bronzeMaterial(index + 3));
    arm.rotation.x = Math.PI / 2.6;
    arm.position.set(0, -.11, .11);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.13, .06, .13, 20, 1, true), bronzeMaterial(index + 4));
    bowl.position.set(0, .05, .23);
    const coals = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff7a2a }));
    coals.scale.y = .35;
    coals.position.set(0, .1, .23);
    sconce.add(arm, bowl, coals);
    const flames = [0, 1, 2].map(k => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameMap, color: k ? 0xff9a3a : 0xffe0a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sprite.position.set(0, .26 + k * .07, .23);
      sconce.add(sprite);
      return sprite;
    });
    const light = new THREE.PointLight(0xff9a4a, 1.6, 5, 1.7);
    light.position.set(0, .4, .4);
    sconce.add(light);
    scene.add(sconce);
    return { light, flames, seed: index * 7.3 };
  });

  // ---- The four doors ----
  const leaves = leafMaps();
  const arch = archMaps();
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
  const unknownKeystone = keystoneMaterial(null, 0xd08040);
  const crownMaterial = goldMaterial(5);

  type Door = {
    id: string, x: number, hue: THREE.Color, state: LabyrinthDoor['state'], trials: number,
    pivots: THREE.Group[], keystone: THREE.Mesh, known: THREE.Material, gems: { mesh: THREE.Mesh, light: THREE.PointLight }[],
    beyond: THREE.Mesh, glow: THREE.PointLight, crown: THREE.Group,
    open: number, light: number, crowned: number, lit: number, tremor: number, focus: number,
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
    const known = keystoneMaterial(entry.id, hue);
    const keystone = new THREE.Mesh(new THREE.CylinderGeometry(.36, .38, .16, 64), [sideStone, unknownKeystone, sideStone]);
    keystone.rotation.x = Math.PI / 2;
    keystone.position.set(x, medallion.y, .14);
    keystone.castShadow = true;
    scene.add(keystone);
    const gems = arch.sockets.map(a => {
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(.045), new THREE.MeshStandardMaterial({ color: 0x241612, emissive: hue, emissiveIntensity: 0, roughness: .25, metalness: .2 }));
      mesh.scale.set(1, .75, .55);
      mesh.position.set(x + Math.cos(a) * arch.mid, SPRING + Math.sin(a) * arch.mid, .28);
      const light = new THREE.PointLight(hue, 0, 1.2, 1.8);
      light.position.copy(mesh.position).setZ(.55);
      scene.add(mesh, light);
      return { mesh, light };
    });
    // What shines behind the door: a light in its colour, and its glow in the doorway.
    const beyond = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF + .1, TOP + .1), new THREE.MeshBasicMaterial({
      map: stage.keep(beyondTexture(hue)), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    beyond.position.set(x, TOP / 2, -.6);
    scene.add(beyond);
    const glow = new THREE.PointLight(hue, 0, 7, 1.6);
    glow.position.set(x, 1.3, .9);
    scene.add(glow);
    // The crown of the ascendancy worn: a gold circlet that floats above its keystone.
    const crown = new THREE.Group();
    const circlet = new THREE.Group();
    const band = new THREE.Mesh(new THREE.TorusGeometry(.24, .03, 14, 56), crownMaterial);
    band.rotation.x = Math.PI / 2;
    circlet.add(band);
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * Math.PI * 2, tall = k % 2 ? .12 : .2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(.032, tall, 8), crownMaterial);
      spike.position.set(Math.cos(a) * .24, tall / 2 + .02, Math.sin(a) * .24);
      circlet.add(spike);
      if (!(k % 2)) {
        const pearl = new THREE.Mesh(new THREE.SphereGeometry(.022, 10, 8), new THREE.MeshStandardMaterial({ color: 0x241612, emissive: hue, emissiveIntensity: 2.2 }));
        pearl.position.set(Math.cos(a) * .24, tall + .04, Math.sin(a) * .24);
        circlet.add(pearl);
      }
    }
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(.055), new THREE.MeshStandardMaterial({ color: 0x241612, emissive: hue, emissiveIntensity: 3 }));
    jewel.position.set(0, .03, .26);
    circlet.add(jewel);
    // Seen a little from above, so it reads as a crown.
    circlet.rotation.x = .38;
    crown.add(circlet);
    crown.position.set(x, medallion.y + .78, .3);
    crown.scale.setScalar(.001);
    crown.scale.setScalar(.001);
    scene.add(crown);
    return {
      id: entry.id, x, hue, state: entry.state, trials: entry.trials, pivots, keystone, known, gems, beyond, glow, crown,
      open: 0, light: 0, crowned: 0, lit: 0, tremor: 0, focus: 0,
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
  // The camera through a door: from the hall to the doorway and into the light (0 → 1).
  let flight: { door: Door, t: number } | null = null;
  let flare = 0;
  stage.onTick((time, delta) => {
    for (const torch of torchList) {
      const flicker = Math.sin(time * 9 + torch.seed) * .5 + Math.sin(time * 23 + torch.seed * 2) * .3 + Math.sin(time * 4.1 + torch.seed) * .2;
      torch.light.intensity = 1.5 + flicker * .4;
      torch.flames.forEach((flame, k) => { const s = .28 - k * .06 + flicker * .03; flame.scale.set(s * .8, s * 1.5, 1); });
    }
    const ease = (rate: number) => 1 - Math.exp(-delta * rate);
    for (const [index, door] of doors.entries()) {
      const open = door.state === 'active' ? 1.2 : door.state === 'open' ? .07 : 0;
      const light = door.state === 'active' ? 1 : door.state === 'open' ? .4 : 0;
      door.open += (open - door.open) * ease(door.state === 'active' ? 1.6 : 3);
      door.light += (light - door.light) * ease(2);
      door.crowned += ((door.state === 'active' ? 1 : 0) - door.crowned) * ease(2.4);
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
      door.gems.forEach((gem, k) => {
        const on = Math.max(0, Math.min(1, door.lit - k));
        (gem.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = on * (2.6 + Math.sin(time * 3 + k) * .3);
        gem.light.intensity = on * .6;
      });
      (door.beyond.material as THREE.MeshBasicMaterial).opacity = door.light * (.85 + Math.sin(time * 1.7 + index) * .08);
      const flaring = flight?.door === door ? flare : 0;
      door.glow.intensity = door.light * 9 + door.focus * .8 + flaring * 30;
      if (flaring) (door.beyond.material as THREE.MeshBasicMaterial).opacity = Math.min(1, door.light + flaring);
      const crownScale = Math.max(.001, door.crowned * 1.25);
      door.crown.scale.setScalar(crownScale);
      door.crown.position.y = medallion.y + .78 + Math.sin(time * 1.3 + index) * .04 + (1 - door.crowned) * .5;
      (door.crown.children[0] as THREE.Group).rotation.y = time * .45;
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
    home.position.z += (stand - home.position.z) * (flight ? 0 : 1);
    home.position.y = 2.1 + (stand - 11.6) * .06;
    home.look.y = 1.95 - (stand - 11.6) * .09;
    if (flight) {
      // Hall → doorway → into the light: a curve that lines up with the door, then goes through.
      const t = flight.t, x = flight.door.x;
      const a = home.position, b = new THREE.Vector3(x, 1.4, 3.4), c = new THREE.Vector3(x, 1.2, -1.4);
      const position = a.clone().multiplyScalar((1 - t) ** 2).add(b.clone().multiplyScalar(2 * t * (1 - t))).add(c.clone().multiplyScalar(t * t));
      const look = home.look.clone().lerp(new THREE.Vector3(x, 1.2, -8), Math.min(1, t * 1.6));
      stage.frame(position.toArray(), look.toArray());
      return;
    }
    // The camera leans a little toward the door in focus.
    const target = focused < 0 ? 0 : doors[focused]!.x * .18;
    home.position.x += (target - home.position.x) * ease(2);
    home.look.x += (target * .9 - home.look.x) * ease(2);
    stage.frame(home.position.toArray(), home.look.toArray());
  });

  /** The camera crosses a door: its leaves swing wide, its light swells, the camera goes in. */
  async function enter(door: Door) {
    stage.setLean(0);
    focused = -1;
    door.state = 'active';
    door.tremor = 1;
    shed(door, 80, 1.4);
    stage.shake(.35);
    await wait(stage, .7);
    flight = { door, t: 0 };
    await tween(stage, 2.1, t => { flight!.t = t; flare = Math.max(0, (t - .45) / .55); }, ease.inOut);
  }
  /** The camera comes back out of a door, into the hall. */
  async function emerge(door: Door) {
    stage.setLean(0);
    flight = { door, t: 1 };
    flare = 1;
    await tween(stage, 2.2, t => { flight!.t = 1 - t; flare = Math.max(0, 1 - t * 2); }, ease.inOut);
    flight = null;
    flare = 0;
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
      if (!door) return;
      if (name === 'enter') return enter(door);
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
