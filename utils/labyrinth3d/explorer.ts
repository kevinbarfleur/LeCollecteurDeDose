import * as THREE from 'three';
import { createCard } from '~/utils/labyrinth3d/card';
import { altarPalette, chamfered, circle, createEngraver, cracks, glyph, polygon, rect, type Palette } from '~/utils/labyrinth3d/carving';
import { keyLight, masonryWall, sideStoneMaterial, slabFloor, torches } from '~/utils/labyrinth3d/hall';
import { goldMaterial, leatherMaterial, parchmentCanvas } from '~/utils/labyrinth3d/materials';
import { createStage, ease, glowTexture, motes, tween, wait, type Stage } from '~/utils/labyrinth3d/stage';

// The Kalguuran Explorer's grimoire, carved and illuminated like the Altar: a lectern of carved
// stone, a book bound in tooled leather with bronze corners, pages written in ink and gold leaf
// (a capital, lines of runes, a circle of glyphs, a table of runes). Rune stones carved with a
// glowing glyph orbit above it. A pack bursts and adds its runes to the orbit; a recipe sends
// them into the book, the pages turn, the circle of the page lights and the card rises, warded.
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
  return carve.build();
}

function runeStone(maps: ReturnType<typeof runeFace>, stone: THREE.Material) {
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
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** A page of the open book, curving away from the spine. `side` -1 left, 1 right. */
function pageGeometry(side: -1 | 1) {
  const geometry = new THREE.PlaneGeometry(1.1, 1.46, 32, 1);
  const position = geometry.attributes.position!;
  for (let i = 0; i < position.count; i++) {
    const u = side > 0 ? position.getX(i) + .55 : .55 - position.getX(i);
    position.setZ(i, Math.sin(u / 1.1 * Math.PI) * .05 + (1 - u / 1.1) * .06);
  }
  geometry.computeVertexNormals();
  geometry.translate(side * .55, 0, 0);
  return geometry;
}

/** The circle of glyphs that lights on the page during a recipe. */
function glyphCircle(stage: Stage, radius: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  c.translate(512, 512);
  c.strokeStyle = '#fff'; c.lineWidth = 6; c.shadowColor = '#fff'; c.shadowBlur = 14;
  for (const r of [470, 430, 250]) { c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke(); }
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; c.stroke(glyph(i, Math.cos(a) * 450, Math.sin(a) * 450, 30, a + Math.PI / 2)); }
  return new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({
    map: stage.keep(new THREE.CanvasTexture(canvas)), color: BLUE.clone().multiplyScalar(2), transparent: true, opacity: 0,
    depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
  }));
}

function pouch() {
  const group = new THREE.Group();
  const leather = leatherMaterial(5, [96, 62, 38]);
  const bag = new THREE.Mesh(new THREE.SphereGeometry(.24, 24, 16), leather);
  bag.scale.set(1, .9, 1);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.08, .14, .14, 16), leather);
  neck.position.y = .23;
  const tie = new THREE.Mesh(new THREE.TorusGeometry(.09, .016, 8, 24), goldMaterial(3));
  tie.rotation.x = Math.PI / 2;
  tie.position.y = .21;
  group.add(bag, neck, tie);
  group.traverse(object => { object.castShadow = true; });
  return group;
}

export async function createExplorer(canvas: HTMLCanvasElement) {
  const stage = createStage(canvas, { fov: 30, bloom: .8 });
  const { scene } = stage;
  stage.frame([0, 5.3, 6.9], [0, 2.05, 0]);
  scene.fog = new THREE.Fog(0x050304, 9, 20);
  scene.background = new THREE.Color(0x050304);
  keyLight(stage, [0, 1.8, 0], 40);
  masonryWall(stage, { width: 24, height: 8, z: -2.6, frieze: 6.2, seed: 22, soot: [-3.6, 3.6] });
  slabFloor(stage, { from: -2.8, seed: 34 });
  torches(stage, [[-3.6, 2.8, -2.45], [3.6, 2.8, -2.45]]);
  const stone = sideStoneMaterial();

  // ---- The lectern: a carved stone pedestal and a slanted desk ----
  const pedestalCarve = createEngraver(.9, 1.5, { resolution: 220, seed: 41 });
  pedestalCarve.shape(rect(0, 0, .9, 1.5));
  pedestalCarve.socket(chamfered(.1, .1, .7, 1.3, .08), 1.4);
  pedestalCarve.engrave(chamfered(.14, .14, .62, 1.22, .06), .007);
  for (let k = 0; k < 5; k++) pedestalCarve.engrave(glyph(k * 2 + 1, .45, .32 + k * .21, .14), .008);
  const pedestalMaterial = pedestalCarve.build().material();
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(.9, 1.5, .9), [pedestalMaterial, pedestalMaterial, stone, stone, pedestalMaterial, pedestalMaterial]);
  pedestal.position.y = .75;
  pedestal.castShadow = pedestal.receiveShadow = true;
  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.3, .14, 1.3), stone);
  foot.position.y = .07;
  const deskCarve = createEngraver(2.8, 1.8, { resolution: 160, seed: 43 });
  deskCarve.shape(rect(0, 0, 2.8, 1.8));
  deskCarve.engrave(chamfered(.06, .06, 2.68, 1.68, .1), .01);
  for (let k = 0; k < 24; k++) { deskCarve.engrave(glyph(k, .2 + k * .105, .1, .07), .005); deskCarve.engrave(glyph(k + 3, .2 + k * .105, 1.7, .07), .005); }
  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.8, .12, 1.8), [stone, stone, deskCarve.build().material(), stone, stone, stone]);
  desk.position.y = 1.56;
  desk.rotation.x = -.25;
  desk.castShadow = desk.receiveShadow = true;
  scene.add(pedestal, foot, desk);

  // ---- The book: tooled leather, bronze corners, a block of pages, two written pages ----
  const book = new THREE.Group();
  book.position.set(0, 1.64, 0);
  // The page opens the recipes when the book is clicked.
  book.userData.action = 'book';
  book.rotation.x = -.25;
  scene.add(book);
  const coverCarve = createEngraver(2.5, 1.62, { resolution: 160, seed: 51, palette: leatherPalette });
  coverCarve.shape(rect(0, 0, 2.5, 1.62));
  coverCarve.engrave(rect(.05, .05, 2.4, 1.52), .008);
  coverCarve.line(rect(.1, .1, 2.3, 1.42), .012);
  const cover = new THREE.Mesh(new THREE.BoxGeometry(2.5, .07, 1.62), [stone, stone, coverCarve.build().material(), stone, stone, stone]);
  cover.castShadow = true;
  book.add(cover);
  for (const [x, z] of [[-1.17, -.73], [1.17, -.73], [-1.17, .73], [1.17, .73]]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(.18, .02, .18), goldMaterial(5, 0xb8894a, .4));
    corner.position.set(x!, .045, z!);
    corner.rotation.y = Math.PI / 4;
    book.add(corner);
  }
  const edges = new THREE.MeshStandardMaterial({ color: 0xd8c49c, roughness: .9 });
  for (const side of [-1, 1]) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(1.06, .07, 1.42), edges);
    block.position.set(side * .56, .07, 0);
    block.castShadow = block.receiveShadow = true;
    book.add(block);
  }
  for (const side of [-1, 1] as const) {
    const page = new THREE.Mesh(pageGeometry(side), new THREE.MeshStandardMaterial({ map: stage.keep(inkPage(side < 0 ? 4 : 8, side < 0 ? 'left' : 'right')), roughness: .88, side: THREE.DoubleSide }));
    page.rotation.x = -Math.PI / 2;
    page.position.y = .11;
    page.receiveShadow = true;
    book.add(page);
  }
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.5, 12), goldMaterial(4, 0xb8894a, .45));
  spine.rotation.x = Math.PI / 2;
  spine.position.y = .1;
  book.add(spine);
  const leaf = new THREE.Mesh(pageGeometry(1), new THREE.MeshStandardMaterial({ map: stage.keep(inkPage(13, 'right')), roughness: .88, side: THREE.DoubleSide }));
  leaf.rotation.x = -Math.PI / 2;
  leaf.position.y = .14;
  leaf.visible = false;
  book.add(leaf);
  const circleMesh = glyphCircle(stage, .62);
  circleMesh.rotation.x = -Math.PI / 2 - .25;
  circleMesh.position.set(-.56, 1.83, .06);
  scene.add(circleMesh);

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

  // ---- The runes ----
  const runeMaps = Array.from({ length: 8 }, (_, i) => runeFace(i));
  const orbit: { rune: THREE.Group, angle: number, height: number }[] = [];
  let runeIndex = 0;
  const makeRune = () => runeStone(runeMaps[runeIndex++ % runeMaps.length]!, stone);
  for (let i = 0; i < 4; i++) {
    const rune = makeRune();
    scene.add(rune);
    orbit.push({ rune, angle: i / 4 * Math.PI * 2, height: (i % 2) * .22 });
  }
  const runeLight = new THREE.PointLight(BLUE, 1.2, 5, 1.6);
  runeLight.position.set(0, 2.9, .3);
  scene.add(runeLight);
  const motesBlue = motes(stage, 120, { size: .04, colour: BLUE, opacity: .45 });
  const moteSeeds = Array.from({ length: 120 }, () => [Math.random() * Math.PI * 2, Math.random() * 2, .4 + Math.random() * 1.6, Math.random()]);
  scene.add(motesBlue.points);

  const { mesh: card } = await createCard(stage, 'Mageblood');
  scene.add(card);
  card.scale.setScalar(.001);
  const wardRing = new THREE.Mesh(new THREE.TorusGeometry(.95, .015, 8, 96), new THREE.MeshBasicMaterial({ color: BLUE.clone().multiplyScalar(3), toneMapped: false, transparent: true, opacity: 0 }));
  scene.add(wardRing);

  const centreY = 2.9;
  stage.onTick((time, delta) => {
    for (const entry of orbit) {
      entry.angle += delta * .32;
      entry.rune.position.set(Math.cos(entry.angle) * 1.3, centreY + entry.height + Math.sin(time * 1.3 + entry.angle * 2) * .07, Math.sin(entry.angle) * .78);
      entry.rune.rotation.y = -entry.angle + Math.PI / 2;
      entry.rune.rotation.z = Math.sin(time + entry.angle) * .2;
    }
    moteSeeds.forEach(([a, h, r, p], i) => {
      const t = (time * .08 + p!) % 1;
      motesBlue.positions.set([Math.cos(a! + time * .2) * r!, 1.8 + h! + t * 1.2, Math.sin(a! + time * .2) * r! * .7], i * 3);
    });
    motesBlue.update();
    circleMesh.rotation.z += delta * .25;
    wardRing.rotation.z += delta * .8;
    flame.scale.set(.11 + Math.sin(time * 13) * .01, .2 + Math.sin(time * 9) * .02, 1);
    candleLight.intensity = 2.1 + Math.sin(time * 11) * .2;
  });

  function fly(rune: THREE.Group, to: THREE.Vector3, seconds: number, lift = 1.2) {
    const from = rune.position.clone();
    return tween(stage, seconds, t => {
      rune.position.lerpVectors(from, to, t);
      rune.position.y += Math.sin(t * Math.PI) * lift;
      rune.rotation.y += .25;
    }, ease.inOut);
  }

  let busy = false;
  async function openPack() {
    if (busy) return;
    busy = true;
    const bag = pouch();
    const at = new THREE.Vector3(1.75, 2.3, 1);
    bag.position.copy(at);
    bag.scale.setScalar(.001);
    scene.add(bag);
    await tween(stage, .5, t => bag.scale.setScalar(Math.max(.001, t)), ease.back);
    await tween(stage, .5, t => { bag.rotation.z = Math.sin(t * 30) * .15 * (1 - t); });
    const burst = new THREE.PointLight(BLUE, 24, 4, 1.5);
    burst.position.copy(at);
    scene.add(burst);
    stage.shake(.3);
    const fresh = [0, 1, 2].map(() => { const rune = makeRune(); rune.position.copy(at); scene.add(rune); return rune; });
    void tween(stage, .5, t => { bag.scale.setScalar(Math.max(.001, 1 - t)); burst.intensity = 24 * (1 - t); });
    await Promise.all(fresh.map((rune, i) => {
      const angle = (orbit.length + i) / (orbit.length + 3) * Math.PI * 2;
      const target = new THREE.Vector3(Math.cos(angle) * 1.3, centreY, Math.sin(angle) * .78);
      return wait(stage, i * .18).then(() => fly(rune, target, 1.1, .9)).then(() => { orbit.push({ rune, angle, height: (i % 2) * .22 }); });
    }));
    scene.remove(bag, burst);
    busy = false;
  }

  async function craft() {
    if (busy) return;
    busy = true;
    const used = orbit.splice(0, Math.min(3, orbit.length));
    const into = new THREE.Vector3(-.56, 1.85, .06);
    await Promise.all(used.map((entry, i) => wait(stage, i * .2).then(() => fly(entry.rune, into, .9, .5)).then(() => tween(stage, .2, t => entry.rune.scale.setScalar(Math.max(.001, 1 - t))))));
    used.forEach(entry => scene.remove(entry.rune));
    stage.shake(.4);
    leaf.visible = true;
    for (let k = 0; k < 5; k++) await tween(stage, .45 - k * .06, t => { leaf.rotation.y = -t * Math.PI; }, ease.inOut);
    leaf.visible = false;
    await tween(stage, .8, t => { (circleMesh.material as THREE.MeshBasicMaterial).opacity = t; runeLight.intensity = 1.2 + t * 4; }, ease.out);
    await tween(stage, 1.6, t => {
      card.scale.setScalar(Math.max(.001, t));
      card.position.set(-.56 + t * .56, 1.85 + t * 1.15, .06 + t * .6);
      card.rotation.x = (-Math.PI / 2 - .25) * (1 - t);
    }, ease.out);
    wardRing.position.copy(card.position);
    await tween(stage, .8, t => { (wardRing.material as THREE.MeshBasicMaterial).opacity = t; wardRing.scale.setScalar(.6 + t * .4); (circleMesh.material as THREE.MeshBasicMaterial).opacity = 1 - t * .7; runeLight.intensity = 5.2 - t * 4; });
    busy = false;
  }

  function reset() {
    if (busy) return;
    (wardRing.material as THREE.MeshBasicMaterial).opacity = 0;
    (circleMesh.material as THREE.MeshBasicMaterial).opacity = 0;
    card.scale.setScalar(.001);
  }

  await wait(stage, .05);
  return {
    stage,
    act(name: string) {
      if (name === 'pack') return openPack();
      if (name === 'craft') return craft();
      if (name === 'reset') return reset();
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
