import * as THREE from 'three';
import { glowTexture, type Stage } from '~/utils/labyrinth3d/stage';

// Light that wells up from a surface (the open pages of a book) as it would through dusty air:
// shafts that fan out from below the source, brighter at their root and fading with height, their
// edges soft; a few broader and fainter, a few thin and sharp; slow movements in them, as if the
// light breathed. Three crossed sheets give the beam a body from every side, a halo sits on the
// source, dust hangs in the light and a real light falls on the room. `level` sets it all, 0 to 1.

const vertex = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const fragment = /* glsl */ `
  uniform float uTime, uLevel, uSeed; uniform vec3 uColour; varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.07; a *= 0.5; } return v; }
  void main() {
    float h = vUv.y, x = vUv.x - 0.5;
    // The shafts fan out from a point below the pages.
    vec2 source = vec2(0.0, -0.55);
    float angle = atan(x - source.x, h - source.y);
    float broad = fbm(vec2(angle * 9.0 + uSeed, uTime * 0.12));
    float thin = fbm(vec2(angle * 34.0 - uSeed, uTime * 0.2 + h * 0.6));
    float shafts = 0.25 + pow(broad, 2.0) * 1.6 + pow(thin, 3.0) * 1.8;
    // The beam: as wide as the pages at its root, widening a little, its edges soft.
    float spread = mix(0.3, 0.46, h);
    float body = 1.0 - smoothstep(spread * 0.45, spread, abs(x));
    // Brightest just above the paper, fading with height; a soft start at the paper itself.
    float rise = smoothstep(0.0, 0.05, h) * pow(1.0 - h, 1.7);
    // Slow motes of brightness drifting up inside.
    float drift = 0.85 + 0.3 * fbm(vec2(x * 6.0 + uSeed, h * 3.0 - uTime * 0.35));
    float light = body * rise * shafts * drift * uLevel;
    // White at the heart, the colour toward the edges and the top.
    vec3 colour = mix(uColour, vec3(1.0), clamp(light * 0.4 * (1.0 - h), 0.0, 0.5));
    gl_FragColor = vec4(colour * light * 0.75, light * 0.75);
  }`;

export function lightRays(stage: Stage, options: { colour: THREE.ColorRepresentation, width: number, height: number, position: [number, number, number] }) {
  const group = new THREE.Group();
  group.position.set(...options.position);
  const colour = new THREE.Color(options.colour);
  const time = { value: 0 }, level = { value: 0 };
  const sheets = [0, 1, 2].map(k => {
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: time, uLevel: level, uSeed: { value: k * 13.7 }, uColour: { value: colour } },
      vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    });
    const geometry = new THREE.PlaneGeometry(options.width * (k ? .9 : 1), options.height * (k ? .85 : 1));
    geometry.translate(0, options.height * (k ? .85 : 1) / 2, 0);
    const sheet = new THREE.Mesh(geometry, material);
    sheet.rotation.y = k === 0 ? 0 : k === 1 ? .7 : -.7;
    sheet.renderOrder = 5;
    return sheet;
  });
  const turning = new THREE.Group();
  turning.add(...sheets);
  group.add(turning);
  // The halo on the source.
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.keep(glowTexture(128)), color: colour, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(options.width * 1.1, options.width * .45, 1);
  halo.position.y = .08;
  group.add(halo);
  // Dust in the light.
  const DUST = 90;
  const dustGeometry = new THREE.BufferGeometry();
  const dust = new Float32Array(DUST * 3);
  const seeds = Array.from({ length: DUST }, () => [Math.random() * 2 - 1, Math.random(), Math.random() * 2 - 1, .3 + Math.random() * .7]);
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  const dustMaterial = new THREE.PointsMaterial({ size: .022, map: stage.keep(glowTexture(32, .3)), color: colour.clone().lerp(new THREE.Color(0xffffff), .6), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const motes = new THREE.Points(dustGeometry, dustMaterial);
  motes.frustumCulled = false;
  group.add(motes);
  // The light it casts on the room.
  const lamp = new THREE.PointLight(colour, 0, 7, 1.5);
  lamp.position.y = .7;
  group.add(lamp);
  stage.scene.add(group);

  const world = new THREE.Vector3();
  stage.onTick((now, delta) => {
    time.value = now;
    // The sheets keep their faces toward the camera, turning about the vertical only.
    group.getWorldPosition(world);
    turning.rotation.y = Math.atan2(stage.camera.position.x - world.x, stage.camera.position.z - world.z);
    const on = level.value;
    halo.material.opacity = on * .38;
    dustMaterial.opacity = on * .9;
    lamp.intensity = on * 7;
    seeds.forEach(([x, y, z, speed], i) => {
      const h = ((y! + now * .05 * speed!) % 1);
      const spread = .3 + h * .25;
      dust.set([x! * options.width * spread + Math.sin(now * .4 + i) * .03, h * options.height * .85, z! * .25], i * 3);
    });
    dustGeometry.attributes.position!.needsUpdate = true;
    void delta;
  });
  return {
    group,
    /** How much light, from 0 to 1. */
    set level(value: number) { level.value = value; },
    get level() { return level.value; },
  };
}
