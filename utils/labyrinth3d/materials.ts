import * as THREE from 'three';
import { noise } from '~/utils/altar3d/stoneMaps';

// Materials generated in code, no image file: imperial stone, gilded marble, worn gold, carved
// wood, leather and parchment. Each texture is a canvas painted from layered noise.

type Painter = (x: number, y: number) => [number, number, number];

function paint(size: number, painter: Painter) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = painter(x / size, y / size);
      const i = (y * size + x) * 4;
      image.data[i] = r; image.data[i + 1] = g; image.data[i + 2] = b; image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function texture(canvas: HTMLCanvasElement, colour: boolean, repeat = 1) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.anisotropy = 8;
  return map;
}

const clamp = (v: number) => Math.max(0, Math.min(255, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Worn imperial stone, warm and dark. `blocks` cuts it into masonry courses. */
export function stoneMaterial(seed = 7, options: { tint?: [number, number, number], blocks?: number, repeat?: number } = {}) {
  const n = noise(seed), m = noise(seed + 31);
  const [tr, tg, tb] = options.tint ?? [92, 78, 66];
  const blocks = options.blocks ?? 0;
  const height = (x: number, y: number) => {
    let h = n(x * 6, y * 6, 5) * .75 + m(x * 26, y * 26, 3) * .25;
    if (blocks) {
      const row = Math.floor(y * blocks);
      const bx = (x * blocks * .5 + (row % 2) * .5) % 1;
      const by = (y * blocks) % 1;
      const joint = Math.min(bx, 1 - bx, by * 2, (1 - by) * 2);
      h *= Math.min(1, joint * 14 + .15);
    }
    return h;
  };
  const size = 512;
  const colour = paint(size, (x, y) => {
    const h = height(x, y), stain = m(x * 3, y * 3, 3);
    const k = .55 + h * .7 - stain * .18;
    return [clamp(tr * k), clamp(tg * k), clamp(tb * k * .96)];
  });
  const bump = paint(size, (x, y) => { const v = height(x, y) * 255; return [v, v, v]; });
  const rough = paint(size, (x, y) => { const v = 200 + n(x * 40, y * 40, 2) * 55; return [v, v, v]; });
  const repeat = options.repeat ?? 1;
  return new THREE.MeshStandardMaterial({
    map: texture(colour, true, repeat), bumpMap: texture(bump, false, repeat), bumpScale: 3.5,
    roughnessMap: texture(rough, false, repeat), roughness: 1, metalness: 0,
  });
}

/** Gilded marble: cream with golden veins, for the opulent side of the Labyrinth. */
export function marbleMaterial(seed = 11, repeat = 1) {
  const n = noise(seed), m = noise(seed + 5);
  const vein = (x: number, y: number) => {
    const turbulence = n(x * 3, y * 3, 5);
    return Math.pow(Math.abs(Math.sin((x * 3 + y * 7 + turbulence * 6) * Math.PI)), .22);
  };
  const colour = paint(512, (x, y) => {
    const v = vein(x, y), cloud = m(x * 4, y * 4, 4);
    const base = [mix(214, 236, cloud), mix(204, 226, cloud), mix(188, 210, cloud)];
    const gold = 1 - v;
    return [clamp(mix(base[0]!, 196, gold)), clamp(mix(base[1]!, 150, gold)), clamp(mix(base[2]!, 72, gold))];
  });
  const metal = paint(512, (x, y) => { const v = (1 - vein(x, y)) > .35 ? 255 : 0; return [v, v, v]; });
  return new THREE.MeshPhysicalMaterial({
    map: texture(colour, true, repeat), metalnessMap: texture(metal, false, repeat), metalness: 1,
    roughness: .32, clearcoat: .6, clearcoatRoughness: .25,
  });
}

/** Worn gold: bright on the edges, darker and rougher in the hollows. */
export function goldMaterial(seed = 3, colour = 0xe2b46a, roughness = .3) {
  const n = noise(seed);
  const rough = paint(256, (x, y) => { const v = clamp(140 + n(x * 18, y * 18, 4) * 115); return [v, v, v]; });
  return new THREE.MeshPhysicalMaterial({
    color: colour, metalness: 1, roughness, roughnessMap: texture(rough, false, 2),
    clearcoat: .35, clearcoatRoughness: .4, envMapIntensity: 1.3,
  });
}

/** Dark bronze, with green patina in the hollows. */
export function bronzeMaterial(seed = 9) {
  const n = noise(seed);
  const colour = paint(256, (x, y) => {
    const p = Math.max(0, n(x * 7, y * 7, 4) - .45) * 2.2;
    return [clamp(mix(150, 70, p)), clamp(mix(98, 130, p)), clamp(mix(58, 108, p))];
  });
  return new THREE.MeshStandardMaterial({ map: texture(colour, true, 2), metalness: .85, roughness: .42 });
}

/** Carved wood: long grain, dark lines. */
export function woodMaterial(seed = 21, tint: [number, number, number] = [112, 72, 44]) {
  const n = noise(seed);
  const grain = (x: number, y: number) => Math.abs(Math.sin((y * 40 + n(x * 2, y * 6, 4) * 9) * Math.PI));
  const colour = paint(512, (x, y) => { const g = grain(x, y), k = .65 + g * .45; return [clamp(tint[0] * k), clamp(tint[1] * k), clamp(tint[2] * k)]; });
  const bump = paint(512, (x, y) => { const v = grain(x, y) * 255; return [v, v, v]; });
  return new THREE.MeshStandardMaterial({ map: texture(colour, true), bumpMap: texture(bump, false), bumpScale: 1.5, roughness: .8 });
}

/** Leather of a book cover. */
export function leatherMaterial(seed = 13, tint: [number, number, number] = [74, 40, 30]) {
  const n = noise(seed), m = noise(seed + 2);
  const colour = paint(512, (x, y) => {
    const k = .7 + n(x * 9, y * 9, 4) * .4 - m(x * 60, y * 60, 2) * .12;
    return [clamp(tint[0] * k), clamp(tint[1] * k), clamp(tint[2] * k)];
  });
  const bump = paint(512, (x, y) => { const v = m(x * 80, y * 80, 2) * 255; return [v, v, v]; });
  return new THREE.MeshStandardMaterial({ map: texture(colour, true), bumpMap: texture(bump, false), bumpScale: 1, roughness: .7 });
}

/** Old parchment, foxed at the edges. */
export function parchmentCanvas(seed = 17, size = 1024) {
  const n = noise(seed);
  return paint(size, (x, y) => {
    const edge = Math.min(x, 1 - x, y, 1 - y);
    const burn = Math.max(0, .12 - edge) * 5;
    const k = .86 + n(x * 8, y * 8, 4) * .16 - burn * .45;
    return [clamp(222 * k), clamp(200 * k), clamp(158 * k)];
  });
}

export { texture as canvasTexture, paint };
