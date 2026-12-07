import * as THREE from 'three';

// The Vaal Orb of the site (public/images/vaal-risitas.png: three laughing faces fused in red) as
// an object in space. The outline of the picture is its silhouette; inside it, the picture is
// swollen into a pebble, thickest where it is farthest from the edge, as a carving in the round:
// the faces bulge on the front, their mirror on the back, the two halves meeting at the outline.
// The geometry is light (it is drawn hundreds of times); the fine relief of the drawing — its
// lines, hollows and folds — comes from a normal map computed from the picture itself.

const IMAGE = '/images/vaal-risitas.png';

function load(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

/** Chamfer distance (in pixels) from each pixel inside the mask to the outside. */
function distance(mask: Uint8Array, w: number, h: number) {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 1e6 : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : d[y * w + x]!;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!d[i]) continue;
    d[i] = Math.min(d[i]!, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (!d[i]) continue;
    d[i] = Math.min(d[i]!, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
  }
  return d;
}

export type VaalOrbModel = { geometry: THREE.BufferGeometry, material: THREE.MeshPhysicalMaterial, radius: number };

let cached: Promise<{ geometry: THREE.BufferGeometry, map: THREE.Texture, normal: THREE.Texture }> | undefined;

/** The model, `size` wide in world units. Shared by every orb of a scene. */
export async function vaalOrbModel(size = .3): Promise<VaalOrbModel> {
  cached ??= build();
  const { geometry, map, normal } = await cached;
  const scaled = geometry.clone();
  scaled.scale(size, size, size);
  const material = new THREE.MeshPhysicalMaterial({
    map, normalMap: normal, normalScale: new THREE.Vector2(1.4, 1.4), roughness: .42, metalness: 0,
    clearcoat: .55, clearcoatRoughness: .25, emissive: 0x3a0504, emissiveIntensity: .5, alphaTest: .3,
  });
  return { geometry: scaled, material, radius: size * .5 };
}

async function build() {
  const image = await load(IMAGE);
  // The picture, read at a working size.
  const W = 240, H = Math.round(240 * image.height / image.width);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(image, 0, 0, W, H);
  const { data } = c.getImageData(0, 0, W, H);
  const mask = new Uint8Array(W * H), lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    mask[i] = data[i * 4 + 3]! > 110 ? 1 : 0;
    lum[i] = (data[i * 4]! * .5 + data[i * 4 + 1]! * .3 + data[i * 4 + 2]! * .2) / 255;
  }
  const dist = distance(mask, W, H);
  let deepest = 0;
  for (const value of dist) deepest = Math.max(deepest, value);
  // The swell: round at the outline, full in the middle; the drawing carves into it a little.
  const height = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (!mask[i]) continue;
    const t = Math.min(1, dist[i]! / (deepest * .85));
    const dome = Math.sqrt(1 - (1 - t) ** 2);
    height[i] = dome + (lum[i]! - .45) * .14 * Math.min(1, t * 3);
  }
  const sample = (x: number, y: number) => {
    const ix = Math.max(0, Math.min(W - 1, Math.round(x))), iy = Math.max(0, Math.min(H - 1, Math.round(y)));
    return height[iy * W + ix]!;
  };
  const inside = (x: number, y: number) => {
    const ix = Math.round(x), iy = Math.round(y);
    return ix >= 0 && iy >= 0 && ix < W && iy < H && mask[iy * W + ix] === 1;
  };

  // The normal map of the fine relief, from the same heights.
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = W; normalCanvas.height = H;
  const nc = normalCanvas.getContext('2d')!;
  const normals = nc.createImageData(W, H);
  const strength = 4;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength, dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
    const n = new THREE.Vector3(-dx, dy, 1).normalize();
    normals.data.set([(n.x * .5 + .5) * 255, (n.y * .5 + .5) * 255, (n.z * .5 + .5) * 255, 255], (y * W + x) * 4);
  }
  nc.putImageData(normals, 0, 0);

  // The light geometry: a grid over the picture, front and back halves meeting at the outline.
  const GX = 46, GY = Math.round(46 * H / W);
  const depth = .34;
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const index = new Map<string, number>();
  const vertex = (gx: number, gy: number, side: 1 | -1) => {
    const key = `${gx}:${gy}:${side}`;
    const known = index.get(key);
    if (known !== undefined) return known;
    const px = gx / GX * (W - 1), py = gy / GY * (H - 1);
    // On the outline the two halves meet: no thickness there.
    const edge = !inside(px - W / GX, py) || !inside(px + W / GX, py) || !inside(px, py - H / GY) || !inside(px, py + H / GY);
    const z = edge ? 0 : sample(px, py) * depth * side;
    positions.push(px / (W - 1) - .5, (.5 - py / (H - 1)) * H / W, z);
    uvs.push(side > 0 ? px / (W - 1) : 1 - px / (W - 1), 1 - py / (H - 1));
    index.set(key, positions.length / 3 - 1);
    return positions.length / 3 - 1;
  };
  for (let gy = 0; gy < GY; gy++) for (let gx = 0; gx < GX; gx++) {
    const corners = [[gx, gy], [gx + 1, gy], [gx, gy + 1], [gx + 1, gy + 1]] as const;
    if (!corners.every(([x, y]) => inside(x / GX * (W - 1), y / GY * (H - 1)))) continue;
    for (const side of [1, -1] as const) {
      const [a, b, cc, d] = corners.map(([x, y]) => vertex(x, y, side)) as [number, number, number, number];
      if (side > 0) indices.push(a, cc, b, b, cc, d); else indices.push(a, b, cc, b, d, cc);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.center();

  // The back shows the picture mirrored: a texture flipped once, shared.
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;
  const normal = new THREE.CanvasTexture(normalCanvas);
  normal.colorSpace = THREE.NoColorSpace;
  return { geometry, map, normal };
}
