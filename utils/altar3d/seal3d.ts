import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import polygonClipping, { type MultiPolygon, type Pair, type Ring } from 'polygon-clipping';
import { VAAL_SYNTHESIS_CHARGE_MS } from '~/utils/vaalScreenGlitch';
import { frameDue } from '~/utils/frameRate';
import { freezeTextureTransforms } from '~/utils/freezeTextureTransforms';
import { seeded, shatter } from './shatter';
import { MAP_HEIGHT, MAP_WIDTH, boundsOf, buildRelief, edgeDistance, nearEdgeIndex, partMap, sideStone, type Sigil } from './stoneMaps';
import { breathe, signalSeal } from './signals';
import { fingerprint, remember } from '~/utils/labyrinth3d/buildCache';

// The 3D seal is built from the 2D seal's own SVG: same outline, same engraving, same cuts.
// Every light has a visible source: the sigil stones and the card for the corruption,
// a fire under the slab seen through its cracks, and for the synthesis an electrostatic cloud.

export interface SealState {
  foil: boolean;
  synthesised: boolean;
  synthesising: boolean;
  corrupting: boolean;
  /** Tier glow, "r, g, b" like TIER_COLORS.glowRgba. */
  tintBase: string;
  /** Tier highlight, "#rrggbb" like TIER_COLORS.secondary. */
  tintLight: string;
  fogTint: string;
  fogAccent: string;
  reduced: boolean;
  visible: boolean;
}

const UNIT = 0.01; // One SVG unit, in world units.
const TOP = 44; // Stone thickness, in SVG units.
const FLOOR = 28; // Height of the socket floor: the plane that lines up with the page.
const GEM = 7; // Height of the raised sigils.
// The canvas reaches far beyond the stone, so debris, shadows and light are never cut off.
const VIEW = { x: -170, y: -150, width: 700, height: 750 };
const TILT = 8; // Degrees away from a straight top view.

// Mirrors the six shards of AltarVaalSeal: offset, rotation, pivot and tremor phase.
const movement = [
  { x: 1.5, y: -7.5, yaw: -.65, pivot: [184, 59] as Pair, beat: .1 },
  { x: 9, y: -2.6, yaw: 1.5, pivot: [295, 159] as Pair, beat: .8 },
  { x: 7, y: 6.5, yaw: 1.35, pivot: [274, 342] as Pair, beat: 1.8 },
  { x: -3.6, y: 8, yaw: -.8, pivot: [128, 387] as Pair, beat: 2.3 },
  { x: -8, y: 3.5, yaw: -1.5, pivot: [60, 281] as Pair, beat: 3.2 },
  { x: -5.8, y: -5, yaw: 1.15, pivot: [79, 103] as Pair, beat: 4.7 },
];

const suspension = Array.from({ length: 12 }, (_, k) => {
  const i = Math.floor(k / 2), half = k % 2;
  const angle = -1.61 + (i * 2 + half + .4) * Math.PI / 6;
  return {
    x: Math.cos(angle),
    y: Math.sin(angle),
    yaw: ((i + half) % 2 ? -1 : 1) * (3 + (i % 3) * .9),
    phase: i * 1.83 + half * 2.14,
    depth: .78 + ((i * 3 + half) % 5) * .112,
  };
});

const svgNs = 'http://www.w3.org/2000/svg';

function ringsOf(d: string): Ring[] {
  const data = new SVGLoader().parse(`<svg xmlns="${svgNs}"><path d="${d}"/></svg>`);
  return data.paths.flatMap(path => path.subPaths).map(subPath => subPath.getPoints(10).map(p => [p.x, p.y] as Pair));
}

// SVG y points down. Shapes are built with y up, then the group is laid flat.
function shapesOf(polygons: MultiPolygon) {
  const point = ([x, y]: Pair) => new THREE.Vector2(x, -y);
  return polygons.map(([outer, ...holes]) => {
    const shape = new THREE.Shape(outer.map(point));
    shape.holes = holes.map(hole => new THREE.Path(hole.map(point)));
    return shape;
  });
}

// Extra points along long edges, so the walls can follow the relief of the top surface.
function densify(ring: Ring, step: number): Ring {
  const result: Ring = [];
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let s = 0; s < steps; s++) result.push([ax + (bx - ax) * s / steps, ay + (by - ay) * s / steps]);
  }
  return result;
}

async function rasterize(source: SVGSVGElement, body: string, width: number, height: number) {
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('xmlns', svgNs);
  svg.setAttribute('viewBox', '0 0 360 450');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  const content = document.createElementNS(svgNs, 'g');
  content.innerHTML = body;
  svg.append(source.querySelector('defs')!.cloneNode(true), content);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d', { willReadFrequently: true })!.drawImage(image, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function radialSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 1.4, 64, 64, 64);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(.3, 'rgba(255,255,255,.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

// A soft, lumpy puff for the synthesis cloud.
function puffSprite(seed: number) {
  const random = seeded(seed);
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const raster = ctx.createImageData(size, size);
  const knots = Array.from({ length: 14 }, () => ({ x: .22 + random() * .56, y: .22 + random() * .56, radius: .1 + random() * .26 }));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const falloff = Math.max(0, 1 - Math.hypot(u - .5, v - .5) * 2) ** 1.4;
      let density = .1;
      for (const knot of knots) density += Math.max(0, 1 - Math.hypot(u - knot.x, v - knot.y) / knot.radius) ** 2 * .6;
      raster.data.set([255, 255, 255, Math.min(1, density) * 255 * falloff], (y * size + x) * 4);
    }
  }
  ctx.putImageData(raster, 0, 0);
  return canvas;
}

const moteVertex = /* glsl */ `
attribute float aSize;
attribute vec4 aColour;
uniform float uScale;
varying vec4 vColour;
void main() {
  vColour = aColour;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale;
}`;
const moteFragment = /* glsl */ `
varying vec4 vColour;
void main() {
  float edge = length(gl_PointCoord - 0.5) * 2.0;
  float alpha = vColour.a * (1.0 - smoothstep(0.45, 1.0, edge));
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(vColour.rgb, alpha);
  #include <colorspace_fragment>
}`;

// The fire under the slab: only visible through the cracks.
const coreVertex = /* glsl */ `
varying vec2 vSvg;
void main() {
  vSvg = vec2(position.x, -position.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const coreFragment = /* glsl */ `
uniform vec3 uColour;
uniform float uHeat;
uniform float uTime;
varying vec2 vSvg;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
void main() {
  vec2 p = (vSvg - vec2(180.0, 225.0)) / vec2(150.0, 190.0);
  float body = 1.0 - smoothstep(0.0, 1.15, length(p));
  float flow = noise(vSvg * 0.045 + vec2(uTime * 0.35, -uTime * 0.28)) * 0.6 + noise(vSvg * 0.12 - uTime * 0.6) * 0.3 + noise(vSvg * 0.3 + uTime * 1.3) * 0.1;
  float hot = smoothstep(0.55, 0.85, flow);
  vec3 ember = mix(uColour * vec3(0.32, 0.12, 0.08), uColour, smoothstep(0.25, 0.65, flow));
  ember = mix(ember, vec3(1.0, 0.78, 0.35), hot * 0.7);
  gl_FragColor = vec4(ember * uHeat * body * (0.35 + flow * 0.9), 1.0);
  #include <colorspace_fragment>
}`;

// A value noise for the veins of the brand (in the stone's shader).
const rotNoise = /* glsl */ `
float rotHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rotValue(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(rotHash(i), rotHash(i + vec2(1, 0)), u.x), mix(rotHash(i + vec2(0, 1)), rotHash(i + vec2(1, 1)), u.x), u.y);
}`;

export async function createSeal3D(canvas: HTMLCanvasElement, source: SVGSVGElement) {
  const find = (suffix: string) => source.querySelector(`[id$="-${suffix}"]`);
  const id = (suffix: string) => find(suffix)?.id;
  const plate = ringsOf(find('plate')!.querySelector('path')!.getAttribute('d')!)[0];
  const rimPath = source.querySelector('.vaal-seal__socket > path')?.getAttribute('d');
  const rim = rimPath ? ringsOf(rimPath)[0] : undefined;
  const floorPath = source.querySelector('.vaal-seal__socket > path:nth-of-type(2)')?.getAttribute('d');
  const floorRing = rim && floorPath ? ringsOf(floorPath)[0] : undefined;
  const clips = (prefix: string) => Array.from(source.querySelectorAll(`clipPath[id*="-${prefix}-"] path`), path => ringsOf(path.getAttribute('d')!)[0]);
  const shardRings = clips('piece');
  const pieceRings = clips('levitation');
  const cracks = Array.from(find('face')!.querySelectorAll('path[stroke="#0b0809"]'), path => path.getAttribute('d')).join(' ');

  // The sigils keep their exact placement, read from the <use> elements of the face.
  const sigilPaths = Array.from(find('sigil')!.querySelectorAll('path')).slice(0, 3).map(path => ringsOf(path.getAttribute('d')!)[0]);
  const sigils: Sigil[] = Array.from(find('face')!.querySelectorAll<SVGUseElement>(':scope > use')).filter(use => use.getAttribute('href')?.endsWith('-sigil')).map(use => {
    const m = use.transform.baseVal.consolidate()?.matrix;
    const matrix = m ? new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]) : new DOMMatrix();
    const dx = use.x.baseVal.value, dy = use.y.baseVal.value;
    const place = (ring: Ring) => ring.map(([x, y]) => {
      const p = matrix.transformPoint(new DOMPoint(x + dx, y + dy));
      return [p.x, p.y] as Pair;
    });
    const centre = matrix.transformPoint(new DOMPoint(dx, dy));
    return { rings: [place(sigilPaths[0]), place(sigilPaths[1]), place(sigilPaths[2])], centre: [centre.x, centre.y] };
  });

  // The stone's maps and cuts depend on the drawing alone: computed once per drawing and kept for the
  // visit (utils/labyrinth3d/buildCache.ts). The home page's demonstration mounts the Altar again at
  // each of its rounds, about every 55 seconds, and the stone was carved anew each time: 350 ms of the
  // main thread, 40 once kept (measured December 12, 2026). The Altar and the Temple reuse it when the
  // player comes back to them. The fingerprint covers all the carving reads: the <defs> of the drawing
  // (rasterize() draws from them alone: the face, the engraving, their gradients) and the outlines,
  // not the rest of the drawing, whose attributes the home page's demonstration changes at every
  // moment. The custom properties the ambient motion writes inline are left out (a standalone image
  // does not resolve them), and so is the prefix of the ids, which differs at each mount.
  const prefix = (id('face') ?? '').slice(0, -'face'.length);
  const defs = source.querySelector('defs')!.cloneNode(true) as Element;
  for (const styled of defs.querySelectorAll<SVGElement>('[style]')) {
    for (const property of Array.from(styled.style)) if (property.startsWith('--')) styled.style.removeProperty(property);
    if (!styled.getAttribute('style')?.trim()) styled.removeAttribute('style');
  }
  const drawing = fingerprint()
    .text(prefix ? defs.outerHTML.split(prefix).join('') : defs.outerHTML)
    .text(JSON.stringify([plate, rimPath, floorPath, shardRings, pieceRings, sigils]))
    .value;
  const { relief, shardCuts, chipSets, owners } = await remember(`seal3d:${drawing}`, () => carve());
  async function carve() {
  const black = '<rect x="-60" y="-60" width="480" height="570" fill="#000"/>';
  const socketMask = rimPath ? `<path d="${rimPath}" fill="#000"/>` : '';
  const [face, grooves, inlay, crackLines] = await Promise.all([
    rasterize(source, `<use href="#${id('face')}"/>`, 1440, 1800),
    // The engraving runs under the socket in the drawing: it is not carved there.
    rasterize(source, `${black}<use href="#${id('traces')}" stroke="#fff" stroke-width="3.4"/>${socketMask}`, MAP_WIDTH, MAP_HEIGHT),
    rasterize(source, `${black}<use href="#${id('traces')}" stroke="#fff" stroke-width="1.25"/>${socketMask}`, MAP_WIDTH, MAP_HEIGHT),
    rasterize(source, `${black}<path d="${cracks}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="bevel"/>`, MAP_WIDTH, MAP_HEIGHT),
  ]);
  await breathe();
  const relief = await buildRelief({ face, plate, rim, floor: floorRing, sigils, grooves, inlay, cracks: crackLines, top: TOP, floorHeight: FLOOR, gem: GEM });

  // Six shards for the corruption. For the synthesis, the twelve pieces of the 2D seal,
  // each broken again into a large slab and smaller chips.
  const shardCuts = shardRings.map(ring => polygonClipping.intersection([ring], [plate]));
  const pieceCuts = pieceRings.map(ring => polygonClipping.intersection([ring], [plate]));
  await breathe();
  const chipSets = pieceCuts.map((cut, i) => shatter(cut, 401 + i * 97));
  await breathe();
  const owners = await partMap(shardCuts, chipSets.flat().map(chip => chip.polygons));
  await breathe();
  return { relief, shardCuts, chipSets, owners };
  }

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap is gone from Three.js (it falls back to this one on the first frame, after the
  // shaders were compiled for the other: they would all compile again).
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(item: T) => (disposables.push(item), item);
  // Every map of the top surface is addressed in SVG units, like the shape coordinates.
  const onFace = <T extends THREE.Texture>(map: T) => {
    map.repeat.set(1 / 360, 1 / 450);
    map.offset.set(0, 1);
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return keep(map);
  };
  const faceTexture = (image: HTMLCanvasElement, colour = false) => {
    const map = onFace(new THREE.CanvasTexture(image));
    map.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return map;
  };
  const heights = onFace(new THREE.DataTexture(relief.heights, MAP_WIDTH, MAP_HEIGHT, THREE.RedFormat, THREE.HalfFloatType));
  heights.magFilter = heights.minFilter = THREE.LinearFilter;
  heights.needsUpdate = true;
  const ownersMap = onFace(new THREE.DataTexture(owners, MAP_WIDTH, MAP_HEIGHT, THREE.RGBAFormat, THREE.UnsignedByteType));
  ownersMap.magFilter = ownersMap.minFilter = THREE.NearestFilter;
  ownersMap.anisotropy = 1;
  ownersMap.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = keep(pmrem.fromScene(new RoomEnvironment(), .04).texture);
  pmrem.dispose();

  const colourMap = faceTexture(relief.colour, true);
  const normalMap = faceTexture(relief.normal);
  const surfaceMap = faceTexture(relief.surface);
  const fx = {
    uOwners: { value: ownersMap },
    uGlow: { value: faceTexture(relief.glow) },
    uTime: { value: 0 },
    uPulse: { value: 0 },
    uFoil: { value: 0 },
    uTint: { value: new THREE.Color() },
    uGemColour: { value: new THREE.Color() },
    uGemGlow: { value: 0 },
    uGemLevels: { value: new THREE.Vector4(1, 1, 1, 1) },
    uGemCentres: { value: [0, 1, 2, 3].map(i => new THREE.Vector2(...(sigils[i]?.centre ?? [-999, -999]))) },
    // The brand (a corrupted card): how far the veins have crawled from the socket, and their light.
    uRot: { value: 0 },
    uRotGlow: { value: 0 },
  };

  // The top surface of one piece: a fine grid displaced by the height field.
  // Texels that belong to another piece are discarded, so neighbours fit exactly.
  function surfaceMaterial(channel: number, part: number) {
    const material = new THREE.MeshStandardMaterial({
      map: colourMap, normalMap, aoMap: surfaceMap, roughnessMap: surfaceMap, metalnessMap: surfaceMap,
      roughness: 1, metalness: 1, displacementMap: heights, displacementScale: relief.max,
      envMap: environment, envMapIntensity: .2,
    });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, fx, { uPart: { value: part }, uChannel: { value: channel } });
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uOwners, uGlow;\nuniform float uPart, uChannel, uTime, uPulse, uFoil, uGemGlow, uRot, uRotGlow;\nuniform vec3 uTint, uGemColour;\nuniform vec4 uGemLevels;\nuniform vec2 uGemCentres[4];\n' + rotNoise)
        .replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
          vec4 owner = texture2D(uOwners, vMapUv);
          if (abs((uChannel < 0.5 ? owner.r : owner.g) * 255.0 - uPart) > 0.5) discard;`)
        .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
          vec2 svgPoint = vec2(vMapUv.x * 360.0, (1.0 - vMapUv.y) * 450.0);
          float angle = atan((svgPoint.y - 225.0) / 194.0, (svgPoint.x - 180.0) / 151.0);
          vec4 lit = texture2D(uGlow, vMapUv);
          float glint = pow(max(0.0, sin(angle * 4.0 - uTime * 2.4)), 3.0);
          float ember = uPulse * (0.12 + 0.2 * abs(cos(angle + 0.18))) * (0.82 + 0.18 * sin(uTime * 11.0 - angle * 6.0));
          float nearest = 1e9, level = 1.0;
          for (int g = 0; g < 4; g++) {
            float d = distance(svgPoint, uGemCentres[g]);
            if (d < nearest) { nearest = d; level = uGemLevels[g]; }
          }
          totalEmissiveRadiance += uGemColour * lit.r * uGemGlow * level;
          totalEmissiveRadiance += lit.g * (vec3(1.0, 0.3, 0.12) * ember + uTint * uFoil * (0.08 + glint * 0.5));
          // The brand: veins crawl from the socket through the stone, and the rot darkens it where
          // they have passed. Skipped entirely while no card is corrupted (a uniform: no divergence).
          if (uRot > 0.001) {
            vec2 fromHeart = (svgPoint - vec2(180.0, 225.0)) / vec2(150.0, 190.0);
            float ragged = rotValue(svgPoint * 0.035) * 0.6 + rotValue(svgPoint * 0.09) * 0.4;
            float distanceOut = length(fromHeart) + (ragged - 0.5) * 0.3;
            float reach = uRot * 1.3;
            float taken = 1.0 - smoothstep(reach - 0.14, reach, distanceOut);
            // Tendrils: ridges of a noise read along the direction from the socket, so they run outward,
            // wandering; finer branches between them. Thick near the socket, thinner toward the rim.
            vec2 direction = fromHeart / max(length(fromHeart), 1e-3);
            vec2 wander = vec2(rotValue(svgPoint * 0.03), rotValue(svgPoint * 0.03 + 17.0)) - 0.5;
            float trunk = 1.0 - abs(rotValue(direction * 3.4 + length(fromHeart) * 0.9 + wander * 0.9) * 2.0 - 1.0);
            float branch = 1.0 - abs(rotValue(svgPoint * 0.045 + wander * 3.0 + 7.0) * 2.0 - 1.0);
            float thin = 1.0 - smoothstep(0.35, 1.05, length(fromHeart)) * 0.5;
            float vein = max(smoothstep(0.95 - 0.035 * thin, 0.99, trunk), smoothstep(0.965, 0.993, branch) * 0.55) * taken;
            float throb = 0.55 + 0.45 * sin(uTime * 2.2 - distanceOut * 9.0);
            float front = exp(-pow((distanceOut - reach + 0.04) * 26.0, 2.0)) * (1.0 - smoothstep(0.8, 1.0, uRot));
            diffuseColor.rgb *= 1.0 - 0.42 * taken * (0.55 + 0.45 * ragged) * min(1.0, uRot * 1.5);
            totalEmissiveRadiance += vec3(0.85, 0.05, 0.02) * (vein * throb + front * 0.22) * uRotGlow;
          }`);
    };
    material.customProgramCacheKey = () => 'seal-surface';
    return keep(material);
  }
  function depthMaterial(channel: number, part: number) {
    const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: ownersMap, displacementMap: heights, displacementScale: relief.max });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { uPart: { value: part }, uChannel: { value: channel } });
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uPart, uChannel;')
        .replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
          vec4 owner = texture2D(map, vMapUv);
          if (abs((uChannel < 0.5 ? owner.r : owner.g) * 255.0 - uPart) > 0.5) discard;`);
    };
    material.customProgramCacheKey = () => 'seal-depth';
    return keep(material);
  }

  const side = sideStone();
  const tiling = (image: HTMLCanvasElement, colour = false) => {
    const map = keep(new THREE.CanvasTexture(image));
    map.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1 / 70, 1 / 70);
    return map;
  };
  const sideColour = tiling(side.colour, true);
  const sideBump = tiling(side.bump);
  // Light from the fire or the cloud under the slab climbs the walls of the cracks only.
  const spill = { uSpill: { value: new THREE.Color(0, 0, 0) } };
  const walls = keep(new THREE.MeshStandardMaterial({ map: sideColour, bumpMap: sideBump, bumpScale: 2, roughness: .95, envMap: environment, envMapIntensity: .15 }));
  walls.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, spill);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCut;\nattribute float aShade;\nvarying float vHeight;\nvarying float vCut;\nvarying float vShade;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvHeight = position.z / ${TOP.toFixed(1)};\nvCut = aCut;\nvShade = aShade;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSpill;\nvarying float vHeight;\nvarying float vCut;\nvarying float vShade;')
      // Fresh breaks are paler than the weathered outside, and each stone has its own tone.
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vShade * mix(vec3(1.0), vec3(1.5, 1.34, 1.18), vCut) * mix(0.5, 1.0, smoothstep(0.0, 1.0, vHeight));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uSpill * vCut * pow(1.0 - clamp(vHeight, 0.0, 1.0), 2.0);');
  };
  const underside = keep(new THREE.MeshStandardMaterial({ map: sideColour, color: 0x8a7a74, roughness: .95 }));

  const scene = new THREE.Scene();
  const seal = new THREE.Group();
  seal.rotation.x = -Math.PI / 2;
  seal.scale.setScalar(UNIT);
  seal.position.set(-180 * UNIT, 0, -225 * UNIT);
  scene.add(seal);
  const world = (x: number, y: number, height: number) => new THREE.Vector3((x - 180) * UNIT, height * UNIT, (y - 225) * UNIT);

  // Walls on a cut are fresh breaks; the others are the weathered outside of the slab.
  const tones = seeded(271);
  // Whether a point lies on the slab's outer edge: nearEdge(point, plate, 1.2), indexed once.
  const onPlateEdge = nearEdgeIndex(plate, 1.2);
  function tagWalls(geometry: THREE.BufferGeometry) {
    const points = geometry.attributes.position;
    const cut = new Float32Array(points.count);
    const shade = new Float32Array(points.count).fill(.78 + tones() * .4);
    for (let i = 0; i < points.count; i++) cut[i] = onPlateEdge([points.getX(i), -points.getY(i)]) ? 0 : 1;
    geometry.setAttribute('aCut', new THREE.BufferAttribute(cut, 1));
    geometry.setAttribute('aShade', new THREE.BufferAttribute(shade, 1));
    geometry.computeBoundingSphere();
  }

  // One piece of stone: displaced top surface, walls that follow its edge, and a flat underside.
  function stone(polygons: MultiPolygon, channel: number, part: number, base = 0) {
    const group = new THREE.Group();
    const box = boundsOf(polygons.map(polygon => polygon[0]));
    const width = box.maxX - box.minX + 3, height = box.maxY - box.minY + 3;
    const top = keep(new THREE.PlaneGeometry(width, height, Math.ceil(width / 1.3), Math.ceil(height / 1.3)));
    top.translate(box.minX - 1.5 + width / 2, -(box.minY - 1.5 + height / 2), 0);
    const position = top.attributes.position;
    const uv = top.attributes.uv;
    for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i), position.getY(i));
    const surface = new THREE.Mesh(top, surfaceMaterial(channel, part));
    surface.customDepthMaterial = depthMaterial(channel, part);
    surface.castShadow = surface.receiveShadow = true;
    group.add(surface);

    const dense = polygons.map(polygon => polygon.map(ring => densify(ring, 2)));
    const body = keep(new THREE.ExtrudeGeometry(shapesOf(dense), { depth: 1, bevelEnabled: false, curveSegments: 1 }));
    // Keep the bottom lid only: the first half of the lid group. The top is the displaced surface.
    body.groups[0].count /= 2;
    const points = body.attributes.position;
    for (let i = 0; i < points.count; i++) points.setZ(i, points.getZ(i) > .5 ? relief.sample(points.getX(i), -points.getY(i)) : base);
    tagWalls(body);
    const solid = new THREE.Mesh(body, [underside, walls]);
    solid.castShadow = solid.receiveShadow = true;
    group.add(solid);
    return group;
  }

  // Each part turns around its own pivot.
  function part(polygons: MultiPolygon, channel: number, index: number, pivot: Pair, parent: THREE.Object3D, origin: Pair = [0, 0], base = 0) {
    const group = new THREE.Group();
    group.position.set(pivot[0] - origin[0], -(pivot[1] - origin[1]), 0);
    const inner = stone(polygons, channel, index, base);
    inner.position.set(-pivot[0], pivot[1], 0);
    group.add(inner);
    parent.add(group);
    return group;
  }

  // Piece by piece, a frame drawn between them: the page keeps moving while the stone is cut.
  const shards: THREE.Group[] = [];
  for (const [i, cut] of shardCuts.entries()) {
    shards.push(part(cut, 0, i + 1, movement[i].pivot, seal));
    await breathe();
  }
  const random = seeded(9157);
  let chipIndex = 0;
  type Chip = { group: THREE.Group; small: boolean; outward: THREE.Vector2; outline: Ring; home: THREE.Vector3; delay: number; rise: number; drift: number; axis: THREE.Vector3; tumble: number; spin: number; speed: number; phase: number };
  const pieces: { group: THREE.Group; pivot: Pair; chips: Chip[] }[] = [];
  for (const [i, chipList] of chipSets.entries()) {
    const pivot: Pair = [180 + suspension[i].x * 117, 225 + suspension[i].y * 159];
    const group = new THREE.Group();
    seal.add(group);
    group.visible = false;
    const chips: Chip[] = [];
    for (const chip of chipList) {
      chips.push((() => {
        const small = chip.share < .3;
        // Small chips are flakes torn from the surface: they leave a rough broken stump on their slab.
        const lowest = Math.min(...chip.polygons[0][0].map(([x, y]) => relief.sample(x, y)), relief.sample(...chip.centre));
        const base = small ? Math.max(0, lowest - 9 - random() * 8) : 0;
        if (base > 3) {
          const stump = keep(new THREE.ExtrudeGeometry(shapesOf(chip.polygons.map(polygon => polygon.map(ring => densify(ring, 2)))), { depth: base, bevelEnabled: false, curveSegments: 1 }));
          tagWalls(stump);
          const mesh = new THREE.Mesh(stump, [underside, walls]);
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.position.set(-pivot[0], pivot[1], 0);
          group.add(mesh);
        }
        const node = part(chip.polygons, 1, ++chipIndex, chip.centre, group, pivot, base);
        const outward = new THREE.Vector2(chip.centre[0] - 180, chip.centre[1] - 225).normalize();
        return {
          group: node, small, outward, outline: chip.polygons[0][0],
          home: node.position.clone(),
          delay: small ? .1 + random() * .35 : random() * .2,
          rise: small ? 22 + random() * 46 : 2 + random() * 10,
          drift: small ? 8 + random() * 18 : 1 + random() * 4,
          axis: new THREE.Vector3(random() - .5, random() - .5, (random() - .5) * .4).normalize(),
          tumble: small ? 20 + random() * 50 : 6 + random() * 10,
          spin: small ? (random() - .5) * 22 : (random() - .5) * 8,
          speed: .5 + random() * 1.2,
          phase: random() * Math.PI * 2,
        };
      })());
      await breathe();
    }
    pieces.push({ group, pivot, chips });
  }
  const chipsAll = pieces.flatMap(piece => piece.chips);

  // The fire under the stone.
  const coreUniforms = { uColour: { value: new THREE.Color().setStyle('rgb(255, 72, 28)') }, uHeat: { value: 0 }, uTime: { value: 0 } };
  const core = new THREE.Mesh(
    keep(new THREE.ShapeGeometry(shapesOf([[plate]]))),
    keep(new THREE.ShaderMaterial({ vertexShader: coreVertex, fragmentShader: coreFragment, uniforms: coreUniforms, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide })),
  );
  core.position.set(180 * .04, -225 * .04, -34);
  // Drawn after the shadows on the page: they are a trick of the surface, the fire is a light.
  core.renderOrder = 3;
  core.scale.setScalar(.96);
  seal.add(core);

  // Shadow catcher and a soft contact shadow: the stone weighs on the page, the page stays transparent.
  // The shadow catcher writes no depth, so the fire deep below the slab stays visible through the cracks.
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(14, 14)), keep(new THREE.ShadowMaterial({ opacity: .7, depthWrite: false })));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.002;
  ground.receiveShadow = true;
  scene.add(ground);
  const halo = keep(new THREE.CanvasTexture(radialSprite()));
  halo.colorSpace = THREE.SRGBColorSpace;
  const contact = new THREE.Mesh(keep(new THREE.PlaneGeometry(4.3, 5.2)), keep(new THREE.MeshBasicMaterial({ map: halo, color: 0x000000, transparent: true, opacity: .8, depthWrite: false })));
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(.06, -.004, .1);
  scene.add(contact);

  // Daylight: a low warm key from the top left, a dim cool sky. The dark sides come from there.
  const sky = new THREE.HemisphereLight(0xa89488, 0x1c0f0b, .34);
  scene.add(sky);
  const key = new THREE.DirectionalLight(0xffd2aa, 1.8);
  const keyHome = new THREE.Vector3(-2.8, 4.4, -3.4);
  key.position.copy(keyHome);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 1, far: 16 });
  key.shadow.bias = -.0004;
  key.shadow.normalBias = .015;
  scene.add(key, key.target);

  // The sigil stones are light sources: a light just above each one, and a small halo.
  const gems = sigils.map(sigil => {
    const light = new THREE.PointLight(0xffffff, 0, 1.5, 2);
    light.position.copy(world(sigil.centre[0], sigil.centre[1], TOP + GEM + 9));
    const material = keep(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(world(sigil.centre[0], sigil.centre[1], TOP + GEM + 3));
    sprite.scale.setScalar(.42);
    scene.add(light, sprite);
    return { light, material, sprite };
  });
  // The card in the socket is the heart of the corruption.
  const cardLight = new THREE.PointLight(0xff3a1c, 0, 2.6, 1.6);
  cardLight.position.copy(world(180, 225, FLOOR + 30));
  scene.add(cardLight);
  // A light that travels along the inlay when the card turns foil.
  const sheen = new THREE.PointLight(0xffffff, 0, 2.2, 1.6);
  scene.add(sheen);

  // Embers and foil motes of the 2D seal.
  const motes = Array.from({ length: 100 }, () => ({
    phase: random(), angle: random(), speed: .56 + random() * .93, drift: random(), size: .42 + random() ** 2 * 1.55, tone: random(),
  }));
  const motePositions = new Float32Array(motes.length * 3);
  const moteColours = new Float32Array(motes.length * 4);
  const moteSizes = new Float32Array(motes.length);
  const moteGeometry = keep(new THREE.BufferGeometry());
  moteGeometry.setAttribute('position', new THREE.BufferAttribute(motePositions, 3).setUsage(THREE.DynamicDrawUsage));
  moteGeometry.setAttribute('aColour', new THREE.BufferAttribute(moteColours, 4).setUsage(THREE.DynamicDrawUsage));
  moteGeometry.setAttribute('aSize', new THREE.BufferAttribute(moteSizes, 1).setUsage(THREE.DynamicDrawUsage));
  const moteUniforms = { uScale: { value: 1 } };
  const moteCloud = new THREE.Points(moteGeometry, keep(new THREE.ShaderMaterial({
    vertexShader: moteVertex, fragmentShader: moteFragment, uniforms: moteUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })));
  moteCloud.frustumCulled = false;
  scene.add(moteCloud);

  // Synthesis: an electrostatic cloud that rises from the cracks and wraps the debris.
  const puffTextures = [puffSprite(31), puffSprite(47), puffSprite(83)].map(item => {
    const texture = keep(new THREE.CanvasTexture(item));
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  });
  const cloud = Array.from({ length: 54 }, (_, i) => {
    const glowing = i % 5 === 0;
    const material = keep(new THREE.SpriteMaterial({
      map: puffTextures[i % 3], transparent: true, depthWrite: false, opacity: 0,
      blending: glowing ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    const sprite = new THREE.Sprite(material);
    sprite.visible = false;
    scene.add(sprite);
    return {
      sprite, material, glowing,
      radius: Math.sqrt(random()) * .95,
      angle: random() * Math.PI * 2,
      height: 4 + random() ** 1.4 * (glowing ? 70 : 120),
      size: (glowing ? 40 : 70) + random() * (glowing ? 50 : 110),
      strength: glowing ? .3 + random() * .25 : .2 + random() * .22,
      swirl: (.03 + random() * .07) * (random() > .5 ? 1 : -1),
      phase: random() * Math.PI * 2,
      rotation: random() * Math.PI * 2,
    };
  });
  // The cloud's own light: a few lights drifting inside it, so the debris catch its colour.
  // Concentrated in the heart of the cloud, so the faces turned towards it light up and the others stay in the stone.
  const cloudLights = Array.from({ length: 3 }, (_, i) => {
    const light = new THREE.PointLight(0x66ccff, 0, 1.7, 2);
    scene.add(light);
    return { light, angle: i / 3 * Math.PI * 2, radius: .08 + random() * .3, height: 8 + random() * 28, speed: .15 + random() * .2 };
  });
  // Electric arcs: a white core in a blue glow. Small ones jump between the debris;
  // when the seal bursts, large ones wrap around the altar for a moment.
  const ARC_POINTS = 24;
  const arcs = Array.from({ length: 22 }, () => {
    const geometry = keep(new LineGeometry());
    geometry.setPositions(new Float32Array(ARC_POINTS * 3));
    const line = (colour: number, width: number) => {
      const material = keep(new LineMaterial({ color: colour, linewidth: width, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      const object = new Line2(geometry, material);
      object.visible = false;
      object.frustumCulled = false;
      object.renderOrder = 7;
      scene.add(object);
      return { object, material };
    };
    return { geometry, glow: line(0x3d8bff, 6), core: line(0xe4f2ff, 1.5), life: 0, span: 1, weight: 1 };
  });
  const flash = new THREE.PointLight(0xbff4ff, 0, 2, 1.6);
  scene.add(flash);
  // The burst itself: a blue light from the heart of the stone at the moment it explodes.
  const burstLight = new THREE.PointLight(0x5aa6ff, 0, 4.5, 1.6);
  burstLight.position.copy(world(180, 225, TOP + 30));
  scene.add(burstLight);
  let burstAt = -Infinity;
  let burstPending = false;
  let chargeEndedAt = -Infinity;
  let arcDebt = 0;
  let orbitDebt = 0;
  let glitchUntil = 0;
  let glitchPiece = -1;

  // Dust: small stones torn from the cracks, drifting around the debris like an asteroid field.
  const rock = keep(new THREE.IcosahedronGeometry(1, 0));
  {
    const p = rock.attributes.position;
    const jitter = seeded(613);
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (.7 + jitter() * .6), p.getY(i) * (.6 + jitter() * .5), p.getZ(i) * (.7 + jitter() * .6));
    rock.computeVertexNormals();
  }
  const dust = new THREE.InstancedMesh(rock, keep(new THREE.MeshStandardMaterial({ map: sideColour, color: 0xb9a49a, roughness: .9, flatShading: true })), 240);
  dust.castShadow = true;
  dust.frustumCulled = false;
  dust.visible = false;
  scene.add(dust);
  const seamPoints = chipsAll.flatMap(chip => chip.outline.filter((_, k) => k % 3 === 0)).filter(point => edgeDistance(point, plate) > 4);
  const grains = Array.from({ length: 240 }, () => {
    const origin = seamPoints[Math.floor(random() * seamPoints.length)];
    const distance = Math.hypot((origin[0] - 180) / 150, (origin[1] - 225) / 190);
    return {
      origin,
      angle: Math.atan2((origin[1] - 225) / 190, (origin[0] - 180) / 150),
      orbit: Math.min(1.1, distance + .05 + random() * .35),
      height: 18 + random() ** 1.3 * 120,
      speed: (.04 + random() * .12) * (random() > .3 ? 1 : -1),
      size: random() < .8 ? .9 + random() * 1.8 : 2.6 + random() * 3.4,
      delay: random() * .4,
      axis: new THREE.Vector3(random() - .5, random() - .5, random() - .5).normalize(),
      spin: .5 + random() * 2.5,
      phase: random() * Math.PI * 2,
    };
  });
  const dummy = new THREE.Object3D();

  // Same distance as a 530-unit frame at 30°: the stone keeps its size, the frame just widens.
  const distance = 530 * UNIT / 2 / Math.tan(THREE.MathUtils.degToRad(15));
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(VIEW.height * UNIT / 2 / distance)), VIEW.width / VIEW.height, .1, 60);
  const target = new THREE.Vector3(0, FLOOR * UNIT, 0);

  let state: SealState = {
    foil: false, synthesised: false, synthesising: false, corrupting: false,
    tintBase: '90, 90, 93', tintLight: '#7a7a7d', fogTint: '96, 194, 190', fogAccent: '156, 231, 212', reduced: false, visible: true,
  };
  let frame = 0;
  let last = 0;
  let age = 0;
  let foilLight = 0;
  let foilArrival = 0;
  let heat = 0;
  let fracture = 0;
  let impactTime = 0;
  let lift = 0;
  let charge = 0;
  // The glow of the fire follows the cracks, but never snaps: it rises fast and dies out slowly.
  let fireGlow = 0;
  let chargeStarted = 0;
  let view = { left: 0, top: 0, width: 1, height: 1, scale: 1, boxWidth: 1, boxHeight: 1 };
  let slot: { element: HTMLElement; root: HTMLElement } | undefined;
  const pointer = new THREE.Vector2();
  const pointerNow = new THREE.Vector2();
  const tintBase = new THREE.Color();
  const tintLight = new THREE.Color();
  const cyan = new THREE.Color();
  const accent = new THREE.Color();
  const arcCore = new THREE.Color().setStyle('#d6ecff');
  const arcBlue = new THREE.Color().setStyle('#3d8bff');
  const arcPale = new THREE.Color().setStyle('#9fcbff');
  const red = new THREE.Color().setStyle('rgb(226, 48, 24)');
  const redMote = new THREE.Color().setStyle('rgb(255, 107, 64)');
  const paleMote = new THREE.Color().setStyle('rgb(255, 208, 153)');
  const tangent = new THREE.Vector3();
  const yawAxis = new THREE.Vector3(0, 0, 1);
  const turn = new THREE.Quaternion();
  const projected = new THREE.Vector3();
  const scratch = new THREE.Color();
  const from = new THREE.Vector3(), to = new THREE.Vector3(), probe = new THREE.Vector3();

  function place(item: THREE.Object3D, pivot: Pair, dx: number, dy: number, rise: number, yawDegrees: number, tiltDegrees: number) {
    item.position.set(pivot[0] + dx, -pivot[1] - dy, rise);
    // SVG rotations are clockwise on screen: with y flipped, that is a negative turn around z.
    item.quaternion.setFromAxisAngle(yawAxis, -THREE.MathUtils.degToRad(yawDegrees));
    const ox = pivot[0] - 180, oy = pivot[1] - 225;
    const length = Math.hypot(ox, oy) || 1;
    tangent.set(oy / length, ox / length, 0);
    item.quaternion.multiply(turn.setFromAxisAngle(tangent, THREE.MathUtils.degToRad(tiltDegrees)));
  }

  function placeCamera(shake: number) {
    const drift = state.reduced ? 0 : Math.sin(age * .23) * .6;
    const tilt = THREE.MathUtils.degToRad(TILT + pointerNow.y * 2.5 + drift);
    const azimuth = THREE.MathUtils.degToRad(pointerNow.x * -3.5 + (state.reduced ? 0 : Math.sin(age * .17) * .8));
    camera.position.set(
      target.x + Math.sin(tilt) * Math.sin(azimuth) * distance,
      target.y + Math.cos(tilt) * distance,
      target.z + Math.sin(tilt) * Math.cos(azimuth) * distance,
    );
    camera.up.set(0, 0, -1);
    camera.lookAt(target);
    if (shake) {
      // A damped tremor rather than random jumps: it reads as a shock, not as a flicker.
      camera.position.x += Math.sin(age * 57) * shake * .5;
      camera.position.z += Math.cos(age * 43) * shake * .5;
    }
    camera.updateMatrixWorld();
  }

  // The card stays the page's own HTML card. A projective transform lays it on the socket floor,
  // so it follows the camera exactly like the stone does.
  // Where the slot sits in the seal's box, measured when its size or the box's changes (and now and
  // then), not at every frame: reading it right after the frame's transform was written made the
  // browser bring the page's style up to date first, in the middle of the frame (32 ms a second on
  // the Altar, 5 once measured on change, the main thread four times slower, December 12, 2026).
  let slotBox: { width: number; height: number; left: number; top: number } | undefined;
  let slotTransform = '';
  let slotFrames = 0;
  const slotSizes = new ResizeObserver(() => { slotBox = undefined; });
  function measureSlot() {
    if (!slot) return undefined;
    const { element, root } = slot;
    slotBox = {
      width: element.offsetWidth, height: element.offsetHeight,
      left: element.offsetLeft - root.offsetLeft, top: element.offsetTop - root.offsetTop,
    };
    return slotBox;
  }
  function alignSlot() {
    if (!slot) return;
    const { element } = slot;
    // A move of the slot inside the page that changes no size is caught at the latest a second later.
    if (++slotFrames >= 60) { slotFrames = 0; slotBox = undefined; }
    const box = slotBox ?? measureSlot();
    if (!box) return;
    const { width, height, left, top } = box;
    const offsetX = (view.boxWidth - 360 * view.scale) / 2, offsetY = (view.boxHeight - 450 * view.scale) / 2;
    const corners: Pair[] = [[0, 0], [width, 0], [width, height], [0, height]];
    const targets = corners.map(([x, y]) => {
      const svgX = (left + x - offsetX) / view.scale, svgY = (top + y - offsetY) / view.scale;
      projected.copy(world(svgX, svgY, FLOOR)).project(camera);
      return [
        view.left + (projected.x + 1) / 2 * view.width - left,
        view.top + (1 - projected.y) / 2 * view.height - top,
      ] as Pair;
    });
    const transform = homography(corners, targets);
    if (transform === slotTransform && element.style.transform) return;
    slotTransform = transform;
    element.style.transformOrigin = '0 0';
    element.style.transform = transform;
  }

  const arcPoints = new Float32Array(ARC_POINTS * 3);
  function emit(points: (t: number) => THREE.Vector3, life: number, weight: number) {
    const arc = arcs.find(item => item.life <= 0);
    if (!arc) return;
    for (let k = 0; k < ARC_POINTS; k++) {
      const point = points(k / (ARC_POINTS - 1));
      arcPoints.set([point.x, point.y, point.z], k * 3);
    }
    arc.geometry.setPositions(arcPoints);
    arc.life = arc.span = life;
    arc.weight = weight;
    arc.glow.material.linewidth = 6 * weight;
    arc.core.material.linewidth = 1.5 * Math.sqrt(weight);
    flash.position.copy(points(.5));
    flash.intensity = Math.max(flash.intensity, (4 + Math.random() * 3) * weight);
  }

  // A small arc from one chunk to a neighbour, or out into the cloud.
  function chunkArc(weight = 1) {
    if (chipsAll.length < 2) return;
    const start = chipsAll[Math.floor(Math.random() * chipsAll.length)];
    start.group.getWorldPosition(from);
    const near = chipsAll.filter(chip => chip !== start && chip.group.getWorldPosition(probe).distanceTo(from) < 1.3);
    if (near.length && Math.random() < .75) near[Math.floor(Math.random() * near.length)].group.getWorldPosition(to);
    else to.copy(from).add(probe.set((Math.random() - .5) * 1.2, .2 + Math.random() * .6, (Math.random() - .5) * 1.2));
    from.y += .06;
    to.y += .06;
    const length = from.distanceTo(to);
    const a = from.clone(), b = to.clone();
    emit(t => {
      const sway = Math.sin(t * Math.PI) * length * .2;
      return new THREE.Vector3(
        a.x + (b.x - a.x) * t + (Math.random() - .5) * sway,
        a.y + (b.y - a.y) * t + (Math.random() - .5) * sway * .6 + Math.sin(t * Math.PI) * length * .12,
        a.z + (b.z - a.z) * t + (Math.random() - .5) * sway);
    }, .07 + Math.random() * .1, weight);
    // The discharge shakes the stone it leaves from.
    glitchPiece = pieces.findIndex(piece => piece.chips.includes(start));
    glitchUntil = age + .09;
  }

  // A large arc that runs part of the way around the altar, above the scattered stone.
  function orbitArc(weight: number) {
    const radius = 1 + Math.random() * .4;
    const height = 18 + Math.random() * 90;
    const from = Math.random() * Math.PI * 2;
    const span = (.4 + Math.random() * .9) * (Math.random() < .5 ? -1 : 1);
    const arch = 8 + Math.random() * 18;
    emit(t => {
      const angle = from + span * t;
      const wander = Math.sin(t * Math.PI);
      const r = radius * (1 + (Math.random() - .5) * .05 * wander);
      return world(
        180 + Math.cos(angle) * 150 * r + (Math.random() - .5) * 7 * wander,
        225 + Math.sin(angle) * 190 * r + (Math.random() - .5) * 7 * wander,
        height + wander * arch + (Math.random() - .5) * 8 * wander,
      );
    }, .1 + Math.random() * .16, weight);
  }

  function draw() {
    const now = performance.now();
    // At most 60 to 75 frames a second, whatever the screen's rate (utils/frameRate.ts).
    if (!frameDue(now, last)) { frame = requestAnimationFrame(draw); return; }
    frame = 0;
    const reduced = state.reduced;
    const realElapsed = last ? Math.min((now - last) / 1000, .05) : 1 / 60;
    last = now;
    // The brand runs on real time; while it holds the altar still, the altar's own clock stops.
    const mark = reduced ? brandStep(0) : brandStep(realElapsed);
    const elapsed = realElapsed * mark.time;
    const corrupting = Number(state.corrupting);
    charge = state.synthesising ? Math.max(0, Math.min(1, (now - chargeStarted) / VAAL_SYNTHESIS_CHARGE_MS)) : 0;
    // While charging, the stone holds together and trembles. It only breaks on release.
    const targetLift = state.synthesised ? 1 : state.synthesising ? .02 + charge * .05 : 0;
    const foil = state.foil ? (1 - corrupting) * (1 - targetLift) : 0;
    if (!reduced) age += elapsed;
    const ease = (rate: number) => reduced ? 1 : 1 - Math.exp(-elapsed * rate);
    foilArrival *= reduced ? 0 : Math.exp(-elapsed * 2.15);
    foilLight += (foil - foilLight) * ease(foil > foilLight ? 4.2 : 9);
    heat += (corrupting - heat) * ease(corrupting > heat ? 18 : 22);
    lift += (targetLift - lift) * ease(targetLift > lift ? (state.synthesised ? 7 : 2.6) : 6);
    if (burstPending) {
      burstAt = age;
      burstPending = false;
    }
    // The burst: strongest at the moment of the explosion, gone in about a second and a half.
    const burst = reduced || age < burstAt ? 0 : Math.exp(-(age - burstAt) * 2.2);
    pointerNow.lerp(pointer, ease(4));
    const rite = ritualStep(realElapsed);

    // Corruption: six rigid shards jump and tremble over the fire.
    const floating = !reduced && Boolean(targetLift || lift > .014);
    if (corrupting && !floating && fracture < .012) impactTime = 0;
    impactTime += elapsed;
    fracture += ((reduced || floating ? 0 : corrupting) - fracture) * ease(corrupting ? 15 : 32);
    const impulse = corrupting ? Math.sin(impactTime * 27) * Math.exp(-impactTime * 6) : 0;
    if (rite.active) {
      heat = Math.max(heat * (1 - rite.cooling), rite.heat);
      fracture = rite.fracture;
    }
    const realSeconds = now / 1000;
    shards.forEach((item, i) => {
      item.visible = !floating;
      const { x, y, yaw, pivot, beat } = movement[i];
      const tremor = Math.sin(age * 44 + beat) * .68 + Math.sin(age * 71 - beat) * .32;
      let spread = fracture * (1 + (rite.active ? 0 : impulse) * .45);
      let shake = (rite.active ? .12 : corrupting ? 1.6 : .4) * fracture * tremor;
      if (mark.active) {
        // The brand holds the shards: its own leap and fall, its own shiver (on real time, the
        // altar's clock being stopped).
        spread = mark.spread;
        shake = mark.tremor * (Math.sin(realSeconds * 44 + beat) * .68 + Math.sin(realSeconds * 71 - beat) * .32) * 1.2;
      }
      const wrong = crooked[i], c = mark.crooked;
      const lift = mark.bump * (.6 + .4 * Math.sin(beat * 3.1));
      place(item, pivot,
        x * spread * 1.1 + shake + wrong.dx * c, y * spread * 1.1 - shake * .56 + wrong.dy * c,
        spread * 9 + Math.abs(shake) * 1.5 + wrong.rise * c + lift,
        yaw * spread + shake * .26 + wrong.yaw * c, -spread * 3.5 + wrong.tilt * c);
    });

    // Synthesis: twelve pieces drift apart, their chips break off and tumble in the cloud.
    for (const [i, piece] of pieces.entries()) {
      piece.group.visible = floating;
      if (!floating) continue;
      const { x, y, yaw, phase, depth } = suspension[i];
      const sway = Math.sin(age * 1.74 + phase);
      const bob = Math.cos(age * 2.04 + phase) * 4.7 + Math.sin(age * 3.2 - phase) * 1.9;
      const skip = (Math.sin(age * 7.3 + phase) > .977 ? 2.6 : 0) + (glitchPiece === i && age < glitchUntil ? (Math.random() - .5) * 7 : 0);
      // The explosion throws the pieces out further, then they settle into their float.
      const throwOut = 1 + burst * 1.1;
      place(piece.group, piece.pivot,
        lift * (x * 25 * depth * throwOut + sway * 4 + skip), lift * (y * 23 * depth * throwOut - 13 + bob),
        lift * (12 + depth * 24 * (1 + burst * .7) + bob * 1.4), lift * (yaw * (1 + burst * 2) + sway * 2.1), -lift * (4 + sway * 3));
      for (const chip of piece.chips) {
        const progress = Math.max(0, Math.min(1, (lift - chip.delay) / (1 - chip.delay)));
        const own = progress * progress * (3 - 2 * progress);
        const jitter = charge * (1 - lift) * (chip.small ? 1.2 : .4) * Math.sin(age * 63 + chip.phase);
        const wobble = Math.sin(age * chip.speed + chip.phase);
        chip.group.position.set(
          // Each chip leaves its neighbours: the piece spreads apart instead of moving as a block.
          chip.home.x * (1 + (chip.small ? .5 : .28) * own) + chip.outward.x * chip.drift * own * (1 + burst * .9) + jitter + Math.cos(age * chip.speed * .7 + chip.phase) * 2.5 * own,
          chip.home.y * (1 + (chip.small ? .5 : .28) * own) - chip.outward.y * chip.drift * own * (1 + burst * .9) + Math.sin(age * chip.speed * .6 + chip.phase * 2) * 2.5 * own,
          own * (chip.rise + wobble * (chip.small ? 6 : 3.5)),
        );
        chip.group.quaternion.setFromAxisAngle(chip.axis, THREE.MathUtils.degToRad(own * (chip.tumble + age * chip.spin)));
      }
    }

    // Daylight follows the pointer a little, so the relief catches it.
    key.position.set(keyHome.x + pointerNow.x * 1.8, keyHome.y, keyHome.z + pointerNow.y * 1.8);
    key.intensity = 1.8 * rite.dim * mark.dim;
    sky.intensity = .34 * (.4 + .6 * rite.dim * mark.dim);

    tintBase.setStyle(`rgb(${state.tintBase})`);
    tintLight.setStyle(state.tintLight);
    cyan.setStyle(`rgb(${state.fogTint})`);
    accent.setStyle(`rgb(${state.fogAccent})`);
    // When the card turns foil, the altar flares up, then settles to a steady glow.
    // During a sacrifice, the foil light dies out: only the red of the ritual remains.
    const bloom = foilLight * (1 + foilArrival * 1.8) * (rite.active ? 0 : 1);
    const pulse = heat * (.91 + Math.sin(age * 10) * .09);
    const gemColour = pulse > bloom || rite.active || mark.gem > 0 ? red : tintBase;
    const gemStrength = (mark.active ? mark.gem * 2.4 : Math.max(pulse * 2.4, bloom * 1.5, mark.gem * 2.4)) * rite.gem;
    const gemLevels = rite.active ? rite.gems : mark.active ? mark.gems : [1, 1, 1, 1];
    fx.uGemColour.value.copy(gemColour);
    fx.uGemGlow.value = gemStrength;
    fx.uGemLevels.value.set(...(gemLevels.concat([1, 1, 1, 1]).slice(0, 4) as [number, number, number, number]));
    for (const [i, gem] of gems.entries()) {
      const flicker = .85 + .15 * Math.sin(age * 9 + i * 2.1);
      gem.light.color.copy(gemColour);
      gem.light.intensity = gemStrength * flicker * 1.4 * (gemLevels[i] ?? 1);
      gem.material.color.copy(gemColour);
      gem.material.opacity = Math.min(1, gemStrength * .4) * (gemLevels[i] ?? 1);
      gem.sprite.scale.setScalar(.42 * (1 + foilArrival * foilLight * 1.2));
    }
    // The card is the source of light: red when it is corrupted, the tier colour when it turns foil.
    cardLight.color.copy(pulse > bloom || mark.card > 0 ? red : tintLight);
    cardLight.intensity = Math.max(pulse * 2.6 * (1 + impulse * .4), bloom * 1.6, mark.card);
    const sheenAngle = age * 1.3;
    sheen.position.copy(world(180 + Math.cos(sheenAngle) * 150, 225 + Math.sin(sheenAngle) * 190, TOP + 24));
    sheen.color.copy(tintLight);
    sheen.intensity = bloom * 4.5;

    fx.uTime.value = age;
    fx.uPulse.value = pulse;
    fx.uFoil.value = bloom;
    fx.uTint.value.copy(tintLight);
    coreUniforms.uTime.value = age;
    const glowTarget = Math.max(heat * fracture * (1.2 + impulse * .5) * (rite.active ? 1.6 : 1), mark.fire);
    fireGlow += (glowTarget - fireGlow) * ease(glowTarget > fireGlow ? 24 : 3.2);
    coreUniforms.uHeat.value = fireGlow;
    coreUniforms.uColour.value.copy(rite.cooling ? coolColour.copy(defaultCore).lerp(darkCore, rite.cooling) : defaultCore);
    if (mark.crimson > 0) coreUniforms.uColour.value.lerp(crimsonCore, mark.crimson);
    fx.uRot.value = mark.rot;
    fx.uRotGlow.value = mark.rotGlow;
    // Under the slab: the fire for the corruption, the cloud leaking out for the synthesis.
    spill.uSpill.value.copy(red).multiplyScalar(fireGlow * .8).add(scratch.copy(cyan).multiplyScalar(charge * (1 - lift) * .8));

    motes.forEach((mote, i) => {
      const isRed = mote.tone >= .46;
      const strength = isRed ? heat : foilLight;
      const life = (mote.phase + age * mote.speed * (isRed ? .83 : .37)) % 1;
      const angle = mote.angle * Math.PI * 2 + life * .17;
      const rise = life * (10 + mote.drift * (isRed ? 67 : 44));
      const position = world(
        180 + Math.cos(angle) * (124 + 24 * mote.drift + rise * .32),
        225 + Math.sin(angle) * (159 + 30 * mote.drift) - rise,
        TOP + 6 + rise * 1.4,
      );
      motePositions.set([position.x, position.y, position.z], i * 3);
      const colour = isRed ? (mote.drift > .7 ? paleMote : redMote) : (mote.drift > .58 ? tintLight : tintBase);
      const alpha = strength < .02 ? 0 : Math.sin(life * Math.PI) ** 1.5 * strength * (isRed ? .95 : .84);
      moteColours.set([colour.r, colour.g, colour.b, alpha], i * 4);
      moteSizes[i] = mote.size * (1.05 - life * .48) * 2.6;
    });
    moteGeometry.attributes.position.needsUpdate = true;
    moteGeometry.attributes.aColour.needsUpdate = true;
    moteGeometry.attributes.aSize.needsUpdate = true;

    // The cloud: it seeps from the cracks while charging, then fills the space between the debris.
    const cloudAmount = Math.max(lift, charge * .35);
    for (const puff of cloud) {
      const seep = puff.height < 30 ? charge * .5 : 0;
      const amount = Math.max(lift, seep);
      puff.sprite.visible = amount > .01;
      if (!puff.sprite.visible) continue;
      const angle = puff.angle + age * puff.swirl;
      const breathe = Math.sin(age * .6 + puff.phase);
      const spread = (.55 + .45 * lift) * (1 + burst * .35);
      puff.sprite.position.copy(world(
        180 + Math.cos(angle) * 150 * puff.radius * spread,
        225 + Math.sin(angle) * 190 * puff.radius * spread,
        puff.height * (.3 + .7 * lift) + breathe * 4,
      ));
      const size = puff.size * (.7 + .3 * lift) * UNIT;
      puff.sprite.scale.set(size, size, 1);
      puff.material.rotation = puff.rotation + age * puff.swirl * 2;
      puff.material.color.copy(puff.glowing ? accent : cyan);
      puff.material.opacity = Math.min(1, amount * puff.strength * (.75 + .25 * breathe) * (1 + burst * .8));
    }
    const arcFlash = flash.intensity > .05 ? 1 : 0;
    for (const item of cloudLights) {
      const angle = item.angle + age * item.speed;
      item.light.position.copy(world(180 + Math.cos(angle) * 140 * item.radius, 225 + Math.sin(angle) * 180 * item.radius, item.height));
      item.light.color.copy(cyan);
      item.light.intensity = cloudAmount * (5.5 + 1.2 * Math.sin(age * 3 + item.angle)) * (1 + arcFlash * .4);
    }

    // Arcs: a few between the debris while they float; a storm around the altar when it bursts.
    if (!reduced && (lift > .25 || charge > .5)) {
      arcDebt += elapsed * (lift * 3.2 + charge * (1 - lift) * 1.5 + burst * 8);
      while (arcDebt >= 1) { arcDebt -= 1; chunkArc(1 + burst); }
    }
    if (!reduced && burst > .05) {
      orbitDebt += elapsed * 26 * burst;
      while (orbitDebt >= 1) { orbitDebt -= 1; orbitArc(1 + burst * 1.6); }
    }
    for (const arc of arcs) {
      arc.life -= elapsed;
      const alive = arc.life > 0;
      arc.glow.object.visible = arc.core.object.visible = alive;
      if (!alive) continue;
      // Strike, flicker, fade.
      const fade = Math.min(1, arc.life / (arc.span * .5));
      const flicker = Math.random() > .2 ? 1 : .35;
      arc.core.material.opacity = fade * flicker;
      arc.glow.material.opacity = fade * flicker * .55;
      arc.core.material.color.copy(Math.random() > .5 ? arcCore : arcPale);
    }
    flash.color.copy(arcBlue);
    flash.intensity *= Math.exp(-elapsed * 30);
    burstLight.intensity = burst * 16;

    // Dust.
    dust.visible = floating;
    if (floating) {
      grains.forEach((grain, i) => {
        const progress = Math.max(0, Math.min(1, (lift - grain.delay) / (1 - grain.delay)));
        const own = 1 - (1 - progress) ** 3;
        const angle = grain.angle + age * grain.speed;
        const orbitX = 180 + Math.cos(angle) * 150 * grain.orbit, orbitY = 225 + Math.sin(angle) * 190 * grain.orbit;
        const height = grain.height + Math.sin(age * .8 + grain.phase) * 6;
        dummy.position.copy(world(
          grain.origin[0] + (orbitX - grain.origin[0]) * own,
          grain.origin[1] + (orbitY - grain.origin[1]) * own,
          TOP * (1 - own) + height * own,
        ));
        dummy.quaternion.setFromAxisAngle(grain.axis, age * grain.spin + grain.phase);
        dummy.scale.setScalar(grain.size * Math.min(1, progress * 4) * UNIT);
        dummy.updateMatrix();
        dust.setMatrixAt(i, dummy.matrix);
      });
      dust.instanceMatrix.needsUpdate = true;
    }

    placeCamera((corrupting ? Math.abs(impulse) * .02 : 0) + rite.shake + mark.shake);
    alignSlot();
    renderer.render(scene, camera);
    if (state.visible && !document.hidden && !reduced) frame = requestAnimationFrame(draw);
    else last = 0;
  }

  function schedule() {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(draw);
  }


  // ─── The sacrifice: the altar devours a destroyed card ───────────────────────────────
  // Act 1, judgement: daylight falls, the sigils beat, the red crack widens.
  // Act 2, burning: the page's own card burns from its edges, and its fire lights the socket.
  // Act 3, swallowing: the floor opens, the ashes are drawn in, the stone slams shut and cools.
  const ritual = {
    startedAt: -Infinity,
    burnAt: Infinity,
    done: undefined as (() => void) | undefined,
    card: undefined as HTMLElement | undefined,
    burner: undefined as ReturnType<typeof createBurner> | undefined,
    centre: [180, 225] as Pair,
    size: [100, 140] as Pair,
    slammed: false,
    scorch: 0,
  };
  // The real card turns to dust: a mask erases it in irregular flakes, from one corner across,
  // and every flake that leaves becomes a grain of dust of the colour it had on the card.
  function createBurner(face: HTMLElement, aspect: number, onDust: (u: number, v: number, colour: [number, number, number]) => void) {
    const width = 140, height = Math.max(1, Math.round(140 * aspect));
    const random = seeded(Math.floor(Math.random() * 1e9));
    const lattice = Array.from({ length: 33 * 33 }, random);
    const value = (x: number, y: number) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (i: number, j: number) => lattice[(j & 31) * 33 + (i & 31)];
      return (at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) + (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy;
    };
    // From the top right corner to the bottom left, broken into chunky flakes.
    const field = new Float32Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const u = (x + .5) / width, v = (y + .5) / height;
      const sweep = (1 - u) * .55 + v * .45;
      const flakes = value(u * 9, v * 9 * aspect) * .5 + value(u * 24, v * 24 * aspect) * .3 + value(u * 60, v * 60 * aspect) * .2;
      field[y * width + x] = sweep * .82 + flakes * .38;
    }
    // The colours of the card, read from its own pictures: no screenshot needed.
    const colours = new Uint8ClampedArray(width * height * 4);
    {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d')!;
      const background = getComputedStyle(face).backgroundColor;
      context.fillStyle = background && !/rgba\(0, 0, 0, 0\)|transparent/.test(background) ? background : '#2b1d16';
      context.fillRect(0, 0, width, height);
      const box = face.getBoundingClientRect();
      for (const image of Array.from(face.querySelectorAll('img'))) {
        const rect = image.getBoundingClientRect();
        if (!image.complete || !rect.width || !box.width) continue;
        try {
          context.drawImage(image, (rect.left - box.left) / box.width * width, (rect.top - box.top) / box.height * height, rect.width / box.width * width, rect.height / box.height * height);
        } catch { /* an image that cannot be drawn keeps the background colour */ }
      }
      try {
        colours.set(context.getImageData(0, 0, width, height).data);
      } catch {
        for (let i = 0; i < colours.length; i += 4) colours.set([70, 52, 40, 255], i);
      }
    }
    const make = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      return canvas;
    };
    const mask = make(), layer = make();
    const maskContext = mask.getContext('2d')!, layerContext = layer.getContext('2d')!;
    const maskImage = maskContext.createImageData(width, height), layerImage = layerContext.createImageData(width, height);
    Object.assign(layer.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '20', borderRadius: 'inherit' });
    layer.setAttribute('aria-hidden', 'true');
    face.append(layer);
    for (const property of ['mask-size', '-webkit-mask-size']) face.style.setProperty(property, '100% 100%');
    for (const property of ['mask-repeat', '-webkit-mask-repeat']) face.style.setProperty(property, 'no-repeat');
    let previous = -Infinity;
    return {
      draw(burn: number, dust = true) {
        for (let i = 0; i < field.length; i++) {
          const f = field[i] - burn;
          const alive = f > 0;
          maskImage.data[i * 4 + 3] = alive ? Math.min(255, f / .006 * 255) : 0;
          // Just before it goes, the card greys and loses its colour.
          const fading = alive ? Math.max(0, 1 - f / .07) : 0;
          layerImage.data.set([58, 52, 50, fading * fading * 200], i * 4);
          if (dust && !alive && field[i] > previous && Math.random() < .42) {
            onDust((i % width + .5) / width, (Math.floor(i / width) + .5) / height, [colours[i * 4], colours[i * 4 + 1], colours[i * 4 + 2]]);
          }
        }
        previous = burn;
        maskContext.putImageData(maskImage, 0, 0);
        layerContext.putImageData(layerImage, 0, 0);
        const url = `url(${mask.toDataURL()})`;
        face.style.setProperty('mask-image', url);
        face.style.setProperty('-webkit-mask-image', url);
      },
      dispose() {
        layer.remove();
        for (const property of ['mask-image', '-webkit-mask-image', 'mask-size', '-webkit-mask-size', 'mask-repeat', '-webkit-mask-repeat']) face.style.removeProperty(property);
      },
    };
  }
  const fireLight = new THREE.PointLight(0xff7a2a, 0, 2.4, 1.6);
  scene.add(fireLight);

  // Embers (additive light) and ash (dark flakes), with their own little physics.
  const particles = (count: number, blending: THREE.Blending, fade?: THREE.Color, drag = 1.2) => {
    const positions = new Float32Array(count * 3), colours = new Float32Array(count * 4), sizes = new Float32Array(count);
    const geometry = keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aColour', new THREE.BufferAttribute(colours, 4).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(geometry, keep(new THREE.ShaderMaterial({
      vertexShader: moteVertex, fragmentShader: moteFragment, uniforms: moteUniforms, transparent: true, depthWrite: false, blending,
    })));
    points.frustumCulled = false;
    points.renderOrder = 8;
    scene.add(points);
    const tint = new THREE.Color();
    const items = Array.from({ length: count }, () => ({
      position: new THREE.Vector3(), velocity: new THREE.Vector3(), life: 0, span: 1, size: 1, colour: new THREE.Color(), alpha: 1,
    }));
    let cursor = 0;
    // A grain that is out keeps the same values from then on (it no longer moves, its light is 0).
    // Once every grain is out and has been written so, the buffers hold what the next frames would
    // write again: they are left as they are, neither walked nor sent to the graphics card. The dust
    // of the card is 9000 grains, walked and sent at every frame while the Altar waited (measured
    // December 11, 2026, a slowed-down machine).
    let settled = false;
    return {
      emit(position: THREE.Vector3, velocity: THREE.Vector3, span: number, size: number, colour: THREE.Color, alpha = 1) {
        const item = items[cursor];
        cursor = (cursor + 1) % count;
        item.position.copy(position);
        item.velocity.copy(velocity);
        item.life = item.span = span;
        item.size = size;
        item.colour.copy(colour);
        item.alpha = alpha;
        settled = false;
      },
      /** Ends every grain still alive in a few frames, where it is. */
      swallow() {
        for (const item of items) if (item.life > 0) item.life = Math.min(item.life, .08 + Math.random() * .06);
      },
      update(elapsed: number, pull: number, sink: THREE.Vector3) {
        if (settled) return;
        let alive = false;
        items.forEach((item, i) => {
          if (item.life > 0) {
            alive = true;
            item.life -= elapsed;
            // Act 3: everything spirals into the opening crack.
            if (pull > 0) {
              probe.subVectors(sink, item.position);
              const distance = probe.length() || 1;
              item.velocity.addScaledVector(probe, pull * elapsed * 9 / distance);
              item.velocity.x += -probe.z / distance * pull * elapsed * 3;
              item.velocity.z += probe.x / distance * pull * elapsed * 3;
              if (distance < .08) item.life = Math.min(item.life, .05);
            }
            item.velocity.multiplyScalar(Math.exp(-elapsed * drag));
            item.velocity.x += Math.sin(age * 3 + i) * elapsed * .25;
            item.velocity.z += Math.cos(age * 2.3 + i * 1.7) * elapsed * .25;
            item.position.addScaledVector(item.velocity, elapsed);
          }
          const t = Math.max(0, item.life / item.span);
          positions.set([item.position.x, item.position.y, item.position.z], i * 3);
          const shade = fade ? tint.copy(item.colour).lerp(fade, Math.min(1, (1 - t) * 1.6)) : item.colour;
          colours.set([shade.r, shade.g, shade.b, item.life > 0 ? Math.min(1, t * 4) * item.alpha : 0], i * 4);
          sizes[i] = item.size * (.5 + t * .6);
        });
        geometry.attributes.position.needsUpdate = true;
        geometry.attributes.aColour.needsUpdate = true;
        geometry.attributes.aSize.needsUpdate = true;
        // Written with every grain out: the next frames would write the same.
        settled = !alive;
      },
    };
  };
  const embers = particles(260, THREE.AdditiveBlending);
  // The dust of the card: its own colours, turning to grey ash as it drifts away.
  const cardDust = particles(9000, THREE.NormalBlending, new THREE.Color().setStyle('#4a4440'), .35);
  const ash = particles(260, THREE.NormalBlending);
  const smoke = Array.from({ length: 22 }, (_, i) => {
    const material = keep(new THREE.SpriteMaterial({ map: puffTextures[i % 3], transparent: true, depthWrite: false, opacity: 0, color: 0x2b2421 }));
    const sprite = new THREE.Sprite(material);
    sprite.visible = false;
    scene.add(sprite);
    return { sprite, material, life: 0, span: 1, grow: 1, spin: 0 };
  });
  let smokeCursor = 0;
  // The scorch mark left on the floor of the socket.
  const scorchCanvas = document.createElement('canvas');
  scorchCanvas.width = scorchCanvas.height = 256;
  {
    const ctx = scorchCanvas.getContext('2d')!;
    const image = ctx.createImageData(256, 256);
    const rough = seeded(4242);
    const lattice = Array.from({ length: 17 * 17 }, rough);
    const value = (x: number, y: number) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const at = (i: number, j: number) => lattice[(j % 16) * 17 + (i % 16)];
      return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
    };
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const u = x / 256 - .5, v = y / 256 - .5;
      const n = value(x / 32, y / 32) * .6 + value(x / 10, y / 10) * .4;
      const shape = Math.max(0, 1 - Math.hypot(u * 2.1, v * 1.7) * (1.05 - n * .55));
      image.data.set([18, 10, 8, Math.min(1, shape * 1.6) * 255], (y * 256 + x) * 4);
    }
    ctx.putImageData(image, 0, 0);
  }
  const scorchTexture = keep(new THREE.CanvasTexture(scorchCanvas));
  scorchTexture.colorSpace = THREE.SRGBColorSpace;
  const scorch = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: scorchTexture, transparent: true, opacity: 0, depthWrite: false })));
  scorch.rotation.x = -Math.PI / 2;
  scorch.visible = false;
  scene.add(scorch);
  const emberColour = new THREE.Color().setStyle('#ff8a3a');
  const hotColour = new THREE.Color().setStyle('#ffd27a');
  const ashColour = new THREE.Color().setStyle('#3a332f');
  const dustColour = new THREE.Color().setStyle('#7d6e64');
  const coolColour = new THREE.Color();
  const defaultCore = new THREE.Color().setStyle('rgb(255, 72, 28)');
  const darkCore = new THREE.Color().setStyle('rgb(110, 12, 6)');
  const cardPoint = new THREE.Vector3();

  function startBurn(card: HTMLElement) {
    if (!slot) return false;
    const { element, root } = slot;
    const width = card.offsetWidth || element.offsetWidth, height = card.offsetHeight || element.offsetHeight;
    if (!width || !height) return false;
    const inSlot = card.offsetParent === element;
    const left = element.offsetLeft - root.offsetLeft + (inSlot ? card.offsetLeft : 0);
    const top = element.offsetTop - root.offsetTop + (inSlot ? card.offsetTop : 0);
    const offsetX = (view.boxWidth - 360 * view.scale) / 2, offsetY = (view.boxHeight - 450 * view.scale) / 2;
    ritual.centre = [(left + width / 2 - offsetX) / view.scale, (top + height / 2 - offsetY) / view.scale];
    ritual.size = [width / view.scale, height / view.scale];
    const face = card.querySelector<HTMLElement>('.altar-card__face--front') ?? card;
    ritual.card = card;
    const grain = new THREE.Color();
    ritual.burner = createBurner(face, height / width, (u, v, [r, g, b]) => {
      cardPoint.copy(world(ritual.centre[0] + (u - .5) * ritual.size[0], ritual.centre[1] + (v - .5) * ritual.size[1], FLOOR + 2));
      grain.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
      // Blown away to the right and up, as if by a breath, with a little turbulence.
      cardDust.emit(cardPoint, new THREE.Vector3(.45 + Math.random() * .9, .2 + Math.random() * .55, -(.15 + Math.random() * .5)),
        1.6 + Math.random() * 1.4, 1.8 + Math.random() * 2.6, grain, 1);
    });
    ritual.burnAt = ritual.startedAt + PRELUDE;
    ritual.slammed = false;
    return true;
  }

  function endRitual() {
    ritual.burner?.dispose();
    ritual.burner = undefined;
    ritual.card = undefined;
    ritual.startedAt = -Infinity;
    ritual.burnAt = Infinity;
    fireLight.intensity = 0;
  }

  /** Advances the sacrifice and returns what it imposes on the rest of the scene. */
  // Timeline of the sacrifice, in seconds.
  const PRELUDE = .7, BURN = 1.6, HOLD = .22, SLAM = .12, COOL = 1.3;
  const CLOSED = BURN + HOLD + SLAM;

  function ritualStep(elapsed: number) {
    const effect = { active: false, heat: 0, fracture: 0, dim: 1, gem: 1, gems: [1, 1, 1, 1] as number[], shake: 0, cooling: 0 };
    const since = age - ritual.startedAt;
    const burning = age - ritual.burnAt;
    const sink = world(ritual.centre[0], ritual.centre[1], FLOOR - 10);
    let pull = 0;
    if (Number.isFinite(ritual.startedAt) && since >= 0 && burning < CLOSED + COOL) {
      effect.active = true;
      effect.heat = 1;
      const smooth = (t: number) => {
        const x = Math.max(0, Math.min(1, t));
        return x * x * (3 - 2 * x);
      };
      if (burning < 0) {
        // Tension: the stone stays shut, the day falls, the sigils catch one after the other,
        // and the edges of the card begin to scorch.
        const t = since / PRELUDE;
        effect.dim = 1 - .6 * smooth(t);
        effect.gems = sigils.map((_, i) => smooth((since - .08 - i * .13) / .16));
        effect.gem = Math.max(...effect.gems);
        ritual.burner?.draw(-.06, false);
      } else if (burning < BURN) {
        // Dissolving: one progress drives everything. The more the card turns to dust,
        // the wider the stone opens over its fire and the more the dust is drawn in.
        const progress = smooth(burning / BURN);
        const burn = -.02 + progress * 1.27;
        ritual.burner?.draw(burn);
        effect.dim = .4;
        effect.fracture = progress * .85 + Math.sin(age * 17) * .012 * progress;
        pull = Math.max(0, (progress - .8) / .2 * .8);
        // The only fire is under the stone: its light rises through the cracks as they open.
        fireLight.position.copy(world(ritual.centre[0], ritual.centre[1], FLOOR + 8));
        fireLight.intensity = effect.fracture * 5 * (.82 + .18 * Math.sin(age * 23) * Math.sin(age * 13.7));
      } else if (burning < CLOSED) {
        // The card is gone. A held breath while the last ashes fall in, then the stone slams shut.
        ritual.burner?.draw(1.3);
        fireLight.intensity *= Math.exp(-elapsed * 2.5);
        effect.dim = .4;
        pull = 1;
        const slam = Math.max(0, (burning - BURN - HOLD) / SLAM);
        effect.fracture = slam > 0 ? .85 - .73 * slam * slam : .85 + Math.sin(age * 9) * .015;
      } else {
        if (!ritual.slammed) {
          ritual.slammed = true;
          // No scorch mark: the empty socket goes straight back to its stone.
          // The stone has swallowed everything: what was still in the air goes with it.
          for (const system of [cardDust, embers, ash]) system.swallow();
          if (ritual.card) ritual.card.style.opacity = '0';
          ritual.burner?.dispose();
          ritual.burner = undefined;
          ritual.done?.();
          ritual.done = undefined;
        }
        // Shut. The cracks cool from red to nothing and the day comes back.
        fireLight.intensity *= Math.exp(-elapsed * 3.5);
        const after = burning - CLOSED;
        effect.fracture = Math.max(0, .12 * (1 - after / COOL));
        effect.cooling = Math.min(1, after / COOL);
        effect.heat = 1 - effect.cooling;
        effect.shake = Math.exp(-after * 14) * .045;
        effect.dim = .4 + .6 * smooth(after / (COOL * .9));
        effect.gem = 1 - effect.cooling;
      }
    } else if (Number.isFinite(ritual.startedAt) && burning >= CLOSED + COOL) {
      endRitual();
    }
    embers.update(elapsed, pull, sink);
    ash.update(elapsed, pull, sink);
    cardDust.update(elapsed, pull, sink);
    for (const puff of smoke) {
      puff.life -= elapsed;
      puff.sprite.visible = puff.life > 0;
      if (!puff.sprite.visible) continue;
      const t = 1 - puff.life / puff.span;
      puff.sprite.position.y += elapsed * .32;
      if (pull > 0) puff.sprite.position.lerp(probe.copy(sink).setY(Math.max(sink.y, (FLOOR + 14) * UNIT)), elapsed * pull * 1.6);
      if (ritual.slammed) puff.life = Math.min(puff.life, .18);
      const size = (.25 + t * .9) * puff.grow;
      puff.sprite.scale.set(size, size, 1);
      puff.material.rotation += elapsed * puff.spin;
      puff.material.opacity = Math.sin(t * Math.PI) * .42 * (ritual.slammed ? Math.max(0, puff.life / .18) : 1);
    }
    ritual.scorch = Math.max(0, ritual.scorch - elapsed / 9);
    scorch.visible = ritual.scorch > 0;
    if (scorch.visible) {
      scorch.position.copy(world(ritual.centre[0], ritual.centre[1], FLOOR + .6));
      scorch.scale.set(ritual.size[0] * 1.15 * UNIT, ritual.size[1] * 1.1 * UNIT, 1);
      (scorch.material as THREE.MeshBasicMaterial).opacity = Math.min(.85, ritual.scorch * 1.4);
    }
    return effect;
  }

  function puffSmoke() {
    const puff = smoke[smokeCursor];
    smokeCursor = (smokeCursor + 1) % smoke.length;
    const edge = Math.random() * 4;
    const along = Math.random() - .5;
    const [cx, cy] = ritual.centre, [w, h] = ritual.size;
    const x = edge < 1 ? cx + along * w : edge < 2 ? cx + along * w : edge < 3 ? cx - w / 2 : cx + w / 2;
    const y = edge < 1 ? cy - h / 2 : edge < 2 ? cy + h / 2 : cy + along * h;
    puff.sprite.position.copy(world(x, y, FLOOR + 6));
    puff.life = puff.span = 1.4 + Math.random() * 1.2;
    puff.grow = .7 + Math.random() * .7;
    puff.spin = (Math.random() - .5) * .8;
  }

  // ─── The brand: the third Vaal of too many corrupts the card ─────────────────────────
  // Unlike the synthesis, nothing flies apart and nothing floats: the stone stops, then caves in.
  // Act 1, stillness: the shards leap as for any Vaal and stop dead at the top of their leap. Time
  //   stops: the embers hang in the air, the fire stops flowing. The sigils go out one by one.
  // Act 2, implosion: the shards are sucked in and slam shut, but crooked: the seal closes wrong.
  //   The fire turns crimson, near black; dark embers and black dust burst from the seams.
  // Act 3, the mark: veins crawl from the socket through the stone, one heavy heartbeat shakes the
  //   altar and brands the card. The altar keeps its scar (crooked stones, veins, a slow beat)
  //   until the next Vaal, or until the card leaves.
  // Timeline of the brand, in seconds (real time: the stillness stops the altar's own clock).
  const BRAND = { rise: .35, still: 1.2, slam: 1.5, settle: 2.1, beat: 2.55, end: 4.4 };
  const brandRandom = seeded(6661);
  // How each shard sits once the seal has closed wrong: off its place, raised, turned, tipped.
  const crooked = movement.map(() => ({
    dx: (brandRandom() - .5) * 5.5, dy: (brandRandom() - .5) * 5.5, rise: .6 + brandRandom() * 3,
    yaw: (brandRandom() - .5) * 7, tilt: (brandRandom() - .5) * 6,
  }));
  const crimsonCore = new THREE.Color().setStyle('rgb(160, 8, 4)');
  const brandEmber = new THREE.Color().setStyle('#ff3416');
  const brandAsh = new THREE.Color().setStyle('#120606');
  const brandState = {
    /** Seconds since the brand began; Infinity when none plays. */
    clock: Infinity,
    /** The shards' spread when it began: the leap starts from where the Vaal left them. */
    from: 0,
    done: undefined as (() => void) | undefined,
    mark: undefined as (() => void) | undefined,
    burst: false,
    /** The lasting scar, 0 to 1, and where it is heading. */
    scar: 0,
    scarTarget: 0,
  };
  // The shock of the slam: a dark ring that runs over the floor around the altar.
  const shockCanvas = document.createElement('canvas');
  shockCanvas.width = shockCanvas.height = 256;
  {
    const ctx = shockCanvas.getContext('2d')!;
    const ring = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    ring.addColorStop(0, 'rgba(0,0,0,0)');
    ring.addColorStop(.62, 'rgba(0,0,0,0)');
    ring.addColorStop(.8, 'rgba(255,255,255,1)');
    ring.addColorStop(.9, 'rgba(255,255,255,.35)');
    ring.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ring;
    ctx.fillRect(0, 0, 256, 256);
  }
  const shockTexture = keep(new THREE.CanvasTexture(shockCanvas));
  const shockMaterial = keep(new THREE.MeshBasicMaterial({ map: shockTexture, color: 0x2a0402, transparent: true, opacity: 0, depthWrite: false }));
  const shock = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), shockMaterial);
  shock.rotation.x = -Math.PI / 2;
  shock.position.set(0, .004, 0);
  shock.visible = false;
  scene.add(shock);
  const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
  const smoothUnit = (t: number) => { const x = clamp01(t); return x * x * (3 - 2 * x); };

  function brandBurst() {
    // Dark embers and black dust thrown up from the seams as the stone slams shut.
    const position = new THREE.Vector3(), velocity = new THREE.Vector3();
    for (let i = 0; i < 200; i++) {
      const angle = Math.random() * Math.PI * 2, radius = .2 + Math.random() * .8;
      position.copy(world(180 + Math.cos(angle) * 150 * radius, 225 + Math.sin(angle) * 190 * radius, TOP + 3));
      const out = .25 + Math.random() * .9;
      velocity.set(Math.cos(angle) * out, .5 + Math.random() * 1.5, Math.sin(angle) * out);
      embers.emit(position, velocity, .5 + Math.random() * .9, 2.4 + Math.random() * 3.6, brandEmber, 1);
    }
    for (let i = 0; i < 110; i++) {
      const angle = Math.random() * Math.PI * 2, radius = .15 + Math.random() * .85;
      position.copy(world(180 + Math.cos(angle) * 150 * radius, 225 + Math.sin(angle) * 190 * radius, TOP + 2));
      const out = .15 + Math.random() * .6;
      velocity.set(Math.cos(angle) * out, .35 + Math.random() * 1.1, Math.sin(angle) * out);
      ash.emit(position, velocity, 1 + Math.random() * 1.4, 3.6 + Math.random() * 5.4, brandAsh, .95);
    }
  }

  /** Advances the brand (in real time) and returns what it imposes on the rest of the scene. */
  function brandStep(elapsed: number) {
    const effect = {
      active: false, time: 1, spread: 0, tremor: 0, crooked: 0, bump: 0, dim: 1,
      gems: [1, 1, 1, 1] as number[], gem: 0, fire: 0, crimson: 0, rot: 0, rotGlow: 0, shake: 0, card: 0,
    };
    if (!Number.isFinite(brandState.clock)) shock.visible = false;
    brandState.scar += (brandState.scarTarget - brandState.scar) * (1 - Math.exp(-elapsed * (brandState.scarTarget > brandState.scar ? 3 : 2.4)));
    if (Number.isFinite(brandState.clock)) {
      brandState.clock += elapsed;
      const t = brandState.clock;
      effect.active = true;
      effect.gem = 1;
      if (t < BRAND.rise) {
        // The leap: higher than any Vaal, still trembling.
        const k = 1 - (1 - t / BRAND.rise) ** 3;
        effect.spread = brandState.from + (1.6 - brandState.from) * k;
        effect.tremor = 1 - k;
        effect.dim = 1 - .15 * k;
      } else if (t < BRAND.still) {
        // Stillness: the altar's clock stops, the sigils go out, the day falls. At the very end the
        // stone starts to shiver, held back.
        const since = t - BRAND.rise;
        effect.time = Math.exp(-since * 28);
        effect.spread = 1.6;
        effect.gems = sigils.map((_, i) => 1 - smoothUnit((since - .12 - i * .15) / .12)).concat([1, 1, 1, 1]).slice(0, 4);
        effect.dim = .85 - .5 * smoothUnit(since / .6);
        effect.tremor = smoothUnit((t - (BRAND.still - .3)) / .3) * .45;
        effect.fire = .6;
      } else if (t < BRAND.slam) {
        // The implosion: sucked in, faster and faster.
        const u = (t - BRAND.still) / (BRAND.slam - BRAND.still);
        effect.spread = 1.6 + (-.16 - 1.6) * u * u * u;
        effect.gems = [0, 0, 0, 0];
        effect.dim = .35;
        effect.crimson = u;
        effect.fire = .6 + u;
      } else {
        if (!brandState.burst) {
          brandState.burst = true;
          brandBurst();
        }
        const sinceSlam = t - BRAND.slam;
        // Shut, crooked: a short bounce off the pressed-in stone, then each shard sits wrong.
        const u = clamp01(sinceSlam / (BRAND.settle - BRAND.slam));
        effect.spread = -.16 * Math.exp(-u * 5) * Math.cos(u * 15);
        const back = 1.70158;
        effect.crooked = u >= 1 ? 1 : 1 + (back + 1) * (u - 1) ** 3 + back * (u - 1) ** 2;
        effect.shake = Math.exp(-sinceSlam * 10) * .07;
        const wave = clamp01(sinceSlam / .9);
        shock.visible = wave < 1;
        shock.scale.set(4.2 + wave * 5.5, 4.8 + wave * 6.3, 1);
        shockMaterial.opacity = (1 - wave) ** 1.6 * .85;
        effect.card = Math.exp(-sinceSlam * 6) * 2.5;
        effect.crimson = 1;
        effect.fire = .4 + 1.6 * Math.exp(-sinceSlam * 2.6);
        // The veins crawl out from the socket.
        effect.rot = 1 - (1 - clamp01((sinceSlam - .05) / 1.9)) ** 3;
        effect.rotGlow = effect.rot * 1.1;
        // One heavy heartbeat: it brands the card.
        const beat = Math.exp(-(((t - BRAND.beat) * 6.5) ** 2));
        if (t >= BRAND.beat && brandState.mark) {
          brandState.mark();
          brandState.mark = undefined;
        }
        effect.gems = [1, 1, 1, 1].map(() => smoothUnit((t - BRAND.beat + .08) / .08));
        effect.gem = (t < BRAND.beat ? 0 : .35) + beat * 2.4;
        effect.bump = beat * 2.6;
        effect.shake += beat * .03;
        effect.card += beat * 3.2;
        effect.fire += beat * 1.3;
        effect.rotGlow += beat * .9;
        effect.dim = t < BRAND.beat ? .35 : .35 + .5 * smoothUnit((t - BRAND.beat) / (BRAND.end - BRAND.beat));
        if (t >= BRAND.end) {
          // The rite is over: the scar takes over where it left the altar.
          brandState.clock = Infinity;
          brandState.scar = brandState.scarTarget = 1;
          const done = brandState.done;
          brandState.done = undefined;
          done?.();
        }
      }
      if (Number.isFinite(brandState.clock)) return effect;
      // Just over: this very frame is already the scar's.
      return brandStep(0);
    }
    // The scar: crooked stones, veins that beat slowly, a crimson glow in the seams.
    const scar = brandState.scar;
    if (scar > .001) {
      const throb = Math.max(0, Math.sin(age * 3.1)) ** 14 + .6 * Math.max(0, Math.sin(age * 3.1 - .55)) ** 14;
      effect.crooked = scar;
      effect.rot = scar;
      effect.rotGlow = scar * (.5 + .9 * throb);
      effect.gem = scar * (.3 + .5 * throb);
      effect.fire = scar * (.35 + .3 * throb);
      effect.crimson = scar;
      effect.bump = throb * .6 * scar;
      effect.card = throb * .8 * scar;
      effect.dim = 1 - .15 * scar;
    }
    return effect;
  }

  // Dev only: jump to the settled state of the current effect, for captures on slow software renderers.
  if (import.meta.dev) Object.assign(window, { __seal3d: {
  /** Seconds into the brand that plays (Infinity when none), for captures at a given moment. */
  brandClock: () => brandState.clock,
  jump(seconds = 3) {
    if (state.synthesised) {
      lift = 1;
      burstAt = age + seconds - .25;
    }
    if (state.corrupting) { heat = 1; fracture = 1; }
    if (state.foil) foilLight = 1;
    age += seconds;
    impactTime += seconds;
  } } });

  // The shaders are compiled in the background (where the browser allows it), not on the first
  // frame: the page goes on moving while the GPU prepares the stone.
  await breathe();
  // The stone's maps never move on it: their transforms are worked out once (utils/freezeTextureTransforms.ts).
  freezeTextureTransforms(scene);
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  await breathe();

  return {
    /** Burns the card on the altar. Resolves once the stone has closed over its ashes. */
    async sacrifice(card: HTMLElement) {
      endRitual();
      ritual.startedAt = age;
      if (!startBurn(card)) {
        ritual.startedAt = -Infinity;
        return false;
      }
      signalSeal({ kind: 'sacrifice', prelude: PRELUDE, burn: BURN, hold: HOLD, slam: SLAM });
      schedule();
      await new Promise<void>(resolve => { ritual.done = resolve; });
      return true;
    },
    /** Corrupts the card on the altar: calls mark() when the card must take its finish, resolves
     * when the rite is over. The altar keeps its scar until the next Vaal or clearScar(). */
    async brand(mark: () => void) {
      brandState.done?.();
      if (state.reduced) {
        mark();
        brandState.scar = brandState.scarTarget = 1;
        schedule();
        return true;
      }
      Object.assign(brandState, { clock: 0, from: fracture, mark, burst: false, scar: 0, scarTarget: 0 });
      signalSeal({ kind: 'brand', still: BRAND.still, slam: BRAND.slam, beat: BRAND.beat, end: BRAND.end });
      schedule();
      await new Promise<void>(resolve => { brandState.done = resolve; });
      return true;
    },
    /** The corrupted card left the altar: the scar fades. */
    clearScar() {
      brandState.scarTarget = 0;
      schedule();
    },
    update(next: SealState) {
      // A new Vaal begins: the scar of the last brand fades.
      if (next.corrupting && !state.corrupting && !Number.isFinite(brandState.clock)) brandState.scarTarget = 0;
      if (next.foil && !state.foil) { foilArrival = 1; signalSeal({ kind: 'foil' }); }
      if (next.synthesising && !state.synthesising) { chargeStarted = performance.now(); signalSeal({ kind: 'charge', ms: VAAL_SYNTHESIS_CHARGE_MS }); }
      if (!next.synthesising && state.synthesising) chargeEndedAt = performance.now();
      if (next.synthesised && !state.synthesised && (state.synthesising || next.synthesising || performance.now() - chargeEndedAt < 1500)) {
        burstPending = true;
        signalSeal({ kind: 'burst' });
      }
      state = next;
      schedule();
    },
    /** Pointer position over the altar, from -1 to 1 on both axes. */
    pointer(x: number, y: number) {
      pointer.set(x, y);
      schedule();
    },
    /** The card slot that must lie on the socket floor, and the seal box it is measured from. */
    attachSlot(element: HTMLElement | null, root: HTMLElement) {
      if (slot && slot.element !== element) slot.element.style.transform = '';
      slotSizes.disconnect();
      slot = element ? { element, root } : undefined;
      slotBox = undefined;
      slotTransform = '';
      if (element) { slotSizes.observe(element); slotSizes.observe(root); }
      schedule();
    },
    /** Places the canvas so that the SVG box (width × height, preserveAspectRatio meet) lines up. */
    layout(width: number, height: number) {
      const scale = Math.min(width / 360, height / 450);
      if (!scale) return;
      const left = (width - 360 * scale) / 2 + VIEW.x * scale;
      const top = (height - 450 * scale) / 2 + VIEW.y * scale;
      view = { left, top, width: VIEW.width * scale, height: VIEW.height * scale, scale, boxWidth: width, boxHeight: height };
      slotBox = undefined;
      Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${view.width}px`, height: `${view.height}px` });
      const ratio = Math.min(devicePixelRatio, 2);
      renderer.setPixelRatio(ratio);
      renderer.setSize(Math.round(view.width), Math.round(view.height), false);
      moteUniforms.uScale.value = scale * ratio;
      for (const arc of arcs) for (const line of [arc.glow, arc.core]) line.material.resolution.set(view.width, view.height);
      schedule();
    },
    dispose() {
      ritual.done?.();
      brandState.mark?.();
      brandState.done?.();
      endRitual();
      cancelAnimationFrame(frame);
      slotSizes.disconnect();
      if (slot) {
        slot.element.style.transform = '';
        slot.element.style.transformOrigin = '';
      }
      for (const item of disposables) item.dispose();
      renderer.dispose();
    },
  };
}

/** CSS matrix3d that maps the four source corners onto the four target corners. */
function homography(from: Pair[], to: Pair[]) {
  const rows: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], [u, v] = to[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  // Gaussian elimination on the 8 × 9 augmented matrix.
  for (let column = 0; column < 8; column++) {
    let best = column;
    for (let row = column + 1; row < 8; row++) if (Math.abs(rows[row][column]) > Math.abs(rows[best][column])) best = row;
    [rows[column], rows[best]] = [rows[best], rows[column]];
    const pivot = rows[column][column] || 1e-12;
    for (let k = column; k < 9; k++) rows[column][k] /= pivot;
    for (let row = 0; row < 8; row++) {
      if (row === column) continue;
      const factor = rows[row][column];
      for (let k = column; k < 9; k++) rows[row][k] -= factor * rows[column][k];
    }
  }
  const [h0, h1, h2, h3, h4, h5, h6, h7] = rows.map(row => row[8]);
  return `matrix3d(${[h0, h3, 0, h6, h1, h4, 0, h7, 0, 0, 1, 0, h2, h5, 0, 1].map(n => n.toFixed(8)).join(',')})`;
}

export type Seal3D = Awaited<ReturnType<typeof createSeal3D>>;
