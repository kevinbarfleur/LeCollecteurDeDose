import * as THREE from 'three';
import { altarPalette, chamfered, circle, createEngraver, cracks, glyph, polygon, rect, type Palette } from '~/utils/labyrinth3d/carving';
import { keyLight, masonryWall, place, sideStoneMaterial, slabFloor, torches, prepareStone } from '~/utils/labyrinth3d/hall';
import { goldMaterial, leatherMaterial, parchmentCanvas } from '~/utils/labyrinth3d/materials';
import { createStage, ease, glowTexture, motes, tween, wait, type Stage } from '~/utils/labyrinth3d/stage';
import { lightRays } from '~/utils/labyrinth3d/lightrays';

// The Kalguuran Explorer's grimoire, carved and illuminated like the Altar: a lectern of carved
// stone, a book bound in tooled leather with bronze corners, pages written in ink and gold leaf
// (a capital, lines of runes, a circle of glyphs, a table of runes). Rune stones carved with a
// glowing glyph orbit above it. A Vaal Orb sunk in the book riffles its pages and adds runes to the
// orbit; a recipe draws its runes down into the pages, and the book is roused in blue, then settles.
// Actions: pack, craft, reset.

const BLUE = new THREE.Color(0x5aa8ff);
const runePalette: Palette = { ...altarPalette, gem: '#7ab8ff' };
const leatherPalette: Palette = {
  dark: '#241010', mid: '#3e1c16', light: '#5c2c22', edge: '#7a4232', warm: '#c07050',
  inlay: ['#d9b070', '#a07840', '#c09858'], groove: '#120808', gem: '#7ab8ff',
};

/** A carved rune stone: a hexagon of stone, its glyph engraved and glowing. */
function runeFace(index: number) {
  const carve = createEngraver(1, 1, { resolution: 220, seed: 200 + index, palette: runePalette });
  const hexagon = (r: number) => polygon(Array.from({ length: 6 }, (_, k) => { const a = k / 6 * Math.PI * 2; return [.5 + Math.cos(a) * r, .5 + Math.sin(a) * r] as [number, number]; }));
  carve.shape(hexagon(.5));
  carve.socket(hexagon(.4), 1.2);
  carve.engrave(hexagon(.4), .012);
  carve.glowLine(glyph(index, .5, .5, .42), .045);
  for (let k = 0; k < 6; k++) { const a = (k + .5) / 6 * Math.PI * 2; carve.plate(circle(.5 + Math.cos(a) * .45, .5 + Math.sin(a) * .45, .018), 1.2); }
  carve.crack(cracks(index * 7 + 1, 2, [0, 0, 1, 1], .25), .01);
  return carve.buildAsync();
}

function runeStone(maps: Awaited<ReturnType<typeof runeFace>>, stone: THREE.Material) {
  const face = maps.material({ glowColour: BLUE, glowIntensity: 2.4 });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .1, 6), [stone, face, face]);
  mesh.rotation.x = Math.PI / 2;
  mesh.castShadow = true;
  const group = new THREE.Group();
  group.add(mesh);
  return group;
}

// ---------- The pages, written in ink and gold ----------

function inkPage(seed: number, side: 'left' | 'right') {
  const canvas = parchmentCanvas(seed, 1024);
  const c = canvas.getContext('2d')!;
  let state = seed * 9301 + 49297;
  const random = () => { state = (state * 9301 + 49297) % 233280; return state / 233280; };
  const ink = 'rgba(46, 28, 18, .82)';
  const gold = (y0: number, y1: number) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#f2d38a'); g.addColorStop(.5, '#b8873e'); g.addColorStop(1, '#e8c070'); return g; };
  const stroke = (path: Path2D, width: number, style: string | CanvasGradient) => { c.strokeStyle = style; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(path); };
  stroke(new Path2D('M70 70H954V954H70Z'), 3, ink);
  stroke(new Path2D('M84 84H940V940H84Z'), 1.2, ink);
  for (const [x, y] of [[70, 70], [954, 70], [70, 954], [954, 954]]) { c.fillStyle = gold(y! - 12, y! + 12); c.beginPath(); c.arc(x!, y!, 10, 0, Math.PI * 2); c.fill(); }
  const runeLine = (x: number, y: number, width: number, size = 26) => {
    let cx = x;
    while (cx < x + width - size) {
      stroke(glyph(Math.floor(random() * 8), cx + size / 2, y, size * .9, (random() - .5) * .08), 2.4, ink);
      cx += size * (.8 + random() * .4) + (random() < .18 ? size * .7 : 0);
    }
  };
  if (side === 'left') {
    // An illuminated capital, lines of runes, the circle of glyphs.
    c.fillStyle = 'rgba(120, 30, 24, .85)';
    c.fillRect(110, 110, 150, 150);
    stroke(new Path2D('M110 110H260V260H110Z'), 3, gold(110, 260));
    stroke(glyph(4, 185, 185, 110), 9, gold(130, 240));
    for (let i = 0; i < 6; i++) runeLine(290, 130 + i * 26, 600, 22);
    for (let i = 0; i < 4; i++) runeLine(120, 300 + i * 30, 780);
    c.save(); c.translate(512, 690);
    for (const r of [220, 196, 120]) { c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.strokeStyle = ink; c.lineWidth = r === 196 ? 1.5 : 3; c.stroke(); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; stroke(glyph(i, Math.cos(a) * 208, Math.sin(a) * 208, 22, a + Math.PI / 2), 2, ink); }
    const star = new Path2D();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, b = (i + 2) / 6 * Math.PI * 2; star.moveTo(Math.cos(a) * 120, Math.sin(a) * 120); star.lineTo(Math.cos(b) * 120, Math.sin(b) * 120); }
    stroke(star, 3, gold(-120, 120));
    c.restore();
  } else {
    // The table of runes: each rune in a gilded box with its lines of notes.
    for (let i = 0; i < 5; i++) {
      const y = 130 + i * 160;
      stroke(new Path2D(`M120 ${y}H250V${y + 130}H120Z`), 2.5, gold(y, y + 130));
      stroke(glyph(i, 185, y + 65, 90), 6, ink);
      for (let k = 0; k < 4; k++) runeLine(290, y + 20 + k * 30, 600, 22);
    }
  }
  for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(110, 70, 30, ${random() * .08})`; c.beginPath(); c.arc(random() * 1024, random() * 1024, 10 + random() * 60, 0, Math.PI * 2); c.fill(); }
  // The shadow of the gutter, toward the spine, and the darker fore-edge, thumbed by readers.
  const gutterX = side === 'left' ? 1024 : 0;
  const gutter = c.createLinearGradient(gutterX, 0, side === 'left' ? 820 : 204, 0);
  gutter.addColorStop(0, 'rgba(40, 22, 10, .55)'); gutter.addColorStop(.35, 'rgba(60, 36, 16, .18)'); gutter.addColorStop(1, 'rgba(60, 36, 16, 0)');
  c.fillStyle = gutter; c.fillRect(0, 0, 1024, 1024);
  const foreX = side === 'left' ? 0 : 1024;
  const fore = c.createLinearGradient(foreX, 0, side === 'left' ? 90 : 934, 0);
  fore.addColorStop(0, 'rgba(90, 58, 28, .35)'); fore.addColorStop(1, 'rgba(90, 58, 28, 0)');
  c.fillStyle = fore; c.fillRect(0, 0, 1024, 1024);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

const PAGE_W = 1.12, PAGE_D = 1.48;
/** The height of a sheet above the cover, `u` from the spine (0) to the fore-edge (1): it rises
 *  steeply out of the gutter, rounds over and settles, its edge drooping a little. */
const sheetHeight = (u: number, lift: number) => lift * (Math.sin(Math.min(1, u * 1.7) * Math.PI / 2) ** .55) - .03 * u * u;

/** One sheet of the open book, `side` -1 left, 1 right; `lift` its rise (lower sheets rise less).
 *  UVs: the text reads upright from the reader. */
function sheetGeometry(side: -1 | 1, lift: number, curl = 0) {
  const SU = 40, SV = 12;
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let j = 0; j <= SV; j++) {
    const v = j / SV;
    for (let i = 0; i <= SU; i++) {
      const u = i / SU;
      // The corners of the fore-edge lift a little, as paper does.
      const corner = curl * u ** 3 * (Math.abs(v - .5) * 2) ** 2;
      positions.push(side * (.012 + u * PAGE_W), sheetHeight(u, lift) + corner, (v - .5) * PAGE_D);
      uvs.push(side > 0 ? u : 1 - u, 1 - v);
    }
  }
  for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) {
    const a = j * (SU + 1) + i, b = a + 1, c = a + SU + 1, d = c + 1;
    if (side > 0) indices.push(a, c, b, b, c, d); else indices.push(a, b, c, b, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Plain paper, aged at its edges, for the sheets under the written ones. */
function paperTexture(seed: number) {
  const canvas = parchmentCanvas(seed, 512);
  const c = canvas.getContext('2d')!;
  const edge = c.createLinearGradient(0, 0, 512, 0);
  edge.addColorStop(0, 'rgba(90, 60, 30, .25)'); edge.addColorStop(.1, 'rgba(90, 60, 30, 0)'); edge.addColorStop(.9, 'rgba(90, 60, 30, 0)'); edge.addColorStop(1, 'rgba(90, 60, 30, .3)');
  c.fillStyle = edge; c.fillRect(0, 0, 512, 512);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export type HeldRune = { glyph: number, quantity: number }
/** At most this many rune stones orbit the book, whatever the player holds. */
const ORBIT_MAX = 10;

/** Which glyphs orbit: every kind held at least once, the rest shared by the quantities held. */
export function orbitGlyphs(runes: HeldRune[], max = ORBIT_MAX) {
  const held = runes.filter(rune => rune.quantity > 0);
  const total = held.reduce((sum, rune) => sum + rune.quantity, 0);
  if (total <= max) return held.flatMap(rune => Array.from({ length: rune.quantity }, () => rune.glyph));
  const shown = held.slice(0, max).map(rune => ({ glyph: rune.glyph, count: 1, share: rune.quantity / total }));
  for (let left = max - shown.length; left > 0; left--) {
    shown.sort((a, b) => b.share * max - b.count - (a.share * max - a.count));
    shown[0]!.count++;
  }
  return shown.flatMap(rune => Array.from({ length: rune.count }, () => rune.glyph));
}

export async function createExplorer(canvas: HTMLCanvasElement, options: { runes?: HeldRune[] } = {}) {
  const stage = createStage(canvas, { fov: 30, bloom: .8 });
  await prepareStone();
  const { scene } = stage;
  stage.frame([0, 5.3, 6.9], [0, 2.05, 0]);
  scene.fog = new THREE.Fog(0x050304, 9, 20);
  scene.background = new THREE.Color(0x050304);
  keyLight(stage, [0, 1.8, 0], 40);
  await masonryWall(stage, { width: 24, height: 8, z: -2.6, frieze: 6.2, seed: 22, soot: [-3.6, 3.6] });
  await slabFloor(stage, { from: -2.8, seed: 34 });
  torches(stage, [[-3.6, 2.8, -2.45], [3.6, 2.8, -2.45]]);
  const stone = sideStoneMaterial();

  // ---- The lectern: a carved stone pedestal and a slanted desk ----
  const pedestalCarve = createEngraver(.9, 1.5, { resolution: 220, seed: 41 });
  pedestalCarve.shape(rect(0, 0, .9, 1.5));
  pedestalCarve.socket(chamfered(.1, .1, .7, 1.3, .08), 1.4);
  pedestalCarve.engrave(chamfered(.14, .14, .62, 1.22, .06), .007);
  for (let k = 0; k < 5; k++) pedestalCarve.engrave(glyph(k * 2 + 1, .45, .32 + k * .21, .14), .008);
  const pedestalMaterial = (await pedestalCarve.buildAsync()).material();
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(.9, 1.5, .9), [pedestalMaterial, pedestalMaterial, stone, stone, pedestalMaterial, pedestalMaterial]);
  pedestal.position.y = .75;
  pedestal.castShadow = pedestal.receiveShadow = true;
  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.3, .14, 1.3), stone);
  foot.position.y = .07;
  const deskCarve = createEngraver(2.8, 1.8, { resolution: 160, seed: 43 });
  deskCarve.shape(rect(0, 0, 2.8, 1.8));
  deskCarve.engrave(chamfered(.06, .06, 2.68, 1.68, .1), .01);
  for (let k = 0; k < 24; k++) { deskCarve.engrave(glyph(k, .2 + k * .105, .1, .07), .005); deskCarve.engrave(glyph(k + 3, .2 + k * .105, 1.7, .07), .005); }
  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.8, .12, 1.8), [stone, stone, (await deskCarve.buildAsync()).material(), stone, stone, stone]);
  desk.position.y = 1.56;
  desk.rotation.x = -.25;
  desk.castShadow = desk.receiveShadow = true;
  scene.add(pedestal, foot, desk);

  // ---- The book: tooled leather boards, bronze corners, sheets of paper that rise from the
  // gutter and settle, their fore-edges stacked, two written pages, a ribbon ----
  const book = new THREE.Group();
  book.position.set(0, 1.64, 0);
  book.rotation.x = -.25;
  scene.add(book);
  const body = new THREE.Group();
  book.add(body);
  const coverCarve = createEngraver(2.5, 1.62, { resolution: 160, seed: 51, palette: leatherPalette });
  coverCarve.shape(rect(0, 0, 2.5, 1.62));
  coverCarve.engrave(rect(.05, .05, 2.4, 1.52), .008);
  coverCarve.line(rect(.1, .1, 2.3, 1.42), .012);
  const leatherSide = leatherMaterial(7, [70, 34, 26]);
  for (const side of [-1, 1]) {
    // Each board a little tilted up from the spine, as an open book lies.
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.25, .06, 1.62), [leatherSide, leatherSide, place((await coverCarve.buildAsync()).material(), side < 0 ? 0 : -1.25, 0, 2.5, 1.62), leatherSide, leatherSide, leatherSide]);
    board.position.set(side * .63, 0, 0);
    board.rotation.z = side * .04;
    board.castShadow = board.receiveShadow = true;
    body.add(board);
    for (const z of [-.73, .73]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(.2, .025, .2), goldMaterial(5, 0xb8894a, .4));
      corner.position.set(side * 1.16, .03, z);
      corner.rotation.y = Math.PI / 4;
      body.add(corner);
    }
  }
  // The stack of sheets: lower ones rise less; their edges make the thickness of the block.
  const paper = new THREE.MeshStandardMaterial({ map: stage.keep(paperTexture(17)), roughness: .92, side: THREE.DoubleSide, color: 0xe8dcc0 });
  for (const side of [-1, 1] as const) {
    for (let k = 0; k < 10; k++) {
      const sheet = new THREE.Mesh(sheetGeometry(side, .15 - k * .011, .015), paper);
      sheet.position.y = .04 - k * .005;
      sheet.receiveShadow = true;
      body.add(sheet);
    }
  }
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.62, 14), leatherSide);
  spine.rotation.x = Math.PI / 2;
  spine.position.y = -.01;
  body.add(spine);
  // A ribbon of red silk laid in the gutter, its end hanging over the foot of the page.
  const ribbonCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(.02, .05, -.7), new THREE.Vector3(.04, .06, .1), new THREE.Vector3(.08, .045, .74), new THREE.Vector3(.11, -.02, .83), new THREE.Vector3(.13, -.1, .86)]);
  const ribbon = new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve, 40, .016, 4, false), new THREE.MeshStandardMaterial({ color: 0x7a1414, roughness: .55, metalness: .1 }));
  ribbon.scale.set(1, 1, 1);
  body.add(ribbon);
  // Loose leaves, hinged at the spine: they flutter when a Vaal Orb comes near, and riffle.
  const leaves = Array.from({ length: 4 }, (_, k) => {
    const side: -1 | 1 = k % 2 ? 1 : -1;
    // The two written pages on top (k 2, 3), a blank leaf under each.
    const written = k >= 2;
    const hinge = new THREE.Group();
    hinge.position.y = written ? .05 : .046;
    const sheet = new THREE.Mesh(sheetGeometry(side, written ? .158 : .15, .02), written
      ? new THREE.MeshStandardMaterial({ map: stage.keep(inkPage(side < 0 ? 4 : 8, side < 0 ? 'left' : 'right')), roughness: .86, side: THREE.DoubleSide })
      : paper);
    sheet.castShadow = sheet.receiveShadow = true;
    hinge.add(sheet);
    body.add(hinge);
    const base = Float32Array.from(sheet.geometry.attributes.position!.array as Float32Array);
    return { hinge, side, sheet, base, written, seed: k * 1.7, still: true };
  });
  /** The paper of the top pages ripples: waves run along it, strongest at the fore-edge corners. */
  function ripple(amount: number, time: number) {
    for (const entry of leaves) {
      if (!entry.written) continue;
      const position = entry.sheet.geometry.attributes.position as THREE.BufferAttribute;
      if (amount < .0005) {
        if (!entry.still) { (position.array as Float32Array).set(entry.base); position.needsUpdate = true; entry.sheet.geometry.computeVertexNormals(); entry.still = true; }
        continue;
      }
      entry.still = false;
      for (let i = 0; i < position.count; i++) {
        const x = entry.base[i * 3]!, y = entry.base[i * 3 + 1]!, z = entry.base[i * 3 + 2]!;
        const u = Math.abs(x) / PAGE_W, v = z / PAGE_D + .5;
        const corner = .4 + Math.abs(v - .5) * 1.2;
        const wave = Math.sin(time * 15 + u * 7 + v * 3 + entry.seed) * .6 + Math.sin(time * 23 - v * 6 + entry.seed * 2) * .4;
        position.setY(i, y + amount * u ** 1.6 * corner * (.6 + .4 * wave));
      }
      position.needsUpdate = true;
      entry.sheet.geometry.computeVertexNormals();
    }
  }
  let tremble = 0;

  // ---- A candle in a bronze holder ----
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .36, 16), new THREE.MeshStandardMaterial({ color: 0xe2d2b0, roughness: .7 }));
  candle.position.set(-1.5, 1.95, -.55);
  const holder = new THREE.Mesh(new THREE.CylinderGeometry(.13, .1, .06, 20), goldMaterial(9, 0x9a6a3a, .5));
  holder.position.set(-1.5, 1.75, -.55);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.keep(glowTexture(64, .2)), color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.position.set(-1.5, 2.2, -.55);
  flame.scale.set(.11, .2, 1);
  const candleLight = new THREE.PointLight(0xffb060, 2.2, 4, 1.6);
  candleLight.position.set(-1.4, 2.35, -.4);
  scene.add(candle, holder, flame, candleLight);

  // ---- The runes: stones in orbit, each on its own place, evenly spaced, never touching ----
  const runeMaps: Awaited<ReturnType<typeof runeFace>>[] = [];
  for (let i = 0; i < 8; i++) runeMaps.push(await runeFace(i));
  type Orbiting = { rune: THREE.Group, glyph: number, offset: number, target: number, height: number, flying: boolean, leaving: boolean }
  const orbit: Orbiting[] = [];
  let spin = 0;
  const makeRune = (glyph: number) => runeStone(runeMaps[glyph % runeMaps.length]!, stone);
  /** Spreads the stones evenly round the orbit, one high, one low. */
  function layout() {
    const staying = orbit.filter(entry => !entry.leaving);
    staying.forEach((entry, i) => { entry.target = i / staying.length * Math.PI * 2; entry.height = (i % 2) * .26; });
  }
  const slot = (entry: Orbiting, time: number, into = new THREE.Vector3()) => {
    const angle = spin + entry.offset;
    return into.set(Math.cos(angle) * 1.5, centreY + entry.height + Math.sin(time * 1.3 + entry.offset * 2) * .06, Math.sin(angle) * .9);
  };
  function add(glyph: number, flying = false) {
    const rune = makeRune(glyph);
    scene.add(rune);
    const entry: Orbiting = { rune, glyph, offset: 0, target: 0, height: 0, flying, leaving: false };
    orbit.push(entry);
    return entry;
  }
  function leave(entry: Orbiting) {
    entry.leaving = true;
    void tween(stage, .5, t => entry.rune.scale.setScalar(Math.max(.001, 1 - t))).then(() => {
      scene.remove(entry.rune);
      orbit.splice(orbit.indexOf(entry), 1);
    });
  }
  /** Brings the orbit to the glyphs wanted: stones that are not wanted fade, missing ones appear. */
  function sync(wanted: number[]) {
    const left = [...wanted];
    for (const entry of orbit) {
      if (entry.leaving) continue;
      const at = left.indexOf(entry.glyph);
      if (at >= 0) left.splice(at, 1); else if (!entry.flying) leave(entry);
    }
    for (const glyph of left) {
      const entry = add(glyph);
      entry.rune.scale.setScalar(.001);
      void tween(stage, .6, t => entry.rune.scale.setScalar(Math.max(.001, t)), ease.out);
    }
    layout();
    for (const entry of orbit) if (entry.rune.scale.x < .01) entry.offset = entry.target;
  }
  sync(orbitGlyphs(options.runes ?? [{ glyph: 0, quantity: 1 }, { glyph: 1, quantity: 1 }, { glyph: 2, quantity: 1 }, { glyph: 3, quantity: 1 }]));
  const runeLight = new THREE.PointLight(BLUE, 1.2, 5, 1.6);
  runeLight.position.set(0, 2.9, .3);
  scene.add(runeLight);
  const motesBlue = motes(stage, 120, { size: .04, colour: BLUE, opacity: .45 });
  const moteSeeds = Array.from({ length: 120 }, () => [Math.random() * Math.PI * 2, Math.random() * 2, .4 + Math.random() * 1.6, Math.random()]);
  scene.add(motesBlue.points);

  // Sparks of the runes sinking into the pages.
  const SPARKS = 140;
  const sparks = motes(stage, SPARKS, { size: .035, colour: BLUE, opacity: 1 });
  const sparkVelocity = new Float32Array(SPARKS * 3), sparkLife = new Float32Array(SPARKS);
  let sparkCursor = 0;
  scene.add(sparks.points);
  sparks.positions.fill(-99);
  sparks.update();
  /** A rune dissolves at `at`: its light rains into the open pages. */
  function sink(at: THREE.Vector3, count = 34) {
    for (let k = 0; k < count; k++) {
      const i = sparkCursor;
      sparkCursor = (sparkCursor + 1) % SPARKS;
      sparks.positions.set([at.x + (Math.random() - .5) * .12, at.y + (Math.random() - .5) * .12, at.z + (Math.random() - .5) * .12], i * 3);
      const a = Math.random() * Math.PI * 2, r = .2 + Math.random() * .9;
      sparkVelocity.set([Math.cos(a) * r, -.6 - Math.random() * .9, Math.sin(a) * r * .5], i * 3);
      sparkLife[i] = .5 + Math.random() * .5;
    }
  }

  const centreY = 2.9;
  stage.onTick((time, delta) => {
    spin += delta * .32;
    for (const entry of orbit) {
      // Each stone glides to its place along the orbit by the shortest way.
      const gap = Math.atan2(Math.sin(entry.target - entry.offset), Math.cos(entry.target - entry.offset));
      entry.offset += gap * Math.min(1, delta * 2.2);
      if (entry.flying) continue;
      slot(entry, time, entry.rune.position);
      const angle = spin + entry.offset;
      entry.rune.rotation.y = -angle + Math.PI / 2;
      entry.rune.rotation.z = Math.sin(time + entry.offset) * .2;
    }
    moteSeeds.forEach(([a, h, r, p], i) => {
      const t = (time * .08 + p!) % 1;
      motesBlue.positions.set([Math.cos(a! + time * .2) * r!, 1.8 + h! + t * 1.2, Math.sin(a! + time * .2) * r! * .7], i * 3);
    });
    motesBlue.update();
    for (let i = 0; i < SPARKS; i++) {
      if (sparkLife[i]! <= 0) { if (sparks.positions[i * 3 + 1]! > -90) sparks.positions[i * 3 + 1] = -99; continue; }
      sparkLife[i]! -= delta;
      for (let a = 0; a < 3; a++) sparks.positions[i * 3 + a]! += sparkVelocity[i * 3 + a]! * delta;
      // They stop at the paper.
      if (sparks.positions[i * 3 + 1]! < 1.78) { sparks.positions[i * 3 + 1] = 1.78; sparkVelocity[i * 3 + 1] = 0; }
    }
    sparks.update();
    // The book shudders, softly, as a Vaal Orb comes near or as it is roused; its pages ripple.
    const stir = tremble + (absorbing ? .7 : 0);
    body.position.set((Math.sin(time * 37) * .6 + Math.sin(time * 59) * .4) * stir * .0028, (Math.sin(time * 43) * .6 + Math.sin(time * 71) * .4) * stir * .0022, 0);
    ripple(tremble * .03 + (absorbing ? .022 : 0), time);
    runeLight.intensity = 1.2 + tremble * 2.4;
    flame.scale.set(.11 + Math.sin(time * 13) * .01, .2 + Math.sin(time * 9) * .02, 1);
    candleLight.intensity = 2.1 + Math.sin(time * 11) * .2;
  });



  // ---- Pages that turn: bent paper, not boards. Each column of the leaf has its own angle about
  // the spine; the fore-edge lags behind, so the page curls as it lifts and lies down again. ----
  const SU = 40, SV = 10;
  const restAngle = Array.from({ length: SU }, (_, i) => Math.atan2(sheetHeight((i + 1) / SU, .156) - sheetHeight(i / SU, .156), PAGE_W / SU));
  // A turning leaf has a front (a right page) and a back that becomes the next left page: its
  // texture is mirrored, since the back of the leaf reads from the spine outward.
  const mirrored = (texture: THREE.Texture) => {
    const source = texture.image as HTMLCanvasElement;
    const canvas = document.createElement('canvas');
    canvas.width = source.width; canvas.height = source.height;
    const c = canvas.getContext('2d')!;
    c.translate(canvas.width, 0); c.scale(-1, 1); c.drawImage(source, 0, 0);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return stage.keep(map);
  };
  // The pages of the book, in turn: what lies on the right, what lands on the left.
  const rightPages = [8, 21, 22].map(seed => stage.keep(inkPage(seed, 'right')));
  const leftPages = [4, 31, 32].map(seed => stage.keep(inkPage(seed, 'left')));
  const leftBacks = leftPages.map(mirrored);
  let rightShown = 0, leftShown = 0;
  const writtenRight = leaves.find(entry => entry.written && entry.side > 0)!.sheet.material as THREE.MeshStandardMaterial;
  const writtenLeft = leaves.find(entry => entry.written && entry.side < 0)!.sheet.material as THREE.MeshStandardMaterial;
  writtenRight.map = rightPages[0]!;
  writtenLeft.map = leftPages[0]!;
  const turners = Array.from({ length: 4 }, () => {
    const geometry = sheetGeometry(1, .156, 0);
    const front = new THREE.MeshStandardMaterial({ map: rightPages[0]!, roughness: .86, side: THREE.FrontSide });
    const back = new THREE.MeshStandardMaterial({ map: leftBacks[0]!, roughness: .86, side: THREE.BackSide });
    const mesh = new THREE.Mesh(geometry, front);
    const reverse = new THREE.Mesh(geometry, back);
    mesh.add(reverse);
    // A hair above the pages it leaves and lands on, so the two never fight for the same pixels.
    mesh.position.y = .059;
    mesh.visible = false;
    mesh.castShadow = true;
    body.add(mesh);
    return { mesh, front, back, busy: false };
  });
  /** Bends a turning leaf: `t` from 0 (lying on the right) to 1 (lying on the left). */
  function bend(mesh: THREE.Mesh, t: number, flutter: number) {
    const position = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const lag = .75;
    for (let j = 0; j <= SV; j++) {
      const v = j / SV;
      let x = .012, y = 0;
      for (let i = 0; i <= SU; i++) {
        const u = i / SU;
        if (i > 0) {
          const progress = Math.max(0, Math.min(1, t * (1 + lag) - (u - 1 / SU) * lag));
          const eased = progress * progress * (3 - 2 * progress);
          const rest = restAngle[i - 1]!;
          // The corners of the edge drag a little more than its middle.
          const drag = flutter * Math.sin(progress * Math.PI) * (Math.abs(v - .5) * 2) * u * .35;
          const angle = rest + (Math.PI - 2 * rest) * eased - drag;
          x += Math.cos(angle) * PAGE_W / SU;
          y += Math.sin(angle) * PAGE_W / SU;
        }
        position.setXYZ(j * (SU + 1) + i, x, y, (v - .5) * PAGE_D);
      }
    }
    position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }
  /** Turns one leaf over in `seconds`. */
  async function turnPage(seconds: number) {
    const turner = turners.find(entry => !entry.busy) ?? turners[0]!;
    turner.busy = true;
    turner.mesh.visible = true;
    const flutter = .6 + Math.random() * .6;
    // The page on the right lifts (the next one shows under it); it lands as the new left page.
    turner.front.map = rightPages[rightShown]!;
    rightShown = (rightShown + 1) % rightPages.length;
    writtenRight.map = rightPages[rightShown]!;
    const landing = (leftShown + 1) % leftPages.length;
    turner.back.map = leftBacks[landing]!;
    bend(turner.mesh, 0, flutter);
    await tween(stage, seconds, t => bend(turner.mesh, t, flutter), ease.inOut);
    leftShown = landing;
    writtenLeft.map = leftPages[leftShown]!;
    turner.mesh.visible = false;
    turner.busy = false;
  }
  /** Leaves turning one after another, overlapping, while `going()` holds (or `count` times). */
  async function riffle(going: (turned: number) => boolean, gap = .16, seconds = .55) {
    const turning: Promise<void>[] = [];
    for (let k = 0; going(k); k++) {
      turning.push(turnPage(Math.max(.32, seconds - k * .03)));
      await wait(stage, Math.max(.09, gap - k * .008));
    }
    await Promise.all(turning);
  }

  // The light that wells up from between the pages, and the column it raises.
  const pageGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshBasicMaterial({
    map: stage.keep(glowTexture(128)), color: BLUE.clone().multiplyScalar(.55), transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  pageGlow.rotation.x = -Math.PI / 2;
  pageGlow.position.y = .3;
  body.add(pageGlow);
  const rays = lightRays(stage, { colour: 0x6aaeff, width: 2.6, height: 3.2, position: [0, 1.84, .12] });
  let glow = 0, absorbing = false, settle: (() => void) | undefined;
  // The paper itself lights blue when the book is roused.
  const pageMaterials: THREE.MeshStandardMaterial[] = [];
  body.traverse(object => {
    const material = (object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    const isPage = material?.isMeshStandardMaterial && (material.side !== THREE.FrontSide || turners.some(entry => entry.mesh.material === material));
    if (material && isPage && !pageMaterials.includes(material)) { material.emissive = BLUE.clone(); pageMaterials.push(material); }
  });
  stage.onTick((time, delta) => {
    (pageGlow.material as THREE.MeshBasicMaterial).opacity = glow * (.75 + Math.sin(time * 9) * .1);
    for (const material of pageMaterials) material.emissiveIntensity = glow * (.22 + Math.sin(time * 11) * .04);
    rays.level = Math.min(1, glow * 1.15);
    void delta;
  });

  let busy = false;
  /** The Vaal Orb has just sunk into the book (the server is still drawing): it drinks it,
   *  lights from within and riffles its pages until `pack` or `calm`. */
  function absorb() {
    if (busy || absorbing) return;
    excite();
  }
  /** The book roused: it trembles, lights blue from within and riffles until settled. */
  function excite() {
    absorbing = true;
    tremble = 0;
    stage.shake(.3);
    void tween(stage, .5, t => { glow = Math.max(glow, t * .55); runeLight.intensity = 1.2 + t * 3; }, ease.out);
    const held = new Promise<void>(resolve => { settle = resolve; });
    let running = true;
    void held.then(() => { running = false; });
    void riffle(k => running && k < 40, .2, .6);
  }
  function calm() {
    absorbing = false;
    settle?.();
    busy = false;
    const from = glow;
    return tween(stage, .9, t => { glow = from * (1 - t); runeLight.intensity = 1.2 + (1 - t) * 3; }, ease.out);
  }
  /** The runes drawn: light bursts from the pages, a column rises, the runes spiral out of it. */
  async function openPack(gained: number[] = [0, 1, 2]) {
    if (busy) return;
    if (!absorbing) absorb();
    busy = true;
    await wait(stage, .35);
    absorbing = false;
    settle?.();
    stage.shake(.45);
    const burst = new THREE.PointLight(BLUE, 12, 4, 1.6);
    burst.position.set(0, 2.1, .2);
    scene.add(burst);
    void tween(stage, .5, t => { glow = .55 + t * .2; }, ease.out);
    const at = new THREE.Vector3(0, 1.9, .1);
    // The new stones take their places in the orbit; past the most it shows, the oldest fade.
    const fresh = gained.map(glyph => { const entry = add(glyph, true); entry.rune.position.copy(at); entry.rune.scale.setScalar(.2); return entry; });
    const staying = orbit.filter(entry => !entry.leaving);
    for (const entry of staying.slice(0, Math.max(0, staying.length - ORBIT_MAX))) leave(entry);
    layout();
    for (const entry of fresh) entry.offset = entry.target;
    const target = new THREE.Vector3();
    await Promise.all(fresh.map((entry, i) => wait(stage, i * .22).then(() => {
      const turn = i / 3 * Math.PI * 2;
      const rise = new THREE.Vector3();
      return tween(stage, 1.5, t => {
        // Up the column in a spiral, then out to its place in the orbit.
        const up = Math.min(1, t / .6), out = Math.max(0, (t - .55) / .45);
        const a = turn + up * Math.PI * 2.2;
        rise.set(Math.cos(a) * .32 * up, at.y + up * 1.25, at.z + Math.sin(a) * .2 * up);
        entry.rune.position.lerpVectors(rise, slot(entry, performance.now() / 1000, target), ease.inOut(out));
        entry.rune.scale.setScalar(.2 + Math.min(1, t * 1.6) * .8);
        entry.rune.rotation.y += .3;
      }, x => x).then(() => { entry.flying = false; });
    })));
    void tween(stage, .9, t => { burst.intensity = 12 * (1 - t); glow = .75 * (1 - t); runeLight.intensity = 4.2 - t * 3; }, ease.out).then(() => scene.remove(burst));
    busy = false;
  }

  /** A recipe: its runes leave the orbit, spiral down onto the book and dissolve into its pages,
   *  then the book is roused, in blue, until `engraved` settles it. Resolves once the runes are in. */
  async function craft(glyphs: number[] = []) {
    if (busy) return;
    busy = true;
    const free = orbit.filter(entry => !entry.leaving && !entry.flying);
    const used: Orbiting[] = [];
    for (const glyph of glyphs.length ? glyphs.slice(0, 4) : [-1, -1, -1]) {
      const at = free.findIndex(entry => entry.glyph === glyph);
      const [entry] = free.splice(at >= 0 ? at : 0, 1);
      if (entry) used.push(entry);
    }
    for (const entry of used) { entry.flying = true; entry.leaving = true; }
    layout();
    const above = new THREE.Vector3(0, 2.18, .12);
    await Promise.all(used.map((entry, i) => wait(stage, i * .2).then(async () => {
      const from = entry.rune.position.clone().sub(above);
      const turn = Math.atan2(from.z, from.x);
      const reach = Math.hypot(from.x, from.z);
      // Down a narrowing spiral to just above the pages; it shrinks and burns brighter.
      await tween(stage, 1.15, t => {
        const a = turn + t * Math.PI * 1.4, r = reach * (1 - t);
        entry.rune.position.set(above.x + Math.cos(a) * r, above.y + from.y * (1 - t) ** 1.6, above.z + Math.sin(a) * r * .7);
        entry.rune.scale.setScalar(1 - t * .55);
        entry.rune.rotation.y += .18;
      }, ease.in);
      runeLight.intensity = 5;
      sink(above);
      glow = Math.max(glow, .3 + i * .1);
      await tween(stage, .22, t => entry.rune.scale.setScalar(Math.max(.001, .45 * (1 - t))));
      scene.remove(entry.rune);
      orbit.splice(orbit.indexOf(entry), 1);
    })));
    stage.shake(.35);
    excite();
  }
  /** The recipe is written: the book settles, its light ebbs away. */
  async function engraved() {
    stage.shake(.2);
    await calm();
  }

  function reset() {
    if (busy) return;
    glow = 0;
  }

  /** Where the book stands on the canvas, from 0 to 1 on both axes. */
  const bounds = new THREE.Box3();
  function bookRect() {
    bounds.setFromObject(body);
    const xs: number[] = [], ys: number[] = [];
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
      const p = new THREE.Vector3(x, y, z).project(stage.camera);
      xs.push((p.x + 1) / 2); ys.push((1 - p.y) / 2);
    }
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys) - .06, bottom: Math.max(...ys) };
  }

  await stage.compile();
  await wait(stage, .05);
  return {
    stage,
    act(name: string, payload?: unknown) {
      if (name === 'pack') return openPack(payload as number[] | undefined);
      if (name === 'runes') return sync(orbitGlyphs(payload as HeldRune[]));
      if (name === 'absorb') return absorb();
      if (name === 'calm') return void calm();
      if (name === 'tremble') { tremble = Math.max(0, Math.min(1, Number(payload) || 0)); return; }
      if (name === 'rect') return bookRect() as unknown as void;
      if (name === 'craft') return craft(payload as number[] | undefined);
      if (name === 'engraved') return engraved();
      if (name === 'reset') return reset();
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
