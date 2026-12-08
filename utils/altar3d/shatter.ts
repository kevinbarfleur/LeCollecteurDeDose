import polygonClipping, { type MultiPolygon, type Pair, type Ring } from 'polygon-clipping';

// Splits each synthesis piece of the seal into one large slab and smaller chips.
// The chips gather along the inner cuts, where the stone breaks first.

export function seeded(start: number) {
  let seed = start;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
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

export function area(polygons: MultiPolygon) {
  let total = 0;
  for (const [outer, ...holes] of polygons) {
    for (const [index, ring] of [outer, ...holes].entries()) {
      let sum = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      total += Math.abs(sum / 2) * (index ? -1 : 1);
    }
  }
  return total;
}

export function centroid(polygons: MultiPolygon): Pair {
  let x = 0, y = 0, weight = 0;
  for (const [outer] of polygons) {
    for (let i = 0, j = outer.length - 1; i < outer.length; j = i++) {
      const cross = outer[j][0] * outer[i][1] - outer[i][0] * outer[j][1];
      x += (outer[j][0] + outer[i][0]) * cross;
      y += (outer[j][1] + outer[i][1]) * cross;
      weight += cross;
    }
  }
  return weight ? [x / (3 * weight), y / (3 * weight)] : polygons[0][0][0];
}

// The side of the bisector between a and b that is closer to a, as a large quad.
function halfPlane(a: Pair, b: Pair): Ring {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const nx = (b[0] - a[0]) / length, ny = (b[1] - a[1]) / length;
  const tx = -ny, ty = nx, far = 4000;
  return [
    [mx + tx * far, my + ty * far],
    [mx - tx * far, my - ty * far],
    [mx - tx * far - nx * far, my - ty * far - ny * far],
    [mx + tx * far - nx * far, my + ty * far - ny * far],
  ];
}

export interface Chip {
  polygons: MultiPolygon;
  centre: Pair;
  /** Share of the parent piece, from 0 to 1. */
  share: number;
}

export function shatter(piece: MultiPolygon, seed: number, centre: Pair = [180, 225]): Chip[] {
  const random = seeded(seed);
  const middle = centroid(piece);
  const reach = Math.hypot(middle[0] - centre[0], middle[1] - centre[1]);
  const outline = piece[0][0];
  // One seed beyond the middle of the piece keeps a large slab on the outside.
  const seeds: Pair[] = [[centre[0] + (middle[0] - centre[0]) * 1.45, centre[1] + (middle[1] - centre[1]) * 1.45]];
  const wanted = 3 + Math.floor(random() * 3);
  for (let attempt = 0; attempt < 400 && seeds.length < wanted + 1; attempt++) {
    const t = .12 + random() * .8;
    const spread = (random() - .5) * reach * 1.1;
    const dx = (middle[0] - centre[0]) / (reach || 1), dy = (middle[1] - centre[1]) / (reach || 1);
    const point: Pair = [centre[0] + dx * reach * t - dy * spread, centre[1] + dy * reach * t + dx * spread];
    if (!inside(point, outline)) continue;
    if (seeds.some(other => Math.hypot(other[0] - point[0], other[1] - point[1]) < 26)) continue;
    seeds.push(point);
  }
  const total = area(piece);
  return seeds.flatMap((own, i) => {
    let cell: MultiPolygon = piece;
    for (const [j, other] of seeds.entries()) {
      if (i !== j && cell.length) cell = polygonClipping.intersection(cell, [halfPlane(own, other)]);
    }
    const size = area(cell);
    return size > 1 ? [{ polygons: cell, centre: centroid(cell), share: size / total }] : [];
  });
}
