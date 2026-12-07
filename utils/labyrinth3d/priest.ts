import * as THREE from 'three';
import { createCard } from '~/utils/labyrinth3d/card';
import { bronzeMaterial, goldMaterial, stoneMaterial, paint, canvasTexture } from '~/utils/labyrinth3d/materials';
import { noise } from '~/utils/altar3d/stoneMaps';
import { createStage, ease, glowTexture, motes, tween, wait, type Stage } from '~/utils/labyrinth3d/stage';

// The Vaal Priest's reprieve, in two proposals.
//   A · "pyramid": a Vaal ziggurat veined with blood. The destroyed card is drawn to its apex and
//       hangs in a red vortex under a ring of runes that go out one by one. Bought back, the
//       pyramid drinks the orbs and spits the card out; expired, the card falls to ash.
//   B · "hourglass": the card is trapped in a great hourglass of blood sand; the sand is the
//       countdown. Bought back, the glass bursts; expired, the sand swallows the card.
// Actions: destroy (the reprieve begins), redeem, expire, reset.

export type PriestVariant = 'pyramid' | 'hourglass';
const RED = new THREE.Color(0xff2a1a);
const RUNES = 12;

/** Dark stone with glowing veins of blood, as an emissive map. */
function veinedStone(stage: Stage, seed: number) {
  const material = stoneMaterial(seed, { tint: [62, 48, 44], blocks: 4 });
  const n = noise(seed + 4);
  const veins = paint(512, (x, y) => {
    const v = Math.abs(n(x * 5, y * 5, 4) - .5);
    const k = v < .018 ? 255 * (1 - v / .018) : 0;
    return [k, k * .15, k * .08];
  });
  material.emissiveMap = stage.keep(canvasTexture(veins, true));
  material.emissive = new THREE.Color(0xff3020);
  material.emissiveIntensity = .4;
  return material;
}

function vaalOrb(stage: Stage) {
  const orb = new THREE.Mesh(new THREE.SphereGeometry(.13, 24, 16), new THREE.MeshPhysicalMaterial({
    color: 0x9a1018, emissive: 0xff2a1a, emissiveIntensity: .8, roughness: .15, clearcoat: 1, transmission: .3, thickness: .3,
  }));
  void stage;
  return orb;
}

export async function createPriest(canvas: HTMLCanvasElement, options: { variant: PriestVariant }) {
  const stage = createStage(canvas, { fov: 30, bloom: .9 });
  const { scene } = stage;
  scene.fog = new THREE.Fog(0x0a0506, 8, 22);
  scene.add(new THREE.HemisphereLight(0x7a5a50, 0x080404, .18));
  const key = new THREE.SpotLight(0xffc8a0, 20, 18, .55, .6, 1.6);
  key.position.set(-3, 8, 5);
  key.target.position.set(0, 1.5, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  scene.add(key, key.target);
  const blood = new THREE.PointLight(RED, 2, 7, 1.5);
  scene.add(blood);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), stoneMaterial(61, { tint: [52, 40, 38], blocks: 5, repeat: 3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const { mesh: card, front } = await createCard(stage, 'Headhunter');
  scene.add(card);
  const ASH = 240;
  const ash = motes(stage, ASH, { size: .05, colour: 0xff6a40, opacity: 0 });
  const ashV = new Float32Array(ASH * 3);
  scene.add(ash.points);
  const embers = motes(stage, 120, { size: .04, colour: RED, opacity: .6 });
  const emberSeeds = Array.from({ length: 120 }, () => [Math.random() * Math.PI * 2, Math.random() * 3, .8 + Math.random() * 2, Math.random()]);
  scene.add(embers.points);

  let held = new THREE.Vector3();
  let free = new THREE.Vector3();
  let state: 'free' | 'held' | 'gone' = 'free';
  let busy = false;
  let countdown = 0;

  // ---------- A · Pyramid ----------
  const runes: THREE.Mesh[] = [];
  let vortex: THREE.Mesh | undefined;
  let pyramidMaterial: THREE.MeshStandardMaterial | undefined;
  // ---------- B · Hourglass ----------
  let sandTop: THREE.Mesh | undefined, sandBottom: THREE.Mesh | undefined, stream: THREE.Mesh | undefined;
  const glassParts: THREE.Mesh[] = [];

  if (options.variant === 'pyramid') {
    stage.frame([0, 3.6, 15], [0, 3.1, 0]);
    pyramidMaterial = veinedStone(stage, 71);
    const steps = [[4.2, .55], [3.4, .55], [2.6, .55], [1.8, .55], [1.1, .5]] as const;
    let y = 0;
    for (const [width, height] of steps) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(width, height, width), pyramidMaterial);
      step.position.y = y + height / 2;
      step.castShadow = step.receiveShadow = true;
      scene.add(step);
      y += height;
    }
    // The stair up the front face, and a shrine at the apex.
    for (let k = 0; k < 9; k++) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(.7, .12, .28), pyramidMaterial);
      tread.position.set(0, .06 + k * .29, 2.15 - k * .2);
      tread.castShadow = true;
      scene.add(tread);
    }
    const shrine = new THREE.Mesh(new THREE.BoxGeometry(.8, .45, .8), pyramidMaterial);
    shrine.position.y = y + .22;
    scene.add(shrine);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1, .1, 1), goldMaterial(7, 0xb88a4c, .4));
    lintel.position.y = y + .5;
    scene.add(lintel);
    held = new THREE.Vector3(0, y + 1.75, 0);
    free = new THREE.Vector3(0, y + 1.75, 1.8);
    for (let i = 0; i < RUNES; i++) {
      const a = i / RUNES * Math.PI * 2;
      const rune = new THREE.Mesh(new THREE.OctahedronGeometry(.07), new THREE.MeshBasicMaterial({ color: RED.clone().multiplyScalar(3), toneMapped: false, transparent: true, opacity: 0 }));
      rune.position.set(held.x + Math.cos(a) * 1.15, held.y + Math.sin(a) * 1.15, 0);
      scene.add(rune);
      runes.push(rune);
    }
    vortex = new THREE.Mesh(new THREE.CircleGeometry(1.05, 64), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime, uOpacity; varying vec2 vUv;
        void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
          float arms = smoothstep(0.55, 0.95, sin(a * 5.0 + r * 11.0 - uTime * 3.0) * 0.5 + 0.5);
          float glow = smoothstep(1.0, 0.3, r) * (0.12 + 0.88 * arms) * smoothstep(0.0, 0.3, r);
          gl_FragColor = vec4(vec3(1.0, 0.1, 0.05) * 1.8, glow * uOpacity); }`,
    }));
    vortex.position.copy(held).add(new THREE.Vector3(0, 0, -.1));
    scene.add(vortex);
  } else {
    stage.frame([0, 2.6, 10.5], [0, 2.2, 0]);
    // A bronze hourglass, its glass turned from a profile, blood sand in both bulbs.
    const profile: THREE.Vector2[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, y = t * 4;
      // Two bulbs (widest at a quarter and three quarters of the height), a thin neck between.
      const bulb = Math.pow(Math.abs(Math.sin(t * Math.PI * 2)), .8);
      profile.push(new THREE.Vector2(.07 + bulb * .98, y));
    }
    const glass = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), new THREE.MeshPhysicalMaterial({
      color: 0xffffff, transmission: 1, thickness: .05, roughness: .05, ior: 1.45, transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false,
    }));
    glass.position.y = .35;
    scene.add(glass);
    glassParts.push(glass);
    const bronze = bronzeMaterial(11);
    for (const y of [.2, 4.5]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, .3, 48), bronze);
      plate.position.y = y;
      plate.castShadow = true;
      scene.add(plate);
    }
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + Math.PI / 6;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 4.3, 12), goldMaterial(i, 0xc89a5a, .35));
      post.position.set(Math.cos(a) * 1.3, 2.35, Math.sin(a) * 1.3);
      post.castShadow = true;
      scene.add(post);
    }
    // Blood sand: a grainy red, faintly glowing.
    const sandMaterial = stoneMaterial(5, { tint: [170, 24, 22] });
    sandMaterial.emissive = new THREE.Color(0xff2010);
    sandMaterial.emissiveIntensity = .28;
    // The upper sand: a cone, point down at the neck; the lower sand: a heap that grows.
    const top = new THREE.ConeGeometry(.85, .7, 48);
    top.rotateX(Math.PI);
    top.translate(0, .35, 0);
    sandTop = new THREE.Mesh(top, sandMaterial);
    sandTop.position.y = 2.35;
    const heap = new THREE.ConeGeometry(.82, .7, 48);
    heap.translate(0, .35, 0);
    sandBottom = new THREE.Mesh(heap, sandMaterial);
    sandBottom.position.y = .95;
    sandBottom.scale.y = .05;
    stream = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.4, 8), new THREE.MeshBasicMaterial({ color: RED.clone().multiplyScalar(1.5), toneMapped: false }));
    stream.position.y = 1.65;
    stream.visible = false;
    scene.add(sandTop, sandBottom, stream);
    held = new THREE.Vector3(0, 3.35, 0);
    free = new THREE.Vector3(0, 2.6, 2.2);
  }
  card.position.copy(free);
  blood.position.copy(held).add(new THREE.Vector3(0, 0, 1));

  stage.onTick((time, delta) => {
    if (state === 'free') { card.rotation.y = Math.sin(time * .6) * .2; card.position.y = free.y + Math.sin(time * 1.2) * .05; }
    if (state === 'held') { card.rotation.y += delta * .6; card.position.y = held.y + Math.sin(time * 2) * .04; }
    if (vortex) (vortex.material as THREE.ShaderMaterial).uniforms.uTime!.value = time;
    if (pyramidMaterial) pyramidMaterial.emissiveIntensity = .35 + Math.sin(time * 1.6) * .12 + (state === 'held' ? .25 : 0);
    runes.forEach((rune, i) => {
      const a = i / RUNES * Math.PI * 2 + time * .3;
      rune.position.set(held.x + Math.cos(a) * 1.15, held.y + Math.sin(a) * 1.15, 0);
      rune.rotation.y += delta * 2;
    });
    emberSeeds.forEach(([a, h, r, p], i) => {
      const t = (time * .1 + p!) % 1;
      embers.positions.set([Math.cos(a! + time * .15) * r!, h! * .3 + t * 4.5, Math.sin(a! + time * .15) * r! * .6], i * 3);
    });
    embers.update();
    if (ash.material.opacity > 0) {
      for (let i = 0; i < ASH; i++) {
        ash.positions[i * 3]! += ashV[i * 3]! * delta;
        ash.positions[i * 3 + 1]! += ashV[i * 3 + 1]! * delta;
        ash.positions[i * 3 + 2]! += ashV[i * 3 + 2]! * delta;
      }
      ash.update();
    }
  });

  function setCountdown(value: number) {
    countdown = value;
    const lit = Math.ceil(value * RUNES);
    runes.forEach((rune, i) => { (rune.material as THREE.MeshBasicMaterial).opacity = i < lit ? 1 : .08; });
    if (sandTop && sandBottom) {
      sandTop.scale.setScalar(Math.max(.02, Math.cbrt(value)));
      sandBottom.scale.set(1, Math.max(.05, 1 - value), 1);
    }
  }

  async function destroy() {
    if (busy || state !== 'free') return;
    busy = true;
    // The Altar destroys the card: it cracks with red light and is drawn up to the reprieve.
    stage.shake(.6);
    await tween(stage, .5, t => { front.emissive = new THREE.Color(0xff2010); front.emissiveIntensity = t * 1.5; });
    const from = card.position.clone();
    await tween(stage, 1.4, t => {
      card.position.lerpVectors(from, held, t);
      card.scale.setScalar(options.variant === 'hourglass' ? 1 - t * .55 : 1 - t * .3);
      card.rotation.y = t * Math.PI * 4;
    }, ease.inOut);
    state = 'held';
    front.emissiveIntensity = .4;
    if (vortex) await tween(stage, .6, t => { (vortex!.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = t; });
    if (stream) stream.visible = true;
    setCountdown(1);
    // The countdown runs on its own, here in a few seconds instead of ten minutes.
    void tween(stage, 14, t => { if (state === 'held' && !busy) setCountdown(Math.min(countdown, 1 - t)); }, x => x);
    busy = false;
  }

  async function redeem() {
    if (busy || state !== 'held') return;
    busy = true;
    // Six orbs (five for the reprieve, one for the new Vaal) fly into the pyramid or the glass.
    const orbs = Array.from({ length: 6 }, () => { const orb = vaalOrb(stage); scene.add(orb); return orb; });
    await Promise.all(orbs.map((orb, i) => wait(stage, i * .15).then(() => {
      const start = new THREE.Vector3(3.5, .8 + i * .2, 2.5);
      return tween(stage, .8, t => {
        orb.position.lerpVectors(start, held, t);
        orb.position.y += Math.sin(t * Math.PI) * 1.2;
        orb.scale.setScalar(1 - t * .7);
      }, ease.in).then(() => scene.remove(orb));
    })));
    stage.shake(1);
    const flash = new THREE.PointLight(0xff6040, 40, 8, 1.4);
    flash.position.copy(held);
    scene.add(flash);
    if (vortex) (vortex.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0;
    if (glassParts.length) {
      // The glass bursts into shards.
      const shards: { mesh: THREE.Mesh, v: THREE.Vector3 }[] = [];
      for (let i = 0; i < 70; i++) {
        const mesh = new THREE.Mesh(new THREE.TetrahedronGeometry(.08 + Math.random() * .08), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, transmission: 1, thickness: .1, transparent: true }));
        const a = Math.random() * Math.PI * 2, y = .5 + Math.random() * 3.8;
        mesh.position.set(Math.cos(a) * 1, y, Math.sin(a) * 1);
        scene.add(mesh);
        shards.push({ mesh, v: new THREE.Vector3(Math.cos(a) * (2 + Math.random() * 3), Math.random() * 3, Math.sin(a) * 3 + 2) });
      }
      glassParts.forEach(part => { part.visible = false; });
      for (const sand of [sandTop, sandBottom, stream]) if (sand) sand.visible = false;
      void tween(stage, 1.6, t => shards.forEach(shard => {
        shard.v.y -= .25;
        shard.mesh.position.addScaledVector(shard.v, .016);
        shard.mesh.rotation.x += .2;
        if (shard.mesh.position.y < .05) shard.mesh.position.y = .05;
        if (t >= 1) scene.remove(shard.mesh);
      }));
    }
    // The card is spat out, whole again.
    front.emissiveIntensity = 0;
    const from = card.position.clone();
    await tween(stage, 1.2, t => {
      card.position.lerpVectors(from, free, t);
      card.position.y += Math.sin(t * Math.PI) * 1.2;
      card.scale.setScalar(Math.min(1, card.scale.x + .05));
      flash.intensity = 40 * (1 - t);
      stage.bloom.strength = .9 + (1 - t) * 1.2;
    }, ease.out);
    card.scale.setScalar(1);
    scene.remove(flash);
    state = 'free';
    setCountdown(0);
    busy = false;
  }

  async function expire() {
    if (busy || state !== 'held') return;
    busy = true;
    await tween(stage, 1.2, t => setCountdown(countdown * (1 - t)), x => x);
    // The card falls to ash, drawn into the pyramid or swallowed by the sand.
    for (let i = 0; i < ASH; i++) {
      ash.positions.set([held.x + (Math.random() - .5) * .8, held.y + (Math.random() - .5) * 1, (Math.random() - .5) * .2], i * 3);
      const down = options.variant === 'pyramid' ? new THREE.Vector3(-ash.positions[i * 3]! * .5, -1.4 - Math.random(), -.6) : new THREE.Vector3((Math.random() - .5) * .4, -2.2 - Math.random(), 0);
      ashV.set(down.toArray(), i * 3);
    }
    ash.material.opacity = 1;
    stage.shake(.5);
    await tween(stage, 1.6, t => {
      card.scale.setScalar(Math.max(.001, (options.variant === 'hourglass' ? .45 : .7) * (1 - t)));
      ash.material.opacity = 1 - t * .9;
      if (vortex) (vortex.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 1 - t;
    }, ease.in);
    ash.material.opacity = 0;
    if (stream) stream.visible = false;
    state = 'gone';
    busy = false;
  }

  function reset() {
    if (busy) return;
    state = 'free';
    card.position.copy(free);
    card.scale.setScalar(1);
    card.rotation.set(0, 0, 0);
    front.emissiveIntensity = 0;
    glassParts.forEach(part => { part.visible = true; });
    for (const sand of [sandTop, sandBottom]) if (sand) sand.visible = true;
    if (vortex) (vortex.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0;
    setCountdown(1);
    if (sandTop) { setCountdown(1); }
    runes.forEach(rune => { (rune.material as THREE.MeshBasicMaterial).opacity = 0; });
  }
  setCountdown(1);
  runes.forEach(rune => { (rune.material as THREE.MeshBasicMaterial).opacity = 0; });

  await wait(stage, .05);
  return {
    stage,
    act(name: string) {
      if (name === 'destroy') return destroy();
      if (name === 'redeem') return redeem();
      if (name === 'expire') return expire();
      if (name === 'reset') return reset();
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
