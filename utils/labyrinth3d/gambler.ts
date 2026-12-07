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

export type Prize = { id: string, label: string, short: string, chance: number, kind: 'nothing' | 'orbs' | 'jackpot' | 'booster' | 'card' | 'foil' | 'loss' | 'burn' | 'dull' }

/** The machine's prizes from the server's table (GET /api/sets/gambler), as the stone shows them. */
export function prizesFromOdds(odds: { id: string, label: string, effect: string, amount: number, chance: number }[]): Prize[] {
  const top = Math.max(0, ...odds.filter(entry => entry.effect === 'orbs').map(entry => entry.amount))
  return odds.map(entry => {
    const kind: Prize['kind'] = entry.effect === 'nothing' ? 'nothing'
      : entry.effect === 'orbs' ? (entry.amount === top && top >= 20 ? 'jackpot' : 'orbs')
      : entry.effect === 'booster' ? 'booster'
      : entry.effect === 'card' ? 'card'
      : entry.effect === 'foil_card' ? 'foil'
      : entry.effect === 'lose_orbs' ? 'loss'
      : ['destroy_duplicate', 'destroy_card'].includes(entry.effect) ? 'burn'
      : entry.effect === 'dull_card' ? 'dull' : 'card'
    const short = kind === 'nothing' ? 'Rien' : kind === 'jackpot' ? `${entry.amount} orbes` : kind === 'orbs' ? `${entry.amount} orbes`
      : kind === 'loss' ? `−${entry.amount} orbes` : kind === 'booster' ? 'Booster' : kind === 'foil' ? 'Foil'
      : entry.effect === 'destroy_duplicate' ? 'Doublon perdu' : entry.effect === 'destroy_card' ? 'Carte perdue'
      : kind === 'dull' ? 'Foil ternie' : kind === 'card' ? (entry.amount > 1 ? `${entry.amount} cartes` : 'Carte')
      : entry.label.split(/[\s:·,]/)[0]!.slice(0, 10)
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

// ---------- Shared: the colours of the prizes, the coins, the smoke ----------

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

/** The family of each prize: the fine band at the rim of its cartouche, its sign, its letters, its light. */
export const kindColours: Record<Prize['kind'], { band: string, ink: string, sign: [string, string], glow: number }> = {
  nothing: { band: '#6a5e52', ink: '#bfb3a2', sign: ['#cfc3b1', '#7d7062'], glow: 0xb8a68e },
  orbs: { band: '#b9874a', ink: '#f3e2c4', sign: ['#ffe6b8', '#b98444'], glow: 0xffc070 },
  jackpot: { band: '#e8c070', ink: '#fff2d2', sign: ['#fff6da', '#d6a548'], glow: 0xffd870 },
  booster: { band: '#a8783e', ink: '#f0dcbc', sign: ['#f6e0b8', '#a8783e'], glow: 0xffb060 },
  card: { band: '#5f86a6', ink: '#dce8f2', sign: ['#e2eef8', '#6a8fae'], glow: 0x8ac0ff },
  foil: { band: '#7fb8b0', ink: '#e6f6f2', sign: ['#f2fffb', '#7fb8b0'], glow: 0xaaf2e6 },
  loss: { band: '#9a3a2a', ink: '#f2b4a2', sign: ['#ffcab8', '#a84030'], glow: 0xff5a3a },
  burn: { band: '#a0301e', ink: '#f6a890', sign: ['#ffc0a8', '#b03a24'], glow: 0xff4a20 },
  dull: { band: '#7a5a6a', ink: '#e2c8d2', sign: ['#f0dce4', '#8a6a7a'], glow: 0xd0a0c0 },
};

/** The sign of a family of prize, engraved in gilded line, at (x, y), `r` its half size. */
function prizeSign(g: CanvasRenderingContext2D, kind: Prize['kind'], x: number, y: number, r: number, angle: number) {
  const [light, deep] = kindColours[kind].sign;
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const ink = g.createLinearGradient(0, -r, 0, r);
  ink.addColorStop(0, light); ink.addColorStop(1, deep);
  const line = (draw: () => void, width = .13) => {
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); draw();
    g.strokeStyle = 'rgba(8, 5, 3, .9)'; g.lineWidth = r * (width + .1); g.stroke();
    g.strokeStyle = ink; g.lineWidth = r * width; g.stroke();
  };
  const orb = (cut = false) => {
    line(() => g.arc(0, 0, r * .78, 0, Math.PI * 2));
    line(() => { for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 3.2, rr = r * (.08 + k / 40 * .5); k ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } }, .09);
    if (cut) line(() => { g.moveTo(-r * .85, r * .85); g.lineTo(r * .85, -r * .85); }, .15);
  };
  const card = (dx = 0, dy = 0, tilt = 0) => {
    g.save(); g.translate(dx, dy); g.rotate(tilt);
    line(() => g.roundRect(-r * .52, -r * .78, r * 1.04, r * 1.56, r * .12));
    line(() => { g.moveTo(0, -r * .26); g.lineTo(r * .2, 0); g.lineTo(0, r * .26); g.lineTo(-r * .2, 0); g.closePath(); }, .08);
    g.restore();
  };
  const star = (sx: number, sy: number, s: number) => line(() => {
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, rr = k % 2 ? s * .28 : s; k ? g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr) : g.moveTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); }
    g.closePath();
  }, .08);
  if (kind === 'orbs') orb();
  else if (kind === 'jackpot') {
    // A crown over the orb.
    orb();
    line(() => { g.moveTo(-r * .5, -r * .95); g.lineTo(-r * .5, -r * 1.35); g.lineTo(-r * .22, -r * 1.12); g.lineTo(0, -r * 1.42); g.lineTo(r * .22, -r * 1.12); g.lineTo(r * .5, -r * 1.35); g.lineTo(r * .5, -r * .95); }, .1);
  } else if (kind === 'card') card();
  else if (kind === 'booster') { card(-r * .26, r * .06, -.22); card(r * .26, -r * .06, .22); }
  else if (kind === 'foil') { card(); star(r * .55, -r * .7, r * .42); }
  else if (kind === 'loss') orb(true);
  else if (kind === 'burn') {
    // A card split by a crack.
    card();
    line(() => { g.moveTo(-r * .12, -r * .82); g.lineTo(r * .1, -r * .3); g.lineTo(-r * .14, r * .12); g.lineTo(r * .12, r * .82); }, .1);
  } else if (kind === 'dull') {
    // A shine struck out.
    star(0, 0, r * .75);
    line(() => { g.moveTo(-r * .8, r * .8); g.lineTo(r * .8, -r * .8); }, .14);
  } else line(() => g.arc(0, 0, r * .6, 0, Math.PI * 2), .1);
  g.restore();
}

/** The painted ring of prizes, as a texture for a ring of radii INNER to 1.62 (UVs over its square). */
const RING_INNER = .6;
function prizeRing(sectors: { prize: Prize, from: number, to: number }[]) {
  const N = 2048, C = N / 2, k = C / 1.62;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const g = canvas.getContext('2d')!;
  // Clockwise from the top, y down on the canvas = up on the stone.
  const at = (a: number, r: number) => [C + Math.sin(a) * r * k, C - Math.cos(a) * r * k] as [number, number];
  const arcAngle = (a: number) => a - Math.PI / 2;
  const inner = RING_INNER + .03, outer = 1.58;
  sectors.forEach(({ prize, from, to }, index) => {
    const colours = kindColours[prize.kind];
    const pad = Math.min(.01, (to - from) * .06);
    const cartouche = () => {
      g.beginPath();
      g.arc(C, C, outer * k, arcAngle(from + pad), arcAngle(to - pad));
      g.arc(C, C, inner * k, arcAngle(to - pad), arcAngle(from + pad), true);
      g.closePath();
    };
    // Dark enamel, one shade lighter every other cartouche, lit a little toward the rim.
    g.save();
    cartouche();
    const enamel = g.createRadialGradient(C, C, inner * k, C, C, outer * k);
    const lift = index % 2 ? 10 : 0;
    enamel.addColorStop(0, `rgb(${18 + lift}, ${13 + lift}, ${11 + lift})`);
    enamel.addColorStop(1, `rgb(${40 + lift}, ${30 + lift}, ${24 + lift})`);
    g.fillStyle = enamel;
    g.globalAlpha = .9;
    g.fill();
    g.globalAlpha = 1;
    g.clip();
    // The family's band along the rim, and a hair of it along the inner edge.
    g.beginPath();
    g.arc(C, C, outer * k, arcAngle(from), arcAngle(to));
    g.arc(C, C, (outer - .07) * k, arcAngle(to), arcAngle(from), true);
    g.closePath();
    const band = g.createLinearGradient(...at((from + to) / 2, outer - .07), ...at((from + to) / 2, outer));
    band.addColorStop(0, colours.band); band.addColorStop(1, '#1a120c');
    g.fillStyle = band;
    g.fill();
    g.strokeStyle = colours.band; g.globalAlpha = .55; g.lineWidth = 3;
    g.beginPath(); g.arc(C, C, (inner + .015) * k, arcAngle(from), arcAngle(to)); g.stroke();
    g.globalAlpha = 1;
    // Grain of old enamel.
    for (let i = 0; i < 220; i++) {
      const a = from + Math.random() * (to - from), r = inner + Math.random() * (outer - inner);
      const [x, y] = at(a, r);
      g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,225,190'}, ${Math.random() * .07})`;
      g.fillRect(x, y, 2 + Math.random() * 8, 1 + Math.random() * 4);
    }
    g.restore();
    g.save(); cartouche(); g.lineWidth = 5; g.strokeStyle = 'rgba(6, 4, 3, .85)'; g.stroke(); g.restore();
    // The sign near the rim, the name along the radius.
    const middle = (from + to) / 2, span = to - from;
    const signSize = Math.min(.12, span * 1.42 * .36) * k;
    prizeSign(g, prize.kind, ...at(middle, 1.39), signSize, middle);
    const text = prize.short.toUpperCase();
    g.save();
    const [x, y] = at(middle, .9);
    g.translate(x, y);
    // Along the radius, reading outward on the right half and inward on the left.
    const left = Math.sin(middle) < 0;
    g.rotate(middle - Math.PI / 2 + (left ? Math.PI : 0));
    let size = Math.min(.15, span * .9 * .62) * k;
    g.font = `700 ${size}px Cinzel, Georgia, serif`;
    const room = .48 * k;
    const width = g.measureText(text).width;
    if (width > room) { size *= room / width; g.font = `700 ${size}px Cinzel, Georgia, serif`; }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = size * .16;
    g.strokeStyle = 'rgba(8, 5, 3, .95)';
    g.strokeText(text, 0, 0);
    g.fillStyle = colours.ink;
    g.fillText(text, 0, 0);
    g.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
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
  carve.engrave(circle(c, c, .57), .012);
  // The ring of prizes: a sunk cartouche per prize, its name inlaid, as wide as its chance.
  for (const sector of sectors) {
    const pad = Math.min(.02, (sector.to - sector.from) * .12);
    const cartouche = new Path2D();
    cartouche.arc(c, c, 1.6, ca(sector.from + pad), ca(sector.to - pad));
    cartouche.arc(c, c, .62, ca(sector.to - pad), ca(sector.from + pad), true);
    cartouche.closePath();
    carve.socket(cartouche, 1.5);
    carve.engrave(cartouche, .007);
    carve.engrave(polyline([pt(sector.from, .57), pt(sector.from, 1.65)]), .012);
  }
  // The ring of days and the sun at the heart.
  for (let i = 0; i < 16; i++) carve.engrave(glyph(i, ...pt(i / 16 * Math.PI * 2, .48), .07, i / 16 * Math.PI * 2), .005);
  carve.engrave(circle(c, c, .4), .01);
  carve.plate(circle(c, c, .36), 2);
  const spiral: [number, number][] = [];
  for (let k = 0; k <= 120; k++) { const a = k / 120 * Math.PI * 5, r = .04 + k / 120 * .22; spiral.push([c + Math.cos(a) * r, c + Math.sin(a) * r]); }
  carve.engrave(polyline(spiral), .012);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    carve.plate(polygon([pt(a - .3, .27), pt(a - .15, .35), pt(a + .15, .35), pt(a + .3, .27)]), 1);
  }
  carve.gem(circle(c, c, .05));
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
  // The ring of prizes, painted over the carved cartouches: each family of prize has its colour,
  // its sign and its name in large gilded letters, so that the stone reads at a glance.
  const ring = new THREE.Mesh(new THREE.RingGeometry(RING_INNER, 1.62, 160, 1), new THREE.MeshStandardMaterial({
    map: stage.keep(prizeRing(sectors)), transparent: true, roughness: .62, metalness: .05, depthWrite: false,
    emissive: 0xffffff, emissiveIntensity: .12, polygonOffset: true, polygonOffsetFactor: -2,
  }));
  (ring.material as THREE.MeshStandardMaterial).emissiveMap = (ring.material as THREE.MeshStandardMaterial).map;
  ring.position.z = .205;
  spinner.add(ring);
  // Bronze spokes between the prizes, and a gilded peg at each, for the pointer to tick on.
  const spokeMaterial = bronzeMaterial(8);
  const pegMaterial = goldMaterial(12, 0xd8a85a, .3);
  for (const sector of sectors) {
    const a = sector.from;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(.035, 1.05, .05), spokeMaterial);
    spoke.position.set(Math.sin(a) * 1.11, Math.cos(a) * 1.11, .22);
    spoke.rotation.z = -a;
    spoke.castShadow = true;
    spinner.add(spoke);
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(.035, .042, .16, 14), pegMaterial);
    peg.rotation.x = Math.PI / 2;
    peg.position.set(Math.sin(a) * 1.7, Math.cos(a) * 1.7, .27);
    peg.castShadow = true;
    spinner.add(peg);
  }
  // The prize won lights up in its colour.
  const glowRing = new THREE.Mesh(new THREE.RingGeometry(RING_INNER, 1.62, 96, 1, 0, 1), new THREE.MeshBasicMaterial({
    color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  glowRing.position.z = .21;
  spinner.add(glowRing);
  let glowLevel = 0;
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
  // The frame: a carved plinth, two pillars, a lintel inscribed with the house's name.
  const PLINTH = .62;
  const plinthCarve = createEngraver(7, PLINTH, { resolution: 150, seed: 66 });
  plinthCarve.shape(polygon([[0, 0], [7, 0], [7, PLINTH], [0, PLINTH]]));
  plinthCarve.engrave(chamfered(.06, .06, 6.88, PLINTH - .12, .05), .008);
  plinthCarve.socket(chamfered(.14, .12, 6.72, PLINTH - .24, .04), 1.2);
  for (let k = 0; k < 22; k++) {
    const x = .5 + k * .29;
    if (Math.abs(x - 3.5) < .45) continue;
    plinthCarve.engrave(circle(x, PLINTH / 2, .07), .007);
    plinthCarve.plate(circle(x, PLINTH / 2, .035), 1);
  }
  plinthCarve.plate(circle(3.5, PLINTH / 2, .2), 1.6);
  plinthCarve.engrave(circle(3.5, PLINTH / 2, .2), .009);
  plinthCarve.gem(circle(3.5, PLINTH / 2, .06));
  plinthCarve.crack(cracks(8, 6, [0, 0, 7, PLINTH], .3), .007);
  const plinthMaterial = plinthCarve.build().material({ glowColour: 0xff6a2a, glowIntensity: .6 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(7, PLINTH, 1.7), [stone, stone, stone, stone, plinthMaterial, stone]);
  plinth.position.set(0, PLINTH / 2, -.05);
  plinth.castShadow = plinth.receiveShadow = true;
  scene.add(plinth);
  const pillarCarve = createEngraver(.7, 5, { resolution: 160, seed: 71 });
  pillarCarve.shape(polygon([[0, 0], [.7, 0], [.7, 5], [0, 5]]));
  pillarCarve.socket(chamfered(.1, .25, .5, 4.5, .08), 1.2);
  pillarCarve.engrave(chamfered(.14, .3, .42, 4.4, .06), .007);
  for (let k = 0; k < 13; k++) pillarCarve.engrave(glyph(k * 3, .35, .62 + k * .32, .17), .008);
  pillarCarve.crack(cracks(5, 3, [0, 0, .7, 5], .5), .008);
  const pillarMaps = pillarCarve.build();
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(.7, 5, .7), [stone, stone, stone, stone, pillarMaps.material(), stone]);
    pillar.position.set(side * 2.75, PLINTH + 2.5, -.1);
    pillar.castShadow = pillar.receiveShadow = true;
    scene.add(pillar);
  }
  const lintelCarve = createEngraver(6.6, .62, { resolution: 170, seed: 74 });
  lintelCarve.shape(polygon([[0, 0], [6.6, 0], [6.6, .62], [0, .62]]));
  lintelCarve.engrave(chamfered(.06, .06, 6.48, .5, .05), .008);
  lintelCarve.socket(chamfered(1.6, .12, 3.4, .38, .05), 1.4);
  lintelCarve.text('PERANDUS', 3.3, .32, .26, { font: '700' });
  for (const x of [.6, 1.1, 5.5, 6]) { lintelCarve.engrave(circle(x, .31, .1), .008); lintelCarve.gem(circle(x, .31, .035)); }
  lintelCarve.crack(cracks(3, 4, [0, 0, 6.6, .62], .3), .007);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.6, .62, .9), [stone, stone, stone, stone, lintelCarve.build().material({ glowColour: 0xff6a2a, glowIntensity: .7 }), stone]);
  lintel.position.set(0, PLINTH + 5.31, -.1);
  lintel.castShadow = lintel.receiveShadow = true;
  scene.add(lintel);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 5.5, 16), bronzeMaterial(3));
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, 3, -.2);
  scene.add(axle);
  // The pointer: a gilded spade hung from the lintel, a ruby at its heart; it ticks on the pegs.
  const bladePivot = new THREE.Group();
  bladePivot.position.set(0, 3 + R + .5, .48);
  const spade = new THREE.Shape();
  spade.moveTo(0, .02);
  spade.bezierCurveTo(-.1, .04, -.22, -.02, -.2, -.16);
  spade.bezierCurveTo(-.18, -.3, -.06, -.4, 0, -.6);
  spade.bezierCurveTo(.06, -.4, .18, -.3, .2, -.16);
  spade.bezierCurveTo(.22, -.02, .1, .04, 0, .02);
  const gold = goldMaterial(9, 0xa87a3a, .48);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(spade, { depth: .05, bevelEnabled: true, bevelSize: .022, bevelThickness: .022, bevelSegments: 4, curveSegments: 24 }), gold);
  blade.position.z = -.025;
  blade.castShadow = true;
  const inner = new THREE.Shape();
  inner.moveTo(0, -.06); inner.bezierCurveTo(-.1, -.1, -.1, -.24, 0, -.42); inner.bezierCurveTo(.1, -.24, .1, -.1, 0, -.06);
  const inlay = new THREE.Mesh(new THREE.ShapeGeometry(inner, 16), new THREE.MeshStandardMaterial({ color: 0x1a0d0a, roughness: .5, metalness: .3 }));
  inlay.position.z = .05;
  const ruby = new THREE.Mesh(new THREE.OctahedronGeometry(.065), new THREE.MeshPhysicalMaterial({ color: 0x7a0a10, emissive: 0xff2a20, emissiveIntensity: .45, roughness: .25, clearcoat: .6 }));
  ruby.scale.set(1, 1.4, .6);
  ruby.position.set(0, -.2, .07);
  const hinge = new THREE.Mesh(new THREE.TorusGeometry(.055, .018, 10, 24), bronzeMaterial(5));
  hinge.position.set(0, .06, 0);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .36, 10), bronzeMaterial(6));
  rod.position.set(0, .28, -.05);
  bladePivot.add(blade, inlay, ruby, hinge, rod);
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
    (glowRing.material as THREE.MeshBasicMaterial).opacity = glowLevel * (.32 + Math.sin(time * 5) * .1);
    gems.forEach((gem, i) => {
      const lit = (Math.floor(chase) - i) % 4 === 0 || (celebration > 0 && Math.sin(time * 18 + i) > 0);
      (gem.material as THREE.MeshStandardMaterial).emissiveIntensity = lit ? 3.4 : .35;
    });
  });

  return {
    async spin(prize: Prize) {
      if (spinning) return;
      spinning = true;
      glowLevel = 0;
      const sector = sectors.find(entry => entry.prize.id === prize.id)!;
      const inside = sector.from + (.2 + Math.random() * .6) * (sector.to - sector.from);
      const base = angle - (angle % (Math.PI * 2));
      // Turning clockwise by `angle` brings the point at clockwise angle -angle under the blade.
      const target = base + Math.PI * 2 * (5 + Math.floor(Math.random() * 2)) + (Math.PI * 2 - inside);
      const from = angle;
      await tween(stage, 6, t => { angle = from + (target - from) * t; }, t => 1 - Math.pow(1 - t, 4));
      spinning = false;
      // The prize under the pointer lights up in its colour.
      const geometry = new THREE.RingGeometry(RING_INNER, 1.62, 96, 1, Math.PI / 2 - sector.to, sector.to - sector.from);
      glowRing.geometry.dispose();
      glowRing.geometry = geometry;
      (glowRing.material as THREE.MeshBasicMaterial).color.set(kindColours[prize.kind].glow);
      void tween(stage, .5, t => { glowLevel = t; });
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
  masonryWall(stage, { width: 26, height: 9, z: -1.2, frieze: 7.4, seed: 14, soot: [-4.4, 4.4] });
  slabFloor(stage, { from: -1.4, seed: 35 });
  torches(stage, [[-4.4, 3.4, -1.05], [4.4, 3.4, -1.05]]);
  const machine = await buildWheel(stage, table);
  const coins = coinShower(stage);
  const puff = smoke(stage);
  const SPARK = 90;
  const sparks = motes(stage, SPARK, { size: .06, colour: 0xffd38a, opacity: 0 });
  stage.scene.add(sparks.points);
  let busy = false;

  async function play(prize: Prize) {
    if (busy) return;
    busy = true;
    const origin = await machine.spin(prize);
    if (!origin) { busy = false; return; }
    if (prize.kind === 'jackpot') {
      machine.celebrate();
      stage.shake(.6);
      coins(origin);
      await tween(stage, 1.2, t => { stage.bloom.strength = .85 + Math.sin(t * Math.PI) * 1.4; });
    } else if (prize.kind === 'loss' || prize.kind === 'burn' || prize.kind === 'dull') {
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
