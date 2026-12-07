import * as THREE from 'three';
import { chamfered, createEngraver, cracks, glyph, polygon, polyline, circle, type Carving } from '~/utils/labyrinth3d/carving';
import { bronzeMaterial } from '~/utils/labyrinth3d/materials';
import { glowTexture, type Stage } from '~/utils/labyrinth3d/stage';

// The hall shared by the scenes of the Labyrinth: a carved masonry wall with a frieze, a floor
// of worn slabs, bronze torches. All carved like the Altar.

export const sideStoneMaterial = () => new THREE.MeshStandardMaterial({ color: 0x2a201c, roughness: .95 });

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

export function masonryWall(stage: Stage, options: { width: number, height: number, z: number, frieze?: number, seed?: number }) {
  const { width: W, height: H } = options;
  const carve = createEngraver(W, H, { resolution: 80, seed: options.seed ?? 12 });
  const p = (x: number, y: number) => [x + W / 2, H - y] as [number, number];
  carve.shape(polygon([p(-W / 2, 0), p(W / 2, 0), p(W / 2, H), p(-W / 2, H)]));
  const tone = carve.colour;
  let row = 0;
  for (let y = 0; y < H; y += .62, row++) {
    carve.line(polyline([p(-W / 2, y), p(W / 2, y)]), .035);
    for (let x = -W / 2 + (row % 2) * .55; x < W / 2; x += 1.1) {
      carve.line(polyline([p(x, y), p(x, y + .62)]), .035);
      const v = Math.sin(x * 12.9898 + row * 78.233) * 43758.5453 % 1;
      tone.fillStyle = v > 0 ? `rgba(255, 214, 170, ${v * .06})` : `rgba(0, 0, 0, ${-v * .22})`;
      tone.fillRect(...p(x, y + .62), 1.1, .62);
    }
  }
  if (options.frieze !== undefined) {
    const y = options.frieze, half = Math.min(4, W / 2 - .5);
    carve.plate(chamfered(...p(-half, y + .3), half * 2, .6, .12), 1.4);
    carve.engrave(chamfered(...p(-half + .08, y + .23), half * 2 - .16, .46, .09), .009);
    for (let k = 0, x = -half + .3; x < half - .2; k++) {
      if (k % 6 === 5) {
        carve.engrave(polygon([p(x, y + .1), p(x + .08, y), p(x, y - .1), p(x - .08, y)]), .009);
        carve.plate(circle(...p(x, y), .025), 1.4);
        x += .24;
      } else {
        carve.engrave(glyph(k * 7 + 3, ...p(x, y), .12, (k % 3 - 1) * .08), .008);
        x += .16;
      }
    }
  }
  carve.crack(cracks((options.seed ?? 12) + 3, Math.round(W * H / 6), [0, 0, W, H], .9), .012);
  const maps = carve.build();
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), maps.material());
  wall.position.set(0, H / 2, options.z);
  wall.receiveShadow = true;
  stage.scene.add(wall);
  return { wall, maps };
}

export function slabFloor(stage: Stage, options: { size?: number, repeat?: number, seed?: number } = {}) {
  const carve = createEngraver(6, 6, { resolution: 80, seed: options.seed ?? 33 });
  carve.shape(polygon([[0, 0], [6, 0], [6, 6], [0, 6]]));
  for (let k = 0; k <= 6; k += 1.5) { carve.line(polyline([[k, 0], [k, 6]]), .03); carve.line(polyline([[0, k], [6, k]]), .03); }
  carve.crack(cracks((options.seed ?? 33) + 1, 10, [0, 0, 6, 6], .8), .012);
  const maps: Carving = carve.build();
  const material = maps.material();
  material.alphaTest = 0;
  for (const map of [maps.colour, maps.normal, maps.surface]) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(options.repeat ?? 8, options.repeat ?? 8); }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(options.size ?? 48, options.size ?? 48), material);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  stage.scene.add(floor);
  return { floor, material };
}

/** Bronze torches with a living flame and a flickering light. */
export function torches(stage: Stage, positions: [number, number, number][]) {
  const flameMap = stage.keep(glowTexture(128, .15));
  const list = positions.map((position, index) => {
    const sconce = new THREE.Group();
    sconce.position.set(...position);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .5, 12), bronzeMaterial(index + 5));
    arm.rotation.x = Math.PI / 2.6;
    arm.position.set(0, -.12, .12);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.15, .07, .15, 20, 1, true), bronzeMaterial(index + 6));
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
    stage.scene.add(sconce);
    return { light, flames, seed: index * 13.7 + 1 };
  });
  stage.onTick(time => {
    for (const torch of list) {
      const flicker = Math.sin(time * 9 + torch.seed) * .5 + Math.sin(time * 23 + torch.seed * 2) * .3 + Math.sin(time * 4.1 + torch.seed) * .2;
      torch.light.intensity = 1.9 + flicker * .45;
      torch.flames.forEach((flame, k) => {
        const s = .32 - k * .07 + flicker * .03;
        flame.scale.set(s * .8, s * 1.5, 1);
        flame.position.x = Math.sin(time * 6 + k + torch.seed) * .015;
      });
    }
  });
  return list;
}

/** The warm key light of the Altar page, from above and to the left. */
export function keyLight(stage: Stage, target: [number, number, number], intensity = 46) {
  stage.scene.add(new THREE.HemisphereLight(0x8a7060, 0x0a0606, .14));
  const key = new THREE.SpotLight(0xffd2a8, intensity, 28, .5, .7, 1.5);
  key.position.set(target[0] - 4, target[1] + 8, target[2] + 8);
  key.target.position.set(...target);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -.0003;
  stage.scene.add(key, key.target);
  return key;
}
