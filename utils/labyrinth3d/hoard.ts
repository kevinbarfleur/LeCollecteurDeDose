import * as THREE from 'three';
import { keyLight, masonryWall, sideStoneMaterial, torches } from '~/utils/labyrinth3d/hall';
import { random } from '~/utils/labyrinth3d/masonry';
import { drumBand } from '~/utils/labyrinth3d/priest';
import { createStage, glowTexture, motes, wait } from '~/utils/labyrinth3d/stage';
import { vaalOrbModel } from '~/utils/labyrinth3d/vaalOrb';

// The Vaal Priest's hall: the hoard above the abyss. A round pillar of carved stone rises out of
// the dark; the walls of the hall go down past it into nothing. On its top lies a great heap of
// Vaal Orbs (the site's own orb, in the round: vaalOrb.ts). From time to time one more falls from
// above onto the heap: it knocks the orbs it lands on, some roll down the slope, and those that
// reach the edge fall into the abyss.
// The heap is a small physical simulation: gravity, orbs pushing each other, the stone under them,
// friction; an orb at rest sleeps until something strikes it hard enough.

const TOP = .62, STEP = .32, INNER = 3.15, OUTER = 3.7;
const HEAP = { radius: 2.95, height: 2.9 };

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
  const model = await vaalOrbModel(.66);
  const R = model.radius * .82;
  const START = 175, CAPACITY = START + 36;
  const px = new Float32Array(CAPACITY), py = new Float32Array(CAPACITY), pz = new Float32Array(CAPACITY);
  const ox = new Float32Array(CAPACITY), oy = new Float32Array(CAPACITY), oz = new Float32Array(CAPACITY);
  const vx = new Float32Array(CAPACITY), vy = new Float32Array(CAPACITY), vz = new Float32Array(CAPACITY);
  const awake = new Uint8Array(CAPACITY), alive = new Uint8Array(CAPACITY), still = new Uint16Array(CAPACITY);
  const turn = Array.from({ length: CAPACITY }, () => new THREE.Quaternion());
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
  const mesh = new THREE.InstancedMesh(model.geometry, model.material, CAPACITY);
  // They cast shadows on the stone, not on themselves (no acne on their rounded faces).
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), size = new THREE.Vector3();
  const place = (i: number) => {
    position.set(px[i]!, py[i]!, pz[i]!);
    size.setScalar(alive[i] ? scale[i]! : 0);
    mesh.setMatrixAt(i, matrix.compose(position, turn[i]!, size));
  };
  for (let i = 0; i < CAPACITY; i++) place(i);
  mesh.instanceMatrix.needsUpdate = true;

  // The fire inside the heap, and embers rising from it.
  const ember = new THREE.PointLight(0xff3a20, 3, 7, 1.6);
  ember.position.set(0, TOP + 1, .8);
  scene.add(ember);

  // ---- The simulation ----
  const GRAVITY = 9.8, WAKE = .55;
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
  function step(dt: number) {
    // Integrate the orbs in motion.
    for (let i = 0; i < CAPACITY; i++) {
      if (!alive[i] || !awake[i]) continue;
      ox[i] = px[i]!; oy[i] = py[i]!; oz[i] = pz[i]!;
      vy[i]! -= GRAVITY * dt;
      px[i]! += vx[i]! * dt; py[i]! += vy[i]! * dt; pz[i]! += vz[i]! * dt;
    }
    grid.clear();
    for (let i = 0; i < CAPACITY; i++) {
      if (!alive[i]) continue;
      const k = key(px[i]!, py[i]!, pz[i]!);
      const list = grid.get(k);
      if (list) list.push(i); else grid.set(k, [i]);
    }
    const touching = new Uint8Array(CAPACITY), contacts = new Uint8Array(CAPACITY);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < CAPACITY; i++) {
        if (!alive[i] || !awake[i]) continue;
        near(px[i]!, py[i]!, pz[i]!, j => {
          if (j === i) return;
          const dx = px[i]! - px[j]!, dy = py[i]! - py[j]!, dz = pz[i]! - pz[j]!;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= 4 * R * R || d2 < 1e-9) return;
          const d = Math.sqrt(d2), push = (2 * R - d), nx = dx / d, ny = dy / d, nz = dz / d;
          touching[i] = 1;
          if (pass === 0) contacts[i]!++;
          if (!awake[j]) {
            // A sleeping orb holds, unless struck hard enough to wake.
            const speed = Math.hypot(px[i]! - ox[i]!, py[i]! - oy[i]!, pz[i]! - oz[i]!) / dt;
            if (speed > WAKE) { awake[j] = 1; still[j] = 0; ox[j] = px[j]!; oy[j] = py[j]!; oz[j] = pz[j]!; vx[j] = -nx * speed * .3; vy[j] = 0; vz[j] = -nz * speed * .3; }
            else { px[i]! += nx * push; py[i]! += ny * push; pz[i]! += nz * push; return; }
          }
          touching[j] = 1;
          px[i]! += nx * push / 2; py[i]! += ny * push / 2; pz[i]! += nz * push / 2;
          px[j]! -= nx * push / 2; py[j]! -= ny * push / 2; pz[j]! -= nz * push / 2;
        });
        const floor = ground(px[i]!, pz[i]!);
        if (py[i]! - R < floor) { py[i] = floor + R; touching[i] = 1; if (pass === 0) contacts[i]! += 2; }
      }
    }
    for (let i = 0; i < CAPACITY; i++) {
      if (!alive[i] || !awake[i]) continue;
      // Static friction: an orb wedged among others (or on the stone) and moving slowly does not
      // slide; this is what lets a heap keep its slope. Only a real blow sets it moving.
      if (contacts[i]! >= 2) {
        const slide = Math.hypot(px[i]! - ox[i]!, pz[i]! - oz[i]!) / dt;
        if (slide < .45) { px[i] = ox[i]!; pz[i] = oz[i]!; }
      }
      vx[i] = (px[i]! - ox[i]!) / dt; vy[i] = (py[i]! - oy[i]!) / dt; vz[i] = (pz[i]! - oz[i]!) / dt;
      // An orb that moves lets go of the sleeping orbs it was holding up: they wake and may fall.
      if (Math.abs(vx[i]!) + Math.abs(vy[i]!) + Math.abs(vz[i]!) > .15) {
        near(px[i]!, py[i]!, pz[i]!, j => {
          if (awake[j] || !alive[j] || py[j]! <= py[i]!) return;
          if ((px[j]! - px[i]!) ** 2 + (py[j]! - py[i]!) ** 2 + (pz[j]! - pz[i]!) ** 2 < (R * 2.3) ** 2) {
            awake[j] = 1; still[j] = 0; ox[j] = px[j]!; oy[j] = py[j]!; oz[j] = pz[j]!; vx[j] = vy[j] = vz[j] = 0;
          }
        });
      }
      if (touching[i]) {
        // Friction against the stone and the other orbs: the heap holds its slope.
        const grip = Math.exp(-dt * 14);
        vx[i]! *= grip; vz[i]! *= grip;
        if (vy[i]! > 0) vy[i]! *= grip;
      }
      // Rolling: the orb turns about the axis across its motion.
      const travel = Math.hypot(vx[i]!, vz[i]!) * dt;
      if (travel > 1e-5) {
        axis.set(vz[i]!, 0, -vx[i]!).normalize();
        turn[i]!.premultiply(spin.setFromAxisAngle(axis, travel / R));
      }
      // Fallen into the abyss: gone.
      if (py[i]! < -26) { alive[i] = 0; awake[i] = 0; place(i); continue; }
      // At rest long enough: asleep.
      const speed = Math.hypot(vx[i]!, vy[i]!, vz[i]!);
      still[i] = touching[i] && speed < .12 ? still[i]! + 1 : 0;
      if (still[i]! > 45) { awake[i] = 0; vx[i] = vy[i] = vz[i] = 0; }
      place(i);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function advance(dt: number) {
    nextFall -= dt;
    if (nextFall <= 0) { drop(); nextFall = 2.6 + rand() * 3.2; }
    step(dt / 2);
    step(dt / 2);
  }
  // The heap settles before it is shown: every orb awake, the simulation run a few seconds
  // (in slices, so the page does not freeze), until it lies as a real heap would, asleep.
  for (let i = 0; i < CAPACITY; i++) if (alive[i]) { awake[i] = 1; ox[i] = px[i]!; oy[i] = py[i]!; oz[i] = pz[i]!; }
  nextFall = Infinity;
  for (let t = 0; t < 3.5; t += 1 / 30) {
    step(1 / 60); step(1 / 60);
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
