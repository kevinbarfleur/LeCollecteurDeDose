import * as THREE from 'three';
import type { MultiPolygon, Pair, Ring } from 'polygon-clipping';
import { breathe, slicer } from './signals';

// The stone is a real height field generated in code from the seal's drawing:
// a rounded worn edge, carved engraving, a bevelled socket and cut sigils.
// The same heights drive the geometry, the normals, the occlusion and the shadows.
// The work is sliced: the page keeps moving while the stone is cut (no frozen frames).

export const MAP_WIDTH = 720;
export const MAP_HEIGHT = 900;
const TEXEL = 360 / MAP_WIDTH; // SVG units per texel.

function canvas(width = MAP_WIDTH, height = MAP_HEIGHT) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  // Every map is read back: kept on the CPU, reading it is cheap.
  element.getContext('2d', { willReadFrequently: true });
  return element;
}

function lumaOf(source: HTMLCanvasElement) {
  const { data } = source.getContext('2d')!.getImageData(0, 0, source.width, source.height);
  const values = new Float32Array(source.width * source.height);
  for (let i = 0; i < values.length; i++) values[i] = data[i * 4] / 255;
  return values;
}

function blurred(values: Float32Array, radius: number, scale = 1) {
  const input = canvas();
  const context = input.getContext('2d')!;
  const image = context.createImageData(MAP_WIDTH, MAP_HEIGHT);
  for (let i = 0; i < values.length; i++) {
    const v = Math.max(0, Math.min(255, values[i] / scale * 255));
    image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = v;
    image.data[i * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  const output = canvas();
  const blur = output.getContext('2d')!;
  blur.filter = `blur(${radius}px)`;
  blur.drawImage(input, 0, 0);
  const result = lumaOf(output);
  if (scale !== 1) for (let i = 0; i < result.length; i++) result[i] *= scale;
  return result;
}

export function noise(seed: number) {
  const table = new Uint8Array(512);
  let state = seed;
  for (let i = 0; i < 256; i++) table[i] = i;
  for (let i = 255; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [table[i], table[j]] = [table[j], table[i]];
  }
  for (let i = 0; i < 256; i++) table[i + 256] = table[i];
  const hash = (x: number, y: number) => table[(table[x & 255] + y) & 255] / 255;
  const fade = (t: number) => t * t * (3 - 2 * t);
  const value = (x: number, y: number) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = fade(x - ix), fy = fade(y - iy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (x: number, y: number, octaves = 1) => {
    let total = 0, weight = .5, norm = 0;
    for (let o = 0; o < octaves; o++) {
      total += value(x, y) * weight;
      norm += weight;
      x = x * 2.03 + 17.1;
      y = y * 2.03 + 3.7;
      weight *= .5;
    }
    return total / norm;
  };
}

export function inside([x, y]: Pair, ring: Ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

export function edgeDistance([x, y]: Pair, ring: Ring) {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const ex = x - ax - dx * t, ey = y - ay - dy * t, d2 = ex * ex + ey * ey;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/** Whether a point lies within `limit` of the edge of a ring (stops at the first edge that is). */
export function nearEdge([x, y]: Pair, ring: Ring, limit: number) {
  const limit2 = limit * limit;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    // Far from the box of the segment: not this one.
    if (x < Math.min(ax, bx) - limit || x > Math.max(ax, bx) + limit || y < Math.min(ay, by) - limit || y > Math.max(ay, by) + limit) continue;
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const ex = x - ax - dx * t, ey = y - ay - dy * t;
    if (ex * ex + ey * ey <= limit2) return true;
  }
  return false;
}

/**
 * `nearEdge` for many points against the same ring: the same answer, point for point, but each
 * point tests only the edges that pass by it. The edges are filed by cells of a grid over the ring,
 * each in every cell its box (grown by `limit`) touches; a point then runs `nearEdge`'s own tests on
 * the edges of its cell. Every edge `nearEdge` would accept is in that cell, and a yes from any edge
 * is the answer whatever the order. Measured December 11, 2026: tagging the walls of the Altar's
 * seal (`seal3d.ts`) tested every vertex against every edge of the slab, more than a second and a
 * half of the main thread on a slowed-down machine, in one go.
 */
export function nearEdgeIndex(ring: Ring, limit: number) {
  const { minX, minY, maxX, maxY } = boundsOf([ring]);
  const size = Math.max(limit * 4, Math.hypot(maxX - minX, maxY - minY) / 64, 1e-6);
  const columns = Math.max(1, Math.ceil((maxX - minX + 2 * limit) / size));
  const rows = Math.max(1, Math.ceil((maxY - minY + 2 * limit) / size));
  const left = minX - limit, top = minY - limit;
  const cells: number[][] = Array.from({ length: columns * rows }, () => []);
  const column = (x: number) => Math.min(columns - 1, Math.max(0, Math.floor((x - left) / size)));
  const row = (y: number) => Math.min(rows - 1, Math.max(0, Math.floor((y - top) / size)));
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    const c0 = column(Math.min(ax, bx) - limit), c1 = column(Math.max(ax, bx) + limit);
    const r0 = row(Math.min(ay, by) - limit), r1 = row(Math.max(ay, by) + limit);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells[r * columns + c].push(i);
  }
  const limit2 = limit * limit;
  return ([x, y]: Pair) => {
    // Outside the grid, no edge's grown box reaches the point.
    if (x < left || x > maxX + limit || y < top || y > maxY + limit) return false;
    for (const i of cells[row(y) * columns + column(x)]) {
      const [ax, ay] = ring[i === 0 ? ring.length - 1 : i - 1], [bx, by] = ring[i];
      if (x < Math.min(ax, bx) - limit || x > Math.max(ax, bx) + limit || y < Math.min(ay, by) - limit || y > Math.max(ay, by) + limit) continue;
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      const ex = x - ax - dx * t, ey = y - ay - dy * t;
      if (ex * ex + ey * ey <= limit2) return true;
    }
    return false;
  };
}

/**
 * Where the edges of rings cross the horizontal line `y`, sorted: a point of that line is inside
 * (the same even-odd rule as `inside`) where an odd number of crossings lie at or before it.
 */
function crossingsAt(rings: Ring[], y: number, out: number[] = []) {
  out.length = 0;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y)) out.push((xj - xi) * (y - yi) / (yj - yi) + xi);
    }
  }
  return out.sort((a, b) => a - b);
}

/** Walks a row from left to right: `at(x)` says whether x is inside, for x never decreasing. */
function rowWalker(crossings: number[]) {
  let k = 0;
  return (x: number) => {
    while (k < crossings.length && crossings[k] <= x) k++;
    return k % 2 === 1;
  };
}

export function boundsOf(rings: Ring[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const ring of rings) for (const [x, y] of ring) {
    minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

function tracePath(context: CanvasRenderingContext2D, ring: Ring) {
  context.beginPath();
  ring.forEach(([x, y], i) => i ? context.lineTo(x / TEXEL, y / TEXEL) : context.moveTo(x / TEXEL, y / TEXEL));
  context.closePath();
}

export interface Sigil {
  /** Outer plate, inner plate and central stone of the sigil, in SVG units. */
  rings: [Ring, Ring, Ring];
  centre: Pair;
}

export interface ReliefInputs {
  face: HTMLCanvasElement;
  plate: Ring;
  rim?: Ring;
  floor?: Ring;
  sigils: Sigil[];
  grooves: HTMLCanvasElement;
  inlay: HTMLCanvasElement;
  cracks: HTMLCanvasElement;
  top: number;
  floorHeight: number;
  gem: number;
}

export async function buildRelief({ face, plate, rim, floor, sigils, grooves, inlay, cracks, top, floorHeight, gem }: ReliefInputs) {
  const pace = slicer();
  const mask = canvas();
  const maskContext = mask.getContext('2d')!;
  maskContext.fillStyle = '#000';
  maskContext.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  maskContext.fillStyle = '#fff';
  tracePath(maskContext, plate);
  maskContext.fill();

  const edge = blurred(lumaOf(mask), 9);
  await breathe();
  const groove = blurred(lumaOf(grooves), .7);
  await breathe();
  const bronze = lumaOf(inlay);
  await breathe();
  const crack = blurred(lumaOf(cracks), .5);
  await breathe();
  const broad = noise(11), grain = noise(29), pits = noise(53), chips = noise(97);
  const bevel = 11;

  const height = new Float32Array(MAP_WIDTH * MAP_HEIGHT);
  const grainShade = new Float32Array(height.length);
  const gemMask = new Float32Array(height.length);
  for (let y = 0; y < MAP_HEIGHT; y++) {
    await pace();
    for (let x = 0; x < MAP_WIDTH; x++) {
      const i = y * MAP_WIDTH + x;
      const ramp = Math.max(0, Math.min(1, (edge[i] - .5) / .47));
      // Rounded edge, worn unevenly: a quarter circle eaten by a coarse noise.
      const worn = ramp * (.86 + chips(x / 22, y / 22, 2) * .28);
      const profile = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, worn)) ** 2));
      const large = broad(x / 120, y / 120, 4), fine = grain(x / 8, y / 8, 3);
      const pit = Math.max(0, (pits(x / 3, y / 3) - .8) / .2);
      height[i] = top - bevel * (1 - profile) + ((large - .5) * 1.8 + (fine - .5) * .5 - pit * .6) * ramp
        - groove[i] * 2.2 + bronze[i] * 1.4 - crack[i] * 1.8;
      grainShade[i] = (large - .5) * .5 + (fine - .5) * .5 - pit * .5;
    }
  }

  // The socket: a bevel from the rim down to a flat floor.
  if (rim && floor) {
    const box = boundsOf([rim]);
    const rimCrossings: number[] = [], floorCrossings: number[] = [];
    for (let y = Math.floor(box.minY / TEXEL); y <= Math.ceil(box.maxY / TEXEL); y++) {
      await pace();
      const inRim = rowWalker(crossingsAt([rim], (y + .5) * TEXEL, rimCrossings));
      const inFloor = rowWalker(crossingsAt([floor], (y + .5) * TEXEL, floorCrossings));
      for (let x = Math.floor(box.minX / TEXEL); x <= Math.ceil(box.maxX / TEXEL); x++) {
        const point: Pair = [(x + .5) * TEXEL, (y + .5) * TEXEL];
        const withinFloor = inFloor(point[0]);
        if (!inRim(point[0])) continue;
        const i = y * MAP_WIDTH + x;
        if (withinFloor) {
          height[i] = floorHeight + (grain(x / 8, y / 8, 2) - .5) * .25 - crack[i] * 1.2;
          continue;
        }
        const fromFloor = edgeDistance(point, floor), fromRim = edgeDistance(point, rim);
        const t = fromFloor / (fromFloor + fromRim || 1);
        height[i] = floorHeight + (top - floorHeight) * Math.pow(t, .8);
      }
    }
  }

  // Sigils: a raised plate, a second step, and a faceted stone in the middle.
  for (const sigil of sigils) {
    const box = boundsOf([sigil.rings[0]]);
    const rows = sigil.rings.map(() => [] as number[]);
    for (let y = Math.floor(box.minY / TEXEL) - 1; y <= Math.ceil(box.maxY / TEXEL) + 1; y++) {
      await pace();
      const [in0, in1, in2] = sigil.rings.map((ring, k) => rowWalker(crossingsAt([ring], (y + .5) * TEXEL, rows[k])));
      for (let x = Math.floor(box.minX / TEXEL) - 1; x <= Math.ceil(box.maxX / TEXEL) + 1; x++) {
        const point: Pair = [(x + .5) * TEXEL, (y + .5) * TEXEL];
        // Every walker steps along the row, whether or not the point is kept.
        const within = [in0!(point[0]), in1!(point[0]), in2!(point[0])];
        if (!within[0]) continue;
        const i = y * MAP_WIDTH + x;
        let lift = Math.min(1, edgeDistance(point, sigil.rings[0]) / 1.4) * gem * .55;
        if (within[1]) lift += Math.min(1, edgeDistance(point, sigil.rings[1]) / 1.1) * gem * .3;
        if (within[2]) {
          lift += Math.min(2.4, edgeDistance(point, sigil.rings[2])) * .7;
          gemMask[i] = 1;
        }
        height[i] = Math.max(height[i], top + lift);
      }
    }
  }

  const max = top + gem + 4;

  // Normals from the true slopes: one texel is TEXEL SVG units wide.
  const normal = canvas();
  const normalContext = normal.getContext('2d')!;
  const normalImage = normalContext.createImageData(MAP_WIDTH, MAP_HEIGHT);
  for (let y = 0; y < MAP_HEIGHT; y++) {
    await pace();
    for (let x = 0; x < MAP_WIDTH; x++) {
      const i = y * MAP_WIDTH + x;
      const left = height[i - (x > 0 ? 1 : 0)], right = height[i + (x < MAP_WIDTH - 1 ? 1 : 0)];
      const up = height[i - (y > 0 ? MAP_WIDTH : 0)], down = height[i + (y < MAP_HEIGHT - 1 ? MAP_WIDTH : 0)];
      // Texture v grows upwards in the image, so the slope along v is "up" minus "down".
      let nx = (left - right) / (2 * TEXEL), ny = (down - up) / (2 * TEXEL), nz = 1;
      const length = Math.hypot(nx, ny, nz);
      nx /= length; ny /= length; nz /= length;
      normalImage.data.set([(nx * .5 + .5) * 255, (ny * .5 + .5) * 255, (nz * .5 + .5) * 255, 255], i * 4);
    }
  }
  normalContext.putImageData(normalImage, 0, 0);

  // Occlusion, roughness and metalness in r, g and b, as Three.js reads them.
  await breathe();
  const soft = blurred(height, 7, max);
  await breathe();
  const surface = canvas();
  const surfaceContext = surface.getContext('2d')!;
  const surfaceImage = surfaceContext.createImageData(MAP_WIDTH, MAP_HEIGHT);
  const shade = canvas();
  const shadeContext = shade.getContext('2d')!;
  const shadeImage = shadeContext.createImageData(MAP_WIDTH, MAP_HEIGHT);
  for (let i = 0; i < height.length; i++) {
    if (i % MAP_WIDTH === 0) await pace();
    const metal = Math.min(1, bronze[i] * 1.5) * (1 - gemMask[i]);
    const cavity = Math.max(0, Math.min(1, (soft[i] - height[i]) / 3)) * (1 - metal);
    const roughness = (1 - metal) * (.88 + groove[i] * .08) + metal * .4;
    surfaceImage.data.set([(1 - cavity * .85) * 255, roughness * 255, metal * 70, 255], i * 4);
    // Multiply layer: grain and dirt in the hollows, never lighter than the drawing.
    const value = Math.max(0, Math.min(1, 1 - cavity * .55 + grainShade[i] * .22 * (1 - metal) - .08 * (1 - metal)));
    shadeImage.data.set([value * 255, value * 252, value * 248, 255], i * 4);
  }
  surfaceContext.putImageData(surfaceImage, 0, 0);
  shadeContext.putImageData(shadeImage, 0, 0);

  const colour = canvas(face.width, face.height);
  const colourContext = colour.getContext('2d')!;
  colourContext.drawImage(face, 0, 0);
  colourContext.globalCompositeOperation = 'multiply';
  colourContext.drawImage(shade, 0, 0, face.width, face.height);
  colourContext.globalCompositeOperation = 'destination-in';
  colourContext.drawImage(face, 0, 0);

  // Heights for the vertex shader, as half floats. DataTexture rows start at the bottom.
  const encoded = new Uint16Array(height.length);
  for (let y = 0; y < MAP_HEIGHT; y++) {
    await pace();
    for (let x = 0; x < MAP_WIDTH; x++) encoded[(MAP_HEIGHT - 1 - y) * MAP_WIDTH + x] = THREE.DataUtils.toHalfFloat(height[y * MAP_WIDTH + x] / max);
  }
  // Light sources painted on the stone: the sigil stones (red) and the bronze inlay (green).
  const glow = canvas();
  const glowContext = glow.getContext('2d')!;
  const glowImage = glowContext.createImageData(MAP_WIDTH, MAP_HEIGHT);
  await breathe();
  for (let i = 0; i < height.length; i++) glowImage.data.set([gemMask[i] * 255, bronze[i] * 255, 0, 255], i * 4);
  glowContext.putImageData(glowImage, 0, 0);

  const sample = (svgX: number, svgY: number) => {
    const fx = Math.max(0, Math.min(MAP_WIDTH - 1.001, svgX / TEXEL - .5));
    const fy = Math.max(0, Math.min(MAP_HEIGHT - 1.001, svgY / TEXEL - .5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const i = y0 * MAP_WIDTH + x0;
    const a = height[i], b = height[i + 1], c = height[i + MAP_WIDTH], d = height[i + MAP_WIDTH + 1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };

  return { colour, normal, surface, glow, heights: encoded, max, sample };
}

/**
 * Which piece owns each texel: red for the six corruption shards, green for the synthesis chips.
 * Texel centres are tested against the exact polygons, so neighbours never overlap nor leave a gap.
 * Row by row: where the edges of a polygon (its outline and its holes) cross the row of texel
 * centres, sorted, bound the spans inside it (the same even-odd rule as `inside`, without testing
 * every texel against every edge).
 */
export async function partMap(shards: MultiPolygon[], chips: MultiPolygon[]) {
  const pace = slicer();
  const data = new Uint8Array(MAP_WIDTH * MAP_HEIGHT * 4);
  const crossings: number[] = [];
  const paint = async (parts: MultiPolygon[], channel: number) => {
    for (const [index, polygons] of parts.entries()) {
      const box = boundsOf(polygons.map(polygon => polygon[0]));
      for (let y = Math.max(0, Math.floor(box.minY / TEXEL)); y <= Math.min(MAP_HEIGHT - 1, Math.ceil(box.maxY / TEXEL)); y++) {
        await pace();
        const py = (y + .5) * TEXEL, row = (MAP_HEIGHT - 1 - y) * MAP_WIDTH;
        for (const polygon of polygons) {
          crossings.length = 0;
          for (const ring of polygon) {
            for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
              const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
              if ((yi > py) !== (yj > py)) crossings.push((xj - xi) * (py - yi) / (yj - yi) + xi);
            }
          }
          crossings.sort((a, b) => a - b);
          for (let k = 0; k + 1 < crossings.length; k += 2) {
            // Texel centres (x + .5) * TEXEL in [from, to).
            const first = Math.max(0, Math.ceil(crossings[k]! / TEXEL - .5));
            const last = Math.min(MAP_WIDTH - 1, Math.ceil(crossings[k + 1]! / TEXEL - .5) - 1);
            for (let x = first; x <= last; x++) data[(row + x) * 4 + channel] = index + 1;
          }
        }
      }
    }
  };
  await paint(shards, 0);
  await paint(chips, 1);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return data;
}

/** A small tiling stone texture for the sides of the slab and the dust. */
export function sideStone(size = 256) {
  const broad = noise(71), fine = noise(83);
  const colour = canvas(size, size);
  const bump = canvas(size, size);
  const colourContext = colour.getContext('2d')!;
  const bumpContext = bump.getContext('2d')!;
  const colourImage = colourContext.createImageData(size, size);
  const bumpImage = bumpContext.createImageData(size, size);
  const periodic = (sample: (x: number, y: number, o?: number) => number, x: number, y: number, period: number, octaves: number) => {
    const u = x / size, v = y / size;
    const a = sample(u * period, v * period, octaves), b = sample((u - 1) * period, v * period, octaves);
    const c = sample(u * period, (v - 1) * period, octaves), d = sample((u - 1) * period, (v - 1) * period, octaves);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const strata = Math.sin(y / size * Math.PI * 10 + periodic(broad, x, y, 4, 3) * 5) * .5 + .5;
      const h = periodic(broad, x, y, 5, 4) * .6 + periodic(fine, x, y, 24, 2) * .3 + strata * .1;
      const shade = 30 + h * 38;
      colourImage.data.set([shade * 1.2, shade * .92, shade * .84, 255], i * 4);
      bumpImage.data.set([h * 255, h * 255, h * 255, 255], i * 4);
    }
  }
  colourContext.putImageData(colourImage, 0, 0);
  bumpContext.putImageData(bumpImage, 0, 0);
  return { colour, bump };
}
