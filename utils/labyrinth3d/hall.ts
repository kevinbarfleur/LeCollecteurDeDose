import * as THREE from 'three';
import { chamfered, circle, createEngraver, cracks, glyph, polygon, rect } from '~/utils/labyrinth3d/carving';
import { blockWallAsync, builtStone, grime, grimeCanvasAsync, random, slabFloorAsync as slabGeometry, stoneSurface, stoneSurfaceAsync } from '~/utils/labyrinth3d/masonry';
import { torch } from '~/utils/labyrinth3d/torch';
import type { Stage } from '~/utils/labyrinth3d/stage';

// The hall shared by the scenes of the Labyrinth, built like the door of the Temple
// (utils/labyrinth3d/masonry.ts): a wall of real stone blocks in courses, a carved frieze slab set
// in its course, a floor of worn slabs, soot above the torches and dust at the foot of the wall.

const WALL = [12, { metres: 2.4 }] as const;
const FLOOR = [33, { metres: 2.4, polish: .5, chisel: .6, strata: .25 }] as const;
const wallStone = () => stoneSurface(...WALL);

/**
 * Computes the stones of the hall a slice at a time, before a scene is built: afterwards every
 * piece that asks for them (`sideStoneMaterial`, the walls, the floors) finds them ready.
 */
export async function prepareStone() {
  await stoneSurfaceAsync(...WALL);
  await stoneSurfaceAsync(...FLOOR);
}

/** The plain stone of the sides of carved pieces, from the same surface as the walls. */
export const sideStoneMaterial = () => {
  const surface = wallStone();
  return new THREE.MeshStandardMaterial({ map: surface.map, normalMap: surface.normalMap, roughnessMap: surface.roughnessMap, color: 0x9a8a80, roughness: 1 });
};

/** Maps of a carving drawn over a world rectangle, on geometry whose UVs are world x, y. */
export function place(material: THREE.MeshStandardMaterial, x0: number, y0: number, width: number, height: number) {
  for (const map of [material.map, material.normalMap, material.aoMap, material.roughnessMap, material.metalnessMap, material.emissiveMap]) {
    if (!map) continue;
    map.repeat.set(1 / width, 1 / height);
    map.offset.set(-x0 / width, -y0 / height);
    map.needsUpdate = true;
  }
  return material;
}

/**
 * The back wall of a hall, its face at `z`: blocks in courses from the floor up to `height`, a
 * carved frieze course at `frieze`, soot above the torches at `soot` (their x).
 */
export async function masonryWall(stage: Stage, options: { width: number, height: number, z: number, frieze?: number, seed?: number, soot?: number[], base?: number }) {
  const { width: W, height: H, z } = options, seed = options.seed ?? 12;
  // `base`: where the wall starts (below the floor, for a wall that goes down into a pit).
  const base = options.base ?? 0;
  // The frieze and the soot are given in the world's height; the wall draws them in its own.
  const friezeY = options.frieze === undefined ? undefined : options.frieze - base;
  const surface = await stoneSurfaceAsync(...WALL);
  const friezeW = Math.min(8, W - 2), friezeH = .5;
  const bands = friezeY === undefined ? [] : [{ y: friezeY - friezeH / 2, height: friezeH, clear: friezeW / 2 + .03 }];
  const blocks = new THREE.Mesh(await blockWallAsync({ key: 'masonry-wall', width: W, height: H, z, seed, surface, bands }), builtStone(surface, { normal: 1.4 }));
  blocks.castShadow = blocks.receiveShadow = true;
  blocks.position.y = base;
  stage.scene.add(blocks);
  grime(blocks.material as THREE.MeshStandardMaterial, await grimeCanvasAsync(W, H, seed, (g, to) => {
    const x = (wx: number) => wx + W / 2;
    for (const tx of options.soot ?? []) {
      g.save();
      g.translate(...to(x(tx), 3.4 - base));
      g.scale(1, 2.4);
      const soot = g.createRadialGradient(0, 0, 0, 0, 0, 34);
      soot.addColorStop(0, 'rgba(18, 13, 11, .9)'); soot.addColorStop(.55, 'rgba(26, 19, 16, .5)'); soot.addColorStop(1, 'rgba(40, 30, 25, 0)');
      g.fillStyle = soot;
      g.fillRect(-40, -40, 80, 80);
      g.restore();
    }
    const foot = g.createLinearGradient(0, to(0, 0)[1], 0, to(0, 1.3)[1]);
    foot.addColorStop(0, 'rgba(58, 48, 40, .55)'); foot.addColorStop(.35, 'rgba(150, 138, 122, .18)'); foot.addColorStop(1, 'rgba(128, 128, 128, 0)');
    g.fillStyle = foot;
    g.fillRect(0, to(0, 1.3)[1], g.canvas.width, to(0, 0)[1] - to(0, 1.3)[1]);
    const rand = random(seed + 5);
    for (let k = 0; k < 30; k++) {
      const wx = (rand() - .5) * W * .8, top = (friezeY ?? H * .8) - .3 - rand() * .3, length = .8 + rand() * 2.6;
      const [cx, cy] = to(x(wx), top), w = 3 + rand() * 7;
      const streak = g.createLinearGradient(0, cy, 0, cy + length * 40);
      streak.addColorStop(0, `rgba(40, 32, 27, ${.2 + rand() * .25})`); streak.addColorStop(1, 'rgba(40, 32, 27, 0)');
      g.fillStyle = streak;
      g.fillRect(cx - w / 2, cy, w, length * 40);
    }
    g.strokeStyle = 'rgba(18, 12, 10, .8)';
    g.lineWidth = 1.4;
    for (let k = 0; k < 10; k++) {
      let [cx, cy] = to(x((rand() - .5) * W * .8), rand() * H * .7);
      g.beginPath();
      g.moveTo(cx, cy);
      for (let step = 0; step < 6 + rand() * 8; step++) { cx += (rand() - .5) * 18; cy += 4 + rand() * 12; g.lineTo(cx, cy); }
      g.stroke();
    }
  }, 40, `masonry-wall:${JSON.stringify(options)}`), [-W / 2, base, W, H], 'xy');
  // The mortar of the joints, behind the blocks.
  const mortar = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: surface.map, normalMap: surface.normalMap, color: 0x5a4c44, roughness: 1 }));
  mortar.position.set(0, base + H / 2, z - .32);
  stage.scene.add(mortar);

  if (friezeY !== undefined) {
    // The frieze: a carved slab set in its course, glyphs grouped between ornaments.
    const fy = friezeY;
    const carve = createEngraver(friezeW, friezeH, { resolution: 200, seed: seed + 2 });
    const p = (px: number, py: number) => [px + friezeW / 2, fy + friezeH / 2 - py] as [number, number];
    carve.shape(rect(0, 0, friezeW, friezeH));
    carve.engrave(chamfered(...p(-friezeW / 2 + .08, fy + .17), friezeW - .16, .34, .07), .009);
    carve.engrave(chamfered(...p(-friezeW / 2 + .04, fy + .21), friezeW - .08, .42, .09), .006);
    for (let k = 0, x = -friezeW / 2 + .32; x < friezeW / 2 - .3; k++) {
      if (k % 6 === 5) {
        carve.engrave(polygon([p(x, fy + .09), p(x + .07, fy), p(x, fy - .09), p(x - .07, fy)]), .009);
        carve.plate(circle(...p(x, fy), .022), 1.4);
        x += .22;
      } else {
        carve.engrave(glyph(k * 7 + seed, ...p(x, fy), .11, (k % 3 - 1) * .08), .008);
        x += .15;
      }
    }
    carve.crack(cracks(seed + 9, 5, [0, 0, friezeW, friezeH], .3), .008);
    const shape = new THREE.Shape();
    shape.moveTo(-friezeW / 2, fy - friezeH / 2); shape.lineTo(friezeW / 2, fy - friezeH / 2);
    shape.lineTo(friezeW / 2, fy + friezeH / 2); shape.lineTo(-friezeW / 2, fy + friezeH / 2); shape.lineTo(-friezeW / 2, fy - friezeH / 2);
    const frieze = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .24, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: 2 }),
      [place((await carve.buildAsync()).material(), -friezeW / 2, fy - friezeH / 2, friezeW, friezeH), sideStoneMaterial()]);
    frieze.position.set(0, base, z - .22);
    frieze.castShadow = frieze.receiveShadow = true;
    stage.scene.add(frieze);
  }
  return { wall: blocks };
}

/** The floor of a hall: slabs worn smooth, some broken, from the wall at `from` toward the camera. */
export async function slabFloor(stage: Stage, options: { seed?: number, from?: number, width?: number, depth?: number } = {}) {
  const seed = options.seed ?? 33, from = options.from ?? -2.8, width = options.width ?? 32, depth = options.depth ?? 20;
  const surface = await stoneSurfaceAsync(...FLOOR);
  const material = builtStone(surface, { normal: 1.2 });
  const floor = new THREE.Mesh(await slabGeometry({ x: [-width / 2, width / 2], z: [from, from + depth], seed, surface }), material);
  floor.receiveShadow = true;
  stage.scene.add(floor);
  grime(material, await grimeCanvasAsync(width, depth, seed, (g, to) => {
    // Dust gathered along the wall; a darker way worn toward the middle.
    const dust = g.createLinearGradient(0, to(0, 0)[1], 0, to(0, 1.6)[1]);
    dust.addColorStop(0, 'rgba(175, 162, 145, .45)'); dust.addColorStop(1, 'rgba(175, 162, 145, 0)');
    g.fillStyle = dust;
    g.fillRect(0, to(0, 1.6)[1], g.canvas.width, to(0, 0)[1] - to(0, 1.6)[1]);
    const way = g.createRadialGradient(...to(width / 2, depth * .35), 0, ...to(width / 2, depth * .35), 140);
    way.addColorStop(0, 'rgba(70, 60, 52, .35)'); way.addColorStop(1, 'rgba(128, 128, 128, 0)');
    g.fillStyle = way;
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  }, 40, `hall-floor:${JSON.stringify(options)}`), [-width / 2, from, width, depth], 'xz');
  return { floor, material };
}

/** Torches on the wall (their bracket against the stone), lit like the Temple's. */
export function torches(stage: Stage, positions: [number, number, number][]) {
  return positions.map((position, index) => torch(stage, position, { seed: index * 31 + 7, shadow: index < 2 }));
}

/** The warm key light of the Altar page, from above and to the left, and a low fill from behind. */
export function keyLight(stage: Stage, target: [number, number, number], intensity = 46) {
  stage.scene.add(new THREE.HemisphereLight(0x8a7060, 0x0a0606, .14));
  const key = new THREE.SpotLight(0xffd2a8, intensity, 28, .5, .7, 1.5);
  key.position.set(target[0] - 4, target[1] + 8, target[2] + 8);
  key.target.position.set(...target);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -.0003;
  stage.scene.add(key, key.target);
  // Grazing the slabs from behind the visitor, so their wear shows.
  const fill = new THREE.SpotLight(0xffc89a, 26, 26, .75, .9, 1.5);
  fill.position.set(2.5, 4.5, target[2] + 15);
  fill.target.position.set(target[0], 0, target[2] + 3);
  stage.scene.add(fill, fill.target);
  return key;
}
