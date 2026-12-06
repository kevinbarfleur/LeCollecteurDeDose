import * as THREE from 'three';
import polygonClipping, { type Pair, type Polygon } from 'polygon-clipping';
import type { AscendancyId } from '~/types/ascendancy';
import { createEmblem, hues, type EmblemFinish } from '~/utils/labyrinth3d/emblems';
import { bronzeMaterial, goldMaterial, marbleMaterial, stoneMaterial } from '~/utils/labyrinth3d/materials';
import { createStage, ease, glowTexture, lightCone, motes, tween, wait } from '~/utils/labyrinth3d/stage';

// A door of the Labyrinth, in two proposals.
//   A · "stone": two heavy stone leaves under a keystone, three trial lamps; the leaves swing
//       open on the ascendancy's light, dust falls from the lintel.
//   B · "veil": a gilded marble arch closed by a slab; the slab cracks, bursts into shards and
//       reveals a living veil of light, the emblem rising through it.
// Actions: trial (one more trial passed), open, crown (the player takes this ascendancy), seal.

export type DoorVariant = 'stone' | 'veil';
const HALF = 1.1, SPRING = 2.2, TOP = SPRING + HALF, FRAME = .38;

function archShape(half: number, spring: number, bottom = 0) {
  const shape = new THREE.Shape();
  shape.moveTo(-half, bottom);
  shape.lineTo(-half, spring);
  shape.absarc(0, spring, half, Math.PI, 0, true);
  shape.lineTo(half, bottom);
  shape.lineTo(-half, bottom);
  return shape;
}
function archRing(half: number, spring: number, steps = 40): Pair[] {
  const ring: Pair[] = [[-half, 0], [-half, spring]];
  for (let i = 1; i < steps; i++) {
    const a = Math.PI - i / steps * Math.PI;
    ring.push([Math.cos(a) * half, spring + Math.sin(a) * half]);
  }
  ring.push([half, spring], [half, 0], [-half, 0]);
  return ring;
}

const veilShader = {
  vertex: /* glsl */ `
    varying vec2 vPos;
    void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragment: /* glsl */ `
    uniform float uTime, uSeal, uCrack, uFlash;
    uniform vec3 uHue;
    varying vec2 vPos;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }
    vec2 cell(vec2 p) {
      vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(x, y); vec2 r = o + vec2(hash(i + o), hash(i + o + 7.0)) - f; float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      return vec2(sqrt(d1), sqrt(d2));
    }
    void main() {
      vec2 c = vPos - vec2(0.0, 1.65);
      float r = length(c), a = atan(c.y, c.x);
      float swirl = a + 1.4 / (r + 0.35) + uTime * 0.25;
      vec2 q = vec2(cos(swirl), sin(swirl)) * r * 2.2;
      float f = fbm(q * 1.6 + vec2(uTime * 0.12, -uTime * 0.2));
      float g = fbm(q * 3.5 - vec2(uTime * 0.3, 0.0));
      vec3 deep = uHue * 0.05;
      vec3 bright = mix(uHue, vec3(1.0, 0.86, 0.6), 0.3) * 1.05;
      vec3 veil = mix(deep, bright, smoothstep(0.42, 0.8, f));
      float filament = smoothstep(0.47, 0.5, g) * smoothstep(0.53, 0.5, g);
      veil += vec3(1.0, 0.8, 0.45) * filament * 0.9;
      veil += bright * 0.45 * exp(-r * 1.8);
      vec2 v = cell(vPos * 2.4 + 3.0);
      float edge = 1.0 - smoothstep(0.0, 0.06, v.y - v.x);
      float grain = fbm(vPos * 9.0);
      vec3 stone = vec3(0.36, 0.32, 0.29) * (0.65 + 0.5 * grain) * (1.0 - edge * 0.55);
      stone += uHue * edge * uCrack * 2.6;
      stone += vec3(1.0, 0.9, 0.7) * uFlash;
      // Open, the veil lets the emblem show through.
      gl_FragColor = vec4(mix(veil, stone, uSeal), mix(0.78, 1.0, uSeal));
    }`,
};

export async function createDoor(canvas: HTMLCanvasElement, options: { variant: DoorVariant, ascendancy: AscendancyId, finish: EmblemFinish }) {
  const stage = createStage(canvas, { fov: 30, bloom: .8 });
  const { scene } = stage;
  stage.frame([0, 2.05, 12.5], [0, 1.95, 0]);
  scene.fog = new THREE.Fog(0x07060a, 9, 22);
  const hue = new THREE.Color(hues[options.ascendancy]);

  // ---- Lights ----
  scene.add(new THREE.HemisphereLight(0x8a7666, 0x0a0606, .16));
  const key = new THREE.DirectionalLight(0xffcf9e, 1.5);
  key.position.set(-5, 7, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -5; key.shadow.camera.right = 5; key.shadow.camera.top = 6; key.shadow.camera.bottom = -1;
  key.shadow.bias = -.0004;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8a6cff, .5);
  rim.position.set(5, 3, -2);
  scene.add(rim);
  const spill = new THREE.PointLight(hue, 0, 9, 1.4);
  spill.position.set(0, 1.6, -.6);
  scene.add(spill);

  // ---- Ground and the hall ----
  const floorMaterial = stoneMaterial(4, { tint: [70, 60, 54], blocks: 6, repeat: 3 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // The wall of the hall, pierced by the arch.
  const wallMaterial = stoneMaterial(12, { tint: [58, 50, 46], blocks: 9, repeat: 1 });
  // Drawn around the arch (no hole touching the edge, which the triangulation would refuse).
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-8, 0);
  wallShape.lineTo(-HALF - .02, 0);
  wallShape.lineTo(-HALF - .02, SPRING);
  wallShape.absarc(0, SPRING, HALF + .02, Math.PI, 0, true);
  wallShape.lineTo(HALF + .02, 0);
  wallShape.lineTo(8, 0); wallShape.lineTo(8, 8); wallShape.lineTo(-8, 8); wallShape.lineTo(-8, 0);
  const wallGeometry = new THREE.ExtrudeGeometry(wallShape, { depth: .8, bevelEnabled: false, curveSegments: 48 });
  // Texture coordinates in metres, so the masonry keeps its size on the whole wall.
  const uv = wallGeometry.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4);
  const wall = new THREE.Mesh(wallGeometry, wallMaterial);
  wall.position.z = -.75;
  wall.receiveShadow = wall.castShadow = true;
  scene.add(wall);

  // Two torches: a bronze sconce, a living flame, a flickering light.
  const flameMap = stage.keep(glowTexture(128, .15));
  const torches: { light: THREE.PointLight, flames: THREE.Sprite[], seed: number }[] = [];
  for (const side of [-1, 1]) {
    const sconce = new THREE.Group();
    sconce.position.set(side * 2.65, 2.35, .1);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, .5, 12), bronzeMaterial(side + 5));
    arm.rotation.x = Math.PI / 2.6;
    arm.position.set(0, -.12, .12);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.16, .07, .16, 20, 1, true), bronzeMaterial(side + 6));
    bowl.position.set(0, .06, .26);
    const coals = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff7a2a }));
    coals.scale.y = .35;
    coals.position.set(0, .12, .26);
    sconce.add(arm, bowl, coals);
    const flames = [0, 1, 2].map(k => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameMap, color: k ? 0xffa040 : 0xffe0a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sprite.position.set(0, .3 + k * .08, .26);
      sconce.add(sprite);
      return sprite;
    });
    const light = new THREE.PointLight(0xff9a4a, 2.2, 6, 1.7);
    light.position.set(0, .45, .45);
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    sconce.add(light);
    scene.add(sconce);
    torches.push({ light, flames, seed: side * 13.7 });
  }

  // ---- The arch ----
  const archMaterial = options.variant === 'stone' ? stoneMaterial(23, { tint: [104, 88, 72] }) : marbleMaterial(7);
  // The frame: an inverted U, outer arch then inner arch back.
  const outer = new THREE.Shape();
  outer.moveTo(-HALF - FRAME, 0);
  outer.lineTo(-HALF - FRAME, SPRING);
  outer.absarc(0, SPRING, HALF + FRAME, Math.PI, 0, true);
  outer.lineTo(HALF + FRAME, 0);
  outer.lineTo(HALF, 0);
  outer.lineTo(HALF, SPRING);
  outer.absarc(0, SPRING, HALF, 0, Math.PI, false);
  outer.lineTo(-HALF, 0);
  outer.lineTo(-HALF - FRAME, 0);
  const arch = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: .9, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 3, curveSegments: 64 }), archMaterial);
  arch.position.z = -.6;
  arch.castShadow = arch.receiveShadow = true;
  scene.add(arch);
  const trim = goldMaterial(2, 0xd9a85e, .3);
  const moulding = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archRing(HALF + FRAME * .55, SPRING).slice(1, -2).map(([x, y]) => new THREE.Vector3(x, y, .36))), 160, .035, 10), trim);
  scene.add(moulding);
  for (const side of [-1, 1]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(FRAME + .3, .5, 1.1), archMaterial);
    base.position.set(side * (HALF + FRAME / 2), .25, -.15);
    base.castShadow = base.receiveShadow = true;
    scene.add(base);
  }
  const steps = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(3.6 - i * .4, .12, .9 - i * .25), archMaterial);
    step.position.set(0, .06 + i * .12, .55 - i * .12);
    step.castShadow = step.receiveShadow = true;
    steps.add(step);
  }
  scene.add(steps);

  // ---- Keystone: the labyrinth medallion with its ember ----
  const keystone = new THREE.Group();
  keystone.position.set(0, TOP + FRAME + .3, .32);
  const medal = new THREE.Mesh(new THREE.CylinderGeometry(.34, .38, .16, 64), bronzeMaterial(4));
  medal.rotation.x = Math.PI / 2;
  keystone.add(medal);
  for (const r of [.28, .2, .12]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, .014, 8, 64, Math.PI * 1.7), trim);
    ring.position.z = .09;
    ring.rotation.z = r * 9;
    keystone.add(ring);
  }
  const ember = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff6a2a }));
  ember.position.z = .1;
  keystone.add(ember);
  const emberLight = new THREE.PointLight(0xff5a20, .35, 2.5, 1.8);
  emberLight.position.z = .7;
  keystone.add(emberLight);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (.08 + i * .105);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(.04, i % 2 ? .12 : .18, 6), trim);
    spike.position.set(Math.cos(a) * .42, Math.sin(a) * .42, 0);
    spike.rotation.z = a - Math.PI / 2;
    keystone.add(spike);
  }
  scene.add(keystone);

  // ---- Behind the door: depth, light, the emblem ----
  const inside = new THREE.Group();
  inside.position.z = -.7;
  scene.add(inside);
  const glowMap = stage.keep(glowTexture(256));
  const backGlow = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: glowMap, color: hue, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  backGlow.position.set(0, 1.8, -2.5);
  inside.add(backGlow);
  const cone = lightCone(.25, 1.6, 4.2, hue.clone().lerp(new THREE.Color(0xffe6b0), .4), 0);
  cone.position.set(0, 4.6, -1.4);
  cone.rotation.x = .25;
  inside.add(cone);
  const corridorMaterial = stoneMaterial(51, { tint: [40, 34, 32], blocks: 7 });
  corridorMaterial.side = THREE.BackSide;
  const corridor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.6, 7), corridorMaterial);
  corridor.position.set(0, 1.7, -3.6);
  // Darkness at the far end of the corridor.
  const depthShade = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.6), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  depthShade.position.set(0, 1.7, -6.9);
  inside.add(depthShade);
  inside.add(corridor);
  let emblem = createEmblem(options.ascendancy, options.finish);
  emblem.group.position.set(0, 1.7, -.6);
  emblem.group.scale.setScalar(.62);
  inside.add(emblem.group);

  // Dust in the light, and dust falling from the lintel when the door moves.
  const DUST = 160;
  const dust = motes(stage, DUST, { size: .035, colour: hue.clone().lerp(new THREE.Color(0xfff0d0), .6), opacity: 0 });
  const dustVelocity = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    dust.positions.set([(Math.random() - .5) * 2, Math.random() * 3.4, -Math.random() * 2], i * 3);
    dustVelocity.set([(Math.random() - .5) * .04, .02 + Math.random() * .05, (Math.random() - .5) * .02], i * 3);
  }
  inside.add(dust.points);
  const FALL = 220;
  const fall = motes(stage, FALL, { size: .03, colour: 0xc9b69c, opacity: 0 });
  const fallVelocity = new Float32Array(FALL * 3);
  scene.add(fall.points);
  function dropDust() {
    for (let i = 0; i < FALL; i++) {
      fall.positions.set([(Math.random() - .5) * 2.4, TOP + .1 + Math.random() * .3, .3 + Math.random() * .3], i * 3);
      fallVelocity.set([(Math.random() - .5) * .3, -Math.random() * .4, Math.random() * .2], i * 3);
    }
    fall.material.opacity = .9;
  }

  // ---- Variant A: leaves and trial lamps ----
  const leaves: THREE.Group[] = [];
  const lamps: THREE.Mesh[] = [];
  const seam = new THREE.Mesh(new THREE.PlaneGeometry(1, TOP - .05), new THREE.MeshBasicMaterial({ color: hue.clone().lerp(new THREE.Color(0xffffff), .5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  seam.position.set(0, TOP / 2, -.08);
  seam.scale.x = .001;
  // ---- Variant B: the slab and the veil ----
  let veil: THREE.Mesh<THREE.ShapeGeometry, THREE.ShaderMaterial> | undefined;
  let shards: { mesh: THREE.Mesh, velocity: THREE.Vector3, spin: THREE.Vector3 }[] = [];
  const shardGroup = new THREE.Group();
  scene.add(shardGroup);

  if (options.variant === 'stone') {
    const leafMaterial = stoneMaterial(31, { tint: [96, 82, 70], blocks: 5 });
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * HALF, 0, -.12);
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(-side * HALF, 0);
      shape.lineTo(-side * HALF, TOP);
      if (side < 0) shape.absarc(HALF, SPRING, HALF, Math.PI / 2, Math.PI, false);
      else shape.absarc(-HALF, SPRING, HALF, Math.PI / 2, 0, true);
      shape.lineTo(0, 0);
      const leaf = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .16, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 32 }), leafMaterial);
      leaf.position.z = -.08;
      leaf.castShadow = leaf.receiveShadow = true;
      pivot.add(leaf);
      // A bronze ring and studs on each leaf.
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.11, .022, 10, 32), bronzeMaterial(2));
      ring.position.set(-side * .28, 1.35, .12);
      pivot.add(ring);
      for (let k = 0; k < 4; k++) {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(.035, 12, 8), trim);
        stud.position.set(-side * (.2 + (k % 2) * .6), .55 + Math.floor(k / 2) * 1.9, .1);
        pivot.add(stud);
      }
      scene.add(pivot);
      leaves.push(pivot);
    }
    for (let i = 0; i < 3; i++) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.07, 20, 14), new THREE.MeshStandardMaterial({ color: 0x2a221c, emissive: hue, emissiveIntensity: 0, roughness: .4 }));
      // On the frame, left, top and right of the arch.
      const angle = Math.PI * (5 / 6 - i / 3);
      lamp.position.set(Math.cos(angle) * (HALF + FRAME * .5), SPRING + Math.sin(angle) * (HALF + FRAME * .5), .42);
      const cup = new THREE.Mesh(new THREE.TorusGeometry(.085, .02, 8, 24), trim);
      cup.position.copy(lamp.position);
      scene.add(lamp, cup);
      lamps.push(lamp);
    }
    scene.add(seam);
  } else {
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSeal: { value: 1 }, uCrack: { value: 0 }, uFlash: { value: 0 }, uHue: { value: hue.clone() } },
      vertexShader: veilShader.vertex, fragmentShader: veilShader.fragment, transparent: true, depthWrite: false,
    });
    veil = new THREE.Mesh(new THREE.ShapeGeometry(archShape(HALF, SPRING), 48), material);
    veil.position.z = -.25;
    scene.add(veil);
  }

  // ---- State ----
  let trials = 0;
  let open = false;
  let busy = false;
  let floatTime = 0;

  stage.onTick((time, delta) => {
    floatTime += delta;
    emblem.group.rotation.y = Math.sin(floatTime * .6) * .35;
    emblem.group.position.y = 1.7 + Math.sin(floatTime * 1.1) * .05;
    emberLight.intensity = .32 + Math.sin(time * 3.1) * .08 + Math.sin(time * 7.3) * .03;
    for (const torch of torches) {
      const flicker = Math.sin(time * 9 + torch.seed) * .5 + Math.sin(time * 23 + torch.seed * 2) * .3 + Math.sin(time * 4.1 + torch.seed) * .2;
      torch.light.intensity = 2.1 + flicker * .45;
      torch.flames.forEach((flame, k) => {
        const s = .34 - k * .07 + flicker * .03;
        flame.scale.set(s * .8, s * 1.5, 1);
        flame.position.x = Math.sin(time * 6 + k + torch.seed) * .015;
      });
    }
    (cone.material as THREE.ShaderMaterial).uniforms.uTime!.value = time;
    if (veil) veil.material.uniforms.uTime!.value = time;
    for (let i = 0; i < DUST; i++) {
      const p = i * 3;
      dust.positions[p]! += dustVelocity[p]! * delta;
      dust.positions[p + 1]! += dustVelocity[p + 1]! * delta;
      dust.positions[p + 2]! += dustVelocity[p + 2]! * delta;
      if (dust.positions[p + 1]! > 3.5) dust.positions[p + 1] = 0;
    }
    dust.update();
    if (fall.material.opacity > 0) {
      for (let i = 0; i < FALL; i++) {
        const p = i * 3;
        fallVelocity[p + 1]! -= 3.2 * delta;
        fall.positions[p]! += fallVelocity[p]! * delta;
        fall.positions[p + 1] = Math.max(0, fall.positions[p + 1]! + fallVelocity[p + 1]! * delta);
        fall.positions[p + 2]! += fallVelocity[p + 2]! * delta;
      }
      fall.update();
      fall.material.opacity = Math.max(0, fall.material.opacity - delta * .35);
    }
    for (const shard of shards) {
      shard.velocity.y -= 4.5 * delta;
      shard.mesh.position.addScaledVector(shard.velocity, delta);
      if (shard.mesh.position.y < .05) { shard.mesh.position.y = .05; shard.velocity.multiplyScalar(.3); shard.velocity.y = Math.abs(shard.velocity.y) * .2; }
      shard.mesh.rotation.x += shard.spin.x * delta;
      shard.mesh.rotation.y += shard.spin.y * delta;
    }
  });

  function setLit(amount: number) {
    spill.intensity = amount * 2.6;
    (backGlow.material as THREE.MeshBasicMaterial).opacity = amount * .42;
    (cone.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = amount * .3;
    dust.material.opacity = amount * .8;
  }

  async function trial() {
    if (open || trials >= 3) return;
    trials++;
    if (options.variant === 'stone') {
      const lamp = lamps[trials - 1]!;
      const material = lamp.material as THREE.MeshStandardMaterial;
      await tween(stage, .7, t => { material.emissiveIntensity = t * 4 + Math.sin(t * Math.PI) * 4; }, ease.out);
    } else {
      const uniforms = veil!.material.uniforms;
      const from = uniforms.uCrack!.value as number;
      await tween(stage, .6, t => { uniforms.uCrack!.value = from + (trials / 3 - from) * t + Math.sin(t * Math.PI) * .4; });
    }
  }

  async function openDoor() {
    if (open || busy) return;
    busy = true;
    while (trials < 3) await trial();
    if (options.variant === 'stone') {
      stage.shake(.7);
      await tween(stage, .5, t => { seam.scale.x = .02 + t * .04; (seam.material as THREE.MeshBasicMaterial).opacity = t; setLit(t * .4); });
      dropDust();
      stage.shake(1);
      await tween(stage, 2.4, t => {
        leaves[0]!.rotation.y = t * 1.35;
        leaves[1]!.rotation.y = -t * 1.35;
        seam.scale.x = .06 + t * 2.2;
        (seam.material as THREE.MeshBasicMaterial).opacity = 1 - t;
        setLit(.4 + t * .6);
        stage.bloom.strength = .85 + Math.sin(t * Math.PI) * .9;
      }, ease.inOut);
    } else {
      const uniforms = veil!.material.uniforms;
      stage.shake(.8);
      await tween(stage, .5, t => { uniforms.uCrack!.value = 1 + t; uniforms.uFlash!.value = t * .35; });
      // The slab bursts: shards cut from the arch, thrown toward the hall.
      const archPolygon: Polygon = [archRing(HALF, SPRING)];
      const material = stoneMaterial(41, { tint: [118, 108, 98] });
      for (let gx = 0; gx < 6; gx++) {
        for (let gy = 0; gy < 9; gy++) {
          const j = () => (Math.random() - .5) * .18;
          const x0 = -HALF + gx * HALF / 3, y0 = gy * TOP / 9, w = HALF / 3, h = TOP / 9;
          const cell: Polygon = [[[x0 + j(), y0 + j()], [x0 + w + j(), y0 + j()], [x0 + w + j(), y0 + h + j()], [x0 + j(), y0 + h + j()], [x0 + j(), y0 + j()]]];
          for (const piece of polygonClipping.intersection(cell, archPolygon)) {
            const ring = piece[0]!;
            const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
            const shape = new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x - cx, y - cy)));
            const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .06, bevelEnabled: false }), material);
            mesh.position.set(cx, cy, -.25);
            mesh.castShadow = true;
            shardGroup.add(mesh);
            const out = new THREE.Vector3(cx, cy - 1.65, 0).normalize();
            shards.push({
              mesh, velocity: new THREE.Vector3(out.x * (1 + Math.random() * 2), out.y * 1.5 + Math.random() * 1.5, 2 + Math.random() * 3.5),
              spin: new THREE.Vector3((Math.random() - .5) * 8, (Math.random() - .5) * 8, 0),
            });
          }
        }
      }
      uniforms.uSeal!.value = 0;
      uniforms.uFlash!.value = 0;
      stage.shake(1.2);
      await tween(stage, 1.8, t => { setLit(t); stage.bloom.strength = .85 + Math.sin(t * Math.PI) * 1.1; }, ease.out);
      // The emblem passes through the veil.
      await tween(stage, 1.6, t => { emblem.group.position.z = -.6 + t * 1.55; }, ease.out);
    }
    open = true;
    busy = false;
  }

  async function crown() {
    if (busy) return;
    if (!open) await openDoor();
    busy = true;
    const start = emblem.group.position.z;
    // The emblem comes forward, a halo of gold descends on the keystone, sparks spiral up.
    const halo = new THREE.Mesh(new THREE.TorusGeometry(.55, .03, 12, 96), new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc46a, emissiveIntensity: 3 }));
    halo.position.set(0, TOP + 2.4, .35);
    scene.add(halo);
    const SPARKS = 140;
    const sparks = motes(stage, SPARKS, { size: .05, colour: 0xffd38a, opacity: 0 });
    scene.add(sparks.points);
    const angles = Array.from({ length: SPARKS }, () => [Math.random() * Math.PI * 2, Math.random(), .6 + Math.random() * .9]);
    await Promise.all([
      tween(stage, 1.6, t => {
        halo.position.y = TOP + 2.4 - t * (2.1 - FRAME);
        halo.rotation.x = (1 - t) * 1.2;
        halo.scale.setScalar(1 - t * .25);
      }, ease.out),
      tween(stage, 1.2, t => {
        emblem.group.position.z = start + t * (.7 - start);
        emblem.group.scale.setScalar(.62 + t * .18);
        emblem.light.intensity = (options.finish === 'crystal' ? 3 : 2) * (1 + t);
      }, ease.back),
    ]);
    stage.shake(.5);
    sparks.material.opacity = 1;
    await tween(stage, 1.8, t => {
      angles.forEach(([a, h, r], i) => {
        const angle = a! + t * 6 * r!;
        sparks.positions.set([Math.cos(angle) * r! * (1 - t * .3), 1.7 + (h! - .5) * 1.2 + t * 2.4 * r!, .4 + Math.sin(angle) * r! * .4], i * 3);
      });
      sparks.update();
      sparks.material.opacity = 1 - t;
      stage.bloom.strength = .85 + (1 - t) * 1.2;
      emberLight.intensity = .35 + (1 - t) * 3;
    }, ease.out);
    scene.remove(sparks.points);
    sparks.geometry.dispose();
    (halo.material as THREE.Material).dispose();
    halo.geometry.dispose();
    scene.remove(halo);
    await tween(stage, .8, t => { emblem.group.position.z = .7 - t * .4; }, ease.inOut);
    busy = false;
  }

  async function seal() {
    if (busy) return;
    busy = true;
    if (options.variant === 'stone') {
      const from = leaves[0]!.rotation.y;
      await tween(stage, 1.4, t => {
        leaves[0]!.rotation.y = from * (1 - t);
        leaves[1]!.rotation.y = -from * (1 - t);
        setLit((1 - t) * (open ? 1 : 0));
      }, ease.in);
      stage.shake(.9);
      for (const lamp of lamps) (lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
      seam.scale.x = .001;
    } else {
      for (const shard of shards) { shardGroup.remove(shard.mesh); shard.mesh.geometry.dispose(); }
      shards = [];
      const uniforms = veil!.material.uniforms;
      await tween(stage, 1.2, t => { uniforms.uSeal!.value = t; uniforms.uCrack!.value = (1 - t) * .5; setLit(1 - t); });
      uniforms.uCrack!.value = 0;
    }
    emblem.group.position.z = -.6;
    emblem.group.scale.setScalar(.62);
    trials = 0;
    open = false;
    busy = false;
  }

  await wait(stage, .05);
  return {
    stage,
    act(name: string) {
      if (name === 'trial') return trial();
      if (name === 'open') return openDoor();
      if (name === 'crown') return crown();
      if (name === 'seal') return seal();
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
