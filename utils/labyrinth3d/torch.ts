import * as THREE from 'three';
import { bronzeMaterial } from '~/utils/labyrinth3d/materials';
import { random } from '~/utils/labyrinth3d/masonry';
import { glowTexture, type Stage } from '~/utils/labyrinth3d/stage';

// A wall torch of the Labyrinth and the Temple: a forged iron bracket sealed in the stone, a cage
// of bent bars holding a bed of embers, and a living flame. The flame is drawn by a shader, not
// sprites: a tongue of fire whose turbulence rises and sways, white at the heart, orange, then
// red at its ragged edges, licking upward and torn at its tip. Sparks escape from it; its light
// flickers with the same breath as the fire.

const flameVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const flameFragment = /* glsl */ `
  uniform float uTime, uSeed, uPower;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }
  void main() {
    float y = vUv.y;
    // The whole tongue sways, more toward its tip.
    float sway = (fbm(vec2(y * 1.6 - uTime * 0.9, uSeed)) - 0.5) * 0.42 * y * y;
    float x = vUv.x - 0.5 + sway;
    // Turbulence rising through the flame.
    float rising = fbm(vec2(vUv.x * 4.0 + uSeed, y * 3.2 - uTime * 2.6));
    float fine = fbm(vec2(vUv.x * 9.0 - uSeed, y * 7.0 - uTime * 4.3));
    // A teardrop: round at the base, tapering into a ragged tip.
    float width = 0.31 * pow(max(0.0, 1.0 - y), 0.62) * smoothstep(0.0, 0.16, y);
    float edge = abs(x) / max(width, 0.001) + (rising - 0.5) * 0.9 + (fine - 0.5) * 0.35;
    float body = 1.0 - smoothstep(0.55, 1.0, edge);
    float tip = 1.0 - smoothstep(0.42, 0.95, y + (rising - 0.5) * 0.45);
    float shape = body * tip * uPower;
    // Heat: hottest low and in the middle.
    float heat = shape * (1.15 - y * 0.9) * (1.0 - smoothstep(0.0, 0.9, edge) * 0.55);
    vec3 red = vec3(0.62, 0.11, 0.02), orange = vec3(1.0, 0.45, 0.08), gold = vec3(1.0, 0.74, 0.32), white = vec3(1.0, 0.95, 0.84);
    vec3 colour = mix(red, orange, smoothstep(0.05, 0.4, heat));
    colour = mix(colour, gold, smoothstep(0.4, 0.75, heat));
    colour = mix(colour, white, smoothstep(0.78, 1.05, heat));
    float alpha = shape * smoothstep(0.0, 0.25, heat + 0.1);
    gl_FragColor = vec4(colour * (1.1 + heat * 1.4), alpha);
  }`;

const ironMaterial = () => new THREE.MeshStandardMaterial({ color: 0x2b2420, metalness: .75, roughness: .58 });

export type Torch = { group: THREE.Group, light: THREE.PointLight };

/** One torch on the wall, its bracket against the stone at `position` (x, y, z of the wall face). */
export function torch(stage: Stage, position: [number, number, number], options: { seed?: number, intensity?: number, distance?: number, shadow?: boolean, scale?: number } = {}): Torch {
  const seed = options.seed ?? Math.round(position[0] * 13 + position[1] * 7);
  const rand = random(seed + 101);
  const group = new THREE.Group();
  group.position.set(...position);
  group.scale.setScalar(options.scale ?? 1);
  const iron = ironMaterial();
  const bronze = bronzeMaterial(seed % 9);

  // The plate sealed in the wall, with its two rivets.
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.13, .34, .035), iron);
  plate.position.set(0, -.08, .018);
  group.add(plate);
  for (const y of [-.2, .04]) {
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 8), bronze);
    rivet.position.set(0, y, .04);
    group.add(rivet);
  }
  // The forged arm: out of the plate, down, and up again under the cage.
  const arm = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -.14, .03), new THREE.Vector3(0, -.2, .12), new THREE.Vector3(0, -.16, .22), new THREE.Vector3(0, -.05, .27),
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(arm, 24, .02, 8, false), iron));
  const scroll = new THREE.Mesh(new THREE.TorusGeometry(.045, .011, 6, 18, Math.PI * 1.5), iron);
  scroll.rotation.y = Math.PI / 2;
  scroll.position.set(0, -.25, .1);
  group.add(scroll);

  // The cage: bent bars around a bowl of embers, a ring at the top.
  const cage = new THREE.Group();
  cage.position.set(0, -.04, .28);
  group.add(cage);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.09, .045, .07, 18, 1, true), iron);
  bowl.material.side = THREE.DoubleSide;
  cage.add(bowl);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.13, .011, 6, 28), bronze);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = .16;
  cage.add(ring);
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * Math.PI * 2;
    const bar = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * .085, -.03, Math.sin(a) * .085),
      new THREE.Vector3(Math.cos(a) * .14, .06, Math.sin(a) * .14),
      new THREE.Vector3(Math.cos(a) * .13, .16, Math.sin(a) * .13),
    ]);
    cage.add(new THREE.Mesh(new THREE.TubeGeometry(bar, 10, .008, 5, false), iron));
  }
  // The embers: lumps of charcoal glowing from within.
  const embers: THREE.MeshStandardMaterial[] = [];
  for (let k = 0; k < 9; k++) {
    const material = new THREE.MeshStandardMaterial({ color: 0x1a0d08, emissive: 0xff5a14, emissiveIntensity: 1, roughness: .9 });
    embers.push(material);
    const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(.028 + rand() * .022, 0), material);
    const a = rand() * Math.PI * 2, r = rand() * .06;
    lump.position.set(Math.cos(a) * r, .03 + rand() * .03, Math.sin(a) * r);
    lump.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    cage.add(lump);
  }

  // The flame: two tongues crossed, so it has body from every side; they turn to the camera.
  const flame = new THREE.Group();
  flame.position.set(0, .05, 0);
  cage.add(flame);
  const uniforms = { uTime: { value: 0 }, uSeed: { value: rand() * 50 }, uPower: { value: 1 } };
  const flameMaterial = new THREE.ShaderMaterial({
    uniforms, vertexShader: flameVertex, fragmentShader: flameFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
  const tongue = new THREE.PlaneGeometry(.34, .62);
  tongue.translate(0, .29, 0);
  const front = new THREE.Mesh(tongue, flameMaterial);
  const inner = new THREE.Mesh(tongue, flameMaterial.clone());
  (inner.material as THREE.ShaderMaterial).uniforms = { uTime: uniforms.uTime, uSeed: { value: uniforms.uSeed.value + 17 }, uPower: { value: .8 } };
  inner.scale.set(.72, .82, 1);
  inner.position.z = .01;
  flame.add(front, inner);
  // A soft halo of heat around it.
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.keep(glowTexture(128)), color: 0xff7a2a, transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(.9, 1.1, 1);
  halo.position.set(0, .26, 0);
  cage.add(halo);

  // Sparks escaping upward.
  const SPARKS = 18;
  const sparkPositions = new Float32Array(SPARKS * 3), sparkColours = new Float32Array(SPARKS * 3);
  const sparkLife = new Float32Array(SPARKS), sparkVelocity = new Float32Array(SPARKS * 3);
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  sparkGeometry.setAttribute('color', new THREE.BufferAttribute(sparkColours, 3));
  const sparks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({
    size: .022, map: stage.keep(glowTexture(32, .3)), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  sparks.frustumCulled = false;
  cage.add(sparks);
  for (let i = 0; i < SPARKS; i++) sparkLife[i] = -rand() * 2;

  const light = new THREE.PointLight(0xff9248, options.intensity ?? 2, options.distance ?? 6, 1.7);
  light.position.set(0, .3, .3);
  if (options.shadow) {
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.bias = -.002;
  }
  group.add(light);
  stage.scene.add(group);

  const base = options.intensity ?? 2;
  const world = new THREE.Vector3();
  stage.onTick((time, delta) => {
    uniforms.uTime.value = time;
    // The breath of the fire: slow swells and quick flickers.
    const breath = Math.sin(time * 1.7 + seed) * .35 + Math.sin(time * 6.3 + seed * 2) * .25 + Math.sin(time * 13.1 + seed * 3) * .15;
    light.intensity = base * (1 + breath * .18);
    flame.scale.set(1 + breath * .04, 1 + breath * .07, 1);
    halo.material.opacity = .26 + breath * .05;
    embers.forEach((material, k) => { material.emissiveIntensity = 1.1 + Math.sin(time * (2 + k * .37) + k) * .45; });
    // The tongues face the camera, turning only about the vertical.
    flame.getWorldPosition(world);
    const camera = stage.camera.position;
    flame.rotation.y = Math.atan2(camera.x - world.x, camera.z - world.z);
    inner.rotation.y = Math.PI / 2.6;
    for (let i = 0; i < SPARKS; i++) {
      sparkLife[i]! -= delta;
      if (sparkLife[i]! <= -1) {
        // Reborn at the heart of the flame.
        sparkLife[i] = .8 + rand() * 1.1;
        sparkPositions.set([(rand() - .5) * .06, .12 + rand() * .1, (rand() - .5) * .06], i * 3);
        sparkVelocity.set([(rand() - .5) * .12, .35 + rand() * .45, (rand() - .5) * .12], i * 3);
      }
      const life = sparkLife[i]!;
      if (life > 0) {
        sparkVelocity[i * 3]! += (Math.sin(time * 3 + i) * .2) * delta;
        for (let a = 0; a < 3; a++) sparkPositions[i * 3 + a]! += sparkVelocity[i * 3 + a]! * delta;
        const glow = Math.min(1, life * 1.6);
        sparkColours.set([glow, glow * .55, glow * .18], i * 3);
      } else sparkColours.set([0, 0, 0], i * 3);
    }
    sparkGeometry.attributes.position!.needsUpdate = true;
    sparkGeometry.attributes.color!.needsUpdate = true;
  });
  return { group, light };
}
