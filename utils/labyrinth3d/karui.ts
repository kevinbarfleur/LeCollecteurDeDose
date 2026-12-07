import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createCard } from '~/utils/labyrinth3d/card';
import { altarPalette, chamfered, circle, createEngraver, cracks, polygon, polyline, rect, type Palette } from '~/utils/labyrinth3d/carving';
import { keyLight, masonryWall, sideStoneMaterial, slabFloor, torches } from '~/utils/labyrinth3d/hall';
import { createStage, ease, motes, tween, wait, type Stage } from '~/utils/labyrinth3d/stage';

// The Karui Guardian's protection: three totems of Tukohama, carved like the Altar. Each totem
// stacks three faces of the ancestors — brows, jade eyes, the tongue of the haka, koru on the
// cheeks — under a fan of carved feathers. Raised, the totems rise from the floor, their eyes
// light one by one and green arcs join them into a barrier; a threat strikes, the arcs break,
// the totems crack and sink, and the card stays.
// Actions: raise, strike, reset.

const JADE = new THREE.Color(0x3fe0b0);
const karuiPalette: Palette = { ...altarPalette, inlay: ['#c9a46a', '#8a6a3a', '#a8844e'], gem: '#3fd0a8' };
const W = .8, H = 1;

/** A koru: a spiral that unrolls from its eye, as a polyline. */
function koru(x: number, y: number, radius: number, turns: number, direction = 1): [number, number][] {
  const points: [number, number][] = [];
  for (let k = 0; k <= 60; k++) {
    const t = k / 60, a = direction * t * turns * Math.PI * 2, r = radius * (.15 + t * .85);
    points.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  return points;
}

/** One face of an ancestor on the front of a block. Returns the eye positions (drawing units). */
function face(style: number, seed: number) {
  const carve = createEngraver(W, H, { resolution: 360, seed, palette: karuiPalette });
  carve.shape(rect(0, 0, W, H));
  carve.engrave(rect(.03, .03, W - .06, H - .06), .006);
  const eyes: [number, number][] = [];
  if (style === 0) {
    // The elder: a heavy brow, round eyes of jade, a closed mouth with teeth.
    carve.plate(polygon([[.08, .2], [.72, .2], [.68, .32], [.12, .32]]), 2.4);
    for (const x of [.24, .56]) {
      carve.socket(circle(x, .41, .085), 2.2);
      carve.engrave(circle(x, .41, .1), .007);
      carve.gem(circle(x, .41, .045));
      eyes.push([x, .41]);
    }
    carve.plate(polygon([[.4, .32], [.47, .62], [.33, .62]]), 3);
    carve.socket(chamfered(.2, .7, .4, .14, .04), 2);
    for (let i = 0; i < 6; i++) carve.plate(rect(.22 + i * .062, .72, .04, .1), 1.6);
    for (const side of [-1, 1]) carve.engrave(polyline(koru(.4 + side * .27, .66, .07, 1.3, side)), .006);
    for (let i = 0; i < 5; i++) carve.engrave(polyline([[.14 + i * .13, .06], [.2 + i * .13, .14], [.26 + i * .13, .06]]), .006);
  } else if (style === 1) {
    // The warrior of the haka: wide eyes, the tongue out, chevrons on the brow.
    carve.plate(polygon([[.1, .16], [.7, .16], [.62, .27], [.18, .27]]), 2);
    for (let i = 0; i < 4; i++) carve.engrave(polyline([[.16, .07 + i * .02], [.4, .12 + i * .02], [.64, .07 + i * .02]]), .005);
    for (const x of [.23, .57]) {
      carve.socket(polygon([[x - .11, .37], [x, .3], [x + .11, .37], [x, .44]]), 2.4);
      carve.gem(circle(x, .37, .04));
      eyes.push([x, .37]);
    }
    carve.plate(polygon([[.4, .3], [.46, .56], [.34, .56]]), 2.6);
    carve.socket(polygon([[.18, .62], [.62, .62], [.54, .86], [.26, .86]]), 2.6);
    carve.plate(polygon([[.34, .66], [.46, .66], [.44, .95], [.4, .98], [.36, .95]]), 3.2);
    carve.engrave(polyline([[.4, .7], [.4, .9]]), .005);
    for (const side of [-1, 1]) carve.engrave(polyline(koru(.4 + side * .3, .55, .06, 1.6, side)), .006);
  } else {
    // The root: koru unrolling from the ground, a band of teeth.
    for (const [x, y, r, d] of [[.22, .3, .16, 1], [.58, .3, .16, -1], [.4, .66, .2, 1]] as const) {
      carve.plate(circle(x, y, r + .02), 1.2);
      carve.engrave(polyline(koru(x, y, r, 2, d)), .009);
    }
    for (let i = 0; i < 10; i++) carve.engrave(polyline([[.04 + i * .072, .92], [.076 + i * .072, .86], [.112 + i * .072, .92]]), .006);
    carve.gem(circle(.4, .66, .03));
  }
  carve.crack(cracks(seed + 3, 3, [0, 0, W, H], .3), .006);
  return { maps: carve.build(), eyes };
}

function side(seed: number) {
  const carve = createEngraver(W, H, { resolution: 220, seed, palette: karuiPalette });
  carve.shape(rect(0, 0, W, H));
  carve.socket(chamfered(.08, .06, .64, .88, .06), 1.4);
  carve.engrave(polyline(koru(.4, .35, .2, 2.2, 1)), .008);
  carve.engrave(polyline(koru(.4, .72, .15, 1.8, -1)), .008);
  return carve.build();
}

function feathers(seed: number) {
  const carve = createEngraver(1.4, .8, { resolution: 260, seed, palette: karuiPalette });
  const fan = new Path2D();
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (.15 + i * .7 / 6);
    const x = .7 - Math.cos(a) * .62, y = .78 - Math.sin(a) * .7;
    const blade = polygon([[.7 - Math.cos(a - .09) * .12, .78 - Math.sin(a - .09) * .12], [x - Math.sin(a) * .07, y + Math.cos(a) * .07 - .02], [x, y], [x + Math.sin(a) * .07, y - Math.cos(a) * .07 + .02], [.7 - Math.cos(a + .09) * .12, .78 - Math.sin(a + .09) * .12]]);
    fan.addPath(blade);
    carve.plate(blade, 1.4);
    carve.engrave(polyline([[.7 - Math.cos(a) * .15, .78 - Math.sin(a) * .15], [.7 - Math.cos(a) * .55, .78 - Math.sin(a) * .62]]), .006);
  }
  carve.shape(fan);
  carve.gem(circle(.7, .7, .05));
  return carve.build();
}

/** A jagged bolt from one point to another, as a glowing tube. */
function bolt(from: THREE.Vector3, to: THREE.Vector3, colour: THREE.Color, power = 7, radius = .03) {
  let points = [from.clone(), to.clone()];
  let spread = from.distanceTo(to) * .18;
  for (let level = 0; level < 5; level++) {
    const next: THREE.Vector3[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!, b = points[i + 1]!;
      next.push(a, a.clone().lerp(b, .5).add(new THREE.Vector3((Math.random() - .5) * spread, (Math.random() - .5) * spread * .3, (Math.random() - .5) * spread)));
    }
    next.push(points.at(-1)!);
    points = next;
    spread *= .55;
  }
  const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0), points.length * 2, radius, 6);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: colour.clone().multiplyScalar(power), toneMapped: false, transparent: true }));
}

function totem(index: number) {
  const group = new THREE.Group();
  const stone = sideStoneMaterial();
  const sideMaps = side(90 + index);
  const eyes: THREE.Mesh[] = [];
  const styles = [[2, 0, 1], [2, 1, 0], [2, 0, 1]][index]!;
  for (let k = 0; k < 3; k++) {
    const { maps, eyes: eyePoints } = face(styles[k]!, 40 + index * 7 + k);
    const sideMaterial = sideMaps.material();
    const block = new THREE.Mesh(new RoundedBoxGeometry(W, H, W, 3, .035), [sideMaterial, sideMaterial, stone, stone, maps.material({ glowColour: JADE, glowIntensity: .6 }), sideMaterial]);
    block.position.y = H / 2 + k * (H + .03);
    block.castShadow = block.receiveShadow = true;
    group.add(block);
    // Real relief: the brow stands out of the block.
    if (styles[k] !== 2) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(W * .7, .06, .08), stone);
      brow.position.set(0, block.position.y + H / 2 - .28, W / 2 + .025);
      brow.castShadow = true;
      group.add(brow);
    }
    for (const [x, y] of eyePoints) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(.04, 16, 12), new THREE.MeshStandardMaterial({ color: 0x0a2a20, emissive: JADE, emissiveIntensity: 0, roughness: .15 }));
      eye.scale.z = .5;
      eye.position.set(x - W / 2, block.position.y + H / 2 - y, W / 2 + .01);
      group.add(eye);
      eyes.push(eye);
    }
  }
  const crown = feathers(120 + index);
  const fan = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .8), crown.material({ glowColour: JADE, glowIntensity: .8 }));
  fan.position.set(0, 3 * (H + .03) + .38, 0);
  fan.castShadow = true;
  group.add(fan);
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + .2, .16, W + .2), stone);
  base.position.y = -.08;
  group.add(base);
  return { group, eyes, top: 3 * (H + .03) + .5 };
}

export async function createKarui(canvas: HTMLCanvasElement) {
  const stage = createStage(canvas, { fov: 30, bloom: .8 });
  const { scene } = stage;
  stage.frame([0, 3.1, 12.6], [0, 1.45, 0]);
  scene.fog = new THREE.Fog(0x050304, 11, 24);
  scene.background = new THREE.Color(0x050304);
  keyLight(stage, [0, 1.6, 0], 44);
  masonryWall(stage, { width: 26, height: 8, z: -2.4, frieze: 6.4, seed: 18 });
  slabFloor(stage);
  torches(stage, [[-4.2, 3, -2.25], [4.2, 3, -2.25]]);
  const ancestral = new THREE.PointLight(JADE, 0, 8, 1.5);
  ancestral.position.set(0, 2.4, 1.2);
  scene.add(ancestral);

  // The card on a carved pedestal.
  const pedestalCarve = createEngraver(1.3, .95, { resolution: 240, seed: 7, palette: karuiPalette });
  pedestalCarve.shape(rect(0, 0, 1.3, .95));
  pedestalCarve.socket(chamfered(.1, .1, 1.1, .75, .08), 1.4);
  for (let i = 0; i < 3; i++) pedestalCarve.engrave(polyline(koru(.32 + i * .33, .48, .12, 1.6, i % 2 ? -1 : 1)), .007);
  const pedestalMaps = pedestalCarve.build();
  const stone = sideStoneMaterial();
  const pedestalMaterial = pedestalMaps.material();
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.3, .95, 1.3), [pedestalMaterial, pedestalMaterial, stone, stone, pedestalMaterial, pedestalMaterial]);
  pedestal.position.y = .475;
  // The page raises the shield when the card or its guardians are clicked.
  pedestal.userData.action = 'raise';
  pedestal.castShadow = pedestal.receiveShadow = true;
  scene.add(pedestal);
  const { mesh: card } = await createCard(stage, 'Headhunter');
  card.position.set(0, 1.95, 0);
  card.userData.action = 'raise';
  scene.add(card);

  // Ancestral flames: jade motes rising around the card.
  const FLAMES = 220;
  const flames = motes(stage, FLAMES, { size: .06, colour: JADE, opacity: 0 });
  const seeds = Array.from({ length: FLAMES }, () => [Math.random() * Math.PI * 2, .6 + Math.random() * 1.4, Math.random()]);
  scene.add(flames.points);
  let flameLevel = 0;

  const totems = [0, 1, 2].map(i => {
    const t = totem(i);
    const a = i / 3 * Math.PI * 2 - Math.PI / 2;
    t.group.position.set(Math.cos(a) * 2.1, -3.4, Math.sin(a) * 1.5 - .2);
    t.group.userData.action = 'raise';
    scene.add(t.group);
    return t;
  });
  const barrier = new THREE.Group();
  scene.add(barrier);
  const debris: { mesh: THREE.Mesh, v: THREE.Vector3 }[] = [];

  let raised = false, busy = false;
  stage.onTick((time, delta) => {
    card.rotation.y = Math.sin(time * .5) * .25;
    card.position.y = 1.95 + Math.sin(time * 1.2) * .04;
    seeds.forEach(([a, r, phase], i) => {
      const t = (time * .22 + phase!) % 1;
      const angle = a! + time * .8 * r!;
      flames.positions.set([Math.cos(angle) * r! * (1.1 - t * .4), .3 + t * 3, Math.sin(angle) * r! * .8 * (1.1 - t * .4)], i * 3);
    });
    flames.update();
    flames.material.opacity = flameLevel * .85;
    barrier.children.forEach((arc, i) => { arc.visible = Math.sin(time * 30 + i * 7) > -.6; });
    for (const piece of debris) {
      piece.v.y -= 6 * delta;
      piece.mesh.position.addScaledVector(piece.v, delta);
      if (piece.mesh.position.y < .04) { piece.mesh.position.y = .04; piece.v.set(0, 0, 0); }
      piece.mesh.rotation.x += piece.v.length() * delta;
    }
  });

  const top = (t: typeof totems[number]) => t.group.position.clone().setY(t.top - .25);
  function arcs() {
    barrier.clear();
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) barrier.add(bolt(top(totems[i]!), top(totems[(i + 1) % 3]!), JADE, 1.8, .014));
  }

  async function raise() {
    if (raised || busy) return;
    busy = true;
    await tween(stage, 2.6, t => {
      totems.forEach((entry, i) => {
        const local = Math.min(1, Math.max(0, t * 1.4 - i * .2));
        entry.group.position.y = -3.4 + ease.out(local) * 3.4;
      });
      stage.shake(.15);
      flameLevel = t * .6;
    }, x => x);
    stage.shake(.6);
    for (const entry of totems) for (const eye of entry.eyes) {
      const material = eye.material as THREE.MeshStandardMaterial;
      void tween(stage, .5, t => { material.emissiveIntensity = t * 2; });
      await wait(stage, .07);
    }
    arcs();
    await tween(stage, .8, t => { ancestral.intensity = t * .9; });
    raised = true;
    busy = false;
  }

  async function strike() {
    if (busy) return;
    if (!raised) await raise();
    busy = true;
    const target = new THREE.Vector3(.2, totems[0]!.top - .3, .2);
    const lightning = bolt(new THREE.Vector3(1.8, 10, -1), target, new THREE.Color(0xff3020));
    scene.add(lightning);
    const flash = new THREE.PointLight(0xff4a30, 30, 10, 1.4);
    flash.position.copy(target);
    scene.add(flash);
    stage.shake(1.2);
    await tween(stage, .35, t => { flash.intensity = 30 * (1 - t); }, ease.out);
    barrier.clear();
    // The totems crack: chips of stone fall as they sink back.
    const chip = new THREE.BoxGeometry(.08, .06, .07);
    const chipMaterial = sideStoneMaterial();
    for (const entry of totems) for (let k = 0; k < 14; k++) {
      const mesh = new THREE.Mesh(chip, chipMaterial);
      mesh.position.copy(entry.group.position).add(new THREE.Vector3((Math.random() - .5) * .8, 1 + Math.random() * 2.4, .4));
      mesh.castShadow = true;
      scene.add(mesh);
      debris.push({ mesh, v: new THREE.Vector3((Math.random() - .5) * 1.5, Math.random() * 1.5, Math.random() * 1.2) });
    }
    await tween(stage, 2, t => {
      totems.forEach((entry, i) => {
        entry.group.position.y = -ease.in(Math.min(1, Math.max(0, t * 1.3 - i * .15))) * 3.4;
        entry.group.rotation.z = Math.sin(t * 40 + i) * .02 * (1 - t);
        for (const eye of entry.eyes) (eye.material as THREE.MeshStandardMaterial).emissiveIntensity = 2 * (1 - t);
      });
      ancestral.intensity = .9 * (1 - t);
      flameLevel = .6 * (1 - t);
    });
    scene.remove(lightning, flash);
    lightning.geometry.dispose();
    raised = false;
    busy = false;
  }

  function reset() {
    if (busy) return;
    raised = false;
    flameLevel = 0;
    ancestral.intensity = 0;
    barrier.clear();
    totems.forEach(entry => { entry.group.position.y = -3.4; entry.group.rotation.z = 0; for (const eye of entry.eyes) (eye.material as THREE.MeshStandardMaterial).emissiveIntensity = 0; });
    for (const piece of debris.splice(0)) scene.remove(piece.mesh);
  }

  await wait(stage, .05);
  return {
    stage,
    act(name: string) {
      if (name === 'raise') return raise();
      if (name === 'strike') return strike();
      if (name === 'reset') return reset();
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
