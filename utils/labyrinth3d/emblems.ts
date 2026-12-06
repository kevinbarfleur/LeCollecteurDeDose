import * as THREE from 'three';
import type { AscendancyId } from '~/types/ascendancy';
import { goldMaterial } from '~/utils/labyrinth3d/materials';

// The four emblems in relief, drawn from the same designs as the 2D sigils
// (components/ascendancy/AscendancySigil.vue): a plate cut and extruded, and gold wire for the
// engraving. Two finishes: solid gold, or a crystal lit from inside by the ascendancy's hue.

export type EmblemFinish = 'gold' | 'crystal';
export const hues: Record<AscendancyId, number> = {
  vaal_priest: 0xd0402e, perandus_gambler: 0xe0a83e, karui_guardian: 0x34b08f, kalguuran_explorer: 0x4f8fe0,
};

// Sigil units (0..100, y down) to world units (radius 1, y up).
const P = (x: number, y: number, z = 0) => new THREE.Vector3((x - 50) / 50, (50 - y) / 50, z);
const shapeOf = (points: [number, number][]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2((x - 50) / 50, (50 - y) / 50)));

function spiral(cx: number, cy: number, turns: number, radius: number, z: number) {
  const points: THREE.Vector3[] = [];
  for (let step = 0; step <= turns * 48; step++) {
    const angle = step / 48 * Math.PI * 2;
    const r = radius * step / (turns * 48);
    points.push(P(cx + r * Math.cos(angle), cy + r * Math.sin(angle), z));
  }
  return points;
}

function wire(points: THREE.Vector3[], radius: number, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal', 0);
  return new THREE.TubeGeometry(curve, Math.max(8, points.length * 3), radius, 10, closed);
}
function segments(lines: [number, number, number, number][], z: number, radius: number) {
  return lines.map(([x1, y1, x2, y2]) => {
    const path = new THREE.LineCurve3(P(x1, y1, z), P(x2, y2, z));
    return new THREE.TubeGeometry(path, 2, radius, 8, false);
  });
}
function plate(shape: THREE.Shape, depth: number) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: .035, bevelSize: .03, bevelSegments: 4, curveSegments: 48 });
  geometry.translate(0, 0, -depth);
  return geometry;
}
function disc(cx: number, cy: number, r: number, depth: number) {
  const shape = new THREE.Shape();
  shape.absarc((cx - 50) / 50, (50 - cy) / 50, r / 50, 0, Math.PI * 2, false);
  return plate(shape, depth);
}

/** Builds one emblem. The group faces +z; `light` is its inner glow, `wires` its engraving. */
export function createEmblem(id: AscendancyId, finish: EmblemFinish) {
  const group = new THREE.Group();
  const hue = new THREE.Color(hues[id]);
  const gold = goldMaterial(5, 0xf0c47a, .22);
  const plateMaterial = finish === 'gold'
    ? goldMaterial(8, 0xa8773e, .48)
    : new THREE.MeshPhysicalMaterial({
      color: hue.clone().lerp(new THREE.Color(0xffffff), .35), transmission: 1, thickness: .6, roughness: .06, ior: 1.6,
      attenuationColor: hue, attenuationDistance: .8, iridescence: .4, emissive: hue, emissiveIntensity: .12,
    });
  const wireMaterial = finish === 'gold' ? gold : new THREE.MeshStandardMaterial({
    color: 0xfff0cf, emissive: hue.clone().lerp(new THREE.Color(0xffe2a8), .5), emissiveIntensity: 1.5, metalness: .2, roughness: .3,
  });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  const front = .02;

  if (id === 'vaal_priest') {
    add(plate(shapeOf([[18, 80], [82, 80], [82, 72], [75, 72], [75, 64], [68, 64], [68, 56], [61, 56], [61, 48], [39, 48], [39, 56], [32, 56], [32, 64], [25, 64], [25, 72], [18, 72]]), .22), plateMaterial);
    for (const g of segments([[45, 80, 45, 48], [55, 80, 55, 48], [45, 74, 55, 74], [45, 68, 55, 68], [45, 62, 55, 62], [45, 56, 55, 56]], front, .012)) add(g, wireMaterial);
    add(disc(50, 28, 13, .14), plateMaterial);
    add(wire(spiral(50, 28, 2, 9, front + .01), .018), wireMaterial);
    for (const g of segments([[50, 11, 50, 5], [62, 16, 66.5, 11.5], [38, 16, 33.5, 11.5], [67, 28, 73, 28], [33, 28, 27, 28]], 0, .02)) add(g, wireMaterial);
  } else if (id === 'perandus_gambler') {
    add(disc(50, 50, 33, .16), plateMaterial);
    const ring = new THREE.TorusGeometry(26 / 50, .022, 12, 96);
    ring.translate(0, 0, front);
    add(ring, wireMaterial);
    const rim = new THREE.TorusGeometry(33 / 50, .035, 12, 96);
    add(rim, gold);
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      const tick = new THREE.BoxGeometry(.05, .016, .03);
      tick.rotateZ(a);
      tick.translate(Math.cos(a) * 29.5 / 50, Math.sin(a) * 29.5 / 50, front);
      add(tick, wireMaterial);
    }
    const diamond = [P(50, 33, front), P(67, 50, front), P(50, 67, front), P(33, 50, front)];
    for (let i = 0; i < 4; i++) add(new THREE.TubeGeometry(new THREE.LineCurve3(diamond[i]!, diamond[(i + 1) % 4]!), 2, .018, 8), wireMaterial);
    for (const [x, y, r] of [[50, 50, 3], [50, 40.5, 2.4], [50, 59.5, 2.4], [40.5, 50, 2.4], [59.5, 50, 2.4]] as const) {
      const pip = new THREE.SphereGeometry(r / 50, 16, 12);
      pip.translate(...P(x, y, front + .01).toArray());
      add(pip, wireMaterial);
    }
  } else if (id === 'karui_guardian') {
    const dome = new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, .42);
    dome.rotateX(Math.PI / 2);
    dome.scale(33 / 50 / Math.sin(.42), 33 / 50 / Math.sin(.42), .5);
    dome.translate(0, 0, -.42);
    add(dome, plateMaterial);
    const rim = new THREE.TorusGeometry(33 / 50, .05, 14, 96);
    add(rim, gold);
    const inner = new THREE.TorusGeometry(27 / 50, .018, 10, 96);
    inner.translate(0, 0, .03);
    add(inner, wireMaterial);
    add(wire(spiral(50, 50, 2.6, 19, .07), .03), wireMaterial);
    for (const tri of [[[50, 14], [54, 22], [46, 22]], [[86, 50], [78, 54], [78, 46]], [[50, 86], [46, 78], [54, 78]], [[14, 50], [22, 46], [22, 54]]] as [number, number][][]) {
      add(plate(shapeOf(tri), .05), gold);
    }
  } else {
    const star = Array.from({ length: 16 }, (_, i) => {
      const a = i / 16 * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 14 : (i % 4 ? 34 : 42);
      return [50 + r * Math.cos(a), 50 + r * Math.sin(a)] as [number, number];
    });
    const starMesh = add(plate(shapeOf(star), .04), gold);
    starMesh.position.z = -.12;
    const tablet = new THREE.Shape();
    const [x0, y0, x1, y1, r] = [-.38, -.56, .38, .56, .12];
    tablet.moveTo(x0 + r, y0);
    tablet.lineTo(x1 - r, y0); tablet.quadraticCurveTo(x1, y0, x1, y0 + r);
    tablet.lineTo(x1, y1 - r); tablet.quadraticCurveTo(x1, y1, x1 - r, y1);
    tablet.lineTo(x0 + r, y1); tablet.quadraticCurveTo(x0, y1, x0, y1 - r);
    tablet.lineTo(x0, y0 + r); tablet.quadraticCurveTo(x0, y0, x0 + r, y0);
    add(plate(tablet, .2), plateMaterial);
    for (const g of segments([[40, 32, 40, 46], [40, 46, 48, 39], [56, 32, 62, 38], [62, 38, 56, 44], [40, 54, 60, 54], [44, 54, 44, 68], [52, 60, 60, 68], [60, 60, 52, 68]], front, .018)) add(g, wireMaterial);
  }

  const light = new THREE.PointLight(hue, finish === 'crystal' ? 3 : 1, 4, 1.6);
  light.position.set(0, .3, finish === 'crystal' ? -.15 : 1.4);
  group.add(light);
  return { group, light, hue, plateMaterial, wireMaterial };
}
