import * as THREE from 'three';
import { bronzeMaterial, goldMaterial, canvasTexture } from '~/utils/labyrinth3d/materials';
import { chamfered, circle, createEngraver, cracks, glyph, polygon, polyline } from '~/utils/labyrinth3d/carving';
import { keyLight, masonryWall, sideStoneMaterial, slabFloor, torches } from '~/utils/labyrinth3d/hall';
import { createStage, ease, glowTexture, motes, tween, wait, type Stage } from '~/utils/labyrinth3d/stage';

// The Perandus Gambler's machine: a Sun Stone carved like the Altar. Each prize has a sunk
// cartouche as wide as its true chance, its name inlaid in bronze; fire serpents run round the
// rim, sun rays and the ring of days frame the turning stone; an obsidian blade ticks on its
// studs; coins rain on the jackpot.
// Actions: spin (a real weighted draw), jackpot, loss, nothing.

export type Prize = { id: string, label: string, short: string, chance: number, kind: 'nothing' | 'orbs' | 'jackpot' | 'booster' | 'card' | 'foil' | 'loss' }

/** The machine's prizes from the server's table (GET /api/sets/gambler), as the stone shows them. */
export function prizesFromOdds(odds: { id: string, label: string, effect: string, amount: number, chance: number }[]): Prize[] {
  const top = Math.max(0, ...odds.filter(entry => entry.effect === 'orbs').map(entry => entry.amount))
  return odds.map(entry => {
    const kind: Prize['kind'] = entry.effect === 'nothing' ? 'nothing'
      : entry.effect === 'orbs' ? (entry.amount === top && top >= 20 ? 'jackpot' : 'orbs')
      : entry.effect === 'booster' ? 'booster'
      : entry.effect === 'card' ? 'card'
      : entry.effect === 'foil_card' ? 'foil'
      : ['lose_orbs', 'destroy_duplicate', 'destroy_card', 'dull_card'].includes(entry.effect) ? 'loss' : 'card'
    const short = kind === 'nothing' ? 'Rien' : kind === 'jackpot' ? 'Gros lot' : kind === 'orbs' ? `${entry.amount} orbes`
      : entry.effect === 'lose_orbs' ? `−${entry.amount}` : kind === 'booster' ? 'Booster' : kind === 'foil' ? 'Foil'
      : entry.effect === 'destroy_duplicate' ? 'Doublon' : entry.label.split(/[\s:·,]/)[0]!.slice(0, 10)
    return { id: entry.id, label: entry.label, short, chance: entry.chance, kind }
  }).filter(prize => prize.chance > 0)
}

// The starting table of db/neon/015_gambler_explorer.sql.
export const prizes: Prize[] = [
  { id: 'nothing', label: 'Rien', short: 'Rien', chance: 20, kind: 'nothing' },
  { id: 'orbs_2', label: '2 orbes', short: '2 orbes', chance: 15, kind: 'orbs' },
  { id: 'orbs_5', label: '5 orbes', short: '5 orbes', chance: 25, kind: 'orbs' },
  { id: 'orbs_10', label: '10 orbes', short: '10 orbes', chance: 10, kind: 'orbs' },
  { id: 'jackpot', label: 'Gros lot · 25 orbes', short: 'Gros lot', chance: 2, kind: 'jackpot' },
  { id: 'booster', label: 'Un booster', short: 'Booster', chance: 8, kind: 'booster' },
  { id: 'card', label: 'Une carte', short: 'Carte', chance: 8, kind: 'card' },
  { id: 'foil', label: 'Une carte foil', short: 'Foil', chance: 5, kind: 'foil' },
  { id: 'lose_orbs', label: '−3 orbes', short: '−3', chance: 4, kind: 'loss' },
  { id: 'burn', label: 'Doublon détruit', short: 'Doublon', chance: 3, kind: 'loss' },
];
const draw = () => {
  let roll = Math.random() * prizes.reduce((sum, prize) => sum + prize.chance, 0);
  return prizes.find(prize => (roll -= prize.chance) < 0) ?? prizes[0]!;
};

// ---------- Shared: the banner, the coins, the smoke ----------

/** A golden banner that shows the prize, as a texture painted on demand. */
function banner(stage: Stage, width: number, y: number, z: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 192;
  const map = stage.keep(canvasTexture(canvas, true));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 192 / 1024), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.position.set(0, y, z);
  mesh.scale.setScalar(.001);
  stage.scene.add(mesh);
  function paint(text: string, tone: 'win' | 'loss' | 'nothing' | 'jackpot') {
    // A plaque of the Altar's stone, its letters inlaid in bronze (ember for a loss).
    const context = canvas.getContext('2d')!;
    context.clearRect(0, 0, 1024, 192);
    const stone = context.createLinearGradient(0, 30, 0, 162);
    stone.addColorStop(0, '#4a382f'); stone.addColorStop(.5, '#2e2320'); stone.addColorStop(1, '#1b1414');
    context.fillStyle = stone;
    context.beginPath();
    context.moveTo(70, 30); context.lineTo(954, 30); context.lineTo(990, 96); context.lineTo(954, 162); context.lineTo(70, 162); context.lineTo(34, 96); context.closePath();
    context.fill();
    context.strokeStyle = '#0c0809'; context.lineWidth = 6; context.stroke();
    context.strokeStyle = '#886445'; context.lineWidth = 2;
    context.beginPath(); context.moveTo(84, 44); context.lineTo(940, 44); context.lineTo(970, 96); context.lineTo(940, 148); context.lineTo(84, 148); context.lineTo(54, 96); context.closePath(); context.stroke();
    const ink = tone === 'loss' ? ['#ffb08a', '#c4683f', '#6a2a18'] : tone === 'nothing' ? ['#b8a68e', '#79503b', '#4b332b'] : ['#f3d39a', '#af8863', '#79503b'];
    const letters = context.createLinearGradient(0, 60, 0, 136);
    letters.addColorStop(0, ink[0]!); letters.addColorStop(.55, ink[1]!); letters.addColorStop(1, ink[2]!);
    context.font = '700 66px Cinzel, Georgia, serif';
    context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillStyle = '#0c0809';
    context.fillText(text.toUpperCase(), 512, 100, 820);
    context.shadowColor = tone === 'jackpot' ? '#ffcf7a' : 'rgba(0,0,0,0)'; context.shadowBlur = tone === 'jackpot' ? 24 : 0;
    context.fillStyle = letters;
    context.fillText(text.toUpperCase(), 512, 97, 820);
    map.needsUpdate = true;
  }
  return {
    async show(text: string, tone: 'win' | 'loss' | 'nothing' | 'jackpot') {
      paint(text, tone);
      await tween(stage, .6, t => mesh.scale.setScalar(Math.max(.001, t)), ease.back);
    },
    async hide() { await tween(stage, .25, t => mesh.scale.setScalar(Math.max(.001, 1 - t))); },
  };
}

/** Perandus coins: a fountain that rains and bounces on the floor. */
function coinShower(stage: Stage, count = 160) {
  const coin = new THREE.CylinderGeometry(.09, .09, .018, 20);
  const mesh = new THREE.InstancedMesh(coin, goldMaterial(14, 0xf0c060, .25), count);
  mesh.castShadow = true;
  mesh.count = 0;
  stage.scene.add(mesh);
  const state = Array.from({ length: count }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), s: new THREE.Vector3(), alive: false, age: 0 }));
  const dummy = new THREE.Object3D();
  stage.onTick((_, delta) => {
    let live = 0;
    for (const c of state) {
      if (!c.alive) continue;
      // After a while the coins sink into the floor and leave.
      c.age += delta;
      if (c.age > 7) { c.p.y -= delta * .05; if (c.age > 9) { c.alive = false; continue; } }
      else c.v.y -= 9 * delta;
      c.p.addScaledVector(c.v, delta);
      if (c.p.y < .01) { c.p.y = .01; c.v.y = Math.abs(c.v.y) * .35; c.v.x *= .6; c.v.z *= .6; c.s.multiplyScalar(.6); }
      c.r.x += c.s.x * delta; c.r.z += c.s.z * delta;
      dummy.position.copy(c.p); dummy.rotation.copy(c.r); dummy.updateMatrix();
      mesh.setMatrixAt(live++, dummy.matrix);
    }
    mesh.count = live;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (origin: THREE.Vector3, amount = count) => {
    state.slice(0, amount).forEach(c => {
      c.alive = true;
      c.age = 0;
      c.p.copy(origin);
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 3;
      c.v.set(Math.cos(a) * s * .6, 3 + Math.random() * 5, Math.sin(a) * s * .3 + 1.5);
      c.s.set((Math.random() - .5) * 20, 0, (Math.random() - .5) * 20);
    });
  };
}

/** Dark smoke for the losses. */
function smoke(stage: Stage) {
  const map = stage.keep(glowTexture(128));
  const puffs = Array.from({ length: 18 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0x2a1410, transparent: true, opacity: 0, depthWrite: false }));
    stage.scene.add(sprite);
    return sprite;
  });
  return async (origin: THREE.Vector3) => {
    const seeds = puffs.map(() => [Math.random() - .5, Math.random(), Math.random() - .5]);
    await tween(stage, 2.2, t => puffs.forEach((puff, i) => {
      const [x, y, z] = seeds[i]!;
      puff.position.set(origin.x + x! * (.5 + t * 2), origin.y + y! * .4 + t * 2.2, origin.z + z! + .4);
      puff.scale.setScalar(.4 + t * 2);
      puff.material.opacity = Math.sin(t * Math.PI) * .75;
    }), ease.out);
  };
}

// ---------- The Sun Stone of Perandus ----------

async function buildWheel(stage: Stage, prizes: Prize[]) {
  const { scene } = stage;
  const R = 2.18, D = 4.4, c = D / 2;
  const total = prizes.reduce((sum, prize) => sum + prize.chance, 0);
  // Sectors from the top, clockwise.
  let start = 0;
  const sectors = prizes.map(prize => {
    const span = prize.chance / total * Math.PI * 2;
    const sector = { prize, from: start, to: start + span };
    start += span;
    return sector;
  });
  // Canvas angle of a clockwise angle from the top.
  const ca = (a: number) => a - Math.PI / 2;
  const pt = (a: number, r: number) => [c + Math.cos(ca(a)) * r, c + Math.sin(ca(a)) * r] as [number, number];
  const carve = createEngraver(D, D, { resolution: 230, seed: 61 });
  carve.shape(circle(c, c, R));
  // The rim: a band of fire serpents, scales pointing outward.
  carve.engrave(circle(c, c, 2.13), .01);
  carve.engrave(circle(c, c, 1.93), .01);
  for (let i = 0; i < 84; i++) {
    const a = i / 84 * Math.PI * 2, w = Math.PI / 84;
    carve.engrave(polyline([pt(a - w, 1.96), pt(a, 2.1), pt(a + w, 1.96)]), .006);
    if (i % 7 === 0) carve.plate(circle(...pt(a, 2.03), .03), 1.4);
  }
  // Eight sun rays and the dots between them.
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const ray = polygon([pt(a - .16, 1.68), pt(a, 1.91), pt(a + .16, 1.68)]);
    carve.plate(ray, 1.3);
    carve.engrave(ray, .008);
    carve.engrave(polyline([pt(a, 1.72), pt(a, 1.84)]), .006);
    for (const d of [-.25, .25]) carve.plate(circle(...pt(a + Math.PI / 8 + d * .4, 1.79), .035), 1.2);
  }
  carve.engrave(circle(c, c, 1.65), .012);
  carve.engrave(circle(c, c, .87), .012);
  // The ring of prizes: a sunk cartouche per prize, its name inlaid, as wide as its chance.
  const marks: Record<Prize['kind'], number> = { nothing: 7, orbs: 4, jackpot: 6, booster: 1, card: 3, foil: 2, loss: 5 };
  for (const sector of sectors) {
    const pad = Math.min(.02, (sector.to - sector.from) * .12);
    const cartouche = new Path2D();
    cartouche.arc(c, c, 1.6, ca(sector.from + pad), ca(sector.to - pad));
    cartouche.arc(c, c, .92, ca(sector.to - pad), ca(sector.from + pad), true);
    cartouche.closePath();
    carve.socket(cartouche, 1.5);
    carve.engrave(cartouche, .007);
    carve.engrave(polyline([pt(sector.from, .87), pt(sector.from, 1.65)]), .012);
    const middle = (sector.from + sector.to) / 2;
    const span = sector.to - sector.from;
    // The name runs along the radius: as tall as the cartouche allows, as long as its depth.
    const measure = document.createElement('canvas').getContext('2d')!;
    measure.font = '700 1px Cinzel, Georgia, serif';
    const length = measure.measureText(sector.prize.short.toUpperCase()).width;
    const size = Math.min(.15, span * 1.24 * .72, .6 / Math.max(.1, length));
    const left = Math.cos(ca(middle)) < 0;
    const angle = ca(middle) + (left ? Math.PI : 0);
    carve.text(sector.prize.short.toUpperCase(), ...pt(middle, 1.25), size, { angle, align: 'center' });
    if (span > .6) carve.engrave(glyph(marks[sector.prize.kind], ...pt(middle, 1.5), .1, ca(middle) + Math.PI / 2), .006);
  }
  // The ring of days and the sun at the heart.
  for (let i = 0; i < 20; i++) carve.engrave(glyph(i, ...pt(i / 20 * Math.PI * 2, .72), .11, i / 20 * Math.PI * 2), .006);
  carve.engrave(circle(c, c, .58), .01);
  carve.plate(circle(c, c, .52), 2);
  const spiral: [number, number][] = [];
  for (let k = 0; k <= 120; k++) { const a = k / 120 * Math.PI * 5, r = .05 + k / 120 * .3; spiral.push([c + Math.cos(a) * r, c + Math.sin(a) * r]); }
  carve.engrave(polyline(spiral), .012);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    carve.plate(polygon([pt(a - .3, .38), pt(a - .14, .5), pt(a + .14, .5), pt(a + .3, .38)]), 1);
  }
  carve.gem(circle(c, c, .06));
  carve.crack(cracks(19, 9, [0, 0, D, D], .6), .009);
  const maps = carve.build();

  const wheel = new THREE.Group();
  wheel.position.set(0, 3, 0);
  // The page spins the wheel when it is clicked.
  wheel.userData.action = 'spin';
  scene.add(wheel);
  const spinner = new THREE.Group();
  wheel.add(spinner);
  const face = new THREE.Mesh(new THREE.CircleGeometry(c, 160), maps.material({ glowColour: 0xff5a20, glowIntensity: .9 }));
  face.position.z = .2;
  face.receiveShadow = true;
  const stone = sideStoneMaterial();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.01, .38, 128), stone);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  spinner.add(face, body);
  // Obsidian studs at every boundary, for the blade to tick on.
  const obsidian = new THREE.MeshPhysicalMaterial({ color: 0x050404, roughness: .22, metalness: 0, clearcoat: .8, clearcoatRoughness: .15, envMapIntensity: .25 });
  for (const sector of sectors) {
    const a = sector.from;
    const stud = new THREE.Mesh(new THREE.ConeGeometry(.045, .14, 6), obsidian);
    stud.rotation.x = Math.PI / 2;
    stud.position.set(Math.sin(a) * 1.68, Math.cos(a) * 1.68, .26);
    spinner.add(stud);
  }
  // Ember gems set in the serpent band, lit in a chase.
  const gems: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + Math.PI / 84;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.055), new THREE.MeshStandardMaterial({ color: 0x3a1408, emissive: 0xff6a2a, emissiveIntensity: .3, roughness: .2 }));
    gem.scale.set(1, 1, .6);
    gem.position.set(Math.sin(a) * 2.03, Math.cos(a) * 2.03, .23);
    spinner.add(gem);
    gems.push(gem);
  }
  // Two carved pillars and a bronze axle hold the stone; a stepped platform under them.
  const pillarCarve = createEngraver(.7, 5, { resolution: 160, seed: 71 });
  pillarCarve.shape(polygon([[0, 0], [.7, 0], [.7, 5], [0, 5]]));
  pillarCarve.socket(chamfered(.1, .25, .5, 4.5, .08), 1.2);
  pillarCarve.engrave(chamfered(.14, .3, .42, 4.4, .06), .007);
  for (let k = 0; k < 13; k++) pillarCarve.engrave(glyph(k * 3, .35, .62 + k * .32, .17), .008);
  pillarCarve.crack(cracks(5, 3, [0, 0, .7, 5], .5), .008);
  const pillarMaps = pillarCarve.build();
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(.7, 5, .7), [stone, stone, stone, stone, pillarMaps.material(), stone]);
    pillar.position.set(side * 2.75, 2.5 + .52, -.1);
    pillar.castShadow = pillar.receiveShadow = true;
    scene.add(pillar);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(.9, .22, .9), stone);
    cap.position.set(side * 2.75, 5.63, -.1);
    cap.castShadow = true;
    scene.add(cap);
  }
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 5.5, 16), bronzeMaterial(3));
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, 3, -.2);
  scene.add(axle);
  const { material: slab } = { material: stone };
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(7.4 - i * .7, .18, 2.6 - i * .5), slab);
    step.position.set(0, .09 + i * .18, 0);
    step.castShadow = step.receiveShadow = true;
    scene.add(step);
  }
  // The blade: obsidian, hinged on a carved block at the top of the stone.
  const bladePivot = new THREE.Group();
  bladePivot.position.set(0, 3 + R + .42, .42);
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-.13, 0); bladeShape.quadraticCurveTo(-.09, -.32, 0, -.62); bladeShape.quadraticCurveTo(.09, -.32, .13, 0); bladeShape.lineTo(-.13, 0);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(bladeShape, { depth: .04, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 3 }), obsidian);
  blade.castShadow = true;
  const mount = new THREE.Mesh(new THREE.BoxGeometry(.5, .32, .34), stone);
  mount.position.set(0, .12, -.1);
  const bladeGem = new THREE.Mesh(new THREE.OctahedronGeometry(.06), new THREE.MeshStandardMaterial({ color: 0x3a1408, emissive: 0xff5a20, emissiveIntensity: 2 }));
  bladeGem.position.set(0, .12, .1);
  bladePivot.add(blade, mount, bladeGem);
  scene.add(bladePivot);

  let angle = 0, spinning = false, clap = 0, chase = 0, celebration = 0, lastPeg = 0;
  const pegAt = (value: number) => {
    const turn = ((-value % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let index = 0;
    sectors.forEach((sector, i) => { if (turn >= sector.from) index = i; });
    return index + Math.floor(value / (Math.PI * 2)) * sectors.length;
  };
  stage.onTick((time, delta) => {
    spinner.rotation.z = -angle;
    const peg = pegAt(angle);
    if (peg !== lastPeg) { clap = 1; lastPeg = peg; }
    clap = Math.max(0, clap - delta * 9);
    bladePivot.rotation.z = -clap * .45;
    chase += delta * (spinning ? 12 : 2);
    celebration = Math.max(0, celebration - delta * .25);
    gems.forEach((gem, i) => {
      const lit = (Math.floor(chase) - i) % 4 === 0 || (celebration > 0 && Math.sin(time * 18 + i) > 0);
      (gem.material as THREE.MeshStandardMaterial).emissiveIntensity = lit ? 3.4 : .35;
    });
  });

  return {
    async spin(prize: Prize) {
      if (spinning) return;
      spinning = true;
      const sector = sectors.find(entry => entry.prize.id === prize.id)!;
      const inside = sector.from + (.2 + Math.random() * .6) * (sector.to - sector.from);
      const base = angle - (angle % (Math.PI * 2));
      // Turning clockwise by `angle` brings the point at clockwise angle -angle under the blade.
      const target = base + Math.PI * 2 * (5 + Math.floor(Math.random() * 2)) + (Math.PI * 2 - inside);
      const from = angle;
      await tween(stage, 6, t => { angle = from + (target - from) * t; }, t => 1 - Math.pow(1 - t, 4));
      spinning = false;
      return new THREE.Vector3(0, 3, .8);
    },
    celebrate() { celebration = 1; },
  };
}

// ---------- The scene ----------

export async function createGambler(canvas: HTMLCanvasElement, options: { prizes?: Prize[] } = {}) {
  const table = options.prizes?.length ? options.prizes : prizes;
  const stage = createStage(canvas, { fov: 30, bloom: .75 });
  stage.frame([0, 3.2, 14.5], [0, 3, 0]);
  stage.scene.fog = new THREE.Fog(0x050304, 12, 26);
  stage.scene.background = new THREE.Color(0x050304);
  keyLight(stage, [0, 3, 0], 50);
  masonryWall(stage, { width: 26, height: 9, z: -1.2, frieze: 7.4, seed: 14 });
  slabFloor(stage);
  torches(stage, [[-4.4, 3.4, -1.05], [4.4, 3.4, -1.05]]);
  const machine = await buildWheel(stage, table);
  const sign = banner(stage, 4.4, .75, 1.8);
  const coins = coinShower(stage);
  const puff = smoke(stage);
  const SPARK = 90;
  const sparks = motes(stage, SPARK, { size: .06, colour: 0xffd38a, opacity: 0 });
  stage.scene.add(sparks.points);
  let busy = false;

  async function play(prize: Prize) {
    if (busy) return;
    busy = true;
    await sign.hide();
    const origin = await machine.spin(prize);
    if (!origin) { busy = false; return; }
    const tone = prize.kind === 'jackpot' ? 'jackpot' : prize.kind === 'loss' ? 'loss' : prize.kind === 'nothing' ? 'nothing' : 'win';
    void sign.show(prize.label, tone);
    if (prize.kind === 'jackpot') {
      machine.celebrate();
      stage.shake(.6);
      coins(origin);
      await tween(stage, 1.2, t => { stage.bloom.strength = .85 + Math.sin(t * Math.PI) * 1.4; });
    } else if (prize.kind === 'loss') {
      stage.shake(.4);
      await puff(origin);
    } else if (prize.kind !== 'nothing') {
      machine.celebrate();
      coins(origin, prize.kind === 'orbs' ? 30 : 12);
      const seeds = Array.from({ length: SPARK }, () => [Math.random() * Math.PI * 2, .5 + Math.random()]);
      sparks.material.opacity = 1;
      await tween(stage, 1.2, t => {
        seeds.forEach(([a, r], i) => sparks.positions.set([origin.x + Math.cos(a!) * r! * t * 2, origin.y + 1 + Math.sin(a!) * r! * t * 1.6, origin.z], i * 3));
        sparks.update();
        sparks.material.opacity = 1 - t;
      }, ease.out);
    } else {
      await wait(stage, .6);
    }
    busy = false;
  }

  return {
    stage,
    act(name: string, payload?: unknown) {
      // spin with a prize id: the server has drawn, the stone lands on it. Without: a local draw.
      if (name === 'spin') return play(table.find(prize => prize.id === payload) ?? (options.prizes ? table[0]! : draw()));
      if (name === 'jackpot') return play(prizes.find(prize => prize.kind === 'jackpot')!);
      if (name === 'loss') return play(prizes.find(prize => prize.id === 'lose_orbs')!);
      if (name === 'nothing') return play(prizes[0]!);
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
