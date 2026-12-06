import * as THREE from 'three';
import { bronzeMaterial, goldMaterial, stoneMaterial, woodMaterial, canvasTexture } from '~/utils/labyrinth3d/materials';
import { createStage, ease, glowTexture, motes, tween, wait, type Stage } from '~/utils/labyrinth3d/stage';

// The Perandus Gambler's machine, in two proposals.
//   A · "wheel": a great wheel whose sectors have the true size of each chance; bulbs chase on
//       the rim, a clapper ticks on the pegs, coins rain on the jackpot.
//   B · "reels": a green and gold cabinet with three reels and a lever; three equal symbols win,
//       a mismatch is nothing.
// Actions: spin (a real weighted draw), jackpot, loss.

export type GamblerVariant = 'wheel' | 'reels';
type Prize = { id: string, label: string, chance: number, kind: 'nothing' | 'orbs' | 'jackpot' | 'booster' | 'card' | 'foil' | 'loss' }

// The starting table of db/neon/015_gambler_explorer.sql.
export const prizes: Prize[] = [
  { id: 'nothing', label: 'Rien', chance: 20, kind: 'nothing' },
  { id: 'orbs_2', label: '2 orbes', chance: 15, kind: 'orbs' },
  { id: 'orbs_5', label: '5 orbes', chance: 25, kind: 'orbs' },
  { id: 'orbs_10', label: '10 orbes', chance: 10, kind: 'orbs' },
  { id: 'jackpot', label: 'Gros lot · 25 orbes', chance: 2, kind: 'jackpot' },
  { id: 'booster', label: 'Un booster', chance: 8, kind: 'booster' },
  { id: 'card', label: 'Une carte', chance: 8, kind: 'card' },
  { id: 'foil', label: 'Une carte foil', chance: 5, kind: 'foil' },
  { id: 'lose_orbs', label: '−3 orbes', chance: 4, kind: 'loss' },
  { id: 'burn', label: 'Doublon détruit', chance: 3, kind: 'loss' },
];
const draw = () => {
  let roll = Math.random() * prizes.reduce((sum, prize) => sum + prize.chance, 0);
  return prizes.find(prize => (roll -= prize.chance) < 0) ?? prizes[0]!;
};

// ---------- Shared: the room, the banner, the coins, the smoke ----------

function room(stage: Stage) {
  const { scene } = stage;
  scene.fog = new THREE.Fog(0x07060a, 10, 24);
  scene.add(new THREE.HemisphereLight(0x8a7a60, 0x0a0806, .14));
  const spot = new THREE.SpotLight(0xffe2b0, 22, 20, .5, .6, 1.6);
  spot.position.set(0, 9, 5);
  spot.target.position.set(0, 1.8, 0);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  scene.add(spot, spot.target);
  const fill = new THREE.DirectionalLight(0x6a8cff, .25);
  fill.position.set(6, 3, -2);
  scene.add(fill);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), stoneMaterial(8, { tint: [52, 44, 40], blocks: 6, repeat: 3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // Emerald velvet hangings, the house colours of the Perandus.
  const velvet = new THREE.MeshPhysicalMaterial({ color: 0x0f3a2c, roughness: .95, sheen: 1, sheenColor: new THREE.Color(0x3a9a70), sheenRoughness: .6 });
  const drape = new THREE.PlaneGeometry(16, 9, 120, 1);
  const position = drape.attributes.position!;
  for (let i = 0; i < position.count; i++) position.setZ(i, Math.sin(position.getX(i) * 4.2) * .12);
  drape.computeVertexNormals();
  const back = new THREE.Mesh(drape, velvet);
  back.position.set(0, 4.5, -2.4);
  back.receiveShadow = true;
  scene.add(back);
  return { spot };
}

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
    const context = canvas.getContext('2d')!;
    context.clearRect(0, 0, 1024, 192);
    const colours = { win: ['#3a2a10', '#f6d48e'], jackpot: ['#4a2408', '#fff0c0'], loss: ['#3a0e0a', '#ff9a80'], nothing: ['#1c1814', '#cbbba4'] }[tone];
    const gradient = context.createLinearGradient(0, 0, 1024, 0);
    gradient.addColorStop(0, 'rgba(0,0,0,0)'); gradient.addColorStop(.15, colours[0]!); gradient.addColorStop(.85, colours[0]!); gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 36, 1024, 120);
    context.strokeStyle = '#c99a5b'; context.lineWidth = 3;
    context.beginPath(); context.moveTo(120, 38); context.lineTo(904, 38); context.moveTo(120, 154); context.lineTo(904, 154); context.stroke();
    context.font = '700 72px Cinzel, Georgia, serif';
    context.textAlign = 'center'; context.textBaseline = 'middle';
    context.shadowColor = colours[1]!; context.shadowBlur = tone === 'jackpot' ? 28 : 12;
    context.fillStyle = colours[1]!;
    context.fillText(text.toUpperCase(), 512, 98);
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

// ---------- A · The wheel ----------

async function buildWheel(stage: Stage) {
  const { scene } = stage;
  const R = 2.05;
  const wheel = new THREE.Group();
  wheel.position.set(0, 2.75, .1);
  scene.add(wheel);
  const total = prizes.reduce((sum, prize) => sum + prize.chance, 0);
  // Sectors from the top, clockwise. Each one keeps its start and end angles.
  let start = 0;
  const sectors = prizes.map((prize, i) => {
    const span = prize.chance / total * Math.PI * 2;
    const sector = { prize, from: start, to: start + span, index: i };
    start += span;
    return sector;
  });
  const face = document.createElement('canvas');
  face.width = face.height = 2048;
  const context = face.getContext('2d')!;
  context.translate(1024, 1024);
  const palette: Record<Prize['kind'], [string, string]> = {
    nothing: ['#1d1a17', '#a89880'], orbs: ['#0f4a36', '#f3dca4'], jackpot: ['#8a5a12', '#fff2c8'], booster: ['#123a5a', '#d8e8ff'],
    card: ['#2c1f4a', '#e4d8ff'], foil: ['#5a4a14', '#fff0b8'], loss: ['#5a1410', '#ffc0b0'],
  };
  for (const sector of sectors) {
    const [fill, ink] = palette[sector.prize.kind];
    const a0 = sector.from - Math.PI / 2, a1 = sector.to - Math.PI / 2;
    const gradient = context.createRadialGradient(0, 0, 120, 0, 0, 1000);
    gradient.addColorStop(0, '#000'); gradient.addColorStop(.25, fill); gradient.addColorStop(1, fill);
    context.fillStyle = gradient;
    context.beginPath(); context.moveTo(0, 0); context.arc(0, 0, 1000, a0, a1); context.closePath(); context.fill();
    context.strokeStyle = '#d9a85e'; context.lineWidth = 10;
    context.beginPath(); context.moveTo(Math.cos(a0) * 150, Math.sin(a0) * 150); context.lineTo(Math.cos(a0) * 1000, Math.sin(a0) * 1000); context.stroke();
    context.save();
    const middle = (a0 + a1) / 2;
    context.rotate(middle);
    context.fillStyle = ink;
    const size = Math.min(64, 30 + (sector.to - sector.from) * 120);
    context.font = `700 ${size}px Cinzel, Georgia, serif`;
    context.textBaseline = 'middle';
    // On the left half the label is turned over, so it never reads upside down.
    if (Math.cos(middle) < 0) {
      context.rotate(Math.PI);
      context.textAlign = 'left';
      context.fillText(sector.prize.label.toUpperCase(), -940, 0);
    } else {
      context.textAlign = 'right';
      context.fillText(sector.prize.label.toUpperCase(), 940, 0);
    }
    context.restore();
  }
  context.strokeStyle = '#d9a85e'; context.lineWidth = 14;
  context.beginPath(); context.arc(0, 0, 1000, 0, Math.PI * 2); context.stroke();
  const faceMap = stage.keep(canvasTexture(face, true));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R * .98, 128), new THREE.MeshStandardMaterial({ map: faceMap, roughness: .55, metalness: .15 }));
  disc.position.z = .075;
  disc.receiveShadow = true;
  const spinner = new THREE.Group();
  spinner.add(disc);
  const backing = new THREE.Mesh(new THREE.CylinderGeometry(R, R, .12, 128), woodMaterial(4, [60, 30, 20]));
  backing.rotation.x = Math.PI / 2;
  spinner.add(backing);
  const gold = goldMaterial(6, 0xd8a85e, .38);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, .09, 16, 160), gold);
  rim.position.z = .06;
  spinner.add(rim);
  // Pegs at every boundary, and the hub.
  const pegs: number[] = [];
  for (const sector of sectors) {
    const a = Math.PI / 2 - sector.from;
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .22, 10), gold);
    peg.rotation.x = Math.PI / 2;
    peg.position.set(Math.cos(a) * (R - .06), Math.sin(a) * (R - .06), .16);
    spinner.add(peg);
    pegs.push(sector.from);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(.42, .5, .3, 48), gold);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = .15;
  spinner.add(hub);
  const coinFace = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .08, 48), goldMaterial(9, 0xb88a3c, .4));
  coinFace.rotation.x = Math.PI / 2;
  coinFace.position.z = .32;
  spinner.add(coinFace);
  wheel.add(spinner);
  // Bulbs on a fixed outer ring.
  const bulbs: THREE.Mesh[] = [];
  const outer = new THREE.Mesh(new THREE.TorusGeometry(R + .22, .07, 12, 160), gold);
  wheel.add(outer);
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.055, 14, 10), new THREE.MeshStandardMaterial({ color: 0x3a2a14, emissive: 0xffc870, emissiveIntensity: .5 }));
    bulb.position.set(Math.cos(a) * (R + .22), Math.sin(a) * (R + .22), .07);
    wheel.add(bulb);
    bulbs.push(bulb);
  }
  // The clapper: a gold leaf at the top, hinged, ticking on the pegs.
  const clapperPivot = new THREE.Group();
  clapperPivot.position.set(0, R + .5, .3);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(-.12, 0); leafShape.lineTo(.12, 0); leafShape.lineTo(0, -.55); leafShape.lineTo(-.12, 0);
  const clapper = new THREE.Mesh(new THREE.ExtrudeGeometry(leafShape, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .015 }), gold);
  clapperPivot.add(clapper);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.07), new THREE.MeshStandardMaterial({ color: 0x0a3a24, emissive: 0x2aff9a, emissiveIntensity: 1.6 }));
  gem.position.set(0, -.12, .07);
  clapperPivot.add(gem);
  wheel.add(clapperPivot);
  // The stand.
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.16, .24, 2.6, 24), bronzeMaterial(3));
  post.position.set(0, 1.0, -.25);
  post.castShadow = true;
  scene.add(post);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, .35, 48), stoneMaterial(17, { tint: [70, 60, 52] }));
  plinth.position.set(0, .17, -.25);
  plinth.castShadow = plinth.receiveShadow = true;
  scene.add(plinth);
  spinner.traverse(object => { object.castShadow = true; });

  let angle = 0, spinning = false, clap = 0, chase = 0, celebration = 0;
  let lastPeg = 0;
  const pegAt = (value: number) => {
    const turn = ((value % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let index = 0;
    for (let i = 0; i < pegs.length; i++) if (turn >= pegs[i]!) index = i;
    return index + Math.floor(value / (Math.PI * 2)) * pegs.length;
  };
  stage.onTick((time, delta) => {
    spinner.rotation.z = -angle;
    const peg = pegAt(angle);
    if (peg !== lastPeg) { clap = 1; lastPeg = peg; }
    clap = Math.max(0, clap - delta * 9);
    clapperPivot.rotation.z = -clap * .5;
    chase += delta * (spinning ? 14 : 3);
    celebration = Math.max(0, celebration - delta * .25);
    bulbs.forEach((bulb, i) => {
      const material = bulb.material as THREE.MeshStandardMaterial;
      const lit = (Math.floor(chase) - i) % 4 === 0 || celebration > 0 && Math.sin(time * 18 + i) > 0;
      material.emissiveIntensity = lit ? 3.2 : .35;
    });
  });

  return {
    async spin(prize: Prize) {
      if (spinning) return;
      spinning = true;
      const sector = sectors.find(entry => entry.prize.id === prize.id)!;
      const inside = sector.from + (.2 + Math.random() * .6) * (sector.to - sector.from);
      const base = angle - (angle % (Math.PI * 2));
      // Turning clockwise by `angle` brings the point at clockwise angle -angle under the pointer.
      const target = base + Math.PI * 2 * (5 + Math.floor(Math.random() * 2)) + (Math.PI * 2 - inside);
      const from = angle;
      await tween(stage, 6, t => { angle = from + (target - from) * t; }, t => 1 - Math.pow(1 - t, 4));
      spinning = false;
      return new THREE.Vector3(0, 2.75, .6);
    },
    celebrate() { celebration = 1; },
  };
}

// ---------- B · The reels ----------

const SYMBOLS = ['orb', 'coin', 'booster', 'card', 'star', 'skull'] as const;
type Symbol = typeof SYMBOLS[number];
const symbolOf: Record<Prize['kind'], Symbol | null> = { nothing: null, orbs: 'orb', jackpot: 'coin', booster: 'booster', card: 'card', foil: 'star', loss: 'skull' };

function paintStrip() {
  const canvas = document.createElement('canvas');
  // Around the reel the texture runs along u: one cell per symbol, each turned a quarter so it
  // stands upright in the window.
  canvas.width = 256 * SYMBOLS.length; canvas.height = 256;
  const c = canvas.getContext('2d')!;
  SYMBOLS.forEach((symbol, i) => {
    const x = i * 256 + 128;
    const gradient = c.createLinearGradient(i * 256, 0, i * 256 + 256, 0);
    gradient.addColorStop(0, '#d9cdb4'); gradient.addColorStop(.5, '#f6ecd6'); gradient.addColorStop(1, '#d9cdb4');
    c.fillStyle = gradient; c.fillRect(i * 256, 0, 256, 256);
    c.strokeStyle = '#8a6a3a'; c.lineWidth = 4; c.strokeRect(i * 256 + 8, 8, 240, 240);
    c.save(); c.translate(x, 128); c.rotate(Math.PI / 2);
    if (symbol === 'orb') {
      const g = c.createRadialGradient(-20, -20, 8, 0, 0, 70); g.addColorStop(0, '#ff9a7a'); g.addColorStop(.5, '#c4202a'); g.addColorStop(1, '#4a0610');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 70, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#ffd0a0'; c.lineWidth = 6; c.beginPath();
      for (let k = 0; k < 140; k++) { const a = k / 18, r = k / 3.2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke();
    } else if (symbol === 'coin') {
      const g = c.createRadialGradient(-20, -20, 8, 0, 0, 80); g.addColorStop(0, '#fff2c0'); g.addColorStop(.6, '#d9a040'); g.addColorStop(1, '#7a5010');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 80, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#7a5010'; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 62, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#7a5010'; c.font = '700 80px Cinzel, Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P', 0, 6);
    } else if (symbol === 'booster') {
      c.fillStyle = '#1e4a7a'; c.fillRect(-55, -80, 110, 160);
      c.fillStyle = '#d9a85e'; c.fillRect(-55, -80, 110, 18); c.fillRect(-55, 62, 110, 18);
      c.fillStyle = '#f6ecd6'; c.font = '700 38px Cinzel, Georgia, serif'; c.textAlign = 'center'; c.fillText('★', 0, 14);
    } else if (symbol === 'card') {
      c.fillStyle = '#2a1e10'; c.fillRect(-58, -84, 116, 168);
      c.strokeStyle = '#d9a85e'; c.lineWidth = 6; c.strokeRect(-50, -76, 100, 152);
      c.fillStyle = '#6a3aa0'; c.beginPath(); c.moveTo(0, -40); c.lineTo(30, 0); c.lineTo(0, 40); c.lineTo(-30, 0); c.fill();
    } else if (symbol === 'star') {
      c.fillStyle = '#f0c040'; c.beginPath();
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 - Math.PI / 2, r = k % 2 ? 34 : 84; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      c.fill(); c.strokeStyle = '#fff6c8'; c.lineWidth = 4; c.stroke();
    } else {
      c.fillStyle = '#3a2a22'; c.beginPath(); c.arc(0, -14, 62, 0, Math.PI * 2); c.fill(); c.fillRect(-38, 30, 76, 44);
      c.fillStyle = '#e8d8c0'; c.beginPath(); c.arc(-24, -14, 16, 0, Math.PI * 2); c.arc(24, -14, 16, 0, Math.PI * 2); c.fill();
      c.fillRect(-30, 46, 10, 22); c.fillRect(-6, 46, 10, 22); c.fillRect(18, 46, 10, 22);
    }
    c.restore();
  });
  return canvas;
}

async function buildReels(stage: Stage) {
  const { scene } = stage;
  const cabinet = new THREE.Group();
  scene.add(cabinet);
  const lacquer = new THREE.MeshPhysicalMaterial({ color: 0x022416, roughness: .5, clearcoat: .4, clearcoatRoughness: .3, metalness: 0, envMapIntensity: .1 });
  const gold = goldMaterial(12, 0xe8b868, .26);
  // Body: a tall arched cabinet.
  const body = new THREE.Shape();
  body.moveTo(-1.6, 0); body.lineTo(1.6, 0); body.lineTo(1.6, 3.8); body.absarc(0, 3.8, 1.6, 0, Math.PI, false); body.lineTo(-1.6, 0);
  const glass = new THREE.Path();
  glass.moveTo(-1.25, 2.0); glass.lineTo(1.25, 2.0); glass.lineTo(1.25, 3.2); glass.lineTo(-1.25, 3.2); glass.lineTo(-1.25, 2.0);
  body.holes.push(glass);
  const shell = new THREE.Mesh(new THREE.ExtrudeGeometry(body, { depth: 1.2, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 4, curveSegments: 48 }), lacquer);
  shell.position.z = -1.2;
  shell.castShadow = shell.receiveShadow = true;
  cabinet.add(shell);
  // A gold bead along the outline of the cabinet.
  const outline: THREE.Vector3[] = [new THREE.Vector3(-1.6, 0, .07), new THREE.Vector3(-1.6, 3.8, .07)];
  for (let k = 1; k < 40; k++) { const a = Math.PI - k / 40 * Math.PI; outline.push(new THREE.Vector3(Math.cos(a) * 1.6, 3.8 + Math.sin(a) * 1.6, .07)); }
  outline.push(new THREE.Vector3(1.6, 3.8, .07), new THREE.Vector3(1.6, 0, .07));
  cabinet.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, false, 'catmullrom', .1), 200, .05, 10), gold));
  const corners = [[-1.27, 1.98], [1.27, 1.98], [1.27, 3.22], [-1.27, 3.22]].map(([x, y]) => new THREE.Vector3(x, y, .1));
  const frame = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(corners, true, 'catmullrom', 0), 64, .045, 10, true), gold);
  cabinet.add(frame);
  for (const x of [-.41, .41]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(.05, 1.2, .06), gold);
    mullion.position.set(x, 2.6, .02);
    cabinet.add(mullion);
  }
  // Inside the window: a dark recess and the three reels.
  const recess = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.2), new THREE.MeshStandardMaterial({ color: 0x050403 }));
  recess.position.set(0, 2.6, -.9);
  cabinet.add(recess);
  const stripMap = stage.keep(canvasTexture(paintStrip(), true));
  stripMap.wrapS = THREE.ClampToEdgeWrapping;
  const reels = [-.82, 0, .82].map(x => {
    const geometry = new THREE.CylinderGeometry(.75, .75, .72, 64, 1, true);
    geometry.rotateZ(Math.PI / 2);
    const reel = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: stripMap, roughness: .5 }));
    reel.position.set(x, 2.6, -.55);
    cabinet.add(reel);
    return { mesh: reel, angle: 0 };
  });
  const reelLight = new THREE.PointLight(0xfff0d0, 1.4, 4, 1.5);
  reelLight.position.set(0, 3.6, 1.4);
  cabinet.add(reelLight);
  // Marquee with chasing bulbs and the name of the house.
  const sign = document.createElement('canvas');
  sign.width = 1024; sign.height = 256;
  const s = sign.getContext('2d')!;
  s.fillStyle = '#0a1c14'; s.fillRect(0, 0, 1024, 256);
  s.font = '700 120px Cinzel, Georgia, serif'; s.textAlign = 'center'; s.textBaseline = 'middle';
  s.shadowColor = '#ffcf7a'; s.shadowBlur = 24; s.fillStyle = '#ffe2a8'; s.fillText('PERANDUS', 512, 120);
  s.shadowBlur = 0; s.font = 'italic 40px Georgia, serif'; s.fillStyle = '#c9a66e'; s.fillText('la maison gagne toujours', 512, 210);
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .6), new THREE.MeshBasicMaterial({ map: stage.keep(canvasTexture(sign, true)), toneMapped: false }));
  marquee.position.set(0, 4.35, .07);
  cabinet.add(marquee);
  const bulbs: THREE.Mesh[] = [];
  for (let i = 0; i < 24; i++) {
    const a = Math.PI * (i / 23);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 8), new THREE.MeshStandardMaterial({ color: 0x3a2a14, emissive: 0xffc870, emissiveIntensity: .4 }));
    bulb.position.set(Math.cos(a) * 1.45, 3.8 + Math.sin(a) * 1.45, .08);
    cabinet.add(bulb);
    bulbs.push(bulb);
  }
  // Coin tray and slot.
  const tray = new THREE.Mesh(new THREE.BoxGeometry(1.8, .25, .5), gold);
  tray.position.set(0, .9, .25);
  cabinet.add(tray);
  // The lever.
  const leverPivot = new THREE.Group();
  leverPivot.position.set(1.75, 2.4, -.3);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1.5, 16), gold);
  rod.position.y = .75;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.17, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0xb01a20, roughness: .15, clearcoat: 1 }));
  knob.position.y = 1.55;
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .22, 24), gold);
  hinge.rotation.z = Math.PI / 2;
  leverPivot.add(rod, knob, hinge);
  cabinet.add(leverPivot);
  cabinet.traverse(object => { if ((object as THREE.Mesh).isMesh) object.castShadow = true; });

  let chase = 0, celebration = 0, spinning = false;
  const step = Math.PI * 2 / SYMBOLS.length;
  stage.onTick((time, delta) => {
    reels.forEach(reel => { reel.mesh.rotation.x = reel.angle; });
    chase += delta * (spinning ? 16 : 4);
    celebration = Math.max(0, celebration - delta * .25);
    bulbs.forEach((bulb, i) => {
      const lit = (Math.floor(chase) + i) % 3 === 0 || celebration > 0 && Math.sin(time * 20 + i * 1.3) > 0;
      (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = lit ? 3.4 : .35;
    });
  });
  // Cell k of the strip sits (k + ½) steps above the front of the reel; turning the reel by that
  // angle brings it to the window (and a turning reel rolls its symbols downward).
  const facing = (k: number) => (k + .5) * step;

  return {
    async spin(prize: Prize) {
      if (spinning) return;
      spinning = true;
      const symbol = symbolOf[prize.kind];
      let targets: number[];
      if (symbol) targets = [0, 1, 2].map(() => SYMBOLS.indexOf(symbol));
      else {
        const a = Math.floor(Math.random() * 6);
        let b = Math.floor(Math.random() * 6); if (b === a) b = (a + 1) % 6;
        let c = Math.floor(Math.random() * 6); if (c === a || c === b) c = (Math.max(a, b) + 1) % 6;
        targets = [a, b, c];
      }
      await tween(stage, .45, t => { leverPivot.rotation.x = t * 1.1; }, ease.in);
      const back = tween(stage, .7, t => { leverPivot.rotation.x = 1.1 * (1 - t); }, ease.elastic);
      await Promise.all([back, ...reels.map((reel, i) => {
        const from = reel.angle;
        const turns = Math.PI * 2 * (4 + i * 2);
        const target = from - (from % (Math.PI * 2)) + turns + facing(targets[i]!);
        return tween(stage, 2.2 + i * .9, t => { reel.angle = from + (target - from) * t; }, ease.back);
      })]);
      spinning = false;
      return new THREE.Vector3(0, 1.1, .5);
    },
    celebrate() { celebration = 1; },
  };
}

// ---------- The scene ----------

export async function createGambler(canvas: HTMLCanvasElement, options: { variant: GamblerVariant }) {
  const stage = createStage(canvas, { fov: 30, bloom: .85 });
  stage.frame([0, 2.6, 14], [0, 2.45, 0]);
  room(stage);
  const machine = options.variant === 'wheel' ? await buildWheel(stage) : await buildReels(stage);
  const sign = banner(stage, 4.4, options.variant === 'wheel' ? .55 : 1.35, 1.6);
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
    act(name: string) {
      if (name === 'spin') return play(draw());
      if (name === 'jackpot') return play(prizes.find(prize => prize.kind === 'jackpot')!);
      if (name === 'loss') return play(prizes.find(prize => prize.id === 'lose_orbs')!);
      if (name === 'nothing') return play(prizes[0]!);
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
