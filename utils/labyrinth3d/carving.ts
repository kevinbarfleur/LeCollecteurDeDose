import * as THREE from 'three';
import { noise } from '~/utils/altar3d/stoneMaps';
import { runSliced, runSync } from '~/utils/cooperative';
import { decodeCanvas, encodeCanvas, fingerprint, keep, recall, remember, type Codec } from '~/utils/labyrinth3d/buildCache';

/** What a carving computes (its maps and its heights), as kept by utils/labyrinth3d/buildCache.ts. */
type Engraved = { colour: HTMLCanvasElement, normal: HTMLCanvasElement, surface: HTMLCanvasElement, glow: HTMLCanvasElement, heights: Float32Array, max: number };
const engravedCodec: Codec<Engraved> = {
  async encode(value) {
    const [colour, normal, surface, glow] = await Promise.all([value.colour, value.normal, value.surface, value.glow].map(encodeCanvas));
    return { colour, normal, surface, glow, heights: value.heights, max: value.max };
  },
  async decode(stored) {
    const value = stored as { colour: Blob, normal: Blob, surface: Blob, glow: Blob, heights: Float32Array, max: number };
    const [colour, normal, surface, glow] = await Promise.all([value.colour, value.normal, value.surface, value.glow].map(decodeCanvas));
    return { colour: colour!, normal: normal!, surface: surface!, glow: glow!, heights: value.heights, max: value.max };
  },
};

// The engraver of the Labyrinth: the same craft as the 3D Altar (utils/altar3d/stoneMaps.ts),
// for any carved surface. A piece is drawn once with a few gestures — raised plates, sunk
// panels, engraved lines inlaid with bronze, gems, cracks, inscriptions — and the engraver
// turns the drawing into a real height field, then into the maps of a physical material:
// colour (stone painted, dirt in the hollows), normals, occlusion, roughness, metal, glow.
//
// Coordinates are in "drawing units": the canvas is `width × height` units, `resolution`
// texels per unit. Heights are in drawing units too.

export type Palette = {
  dark: string, mid: string, light: string, edge: string,
  warm: string, inlay: [string, string, string], groove: string, gem: string,
}

/** The palette of the 3D Altar: warm obsidian, brown bevels, patinated bronze, ember gems. */
export const altarPalette: Palette = {
  dark: '#251b18', mid: '#3d2e27', light: '#5e483b', edge: '#7a5e4a',
  warm: '#ad7552', inlay: ['#af8863', '#79503b', '#886445'], groove: '#0c0809', gem: '#c4683f',
};

type Layer = 'mask' | 'lift' | 'sink' | 'groove' | 'inlay' | 'gem' | 'crack' | 'wear';

export function createEngraver(width: number, height: number, options: { resolution?: number, seed?: number, palette?: Palette, top?: number } = {}) {
  const resolution = options.resolution ?? 128;
  const W = Math.round(width * resolution), H = Math.round(height * resolution);
  const palette = options.palette ?? altarPalette;
  const seed = options.seed ?? 7;
  const layers = {} as Record<Layer, HTMLCanvasElement>;
  const contexts = {} as Record<Layer, CanvasRenderingContext2D>;
  for (const name of ['mask', 'lift', 'sink', 'groove', 'inlay', 'gem', 'crack', 'wear'] as Layer[]) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#000';
    context.fillRect(0, 0, W, H);
    context.scale(resolution, resolution);
    context.lineCap = 'round';
    context.lineJoin = 'bevel';
    layers[name] = canvas;
    contexts[name] = context;
  }
  // The painted face, drawn above the procedural stone.
  const paint = document.createElement('canvas');
  paint.width = W; paint.height = H;
  const paintContext = paint.getContext('2d')!;
  paintContext.scale(resolution, resolution);
  paintContext.lineCap = 'round';
  paintContext.lineJoin = 'bevel';

  const grey = (value: number) => { const v = Math.round(Math.max(0, Math.min(1, value)) * 255); return `rgb(${v},${v},${v})`; };
  const fill = (layer: Layer, path: Path2D, value = 1, mode: GlobalCompositeOperation = 'lighter') => {
    const c = contexts[layer];
    c.save(); c.globalCompositeOperation = mode; c.fillStyle = grey(value); c.fill(path); c.restore();
  };
  const stroke = (layer: Layer, path: Path2D, widthUnits: number, value = 1) => {
    const c = contexts[layer];
    c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = grey(value); c.lineWidth = widthUnits; c.stroke(path); c.restore();
  };

  const api = {
    width, height, resolution, palette,
    /** The silhouette of the piece: everything outside is cut away. */
    shape(path: Path2D) { fill('mask', path); },
    /** A raised plate (height in units), with its own bevel. */
    plate(path: Path2D, lift: number) { fill('lift', path, lift / 16); },
    /** A sunk panel. */
    socket(path: Path2D, depth: number) { fill('sink', path, depth / 16); },
    /** An engraved line, inlaid with bronze (the Altar's inscriptions). */
    engrave(path: Path2D, widthUnits: number, bronze = true) {
      stroke('groove', path, widthUnits * 2.4);
      if (bronze) stroke('inlay', path, widthUnits);
    },
    /** A carved line without metal. */
    line(path: Path2D, widthUnits: number) { stroke('groove', path, widthUnits); },
    /** Inscribed letters (a font of carved glyphs), inlaid. */
    text(value: string, x: number, y: number, size: number, options: { angle?: number, align?: CanvasTextAlign, bronze?: boolean, font?: string } = {}) {
      for (const layer of (options.bronze === false ? ['groove'] : ['groove', 'inlay']) as Layer[]) {
        const c = contexts[layer];
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.translate(x, y);
        if (options.angle) c.rotate(options.angle);
        c.font = `${options.font ?? '700'} ${size}px Cinzel, Georgia, serif`;
        c.textAlign = options.align ?? 'center';
        c.textBaseline = 'middle';
        if (layer === 'groove') { c.strokeStyle = '#fff'; c.lineWidth = size * .12; c.strokeText(value, 0, 0); }
        c.fillStyle = '#fff';
        c.fillText(value, 0, 0);
        c.restore();
      }
    },
    /** An engraved line that glows (runes): carved, then lit by the glow map. */
    glowLine(path: Path2D, widthUnits: number) {
      stroke('groove', path, widthUnits * 2);
      stroke('gem', path, widthUnits);
    },
    /** A gem set in the stone (lit by the glow map). */
    gem(path: Path2D) { fill('gem', path); fill('lift', path, .25); },
    crack(path: Path2D, widthUnits = .012) { stroke('crack', path, widthUnits); },
    /** Extra wear on an area (chipped, darker). */
    wear(path: Path2D, amount = 1) { fill('wear', path, amount); },
    /** Paint directly on the colour (for washes, stains, tints). */
    get colour() { return paintContext; },
    /** The maps, computed at once (holds the page while it works). */
    build: () => {
      const key = engravingKey();
      const known = recall<Engraved>(key);
      if (known) return finish(known);
      const raw = runSync(compute());
      keep(key, raw);
      return finish(raw);
    },
    /** The maps, computed a slice at a time: the page keeps drawing meanwhile. */
    buildAsync: async () => finish(await remember(engravingKey(), () => runSliced(compute()), engravedCodec)),
  };

  function luma(canvas: HTMLCanvasElement) {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, W, H);
    const values = new Float32Array(W * H);
    for (let i = 0; i < values.length; i++) values[i] = data[i * 4]! / 255;
    return values;
  }
  function blur(canvas: HTMLCanvasElement, radius: number) {
    const out = document.createElement('canvas');
    out.width = W; out.height = H;
    const c = out.getContext('2d')!;
    c.filter = `blur(${radius}px)`;
    c.drawImage(canvas, 0, 0);
    return luma(out);
  }
  function blurValues(values: Float32Array, radius: number, max: number) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext('2d')!;
    const image = c.createImageData(W, H);
    for (let i = 0; i < values.length; i++) {
      const v = Math.max(0, Math.min(255, values[i]! / max * 255));
      image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = v; image.data[i * 4 + 3] = 255;
    }
    c.putImageData(image, 0, 0);
    const result = blur(canvas, radius);
    for (let i = 0; i < result.length; i++) result[i]! *= max;
    return result;
  }
  const hex = (value: string) => { const n = parseInt(value.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

  /**
   * The fingerprint of the carving: its size and its settings, and every pixel of what was drawn on
   * it. The same drawing always gives the same maps: they are computed once (buildCache.ts).
   */
  function engravingKey() {
    const print = fingerprint().text(JSON.stringify({ W, H, resolution, seed, palette, top: options.top ?? 8 }));
    for (const canvas of Object.values(layers)) print.canvas(canvas);
    return `engraving:${print.canvas(paint).value}`;
  }

  function* compute(): Generator<void, Engraved, void> {
    const px = resolution / 100; // Blur radii are tuned at 100 texels per unit.
    const top = options.top ?? 8;
    const mask = blur(layers.mask, 4 * px + .5);
    yield;
    const lift = blur(layers.lift, 1.2 * px + .5);
    yield;
    const sink = blur(layers.sink, 1.6 * px + .5);
    yield;
    const groove = blur(layers.groove, .6 * px + .3), inlay = luma(layers.inlay);
    yield;
    const gem = blur(layers.gem, .8 * px + .3), crack = blur(layers.crack, .5 * px + .3);
    yield;
    const wear = blur(layers.wear, 3 * px + .5);
    yield;
    const broad = noise(seed + 11), grain = noise(seed + 29), pits = noise(seed + 53), chips = noise(seed + 97);
    const heights = new Float32Array(W * H);
    const shadeNoise = new Float32Array(W * H);
    const f = 100 / resolution;
    for (let y = 0; y < H; y++) {
      yield;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const ramp = Math.max(0, Math.min(1, (mask[i]! - .5) / .47));
        const worn = ramp * (.86 + chips(x * f / 22, y * f / 22, 2) * .28);
        const profile = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, worn)) ** 2));
        const large = broad(x * f / 120, y * f / 120, 4), fine = grain(x * f / 8, y * f / 8, 3);
        const pit = Math.max(0, (pits(x * f / 3, y * f / 3) - .8) / .2);
        heights[i] = top - 6 * (1 - profile) + ((large - .5) * 1.6 + (fine - .5) * .45 - pit * .5 - wear[i]! * (fine * 1.2)) * ramp
          + lift[i]! * 16 - sink[i]! * 16 - groove[i]! * 2.2 + inlay[i]! * 1.3 + gem[i]! * 1.6 - crack[i]! * 1.8;
        shadeNoise[i] = (large - .5) * .5 + (fine - .5) * .5 - pit * .5 - wear[i]! * .25;
      }
    }
    const max = top + 20;

    // Normals from the slopes (one texel is f/100 units: heights are scaled to match).
    const normal = document.createElement('canvas');
    normal.width = W; normal.height = H;
    const normalImage = normal.getContext('2d')!.createImageData(W, H);
    const k = 1 / (2 * f);
    for (let y = 0; y < H; y++) {
      yield;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const left = heights[i - (x > 0 ? 1 : 0)]!, right = heights[i + (x < W - 1 ? 1 : 0)]!;
        const up = heights[i - (y > 0 ? W : 0)]!, down = heights[i + (y < H - 1 ? W : 0)]!;
        let nx = (left - right) * k, ny = (down - up) * k, nz = 1;
        const length = Math.hypot(nx, ny, nz);
        nx /= length; ny /= length; nz /= length;
        normalImage.data.set([(nx * .5 + .5) * 255, (ny * .5 + .5) * 255, (nz * .5 + .5) * 255, 255], i * 4);
      }
    }
    normal.getContext('2d')!.putImageData(normalImage, 0, 0);

    // The stone colour, painted from the height and the palette, then the artist's paint above.
    yield;
    const soft = blurValues(heights, 7 * px + 1, max);
    yield;
    const colour = document.createElement('canvas');
    colour.width = W; colour.height = H;
    const colourContext = colour.getContext('2d')!;
    const colourImage = colourContext.createImageData(W, H);
    const surface = document.createElement('canvas');
    surface.width = W; surface.height = H;
    const surfaceImage = surface.getContext('2d')!.createImageData(W, H);
    const glow = document.createElement('canvas');
    glow.width = W; glow.height = H;
    const glowImage = glow.getContext('2d')!.createImageData(W, H);
    const [dark, mid, light, edgeTone, warm, groove0] = [palette.dark, palette.mid, palette.light, palette.edge, palette.warm, palette.groove].map(hex) as number[][];
    const bronzes = palette.inlay.map(hex);
    const gemTone = hex(palette.gem);
    const patches = noise(seed + 131), stains = noise(seed + 177);
    for (let y = 0; y < H; y++) {
      yield;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const metal = Math.min(1, inlay[i]! * 1.5) * (1 - Math.min(1, gem[i]! * 2));
        const cavity = Math.max(0, Math.min(1, (soft[i]! - heights[i]!) / 3)) * (1 - metal);
        const edge = Math.max(0, Math.min(1, (heights[i]! - soft[i]!) / 2.2));
        // Stone tone: dark obsidian to warm brown, lighter on the raised edges.
        const t = Math.max(0, Math.min(1, .45 + shadeNoise[i]! * .9 + (patches(x * f / 60, y * f / 60, 3) - .5) * .6));
        const tone = t < .5 ? dark!.map((v, c) => v + (mid![c]! - v) * t * 2) : mid!.map((v, c) => v + (light![c]! - v) * (t - .5) * 2);
        let rgb = tone.map((v, c) => v + (edgeTone![c]! - v) * edge * .8);
        const warmth = Math.max(0, stains(x * f / 40, y * f / 40, 3) - .62) * 1.6;
        rgb = rgb.map((v, c) => v + (warm![c]! - v) * warmth * .18);
        if (metal > 0) {
          const b = bronzes[Math.floor(((x + y) * f / 30 + chips(x * f / 6, y * f / 6) * 3) % 3)]!;
          rgb = rgb.map((v, c) => v + (b[c]! - v) * metal);
        }
        const g = Math.min(1, gem[i]! * 1.4);
        if (g > 0) rgb = rgb.map((v, c) => v + (gemTone[c]! * (.55 + edge * .8) - v) * g);
        const groovedark = Math.min(1, groove[i]! * 1.2) * (1 - metal) * (1 - g);
        rgb = rgb.map((v, c) => v + (groove0![c]! - v) * groovedark * .75);
        const shade = Math.max(0, 1 - cavity * .55 - Math.min(1, crack[i]! * 1.3) * .6);
        const m = Math.max(0, Math.min(1, (mask[i]! - .35) / .3));
        colourImage.data.set([rgb[0]! * shade, rgb[1]! * shade, rgb[2]! * shade, m * 255], i * 4);
        const roughness = (1 - metal) * (.86 + groove[i]! * .1) + metal * .38;
        surfaceImage.data.set([(1 - cavity * .85) * 255, roughness * (1 - g * .6) * 255, metal * 200, 255], i * 4);
        glowImage.data.set([g * 255, g * 255, g * 255, 255], i * 4);
      }
    }
    colourContext.putImageData(colourImage, 0, 0);
    colourContext.globalCompositeOperation = 'source-atop';
    colourContext.drawImage(paint, 0, 0);
    surface.getContext('2d')!.putImageData(surfaceImage, 0, 0);
    glow.getContext('2d')!.putImageData(glowImage, 0, 0);

    return { colour, normal, surface, glow, heights, max };
  }

  /** The textures and the helpers of a carving, from its computed maps. */
  function finish({ colour, normal, surface, glow, heights, max }: Engraved) {
    const texture = (canvas: HTMLCanvasElement, srgb: boolean) => {
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      map.anisotropy = 8;
      return map;
    };
    const maps = { colour: texture(colour, true), normal: texture(normal, false), surface: texture(surface, false), glow: texture(glow, false) };
    return {
      ...maps, heights, W, H, max,
      /** Height at a point of the drawing, in units. */
      sample(u: number, v: number) {
        const x = Math.max(0, Math.min(W - 1, Math.round(u * resolution))), y = Math.max(0, Math.min(H - 1, Math.round(v * resolution)));
        return heights[y * W + x]!;
      },
      /** A physical material from the maps. `glowColour` lights the gems (red channel of the glow map). */
      material(options: { glowColour?: THREE.ColorRepresentation, glowIntensity?: number, normalScale?: number, transparent?: boolean } = {}) {
        const material = new THREE.MeshStandardMaterial({
          map: maps.colour, normalMap: maps.normal, normalScale: new THREE.Vector2(options.normalScale ?? 1.6, options.normalScale ?? 1.6),
          aoMap: maps.surface, roughnessMap: maps.surface, metalnessMap: maps.surface, roughness: 1, metalness: 1,
          emissiveMap: options.glowColour ? maps.glow : null, emissive: new THREE.Color(options.glowColour ?? 0x000000),
          emissiveIntensity: options.glowIntensity ?? 0, alphaTest: .5, transparent: options.transparent ?? false,
        });
        return material;
      },
    };
  }

  return api;
}

export type Carving = ReturnType<ReturnType<typeof createEngraver>['build']>;

// ---------- Drawing helpers (Path2D in drawing units) ----------

export function polygon(points: [number, number][]) {
  const path = new Path2D();
  points.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y));
  path.closePath();
  return path;
}
export function polyline(points: [number, number][]) {
  const path = new Path2D();
  points.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y));
  return path;
}
export function circle(x: number, y: number, r: number) {
  const path = new Path2D();
  path.arc(x, y, r, 0, Math.PI * 2);
  return path;
}
export function arc(x: number, y: number, r: number, from: number, to: number) {
  const path = new Path2D();
  path.arc(x, y, r, from, to);
  return path;
}
export function rect(x: number, y: number, w: number, h: number) {
  const path = new Path2D();
  path.rect(x, y, w, h);
  return path;
}
/** A rectangle with chamfered corners, like the socket of the Altar. */
export function chamfered(x: number, y: number, w: number, h: number, cut: number) {
  return polygon([[x + cut, y], [x + w - cut, y], [x + w, y + cut], [x + w, y + h - cut], [x + w - cut, y + h], [x + cut, y + h], [x, y + h - cut], [x, y + cut]]);
}
/** The Altar's sigil: a stretched hexagon, a second step, a faceted gem. */
export function sigil(engraver: ReturnType<typeof createEngraver>, x: number, y: number, size: number, angle = 0) {
  const at = (points: [number, number][]) => points.map(([px, py]) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [x + (px * c - py * s) * size, y + (px * s + py * c) * size] as [number, number];
  });
  engraver.plate(polygon(at([[0, -22], [20, -5], [14, 9], [0, 23], [-14, 9], [-20, -5]].map(([a, b]) => [a! / 22, b! / 22]))), 1.6);
  engraver.plate(polygon(at([[0, -15], [13, -4], [9, 6], [0, 15], [-9, 6], [-13, -4]].map(([a, b]) => [a! / 22, b! / 22]))), .9);
  engraver.engrave(polygon(at([[0, -15], [13, -4], [9, 6], [0, 15], [-9, 6], [-13, -4]].map(([a, b]) => [a! / 22, b! / 22]))), size * .025);
  engraver.gem(polygon(at([[-8, -3], [0, -8], [8, -3], [0, 2]].map(([a, b]) => [a! / 22, b! / 22]))));
  engraver.engrave(polyline(at([[-17, -9], [-25, -7], [-20, 6], [-15, 6]].map(([a, b]) => [a! / 22, b! / 22]))), size * .03);
  engraver.engrave(polyline(at([[17, -9], [25, -7], [20, 6], [15, 6]].map(([a, b]) => [a! / 22, b! / 22]))), size * .03);
}

/** Carved glyphs of the Labyrinth (strokes in a unit box), to write inscriptions. */
export const glyphStrokes: [number, number][][][] = [
  [[[.5, 0], [.5, 1]], [[.5, .3], [.15, .05]], [[.5, .3], [.85, .05]]],
  [[[.2, 0], [.2, 1]], [[.2, 0], [.8, .25]], [[.8, .25], [.2, .5]]],
  [[[.1, .1], [.9, .9]], [[.9, .1], [.1, .9]], [[.5, 0], [.5, 1]]],
  [[[.2, .1], [.8, .5]], [[.8, .5], [.2, .9]], [[.2, .1], [.2, .9]]],
  [[[.5, 0], [.1, .5]], [[.1, .5], [.5, 1]], [[.5, 1], [.9, .5]], [[.9, .5], [.5, 0]]],
  [[[.1, 0], [.1, 1]], [[.1, .5], [.9, .5]], [[.9, 0], [.9, 1]]],
  [[[.1, 1], [.5, 0]], [[.5, 0], [.9, 1]], [[.3, .55], [.7, .55]]],
  [[[.2, 0], [.8, 0]], [[.5, 0], [.5, 1]], [[.2, 1], [.8, 1]]],
];
export function glyph(index: number, x: number, y: number, size: number, angle = 0) {
  const path = new Path2D();
  const c = Math.cos(angle), s = Math.sin(angle);
  for (const stroke of glyphStrokes[index % glyphStrokes.length]!) {
    stroke.forEach(([gx, gy], i) => {
      const lx = (gx - .5) * size, ly = (gy - .5) * size;
      const px = x + lx * c - ly * s, py = y + lx * s + ly * c;
      i ? path.lineTo(px, py) : path.moveTo(px, py);
    });
  }
  return path;
}

/** Random cracks that wander from a point. */
export function cracks(seed: number, count: number, area: [number, number, number, number], length = .5) {
  const path = new Path2D();
  let state = seed;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  for (let k = 0; k < count; k++) {
    let x = area[0] + random() * area[2], y = area[1] + random() * area[3];
    let angle = random() * Math.PI * 2;
    path.moveTo(x, y);
    const steps = 4 + Math.floor(random() * 5);
    for (let i = 0; i < steps; i++) {
      angle += (random() - .5) * 1.2;
      x += Math.cos(angle) * length / steps; y += Math.sin(angle) * length / steps;
      path.lineTo(x, y);
    }
  }
  return path;
}
