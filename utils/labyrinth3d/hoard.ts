import * as THREE from 'three';
import { keyLight, masonryWall, sideStoneMaterial, torches } from '~/utils/labyrinth3d/hall';
import { random } from '~/utils/labyrinth3d/masonry';
import { drumBand } from '~/utils/labyrinth3d/priest';
import { createStage, glowTexture, motes, wait } from '~/utils/labyrinth3d/stage';

// The Vaal Priest's hall: the hoard above the abyss. A round pillar of carved stone rises out of
// the dark; the walls of the hall go down past it into nothing. On its top lies a great heap of
// Vaal Orbs (the site's own orb, in the round: vaalOrb.ts). From time to time one more falls from
// above onto the heap: it knocks the orbs it lands on, some roll down the slope, and those that
// reach the edge fall into the abyss.
// The heap is a small physical simulation: gravity, orbs pushing each other, the stone under them,
// friction; an orb at rest sleeps until something strikes it hard enough.

const TOP = .62, STEP = .32, INNER = 3.15, OUTER = 3.7;
const HEAP = { radius: 2.7, height: 2.2 };

export async function createHoard(canvas: HTMLCanvasElement) {
  const stage = createStage(canvas, { fov: 30, bloom: .8 });
  const { scene } = stage;
  stage.frame([0, 4.4, 13.4], [0, .75, 0]);
  scene.fog = new THREE.Fog(0x050203, 13, 30);
  scene.background = new THREE.Color(0x050203);
  keyLight(stage, [0, 1, 0], 46);
  // The walls go down past the pillar into the dark.
  masonryWall(stage, { width: 30, height: 34, z: -5.2, frieze: 6.8, seed: 41, soot: [-4.6, 4.6], base: -25 });
  torches(stage, [[-4.6, 3.3, -5.05], [4.6, 3.3, -5.05]]);

  // ---- The pillar: two carved steps on top, its shaft lost in the abyss ----
  const stone = sideStoneMaterial();
  const bands: THREE.MeshStandardMaterial[] = [];
  for (const [index, [radius, height, y]] of ([[OUTER, STEP, 0], [INNER, TOP - STEP, STEP]] as const).entries()) {
    const band = drumBand(radius, height, 80 + index * 7).material({ glowColour: 0xc8200f, glowIntensity: .3 });
    bands.push(band);
    const step = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + .04, height, 96), [band, stone, stone]);
    step.position.y = y + height / 2;
    step.castShadow = step.receiveShadow = true;
    scene.add(step);
  }
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(OUTER - .15, OUTER - .4, 30, 64, 1, true), stone);
  shaft.position.y = -15;
  shaft.receiveShadow = true;
  scene.add(shaft);
  // A faint red breath far down in the abyss, and dust hanging in the void.
  const deep = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.keep(glowTexture(128)), color: 0x5a0a08, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending }));
  deep.scale.set(30, 12, 1);
  deep.position.set(0, -14, -2);
  scene.add(deep);
  const rand = random(613);
  const VOID_DUST = 90;
  const voidDust = motes(stage, VOID_DUST, { size: .05, colour: 0xff6a40, opacity: .35 });
  const dustSeeds = Array.from({ length: VOID_DUST }, () => [(rand() - .5) * 18, -rand() * 12, (rand() - .5) * 6 + 1, rand()]);
  scene.add(voidDust.points);

  // ---- The orbs ----
  // Each orb is the site's own picture of the Vaal Orb, always facing the viewer, turning in the
  // plane of the screen as it rolls (the 3D model, vaalOrb.ts, read as inflated in the heap).
  const picture = await new THREE.TextureLoader().loadAsync('/images/vaal-risitas.png');
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  const ORB = .62, ASPECT = picture.image.height / picture.image.width;
  const R = ORB * .42;
  const START = 175, CAPACITY = START + 36;
  const px = new Float32Array(CAPACITY), py = new Float32Array(CAPACITY), pz = new Float32Array(CAPACITY);
  const ox = new Float32Array(CAPACITY), oy = new Float32Array(CAPACITY), oz = new Float32Array(CAPACITY);
  const vx = new Float32Array(CAPACITY), vy = new Float32Array(CAPACITY), vz = new Float32Array(CAPACITY);
  const awake = new Uint8Array(CAPACITY), alive = new Uint8Array(CAPACITY), still = new Uint16Array(CAPACITY);
  const turn = Array.from({ length: CAPACITY }, () => new THREE.Quaternion());
  const roll = new Float32Array(CAPACITY);
  const scale = new Float32Array(CAPACITY);
  // Each orb lies with its faces turned toward the one who looks, tilted a little, as a heap of
  // them poured from a sack would mostly show them (the model's faces look along its +Z).
  const viewer = new THREE.Vector3(0, 4.4, 13.4), facing = new THREE.Object3D();
  function face(i: number) {
    facing.position.set(px[i]!, py[i]!, pz[i]!);
    facing.lookAt(viewer);
    facing.rotateX((rand() - .5) * .9);
    facing.rotateY((rand() - .5) * 1.1);
    facing.rotateZ((rand() - .5) * .7);
    turn[i]!.copy(facing.quaternion);
  }
  // The heap, laid orb by orb: random places inside a cone, never closer than two radii.
  const grid = new Map<number, number[]>();
  const cell = R * 2;
  const key = (x: number, y: number, z: number) => (Math.floor(x / cell) * 73856093) ^ (Math.floor(y / cell) * 19349663) ^ (Math.floor(z / cell) * 83492791);
  const near = (x: number, y: number, z: number, visit: (j: number) => void) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) {
      const list = grid.get(key(x + a * cell, y + b * cell, z + d * cell));
      if (list) for (const j of list) visit(j);
    }
  };
  let count = 0;
  for (let tries = 0; tries < 60000 && count < START; tries++) {
    const r = Math.sqrt(rand()) * HEAP.radius, a = rand() * Math.PI * 2;
    const top = HEAP.height * Math.max(0, 1 - r / HEAP.radius) ** 1.1;
    const y = TOP + R + rand() ** .6 * top;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    let free = true;
    near(x, y, z, j => { if ((px[j]! - x) ** 2 + (py[j]! - y) ** 2 + (pz[j]! - z) ** 2 < (R * 2) ** 2) free = false; });
    if (!free) continue;
    px[count] = x; py[count] = y; pz[count] = z;
    alive[count] = 1;
    scale[count] = .9 + rand() * .2;
    face(count);
    const k = key(x, y, z);
    grid.set(k, [...(grid.get(k) ?? []), count]);
    count++;
  }
  // Hard-edged and opaque where the picture is: no sorting trouble between hundreds of them.
  const sprites = Array.from({ length: CAPACITY }, (_, i) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: picture, alphaTest: .5, transparent: false, depthWrite: true, fog: true }));
    roll[i] = (rand() - .5) * .8;
    scene.add(sprite);
    return sprite;
  });
  const shade = new THREE.Color();
  const place = (i: number) => {
    const sprite = sprites[i]!;
    sprite.visible = Boolean(alive[i]);
    if (!alive[i]) return;
    sprite.position.set(px[i]!, py[i]!, pz[i]!);
    sprite.scale.set(ORB * scale[i]!, ORB * ASPECT * scale[i]!, 1);
    sprite.material.rotation = roll[i]!;
    // Deeper in the heap and farther back, darker: the light reaches the outside of it.
    const outside = Math.min(1, Math.max(0, (py[i]! - TOP) / HEAP.height * .6 + (pz[i]! + HEAP.radius) / (2 * HEAP.radius) * .55));
    sprite.material.color.copy(shade.setScalar(.38 + outside * .55));
  };
  for (let i = 0; i < CAPACITY; i++) place(i);

  // The fire inside the heap, and embers rising from it.
  const ember = new THREE.PointLight(0xff3a20, 3, 7, 1.6);
  ember.position.set(0, TOP + 1, .8);
  scene.add(ember);

  // ---- The simulation ----
  const GRAVITY = 9.8;
  const ground = (x: number, z: number) => { const r = Math.hypot(x, z); return r < INNER ? TOP : r < OUTER ? STEP : -Infinity; };
  let nextFall = 2;
  /** One more orb, dropped from above onto the heap. */
  function drop() {
    let i = -1;
    for (let k = 0; k < CAPACITY; k++) if (!alive[k]) { i = k; break; }
    if (i < 0) return;
    const r = rand() ** .7 * 2.2, a = rand() * Math.PI * 2;
    px[i] = Math.cos(a) * r; py[i] = TOP + HEAP.height + 5; pz[i] = Math.sin(a) * r;
    vx[i] = 0; vy[i] = -2; vz[i] = 0;
    alive[i] = 1; awake[i] = 1; still[i] = 0;
    scale[i] = .9 + rand() * .2;
    face(i);
  }
  const axis = new THREE.Vector3(), spin = new THREE.Quaternion();
  // Contacts of the last pass, for friction: pairs, their normal, how hard they were pushed apart.
  const MAX_CONTACTS = 6000;
  const ci = new Int32Array(MAX_CONTACTS), cj = new Int32Array(MAX_CONTACTS), cn = new Float32Array(MAX_CONTACTS * 3), cpush = new Float32Array(MAX_CONTACTS);
  const fall = new Float32Array(CAPACITY), onStone = new Uint8Array(CAPACITY), touches = new Uint8Array(CAPACITY), pushed = new Float32Array(CAPACITY);
  const MU = 1.1, BOUNCE = .32, ROLLING = 2.2, WAKE = 1.1;
  /** One small step of position-based dynamics: move, separate, read the velocities back. */
  function step(dt: number) {
    for (let i = 0; i < CAPACITY; i++) {
      onStone[i] = touches[i] = 0; pushed[i] = 0;
      if (!alive[i] || !awake[i]) continue;
      ox[i] = px[i]!; oy[i] = py[i]!; oz[i] = pz[i]!;
      vy[i]! -= GRAVITY * dt;
      fall[i] = vy[i]!;
      px[i]! += vx[i]! * dt; py[i]! += vy[i]! * dt; pz[i]! += vz[i]! * dt;
    }
    grid.clear();
    for (let i = 0; i < CAPACITY; i++) {
      if (!alive[i]) continue;
      const k = key(px[i]!, py[i]!, pz[i]!);
      const list = grid.get(k);
      if (list) list.push(i); else grid.set(k, [i]);
    }
    let contacts = 0;
    for (let pass = 0; pass < 2; pass++) {
      const last = pass === 1;
      for (let i = 0; i < CAPACITY; i++) {
        if (!alive[i] || !awake[i]) continue;
        near(px[i]!, py[i]!, pz[i]!, j => {
          if (j <= i && awake[j]) return; // each pair of moving orbs once
          if (j === i) return;
          const dx = px[i]! - px[j]!, dy = py[i]! - py[j]!, dz = pz[i]! - pz[j]!;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= 4 * R * R || d2 < 1e-9) return;
          const d = Math.sqrt(d2), push = Math.min(2 * R - d, R * .4), nx = dx / d, ny = dy / d, nz = dz / d;
          if (!awake[j]) {
            // A sleeping orb holds like stone, unless struck hard enough to wake.
            const speed = Math.hypot(px[i]! - ox[i]!, py[i]! - oy[i]!, pz[i]! - oz[i]!) / dt;
            if (speed > WAKE) { awake[j] = 1; still[j] = 0; ox[j] = px[j]!; oy[j] = py[j]!; oz[j] = pz[j]!; vx[j] = vy[j] = vz[j] = 0; fall[j] = 0; }
          }
          const wj = awake[j] ? .5 : 0, wi = 1 - wj;
          px[i]! += nx * push * wi; py[i]! += ny * push * wi; pz[i]! += nz * push * wi;
          px[j]! -= nx * push * wj; py[j]! -= ny * push * wj; pz[j]! -= nz * push * wj;
          touches[i] = touches[j] = 1;
          pushed[i]! += push * wi;
          if (last && contacts < MAX_CONTACTS) { ci[contacts] = i; cj[contacts] = j; cn.set([nx, ny, nz], contacts * 3); cpush[contacts] = push; contacts++; }
        });
        const floor = ground(px[i]!, pz[i]!);
        if (py[i]! - R < floor) { pushed[i]! += floor + R - py[i]!; py[i] = floor + R; onStone[i] = 1; }
      }
    }
    for (let i = 0; i < CAPACITY; i++) {
      if (!alive[i] || !awake[i]) continue;
      vx[i] = (px[i]! - ox[i]!) / dt; vy[i] = (py[i]! - oy[i]!) / dt; vz[i] = (pz[i]! - oz[i]!) / dt;
      // What the separation added is not speed: an orb squeezed out of a crowd is not shot into
      // the air (it rises at most as fast as a gentle push, and never faster than it fell).
      if (vy[i]! > 2) vy[i] = 2;
      if (onStone[i]) {
        // On the stone: a small bounce after a fall, and the resistance of rolling.
        if (fall[i]! < -2) vy[i] = -fall[i]! * BOUNCE;
        const roll = Math.exp(-dt * ROLLING);
        vx[i]! *= roll; vz[i]! *= roll;
      }
      if (touches[i]) {
        // Orbs rolling over each other lose a little each time.
        const rub = Math.exp(-dt * 1.6);
        vx[i]! *= rub; vy[i]! *= vy[i]! > 0 ? rub : 1; vz[i]! *= rub;
      }
    }
    // Friction between orbs: it takes away their sliding against each other, as much as the
    // pressure between them allows (Coulomb). Pressed orbs hold; loose ones on top roll away.
    for (let c = 0; c < contacts; c++) {
      const i = ci[c]!, j = cj[c]!, nx = cn[c * 3]!, ny = cn[c * 3 + 1]!, nz = cn[c * 3 + 2]!;
      const both = awake[j] ? 1 : 0;
      const rx = vx[i]! - (both ? vx[j]! : 0), ry = vy[i]! - (both ? vy[j]! : 0), rz = vz[i]! - (both ? vz[j]! : 0);
      const vn = rx * nx + ry * ny + rz * nz;
      const tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz;
      const slide = Math.hypot(tx, ty, tz);
      if (slide < 1e-6) continue;
      const grip = Math.min(slide, MU * cpush[c]! / dt + GRAVITY * dt * MU) / slide;
      const share = both ? .5 : 1;
      vx[i]! -= tx * grip * share; vy[i]! -= ty * grip * share; vz[i]! -= tz * grip * share;
      if (both) { vx[j]! += tx * grip * share; vy[j]! += ty * grip * share; vz[j]! += tz * grip * share; }
    }
    for (let i = 0; i < CAPACITY; i++) {
      if (!alive[i] || !awake[i]) continue;
      const speed = Math.hypot(vx[i]!, vy[i]!, vz[i]!);
      const flat = Math.hypot(vx[i]!, vz[i]!);
      if (flat > 6) { vx[i]! *= 6 / flat; vz[i]! *= 6 / flat; }
      // An orb that moves lets go of the sleeping orbs it was holding up: they wake and may fall.
      if (speed > .3) {
        near(px[i]!, py[i]!, pz[i]!, j => {
          if (awake[j] || !alive[j] || py[j]! <= py[i]!) return;
          if ((px[j]! - px[i]!) ** 2 + (py[j]! - py[i]!) ** 2 + (pz[j]! - pz[i]!) ** 2 < (R * 2.25) ** 2) {
            awake[j] = 1; still[j] = 0; ox[j] = px[j]!; oy[j] = py[j]!; oz[j] = pz[j]!; vx[j] = vy[j] = vz[j] = 0;
          }
        });
      }
      // Rolling: the orb turns in the plane of the screen as it goes.
      roll[i]! -= vx[i]! * dt / R;
      // Fallen into the abyss: gone.
      if (py[i]! < -26) { alive[i] = 0; awake[i] = 0; place(i); continue; }
      // Truly at rest, and held (on the stone, or among others): asleep.
      const held = onStone[i] || touches[i];
      still[i] = held && speed < .08 ? still[i]! + 1 : 0;
      if (still[i]! > 80) { awake[i] = 0; vx[i] = vy[i] = vz[i] = 0; }
      place(i);
    }
  }

  function advance(dt: number) {
    nextFall -= dt;
    if (nextFall <= 0) { drop(); nextFall = 2.6 + rand() * 3.2; }
    for (let k = 0; k < 4; k++) step(dt / 4);
  }

  // The heap settles before it is shown: every orb awake, the simulation run a few seconds
  // (in slices, so the page does not freeze), until it lies as a real heap would, asleep.
  for (let i = 0; i < CAPACITY; i++) if (alive[i]) { awake[i] = 1; ox[i] = px[i]!; oy[i] = py[i]!; oz[i] = pz[i]!; }
  nextFall = Infinity;
  for (let t = 0; t < 3.5; t += 1 / 30) {
    for (let k = 0; k < 4; k++) step(1 / 120);
    if (Math.round(t * 30) % 12 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  nextFall = 2.5;
  stage.onTick((time, delta) => {
    advance(Math.min(delta, 1 / 30));
    const pulse = Math.sin(time * 1.3) * .5 + .5;
    ember.intensity = 2.4 + pulse * 1.2;
    for (const band of bands) band.emissiveIntensity = .25 + pulse * .2;
    dustSeeds.forEach(([x, y, z, p], i) => {
      voidDust.positions.set([x! + Math.sin(time * .2 + p! * 6) * .4, y! + ((time * .15 + p!) % 1) * 2, z!], i * 3);
    });
    voidDust.update();
  });

  await wait(stage, .05);
  const hoard = {
    stage,
    /** For the lab: `forward` runs the heap that many seconds at once. */
    act(name: string, payload?: unknown) {
      if (name === 'forward') for (let t = 0; t < Number(payload); t += 1 / 60) advance(1 / 60);
      if (name === 'count') return CAPACITY - Array.from(alive).filter(a => !a).length as unknown as void;
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
  if (import.meta.dev) (window as { __hoard?: typeof hoard }).__hoard = hoard;
  return hoard;
}
