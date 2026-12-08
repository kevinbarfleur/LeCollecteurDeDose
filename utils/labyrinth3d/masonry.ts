import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise } from '~/utils/altar3d/stoneMaps';
import { runSliced, runSync, type Work } from '~/utils/cooperative';
import { canvasCodec, keep, recall, remember, type Codec } from '~/utils/labyrinth3d/buildCache';

// Stone that is built rather than painted. Every block of a wall, every slab of a floor is its own
// piece of geometry: cut a little irregular, chipped at the corners, bevelled, set a hair out of
// line, with real joints between them. Their face is a fine tiling stone (grain, bedding, pits,
// chisel marks); each block has its own tone, is worn lighter on its edges and darker deep in the
// joints. Over the whole lies a layer of grime: soot above the torches, dust at the foot of the
// wall, stains.

type Point = [number, number];

type StoredGeometry = { attributes: Record<string, { array: ArrayLike<number>, itemSize: number, normalized: boolean, type: string }>, index: ArrayLike<number> | null, groups: { start: number, count: number, materialIndex?: number }[] };
/** A geometry, as kept by buildCache.ts: its attributes, its index and its groups, as typed arrays. */
export const geometryCodec: Codec<THREE.BufferGeometry> = {
  async encode(geometry) {
    const attributes: StoredGeometry['attributes'] = {};
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const a = attribute as THREE.BufferAttribute;
      attributes[name] = { array: a.array, itemSize: a.itemSize, normalized: a.normalized, type: a.array.constructor.name };
    }
    return { attributes, index: geometry.index?.array ?? null, groups: geometry.groups.map(g => ({ ...g })) } satisfies StoredGeometry;
  },
  async decode(stored) {
    const { attributes, index, groups } = stored as StoredGeometry;
    const geometry = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(attributes)) geometry.setAttribute(name, new THREE.BufferAttribute(a.array as THREE.TypedArray, a.itemSize, a.normalized));
    if (index) geometry.setIndex(new THREE.BufferAttribute(index as THREE.TypedArray, 1));
    for (const g of groups) geometry.addGroup(g.start, g.count, g.materialIndex);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  },
};


/** A small seeded generator (mulberry32). */
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise that tiles over the unit square: `u, v` in [0, 1), integer frequencies. */
function tileNoise(seed: number) {
  const rand = random(seed);
  const table = new Float32Array(4096);
  for (let i = 0; i < table.length; i++) table[i] = rand();
  const hash = (x: number, y: number, salt: number) => table[(Math.imul(x + salt * 131, 73856093) ^ Math.imul(y + salt * 71, 19349663)) & 4095]!;
  const fade = (t: number) => t * t * (3 - 2 * t);
  const value = (x: number, y: number, px: number, py: number, salt: number) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = fade(x - ix), fy = fade(y - iy);
    const x0 = ((ix % px) + px) % px, y0 = ((iy % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const a = hash(x0, y0, salt), b = hash(x1, y0, salt), c = hash(x0, y1, salt), d = hash(x1, y1, salt);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (u: number, v: number, fx: number, fy: number, octaves: number, salt = 0) => {
    let total = 0, weight = .5, norm = 0;
    for (let o = 0; o < octaves; o++) {
      total += value(u * fx, v * fy, fx, fy, salt + o) * weight;
      norm += weight;
      fx *= 2; fy *= 2; weight *= .5;
    }
    return total / norm;
  };
}

export type StoneSurface = { map: THREE.Texture, normalMap: THREE.Texture, roughnessMap: THREE.Texture, metres: number };
const surfaces = new Map<string, StoneSurface>();

/**
 * A fine tiling stone, `metres` wide: a warm dark sandstone like the Altar's, with bedding, grain,
 * pits and the marks of the chisel. `polish` smooths it (a floor walked on for centuries).
 * Textures are shared between scenes; UVs are in metres.
 */
type SurfaceOptions = { size?: number, metres?: number, chisel?: number, polish?: number, strata?: number };
const surfaceKey = (seed: number, options: SurfaceOptions) => [seed, options.size ?? 1024, options.metres ?? 2.4, options.polish ?? 0, options.chisel ?? 1, options.strata ?? 1].join(':');
const pendingSurfaces = new Map<string, Promise<StoneSurface>>();
type SurfaceCanvases = { colour: HTMLCanvasElement, normal: HTMLCanvasElement, roughness: HTMLCanvasElement };
const surfaceCodec: Codec<SurfaceCanvases> = {
  async encode(value) {
    const [colour, normal, roughness] = await Promise.all([value.colour, value.normal, value.roughness].map(canvasCodec.encode));
    return { colour, normal, roughness };
  },
  async decode(stored) {
    const value = stored as Record<keyof SurfaceCanvases, unknown>;
    const [colour, normal, roughness] = await Promise.all([value.colour, value.normal, value.roughness].map(canvasCodec.decode));
    return { colour: colour!, normal: normal!, roughness: roughness! };
  },
};
export function stoneSurface(seed: number, options: SurfaceOptions = {}): StoneSurface {
  const key = surfaceKey(seed, options);
  const known = surfaces.get(key);
  if (known) return known;
  let canvases = recall<SurfaceCanvases>(`stone:${key}`);
  if (!canvases) {
    canvases = runSync(surfaceWork(seed, options));
    keep(`stone:${key}`, canvases);
  }
  return toSurface(key, canvases, options.metres ?? 2.4);
}
/** The same stone, computed a slice at a time (the page keeps drawing); shared with `stoneSurface`. */
export function stoneSurfaceAsync(seed: number, options: SurfaceOptions = {}): Promise<StoneSurface> {
  const key = surfaceKey(seed, options);
  const known = surfaces.get(key);
  if (known) return Promise.resolve(known);
  let pending = pendingSurfaces.get(key);
  if (!pending) {
    // Computed once, then kept in the browser for the next visits (buildCache.ts).
    pending = remember(`stone:${key}`, () => runSliced(surfaceWork(seed, options)), surfaceCodec)
      .then(canvases => surfaces.get(key) ?? toSurface(key, canvases, options.metres ?? 2.4))
      .finally(() => pendingSurfaces.delete(key));
    pendingSurfaces.set(key, pending);
  }
  return pending;
}
function* surfaceWork(seed: number, options: SurfaceOptions): Work<SurfaceCanvases> {
  const N = options.size ?? 1024, polish = options.polish ?? 0, chisel = options.chisel ?? 1, bedding = options.strata ?? 1;
  const n = tileNoise(seed), rand = random(seed * 7 + 1);
  const height = new Float32Array(N * N), base = new Float32Array(N * N), hue = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    yield;
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N, i = y * N + x;
      const large = n(u, v, 3, 3, 4, 0);
      const strata = n(u, v, 2, 30, 3, 10) * bedding + .5 * (1 - bedding);
      const patch = n(u, v, 8, 8, 3, 15);
      const grain = n(u, v, 128, 128, 2, 20);
      const pit = n(u, v, 48, 48, 2, 30);
      let h = large * .45 + patch * .12 + strata * .16 + grain * .12 * (1 - polish * .5);
      if (pit > .66) h -= (pit - .66) * (1.3 - polish * .5);
      height[i] = h;
      base[i] = large * .45 + patch * .3 + strata * .25;
      hue[i] = n(u, v, 2, 2, 3, 40);
    }
  }
  // The chisel: groups of short parallel strokes, their direction drifting across the stone.
  const strokes = Math.round(240 * chisel * (1 - polish * .7));
  const scale = N / 1024;
  for (let s = 0; s < strokes; s++) {
    if (s % 8 === 0) yield;
    const cx = rand() * N, cy = rand() * N;
    const angle = n(cx / N, cy / N, 3, 3, 1, 50) * Math.PI * 1.6 + rand() * .3;
    const along: Point = [Math.cos(angle), Math.sin(angle)], across: Point = [-along[1], along[0]];
    const count = 2 + Math.floor(rand() * 5), length = (10 + rand() * 26) * scale, depth = .025 + rand() * .03;
    for (let k = 0; k < count; k++) {
      const ox = cx + across[0] * k * 5 * scale, oy = cy + across[1] * k * 5 * scale;
      for (let t = -length / 2; t < length / 2; t += .7) {
        const fade = 1 - Math.abs(t) / (length / 2);
        const px = ox + along[0] * t, py = oy + along[1] * t;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const X = Math.round(px) + dx, Y = Math.round(py) + dy;
          const d2 = (X - px) ** 2 + (Y - py) ** 2;
          height[(((Y % N) + N) % N) * N + (((X % N) + N) % N)]! -= depth * fade * Math.exp(-d2 / 1.4) * .25;
        }
      }
    }
  }
  const canvas = function* (paint: (i: number, x: number, y: number) => [number, number, number]): Work<HTMLCanvasElement> {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const context = c.getContext('2d')!;
    const image = context.createImageData(N, N);
    for (let y = 0; y < N; y++) {
      yield;
      for (let x = 0; x < N; x++) {
        const i = y * N + x, [r, g, b] = paint(i, x, y);
        image.data[i * 4] = r; image.data[i * 4 + 1] = g; image.data[i * 4 + 2] = b; image.data[i * 4 + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
    return c;
  };
  const at = (x: number, y: number) => height[(((y % N) + N) % N) * N + (((x % N) + N) % N)]!;
  // Colour: a warm and a greyer stone mixed in clouds; hollows darker; grains of mineral.
  const warm = [70, 52, 42], grey = [60, 53, 48];
  const colour = yield* canvas((i, x, y) => {
    const local = height[i]! - (at(x - 3, y) + at(x + 3, y) + at(x, y - 3) + at(x, y + 3)) / 4;
    const t = Math.min(1, Math.max(0, (hue[i]! - .35) * 2.2));
    let k = .55 + base[i]! * .9 + local * 3.2;
    const grain = rand();
    if (grain > .9965) k += .35; else if (grain < .004) k *= .55;
    return [warm[0]! + (grey[0]! - warm[0]!) * t, warm[1]! + (grey[1]! - warm[1]!) * t, warm[2]! + (grey[2]! - warm[2]!) * t].map(c => Math.max(0, Math.min(255, c * k))) as [number, number, number];
  });
  // Normals from the height, green up (the texture is flipped on upload).
  const strength = 30 * scale;
  const normal = yield* canvas((_, x, y) => {
    let nx = -(at(x + 1, y) - at(x - 1, y)) * strength, ny = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(nx, ny, 1);
    nx /= l; ny /= l;
    return [(nx * .5 + .5) * 255, (ny * .5 + .5) * 255, (1 / l * .5 + .5) * 255];
  });
  const roughness = yield* canvas((i, x, y) => {
    const local = height[i]! - (at(x - 4, y) + at(x + 4, y) + at(x, y - 4) + at(x, y + 4)) / 4;
    const r = Math.max(.35, Math.min(1, .9 - polish * .25 - local * 2.5 * (1 + polish))) * 255;
    return [r, r, r];
  });
  return { colour, normal, roughness };
}

/** The textures of a stone surface, from its canvases; shared by every scene of the visit. */
function toSurface(key: string, { colour, normal, roughness }: SurfaceCanvases, metres: number): StoneSurface {
  const texture = (c: HTMLCanvasElement, srgb: boolean) => {
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1 / metres, 1 / metres);
    map.anisotropy = 8;
    return map;
  };
  const surface = { map: texture(colour, true), normalMap: texture(normal, false), roughnessMap: texture(roughness, false), metres };
  surfaces.set(key, surface);
  return surface;
}

/** The material of built stone: the surface, coloured block by block through vertex colours. */
export function builtStone(surface: StoneSurface, options: { normal?: number, colour?: THREE.ColorRepresentation } = {}) {
  return new THREE.MeshStandardMaterial({
    map: surface.map, normalMap: surface.normalMap, normalScale: new THREE.Vector2(options.normal ?? 1, options.normal ?? 1),
    roughnessMap: surface.roughnessMap, roughness: 1, metalness: 0, vertexColors: true, color: options.colour ?? 0xffffff,
  });
}

/**
 * Lays a grime canvas over a material in world space: `rect` is the area it covers, on the wall
 * (x, y) or on the floor (x, z). Grey 128 changes nothing; darker soils, lighter dusts.
 */
export function grime(material: THREE.MeshStandardMaterial, canvas: HTMLCanvasElement, rect: [number, number, number, number], plane: 'xy' | 'xz') {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.NoColorSpace;
  map.anisotropy = 4;
  material.onBeforeCompile = shader => {
    shader.uniforms.grimeMap = { value: map };
    shader.uniforms.grimeRect = { value: new THREE.Vector4(...rect) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrimeWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrimeWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D grimeMap;\nuniform vec4 grimeRect;\nvarying vec3 vGrimeWorld;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 g = (vGrimeWorld.${plane} - grimeRect.xy) / grimeRect.zw;
          diffuseColor.rgb *= texture2D(grimeMap, clamp(g, 0.0, 1.0)).rgb * 2.0;
        }`);
  };
  material.customProgramCacheKey = () => `grime-${plane}`;
  return map;
}

/** A grime canvas of `width` × `height` metres; `paint` draws on it in metres, y up from 0. */
type GrimePaint = (context: CanvasRenderingContext2D, toCanvas: (x: number, y: number) => Point) => void;
export function grimeCanvas(width: number, height: number, seed: number, paint?: GrimePaint, perMetre = 40) {
  return runSync(grimeWork(width, height, seed, paint, perMetre));
}
/** The same grime, a slice at a time. */
export function grimeCanvasAsync(width: number, height: number, seed: number, paint?: GrimePaint, perMetre = 40, key?: string) {
  // With a `key` (naming what `paint` draws), computed once and kept (buildCache.ts).
  if (!key) return runSliced(grimeWork(width, height, seed, paint, perMetre));
  return remember(`grime:${key}:${width}:${height}:${seed}:${perMetre}`, () => runSliced(grimeWork(width, height, seed, paint, perMetre)), canvasCodec);
}
function* grimeWork(width: number, height: number, seed: number, paint?: GrimePaint, perMetre = 40): Work<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * perMetre); canvas.height = Math.round(height * perMetre);
  const context = canvas.getContext('2d')!;
  // Broad stains: the stone is never evenly clean.
  const n = noise(seed);
  const image = context.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
    if (x === 0) yield;
    const v = 128 + (n(x / perMetre * .45, y / perMetre * .45, 4) - .5) * 70 + (n(x / perMetre * 2.2 + 40, y / perMetre * 2.2, 3) - .5) * 26;
    const i = (y * canvas.width + x) * 4;
    image.data[i] = v; image.data[i + 1] = v * .985; image.data[i + 2] = v * .97; image.data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  paint?.(context, (x, y) => [x * perMetre, (height - y) * perMetre]);
  return canvas;
}

// ---- Geometry ----

const area = (points: Point[]) => points.reduce((sum, [x, y], i) => { const [nx, ny] = points[(i + 1) % points.length]!; return sum + x * ny - nx * y; }, 0) / 2;

/** Drops points that sit on the line between their neighbours. */
function simplify(points: Point[]) {
  const out: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = out[out.length - 1] ?? points[points.length - 1]!, b = points[i]!, c = points[(i + 1) % points.length]!;
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .004) continue;
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(cross) < 1e-5) continue;
    out.push(b);
  }
  return out;
}

/** Breaks the corners and roughens the edges of a contour (counter-clockwise). */
function weather(points: Point[], rand: () => number, chip: number) {
  const chipped: Point[] = [];
  const count = points.length;
  for (let i = 0; i < count; i++) {
    const p = points[i]!, prev = points[(i + count - 1) % count]!, next = points[(i + 1) % count]!;
    const a: Point = [prev[0] - p[0], prev[1] - p[1]], b: Point = [next[0] - p[0], next[1] - p[1]];
    const la = Math.hypot(...a), lb = Math.hypot(...b);
    const turn = Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (la * lb))));
    // Only outer corners break; a cut is never shorter than the bevel can follow.
    const convex = a[0] * b[1] - a[1] * b[0] < 0;
    if (convex && turn < 2.4 && rand() < chip) {
      const c = .028 + rand() * .07;
      const ca = Math.min(c * (.6 + rand() * .7), la * .4), cb = Math.min(c * (.6 + rand() * .7), lb * .4);
      chipped.push([p[0] + a[0] / la * ca, p[1] + a[1] / la * ca]);
      if (c > .06) chipped.push([p[0] + (a[0] / la * ca + b[0] / lb * cb) * (.5 + rand() * .2), p[1] + (a[1] / la * ca + b[1] / lb * cb) * (.5 + rand() * .2)]);
      chipped.push([p[0] + b[0] / lb * cb, p[1] + b[1] / lb * cb]);
    } else chipped.push(p);
  }
  // Edges split in short spans, each point pushed in a little: no edge is a ruled line.
  const rough: Point[] = [];
  for (let i = 0; i < chipped.length; i++) {
    const p = chipped[i]!, q = chipped[(i + 1) % chipped.length]!;
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const spans = Math.max(1, Math.round(length / .13));
    const inward: Point = [-(q[1] - p[1]) / length, (q[0] - p[0]) / length];
    rough.push(p);
    for (let k = 1; k < spans; k++) {
      const t = k / spans, push = rand() * rand() * .014;
      rough.push([p[0] + (q[0] - p[0]) * t + inward[0] * push, p[1] + (q[1] - p[1]) * t + inward[1] * push]);
    }
  }
  return rough;
}

export type BlockOptions = { depth: number, bevel?: number, chip?: number, tint?: number, cavity?: number, metres?: number };

/**
 * One stone: a contour (x, y in metres) extruded along z from 0 (back) to `depth` (face), its
 * face inset by a bevel, coloured: its own tone, edges worn light, sides dark down into the joint.
 */
export function stoneBlock(contour: Point[], options: BlockOptions, rand: () => number) {
  let points = simplify(contour);
  if (area(points) < 0) points = points.reverse();
  points = weather(points, rand, options.chip ?? .4);
  const bevel = options.bevel ?? .014, depth = options.depth;
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth: depth - 2 * bevel, steps: 1, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2,
  });
  geometry.translate(0, 0, bevel);
  geometry.clearGroups();
  // Each block shows another part of the stone.
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute, metres = options.metres ?? 2.4;
  const ou = rand() * metres, ov = rand() * metres;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + ou, uv.getY(i) + ov);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const colours = new Float32Array(position.count * 3);
  const spread = options.tint ?? .16, cavity = options.cavity ?? .12;
  const lum = 1 + (rand() - .5) * 2 * spread, warmth = (rand() - .5) * .14;
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    let k: number;
    if (z >= depth - 1e-4) k = 1;
    else if (z > depth - bevel * 1.05) k = 1.1 + rand() * .22;
    else k = .22 + .78 * THREE.MathUtils.smoothstep(z, depth - bevel - cavity, depth - bevel);
    colours.set([lum * k * (1 + warmth), lum * k, lum * k * (1 - warmth)], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/**
 * What is left of the rectangle [x0, x1] × [yb, yt] once the region under `floorOf(x)` is taken
 * out (a doorway, an arch, a medallion: anything that rises from below). `breaks` are the x where
 * `floorOf` jumps.
 */
function clipBelow(x0: number, x1: number, yb: number, yt: number, floorOf: (x: number) => number, breaks: number[]) {
  const g = (x: number) => Math.max(yb, floorOf(x));
  const xs = [x0, x1];
  for (let x = Math.ceil(x0 / .03) * .03; x < x1; x += .03) xs.push(x);
  for (const b of breaks) for (const e of [-1e-4, 1e-4]) if (b + e > x0 && b + e < x1) xs.push(b + e);
  xs.sort((a, b) => a - b);
  if (xs.every(x => g(x) <= yb)) return [[[x0, yb], [x1, yb], [x1, yt], [x0, yt]] as Point[]];
  const inside = (x: number) => g(x) < yt - 1e-4;
  const all: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    all.push(xs[i]!);
    const a = xs[i]!, b = xs[i + 1];
    if (b === undefined || inside(a) === inside(b)) continue;
    let lo = a, hi = b;
    for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (inside(m) === inside(a)) lo = m; else hi = m; }
    all.push(inside(a) ? lo : hi);
  }
  const pieces: Point[][] = [];
  let run: number[] = [];
  const close = () => {
    if (run.length >= 2 && run[run.length - 1]! - run[0]! > .1) {
      const bottom = run.map(x => [x, g(x)] as Point);
      pieces.push([...bottom, [run[run.length - 1]!, yt], [run[0]!, yt]]);
    }
    run = [];
  };
  for (const x of all) { if (inside(x)) run.push(x); else close(); }
  close();
  return pieces;
}

/**
 * A wall of stone blocks in courses, face at `z`, from y = 0 up to `height`, x across `width`.
 * `floorOf` cuts the blocks around an opening that rises from the ground; `bands` keep a course
 * of the given height free across `clear` (a frieze slab goes there).
 */
type WallOptions = {
  /** Names what `floorOf` cuts: with it, the wall is computed once and kept (buildCache.ts). */
  key?: string,
  width: number, height: number, z: number, seed: number, surface: StoneSurface,
  depth?: number, floorOf?: (x: number) => number, breaks?: number[], bands?: { y: number, height: number, clear: number }[],
};
export const blockWall = (options: WallOptions) => runSync(blockWallWork(options));
/** The same wall, a few blocks at a time. */
export const blockWallAsync = (options: WallOptions) => {
  if (!options.key) return runSliced(blockWallWork(options));
  const { width, height, z, seed, depth, breaks, bands } = options;
  const print = JSON.stringify({ width, height, z, seed, depth, breaks, bands, metres: options.surface.metres });
  return remember(`wall:${options.key}:${print}`, () => runSliced(blockWallWork(options)), geometryCodec).then(geometry => geometry.clone());
};
function* blockWallWork(options: WallOptions): Work<THREE.BufferGeometry> {
  const rand = random(options.seed);
  const { width: W, height: H, z } = options, depth = options.depth ?? .3, joint = .016;
  // Course boundaries, fitted around the bands.
  const courses: { yb: number, yt: number, clear: number }[] = [];
  const bands = [...(options.bands ?? [])].sort((a, b) => a.y - b.y);
  let y = 0;
  const fill = (to: number) => {
    const span = to - y;
    if (span <= .05) return;
    const count = Math.max(1, Math.round(span / .6));
    const weights = Array.from({ length: count }, () => .8 + rand() * .4), total = weights.reduce((a, b) => a + b, 0);
    for (const w of weights) { const h = span * w / total; courses.push({ yb: y, yt: y + h, clear: 0 }); y += h; }
  };
  for (const band of bands) { fill(band.y); courses.push({ yb: band.y, yt: band.y + band.height, clear: band.clear }); y = band.y + band.height; }
  fill(H);
  const geometries: THREE.BufferGeometry[] = [];
  const matrix = new THREE.Matrix4(), rotation = new THREE.Matrix4(), toCentre = new THREE.Matrix4(), back = new THREE.Matrix4();
  for (const course of courses) {
    const spans: [number, number][] = course.clear ? [[-W / 2, -course.clear], [course.clear, W / 2]] : [[-W / 2, W / 2]];
    for (const [from, to] of spans) {
      let x = from - rand() * .7;
      while (x < to) {
        const length = rand() < .12 ? 1.4 + rand() * .4 : .7 + rand() * .65;
        const x0 = Math.max(from, x), x1 = Math.min(to, x + length);
        x += length;
        if (x1 - x0 < .12) continue;
        const pieces = options.floorOf
          ? clipBelow(x0 + joint / 2, x1 - joint / 2, course.yb + joint / 2, course.yt - joint / 2, options.floorOf, options.breaks ?? [])
          : [[[x0 + joint / 2, course.yb + joint / 2], [x1 - joint / 2, course.yb + joint / 2], [x1 - joint / 2, course.yt - joint / 2], [x0 + joint / 2, course.yt - joint / 2]] as Point[]];
        for (const piece of pieces) {
          const geometry = stoneBlock(piece, { depth, metres: options.surface.metres }, rand);
          const cx = (x0 + x1) / 2, cy = (course.yb + course.yt) / 2;
          toCentre.makeTranslation(-cx, -cy, -depth);
          rotation.makeRotationFromEuler(new THREE.Euler((rand() - .5) * .012, (rand() - .5) * .014, (rand() - .5) * .006));
          back.makeTranslation(cx, cy, z + (rand() - .5) * .024);
          matrix.multiplyMatrices(back, rotation).multiply(toCentre);
          geometry.applyMatrix4(matrix);
          geometries.push(geometry);
          yield;
        }
      }
    }
  }
  const merged = mergeGeometries(geometries)!;
  for (const geometry of geometries) geometry.dispose();
  return merged;
}

/**
 * A floor of slabs, top at y = 0, over [x0, x1] × [z0, z1]: rows of irregular slabs, each a hair
 * tilted, some broken in two.
 */
type FloorOptions = { x: [number, number], z: [number, number], seed: number, surface: StoneSurface, thickness?: number, cracked?: number };
const floorPrint = ({ x, z, seed, thickness, cracked, surface }: FloorOptions) => JSON.stringify({ x, z, seed, thickness, cracked, metres: surface.metres });
export const slabFloor = (options: FloorOptions) => runSync(slabFloorWork(options));
/** The same floor, a few slabs at a time. */
export const slabFloorAsync = (options: FloorOptions) =>
  remember(`floor:${floorPrint(options)}`, () => runSliced(slabFloorWork(options)), geometryCodec).then(geometry => geometry.clone());
function* slabFloorWork(options: FloorOptions): Work<THREE.BufferGeometry> {
  const rand = random(options.seed);
  const thickness = options.thickness ?? .12, joint = .02;
  const geometries: THREE.BufferGeometry[] = [];
  const lay = (contour: Point[], cx: number, cz: number, lift = 0) => {
    // Drawn in (x, z); extruded upward.
    const geometry = stoneBlock(contour.map(([x, zz]) => [x, -zz] as Point), { depth: thickness, metres: options.surface.metres, tint: .22, cavity: .08 }, rand);
    geometry.rotateX(-Math.PI / 2);
    const tilt = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((rand() - .5) * .016, 0, (rand() - .5) * .016));
    const matrix = new THREE.Matrix4().makeTranslation(cx, -thickness + (rand() - .5) * .012 + lift, cz).multiply(tilt).multiply(new THREE.Matrix4().makeTranslation(-cx, 0, -cz));
    geometry.applyMatrix4(matrix);
    geometries.push(geometry);
  };
  for (let z = options.z[0]; z < options.z[1];) {
    const rowDepth = .8 + rand() * .55, z0 = z, z1 = Math.min(options.z[1], z + rowDepth);
    z = z1;
    for (let x = options.x[0] - rand() * .8; x < options.x[1];) {
      yield;
      const width = .7 + rand() * .9, x0 = Math.max(options.x[0], x), x1 = Math.min(options.x[1], x + width);
      x += width;
      if (x1 - x0 < .15) continue;
      const a = x0 + joint / 2, b = x1 - joint / 2, c = z0 + joint / 2, d = z1 - joint / 2;
      if (rand() < (options.cracked ?? .16)) {
        // Broken across: a jagged line from one side to the other, the two halves apart.
        const at = c + (d - c) * (.3 + rand() * .4), line: Point[] = [];
        const count = 4 + Math.floor(rand() * 3);
        for (let k = 0; k <= count; k++) line.push([a + (b - a) * k / count, at + (k && k < count ? (rand() - .5) * .16 : (rand() - .5) * .06)]);
        lay([[a, c], [b, c], ...line.slice().reverse().map(([px, pz]) => [px, pz - .004] as Point)], (a + b) / 2, (c + at) / 2);
        lay([...line.map(([px, pz]) => [px, pz + .004] as Point), [b, d] as Point, [a, d] as Point].reverse(), (a + b) / 2, (at + d) / 2, -.006);
      } else lay([[a, c], [b, c], [b, d], [a, d]], (a + b) / 2, (c + d) / 2);
    }
  }
  const merged = mergeGeometries(geometries)!;
  for (const geometry of geometries) geometry.dispose();
  return merged;
}

/** Loose slabs (steps, thresholds): contours in (x, z), each its own top and thickness. */
export function slabs(list: { contour: Point[], top: number, thickness: number }[], seed: number, surface: StoneSurface) {
  const rand = random(seed);
  const geometries = list.map(({ contour, top, thickness }) => {
    const geometry = stoneBlock(contour.map(([x, z]) => [x, -z] as Point), { depth: thickness, metres: surface.metres, tint: .12, cavity: .1, chip: .5 }, rand);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, top - thickness, 0);
    return geometry;
  });
  const merged = mergeGeometries(geometries)!;
  for (const geometry of geometries) geometry.dispose();
  return merged;
}
