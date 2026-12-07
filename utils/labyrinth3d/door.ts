import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { arc, chamfered, circle, createEngraver, cracks, glyph, polygon, polyline, rect, sigil } from '~/utils/labyrinth3d/carving';
import { bronzeMaterial } from '~/utils/labyrinth3d/materials';
import { createStage, ease, glowTexture, tween, wait } from '~/utils/labyrinth3d/stage';

// The trial door of the Labyrinth, carved like the 3D Altar: masonry with an inscribed frieze,
// an arch whose band of glyphs is inlaid with bronze and set with three trial sigils, two leaves
// sunk with chamfered panels and the Altar's diamond. Behind the door: darkness. Crossing it is a
// page transition: the camera passes the threshold, the Altar floats far away on nothing, the
// camera comes to rest exactly where the Altar page shows it, and the page takes over.
// Actions: trial (a trial is passed), open, traverse, seal.

const HALF = 1.1, SPRING = 2.2, TOP = SPRING + HALF, FRAME = .42;
const ALTAR_Z = -16, ALTAR_Y = 2;
/** Height of the seal's drawing (its SVG viewBox, 450 units) in metres. */
const SEAL_HEIGHT = 450 * .0105;
const PAGE_BACKGROUND = new THREE.Color(0x0c0b0d);

/** Maps of a carving drawn over a world rectangle, placed on geometry whose UVs are world x, y. */
function place(material: THREE.MeshStandardMaterial, x0: number, y0: number, width: number, height: number) {
  for (const map of [material.map, material.normalMap, material.aoMap, material.roughnessMap, material.metalnessMap, material.emissiveMap]) {
    if (!map) continue;
    map.repeat.set(1 / width, 1 / height);
    map.offset.set(-x0 / width, -y0 / height);
    map.needsUpdate = true;
  }
  return material;
}

/** World (x, y with y up) to drawing (x, y with y down) for a drawing whose top-left is (x0, top). */
const at = (x0: number, top: number) => (x: number, y: number) => [x - x0, top - y] as [number, number];

async function rasterizeSeal(source: SVGSVGElement, body: string, width: number, height: number) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('xmlns', ns);
  svg.setAttribute('viewBox', '0 0 360 450');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  const content = document.createElementNS(ns, 'g');
  content.innerHTML = body;
  svg.append(source.querySelector('defs')!.cloneNode(true), content);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The Altar seen from afar: its real drawing, its outline, the relief of its engraving. */
async function altarStandIn(source: SVGSVGElement) {
  const id = (suffix: string) => source.querySelector(`[id$="-${suffix}"]`)?.id;
  const plateD = source.querySelector(`[id$="-plate"] path`)!.getAttribute('d')!;
  const face = await rasterizeSeal(source, `<use href="#${id('face')}"/>`, 720, 900);
  // The engraving runs under the socket in the drawing: it is not carved there (as on the Altar).
  const rim = source.querySelector('.vaal-seal__socket > path')?.getAttribute('d');
  const traces = await rasterizeSeal(source, `<rect x="-60" y="-60" width="480" height="570" fill="#000"/><use href="#${id('traces')}" stroke="#fff" stroke-width="3.2"/>${rim ? `<path d="${rim}" fill="#000"/>` : ''}`, 720, 900);
  // Normals from the engraving, blurred into soft grooves.
  const soft = document.createElement('canvas');
  soft.width = 720; soft.height = 900;
  const s = soft.getContext('2d')!;
  s.filter = 'blur(1.2px)';
  s.drawImage(traces, 0, 0);
  const { data } = s.getImageData(0, 0, 720, 900);
  const normal = document.createElement('canvas');
  normal.width = 720; normal.height = 900;
  const image = normal.getContext('2d')!.createImageData(720, 900);
  const h = (x: number, y: number) => -data[(Math.max(0, Math.min(899, y)) * 720 + Math.max(0, Math.min(719, x))) * 4]! / 255 * 2.4;
  for (let y = 0; y < 900; y++) for (let x = 0; x < 720; x++) {
    let nx = (h(x - 1, y) - h(x + 1, y)) * 1.5, ny = (h(x, y + 1) - h(x, y - 1)) * 1.5, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    image.data.set([(nx * .5 + .5) * 255, (ny * .5 + .5) * 255, (nz * .5 + .5) * 255, 255], (y * 720 + x) * 4);
  }
  normal.getContext('2d')!.putImageData(image, 0, 0);
  const texture = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.flipY = false;
    map.repeat.set(1 / 360, 1 / 450);
    map.anisotropy = 8;
    return map;
  };
  const paths = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${plateD}"/></svg>`).paths;
  const shapes = paths.flatMap(path => SVGLoader.createShapes(path));
  const geometry = new THREE.ExtrudeGeometry(shapes, { depth: 30, bevelEnabled: true, bevelSize: 3, bevelThickness: 3, bevelSegments: 3, curveSegments: 24 });
  // The drawing also lights itself: at the end of the crossing the Altar shows its exact colours,
  // the same as the page it hands over to.
  const faceMap = texture(face, true);
  const top = new THREE.MeshStandardMaterial({ map: faceMap, normalMap: texture(normal, false), roughness: .82, metalness: .1, emissiveMap: faceMap, emissive: 0xffffff, emissiveIntensity: 0 });
  const side = new THREE.MeshStandardMaterial({ color: 0x2a1f1b, roughness: .95 });
  // SVG units, y down: centre, flip to y up and scale to metres. The face looks toward +z.
  geometry.translate(-180, -225, 0);
  const mesh = new THREE.Mesh(geometry, [top, side]);
  mesh.scale.set(.0105, -.0105, -.0105);
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, top };
}

/** Where the Altar stands in the scene, as seen on the canvas, for the page to follow. */
export type AltarProjection = { x: number, y: number, height: number, presence: number }

/**
 * `overlay`: the scene is drawn over the real Altar page. Nothing stands behind the door; the
 * scene only tells, frame by frame, where the Altar would be (`onAltar`), and the page moves its
 * own Altar there. At the end of the crossing the projection is exactly the page's own place.
 */
export async function createDoor(canvas: HTMLCanvasElement, options: { seal?: SVGSVGElement | null, overlay?: boolean } = {}) {
  const stage = createStage(canvas, { fov: 30, bloom: .7, transparent: options.overlay });
  const { scene } = stage;
  const home = { position: new THREE.Vector3(0, 2.05, 12.5), look: new THREE.Vector3(0, 1.95, 0) };
  stage.frame(home.position.toArray(), home.look.toArray());
  const fog = new THREE.Fog(0x050304, 9, 21);
  scene.fog = fog;
  if (!options.overlay) scene.background = new THREE.Color(0x050304);

  // ---- Light: a warm key from above, as on the Altar page, and two torches ----
  scene.add(new THREE.HemisphereLight(0x8a7060, 0x0a0606, .14));
  const key = new THREE.SpotLight(0xffd2a8, 46, 26, .5, .7, 1.5);
  key.position.set(-4, 9, 8);
  key.target.position.set(0, 1.8, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -.0003;
  scene.add(key, key.target);

  // ---- The wall: masonry courses, a frieze of glyphs above the door ----
  const wallW = 22, wallH = options.overlay ? 14 : 7.5;
  const wallCarve = createEngraver(wallW, wallH, { resolution: 90, seed: 12 });
  {
    const p = at(-wallW / 2, wallH);
    const doorway = new Path2D();
    doorway.moveTo(...p(-wallW / 2, 0));
    doorway.lineTo(...p(-HALF - FRAME, 0));
    doorway.lineTo(...p(-HALF - FRAME, SPRING));
    doorway.arc(...p(0, SPRING), HALF + FRAME, Math.PI, 0);
    doorway.lineTo(...p(HALF + FRAME, 0));
    doorway.lineTo(...p(wallW / 2, 0));
    doorway.lineTo(...p(wallW / 2, wallH));
    doorway.lineTo(...p(-wallW / 2, wallH));
    doorway.closePath();
    wallCarve.shape(doorway);
    // Courses of stone, offset every other row.
    let row = 0;
    for (let y = 0; y < wallH; y += .62, row++) {
      wallCarve.line(polyline([p(-wallW / 2, y), p(wallW / 2, y)]), .035);
      for (let x = -wallW / 2 + (row % 2) * .55 + ((row * 37) % 5) * .07; x < wallW / 2; x += 1.1 + ((row * 13 + Math.round(x * 7)) % 4) * .12) {
        wallCarve.line(polyline([p(x, y), p(x, y + .62)]), .035);
      }
    }
    // Each block its own tone, as quarried stone never matches.
    const tone = wallCarve.colour;
    for (let y = 0, r = 0; y < wallH; y += .62, r++) {
      for (let x = -wallW / 2 - .5; x < wallW / 2; x += 1.1) {
        const v = Math.sin(x * 12.9898 + r * 78.233) * 43758.5453 % 1;
        tone.fillStyle = v > 0 ? `rgba(255, 214, 170, ${v * .06})` : `rgba(0, 0, 0, ${-v * .22})`;
        tone.fillRect(...p(x + (r % 2) * .55, y + .62), 1.1, .62);
      }
    }
    // The frieze: a raised band, two fillets, small glyphs grouped between ornaments.
    const friezeY = TOP + FRAME + .95;
    wallCarve.plate(chamfered(...p(-3.7, friezeY + .3), 7.4, .6, .12), 1.4);
    wallCarve.engrave(chamfered(...p(-3.62, friezeY + .23), 7.24, .46, .09), .009);
    for (let k = 0, x = -3.35; x < 3.4; k++) {
      if (k % 6 === 5) {
        wallCarve.engrave(polygon([p(x, friezeY + .1), p(x + .08, friezeY), p(x, friezeY - .1), p(x - .08, friezeY)]), .009);
        wallCarve.plate(circle(...p(x, friezeY), .025), 1.4);
        x += .24;
      } else {
        wallCarve.engrave(glyph(k * 7 + 3, ...p(x, friezeY), .12, (k % 3 - 1) * .08), .008);
        x += .16;
      }
    }
    wallCarve.crack(cracks(5, 14, [0, 0, wallW, wallH], .9), .012);
  }
  const wallMaps = wallCarve.build();
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-wallW / 2, 0); wallShape.lineTo(-HALF - FRAME + .02, 0); wallShape.lineTo(-HALF - FRAME + .02, SPRING);
  wallShape.absarc(0, SPRING, HALF + FRAME - .02, Math.PI, 0, true);
  wallShape.lineTo(HALF + FRAME - .02, 0); wallShape.lineTo(wallW / 2, 0); wallShape.lineTo(wallW / 2, wallH); wallShape.lineTo(-wallW / 2, wallH); wallShape.lineTo(-wallW / 2, 0);
  const sideStone = new THREE.MeshStandardMaterial({ color: 0x2a201c, roughness: .95 });
  const wall = new THREE.Mesh(new THREE.ExtrudeGeometry(wallShape, { depth: .8, bevelEnabled: false, curveSegments: 48 }), [place(wallMaps.material(), -wallW / 2, 0, wallW, wallH), sideStone]);
  wall.position.z = -.85;
  wall.receiveShadow = wall.castShadow = true;
  scene.add(wall);

  // ---- The floor: slabs, worn and cracked ----
  const floorCarve = createEngraver(6, 6, { resolution: 80, seed: 33 });
  floorCarve.shape(rect(0, 0, 6, 6));
  for (let k = 0; k <= 6; k += 1.5) { floorCarve.line(polyline([[k, 0], [k, 6]]), .03); floorCarve.line(polyline([[0, k], [6, k]]), .03); }
  floorCarve.crack(cracks(9, 10, [0, 0, 6, 6], .8), .012);
  const floorMaps = floorCarve.build();
  const floorMaterial = floorMaps.material();
  for (const map of [floorMaps.colour, floorMaps.normal, floorMaps.surface]) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(10, 10); }
  floorMaterial.alphaTest = 0;
  // The floor stops at the threshold: beyond the door there is nothing.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = 14;
  floor.receiveShadow = true;
  scene.add(floor);

  // ---- The arch: a band of glyphs inlaid with bronze, three trial sigils, carved jambs ----
  const archW = 2 * (HALF + FRAME), archH = TOP + FRAME;
  const archCarve = createEngraver(archW, archH, { resolution: 200, seed: 21 });
  const sigilAngles = [Math.PI * 5 / 6, Math.PI / 2, Math.PI / 6];
  const mid = HALF + FRAME / 2;
  {
    const p = at(-archW / 2, archH);
    const frame = new Path2D();
    frame.moveTo(...p(-HALF - FRAME, 0)); frame.lineTo(...p(-HALF - FRAME, SPRING));
    frame.arc(...p(0, SPRING), HALF + FRAME, Math.PI, 0);
    frame.lineTo(...p(HALF + FRAME, 0)); frame.lineTo(...p(HALF, 0)); frame.lineTo(...p(HALF, SPRING));
    frame.arc(...p(0, SPRING), HALF, 0, Math.PI, true);
    frame.lineTo(...p(-HALF, 0)); frame.closePath();
    archCarve.shape(frame);
    // Two fillets along the arch and down the jambs, glyphs between them.
    for (const r of [HALF + .07, HALF + FRAME - .07]) {
      const band = new Path2D();
      band.moveTo(...p(-r, .55)); band.lineTo(...p(-r, SPRING));
      band.arc(...p(0, SPRING), r, Math.PI, 0);
      band.lineTo(...p(r, .55));
      archCarve.engrave(band, .011);
    }
    let k = 0;
    for (let a = Math.PI * .98; a > .02; a -= .085, k++) {
      if (sigilAngles.some(s => Math.abs(s - a) < .16)) continue;
      archCarve.engrave(glyph(k, ...p(Math.cos(a) * mid, SPRING + Math.sin(a) * mid), .17, Math.PI / 2 - a), .012);
    }
    for (const side of [-1, 1]) {
      for (let y = SPRING - .25; y > .8; y -= .3, k++) archCarve.engrave(glyph(k, ...p(side * mid, y), .17), .012);
      // A carved plinth at the foot of each jamb, with the Altar's diamond.
      archCarve.plate(chamfered(...p(side * mid - .17, .62), .34, .5, .06), 1.4);
      archCarve.engrave(polygon([p(side * mid, .52), p(side * mid + .09, .37), p(side * mid, .22), p(side * mid - .09, .37)]), .012);
    }
    for (const a of sigilAngles) sigil(archCarve, ...p(Math.cos(a) * mid, SPRING + Math.sin(a) * mid), .2, Math.PI / 2 - a);
    archCarve.crack(cracks(41, 7, [0, 0, archW, archH], .5), .01);
  }
  const archMaps = archCarve.build();
  const archShape = new THREE.Shape();
  archShape.moveTo(-HALF - FRAME, 0); archShape.lineTo(-HALF - FRAME, SPRING);
  archShape.absarc(0, SPRING, HALF + FRAME, Math.PI, 0, true);
  archShape.lineTo(HALF + FRAME, 0); archShape.lineTo(HALF, 0); archShape.lineTo(HALF, SPRING);
  archShape.absarc(0, SPRING, HALF, 0, Math.PI, false);
  archShape.lineTo(-HALF, 0); archShape.lineTo(-HALF - FRAME, 0);
  const arch = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape, { depth: .9, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 3, curveSegments: 72 }),
    [place(archMaps.material({ glowColour: 0xff5a28, glowIntensity: .15 }), -archW / 2, 0, archW, archH), sideStone]);
  arch.position.z = -.62;
  arch.castShadow = arch.receiveShadow = true;
  scene.add(arch);
  // The trial gems, lit one by one.
  const gems = sigilAngles.map(a => {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.05), new THREE.MeshStandardMaterial({ color: 0x3a1a10, emissive: 0xff6a2a, emissiveIntensity: 0, roughness: .25, metalness: .2 }));
    gem.scale.set(1, .7, .5);
    gem.position.set(Math.cos(a) * mid, SPRING + Math.sin(a) * mid - .01, .33);
    gem.rotation.z = Math.PI / 2 - a;
    const light = new THREE.PointLight(0xff6a2a, 0, 1.4, 1.8);
    light.position.copy(gem.position).setZ(.6);
    scene.add(gem, light);
    return { gem, light };
  });

  // ---- The keystone: the labyrinth medallion of the site, carved ----
  const keyCarve = createEngraver(1, 1, { resolution: 360, seed: 3 });
  keyCarve.shape(circle(.5, .5, .48));
  keyCarve.plate(circle(.5, .5, .34), 1.2);
  for (const [r, from, to] of [[.3, -1.3, 4.2], [.23, 1.8, 7.6], [.16, -2.8, 2.8], [.09, .5, 5.8]] as const) keyCarve.engrave(arc(.5, .5, r, from, to), .01);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; keyCarve.engrave(polyline([[.5 + Math.cos(a) * .09, .5 + Math.sin(a) * .09], [.5 + Math.cos(a) * .16, .5 + Math.sin(a) * .16]]), .008); }
  keyCarve.gem(circle(.5, .5, .045));
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; keyCarve.engrave(glyph(i, .5 + Math.cos(a) * .41, .5 + Math.sin(a) * .41, .06, a + Math.PI / 2), .006); }
  const keyMaps = keyCarve.build();
  const keyMaterial = keyMaps.material({ glowColour: 0xff5020, glowIntensity: 1.2 });
  const keystone = new THREE.Mesh(new THREE.CylinderGeometry(.42, .44, .16, 72), [sideStone, keyMaterial, sideStone]);
  keystone.rotation.x = Math.PI / 2;
  keystone.position.set(0, TOP + FRAME + .32, .1);
  keystone.castShadow = true;
  scene.add(keystone);

  // ---- The leaves: chamfered sunk panels, the Altar's diamond across the seam, studs ----
  const leafW = 2 * HALF, leafH = TOP;
  const leafCarve = createEngraver(leafW, leafH, { resolution: 200, seed: 31 });
  {
    const p = at(-HALF, leafH);
    const opening = new Path2D();
    opening.moveTo(...p(-HALF, 0)); opening.lineTo(...p(-HALF, SPRING));
    opening.arc(...p(0, SPRING), HALF, Math.PI, 0);
    opening.lineTo(...p(HALF, 0)); opening.closePath();
    leafCarve.shape(opening);
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -HALF + .14 : .1;
      leafCarve.socket(chamfered(...p(x0, 1.95), .86, 1.62, .12), 2.6);
      leafCarve.engrave(chamfered(...p(x0 + .07, 1.88), .72, 1.48, .09), .011);
      leafCarve.socket(chamfered(...p(x0, 2.62), .86, .52, .08), 2);
      for (let k = 0; k < 4; k++) leafCarve.engrave(glyph(k + (side > 0 ? 4 : 0), ...p(x0 + .16 + k * .18, 2.36), .13), .01);
      for (const [sx, sy] of [[x0 + .06, .22], [x0 + .8, .22], [x0 + .06, 2.06], [x0 + .8, 2.06], [x0 + .43, .22], [x0 + .43, 2.06]]) leafCarve.plate(circle(...p(sx!, sy!), .04), 3);
    }
    // The diamond across the seam, as on the floor of the Altar's socket.
    const d = (r: number) => polygon([p(0, 1.14 + r), p(r * .8, 1.14), p(0, 1.14 - r), p(-r * .8, 1.14)]);
    leafCarve.engrave(d(.5), .014);
    leafCarve.engrave(d(.32), .012);
    leafCarve.engrave(polyline([p(0, 1.68), p(0, 1.78)]), .01);
    leafCarve.engrave(polyline([p(0, .5), p(0, .6)]), .01);
    // Rays under the arch.
    for (let i = 1; i < 12; i++) {
      const a = Math.PI * i / 12;
      leafCarve.line(polyline([p(Math.cos(a) * .35, SPRING + .1 + Math.sin(a) * .35), p(Math.cos(a) * .95, SPRING + .1 + Math.sin(a) * .95)]), .018);
    }
    leafCarve.engrave(arc(...p(0, SPRING + .1), .3, Math.PI, 0), .012);
    leafCarve.line(polyline([p(0, 0), p(0, TOP)]), .03);
    leafCarve.crack(cracks(77, 6, [0, 0, leafW, leafH], .45), .01);
  }
  const leafMaps = leafCarve.build();
  const leaves: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * HALF, 0, -.14);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(-side * HALF, 0); shape.lineTo(-side * HALF, TOP);
    if (side < 0) shape.absarc(HALF, SPRING, HALF, Math.PI / 2, Math.PI, false);
    else shape.absarc(-HALF, SPRING, HALF, Math.PI / 2, 0, true);
    shape.lineTo(0, 0);
    // UVs are local to the leaf (hinge at 0): each leaf shows its half of the drawing.
    const material = leafMaps.material();
    for (const key of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap'] as const) {
      const map = material[key];
      if (map) material[key] = map.clone();
    }
    place(material, side < 0 ? 0 : -2 * HALF, 0, leafW, leafH);
    const leaf = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .16, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 48 }), [material, sideStone]);
    leaf.position.z = -.08;
    leaf.castShadow = leaf.receiveShadow = true;
    pivot.add(leaf);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.1, .02, 10, 32), bronzeMaterial(2));
    ring.position.set(-side * .26, 1.14, .12);
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, .05, 16), bronzeMaterial(4));
    boss.rotation.x = Math.PI / 2;
    boss.position.set(-side * .26, 1.24, .1);
    pivot.add(ring, boss);
    scene.add(pivot);
    leaves.push(pivot);
  }

  // ---- Steps ----
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.9 - i * .45, .13, .95 - i * .27), [sideStone, sideStone, floorMaterial, sideStone, sideStone, sideStone]);
    step.position.set(0, .065 + i * .13, .62 - i * .13);
    step.castShadow = step.receiveShadow = true;
    scene.add(step);
  }

  // ---- Two torches ----
  const flameMap = stage.keep(glowTexture(128, .15));
  const torches: { light: THREE.PointLight, flames: THREE.Sprite[], seed: number }[] = [];
  for (const side of [-1, 1]) {
    const sconce = new THREE.Group();
    sconce.position.set(side * 2.75, 2.35, -.05);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .5, 12), bronzeMaterial(side + 5));
    arm.rotation.x = Math.PI / 2.6;
    arm.position.set(0, -.12, .12);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.15, .07, .15, 20, 1, true), bronzeMaterial(side + 6));
    bowl.position.set(0, .06, .26);
    const coals = new THREE.Mesh(new THREE.SphereGeometry(.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff7a2a }));
    coals.scale.y = .35;
    coals.position.set(0, .12, .26);
    sconce.add(arm, bowl, coals);
    const flames = [0, 1, 2].map(k => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameMap, color: k ? 0xff9a3a : 0xffe0a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sprite.position.set(0, .3 + k * .08, .26);
      sconce.add(sprite);
      return sprite;
    });
    const light = new THREE.PointLight(0xff9a4a, 2, 6, 1.7);
    light.position.set(0, .45, .45);
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    sconce.add(light);
    scene.add(sconce);
    torches.push({ light, flames, seed: side * 13.7 });
  }

  // ---- Beyond the door: nothing but the Altar, floating, lost in darkness until the threshold ----
  // Over the page, the Altar stands far: it comes from deep in the darkness, and the camera, settled
  // at the distance where it has its page size, is still well past the door.
  const altarZ = options.overlay ? -40 : ALTAR_Z;
  const altarLight = new THREE.PointLight(0xffd8b0, 0, 14, 1.4);
  altarLight.position.set(-1.5, ALTAR_Y + 3, altarZ + 5);
  scene.add(altarLight);
  const altar = options.seal && !options.overlay ? await altarStandIn(options.seal) : null;
  if (altar) {
    altar.mesh.position.set(0, ALTAR_Y, altarZ);
    scene.add(altar.mesh);
  }
  let drift = 1, presence = 0;
  const listeners = new Set<(projection: AltarProjection) => void>();
  const project = (point: THREE.Vector3) => point.project(stage.camera);

  // ---- State ----
  let trials = 0, open = false, busy = false;
  stage.onTick(time => {
    for (const torch of torches) {
      const flicker = Math.sin(time * 9 + torch.seed) * .5 + Math.sin(time * 23 + torch.seed * 2) * .3 + Math.sin(time * 4.1 + torch.seed) * .2;
      torch.light.intensity = 1.9 + flicker * .45;
      torch.flames.forEach((flame, k) => {
        const s = .32 - k * .07 + flicker * .03;
        flame.scale.set(s * .8, s * 1.5, 1);
        flame.position.x = Math.sin(time * 6 + k + torch.seed) * .015;
      });
    }
    keyMaterial.emissiveIntensity = 1 + Math.sin(time * 2.6) * .25;
    // The Altar floats gently; the drift dies away as the camera settles on it.
    if (listeners.size) {
      stage.camera.updateMatrixWorld();
      const y = ALTAR_Y + Math.sin(time * .9) * .09 * drift;
      const size = stage.renderer.getSize(new THREE.Vector2());
      const centre = project(new THREE.Vector3(0, y, altarZ));
      const top = project(new THREE.Vector3(0, y + SEAL_HEIGHT / 2, altarZ));
      const bottom = project(new THREE.Vector3(0, y - SEAL_HEIGHT / 2, altarZ));
      const projection = { x: (centre.x + 1) / 2 * size.x, y: (1 - centre.y) / 2 * size.y, height: (top.y - bottom.y) / 2 * size.y, presence };
      for (const listener of listeners) listener(projection);
    }
    if (altar) {
      altar.mesh.position.y = ALTAR_Y + Math.sin(time * .9) * .09 * drift;
      altar.mesh.rotation.y = Math.sin(time * .5) * .07 * drift;
      altar.mesh.rotation.x = Math.sin(time * .7 + 1) * .04 * drift;
    }
  });

  async function trial() {
    if (open || trials >= 3) return;
    const { gem, light } = gems[trials++]!;
    const material = gem.material as THREE.MeshStandardMaterial;
    await tween(stage, .8, t => { material.emissiveIntensity = t * 3 + Math.sin(t * Math.PI) * 4; light.intensity = t * .8 + Math.sin(t * Math.PI) * 2; }, ease.out);
  }

  async function openDoor() {
    if (open || busy) return;
    busy = true;
    while (trials < 3) await trial();
    stage.shake(.6);
    await wait(stage, .3);
    stage.shake(1);
    // The leaves swing into darkness: nothing waits behind them.
    await tween(stage, 2.6, t => {
      leaves[0]!.rotation.y = t * 1.45;
      leaves[1]!.rotation.y = -t * 1.45;
    }, ease.inOut);
    open = true;
    busy = false;
  }

  /**
   * Crosses the door. `target` is where the Altar page draws the seal (its SVG box), in pixels of
   * this canvas: the camera comes to rest so the floating Altar covers exactly that box.
   */
  async function traverse(target?: { x: number, y: number, width: number, height: number }) {
    if (busy) return;
    if (!open) await openDoor();
    busy = true;
    stage.setLean(0);
    const from = home.position.clone(), fromLook = home.look.clone();
    const threshold = new THREE.Vector3(0, 1.85, -1.4), ahead = new THREE.Vector3(0, ALTAR_Y, altarZ);
    const background = (scene.background as THREE.Color | null) ?? new THREE.Color(0x050304), startColour = background.clone();
    // 1. Walk up to the threshold and through it; the Altar appears out of the darkness.
    await tween(stage, 3, t => {
      const position = from.clone().lerp(threshold, t);
      position.y += Math.sin(t * Math.PI * 4) * .02;
      stage.frame(position.toArray(), fromLook.clone().lerp(ahead, t).toArray());
      const beyond = Math.max(0, (t - .55) / .45);
      fog.near = 9 + beyond * 30;
      fog.far = 21 + beyond * 80;
      altarLight.intensity = beyond * 60;
      presence = beyond;
    }, ease.in);
    // 2. Settle where the page shows the Altar: straight in front, at the size and place it has there.
    const canvasSize = stage.renderer.getSize(new THREE.Vector2());
    const box = target ?? { x: canvasSize.x / 2 - canvasSize.y * .3, y: canvasSize.y * .2, width: canvasSize.y * .48, height: canvasSize.y * .6 };
    const tan = Math.tan(THREE.MathUtils.degToRad(stage.camera.fov / 2));
    const distance = SEAL_HEIGHT / 2 / tan * canvasSize.y / box.height;
    const perPixel = 2 * distance * tan / canvasSize.y;
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const end = new THREE.Vector3(
      (canvasSize.x / 2 - centre.x) * perPixel,
      ALTAR_Y - (canvasSize.y / 2 - centre.y) * perPixel,
      altarZ + distance);
    const endLook = end.clone().setZ(altarZ);
    const top = altar?.top;
    await tween(stage, 3.4, t => {
      stage.frame(threshold.clone().lerp(end, t).toArray(), ahead.clone().lerp(endLook, t).toArray());
      drift = 1 - t;
      // The light gives way to the drawing's own colours, the background to the page's.
      const settle = Math.max(0, (t - .5) / .5);
      if (top) top.emissiveIntensity = settle;
      altarLight.intensity = 60 * (1 - settle);
      stage.bloom.strength = .7 * (1 - settle);
      background.copy(startColour).lerp(PAGE_BACKGROUND, settle);
      fog.color.copy(background);
    }, ease.inOut);
    busy = false;
  }

  async function seal() {
    if (busy) return;
    busy = true;
    stage.frame(home.position.toArray(), home.look.toArray());
    stage.setLean(1);
    fog.near = 9; fog.far = 21;
    altarLight.intensity = 0; drift = 1; presence = 0; stage.bloom.strength = .7;
    if (altar) altar.top.emissiveIntensity = 0;
    (scene.background as THREE.Color | null)?.set(0x050304);
    fog.color.set(0x050304);
    const from = leaves[0]!.rotation.y;
    await tween(stage, 1.4, t => { leaves[0]!.rotation.y = from * (1 - t); leaves[1]!.rotation.y = -from * (1 - t); }, ease.in);
    stage.shake(.9);
    for (const { gem, light } of gems) { (gem.material as THREE.MeshStandardMaterial).emissiveIntensity = 0; light.intensity = 0; }
    trials = 0;
    open = false;
    busy = false;
  }

  await wait(stage, .05);
  return {
    stage,
    act(name: string, payload?: unknown) {
      if (name === 'trial') return trial();
      if (name === 'open') return openDoor();
      if (name === 'traverse') return traverse(payload as Parameters<typeof traverse>[0]);
      if (name === 'seal') return seal();
    },
    /** Follows where the Altar stands on the canvas (overlay mode). */
    onAltar(listener: (projection: AltarProjection) => void) { listeners.add(listener); return () => listeners.delete(listener); },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
