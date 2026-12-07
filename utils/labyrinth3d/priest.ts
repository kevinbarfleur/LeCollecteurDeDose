import * as THREE from 'three';
import { createCard } from '~/utils/labyrinth3d/card';
import { altarPalette, chamfered, circle, createEngraver, cracks, glyph, polygon, polyline, rect, sigil, type Palette } from '~/utils/labyrinth3d/carving';
import { keyLight, masonryWall, sideStoneMaterial, slabFloor, torches, prepareStone } from '~/utils/labyrinth3d/hall';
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
const vaalPalette: Palette = { ...altarPalette, gem: '#ff3a24', warm: '#9a4a3a' };

/** A step of the Vaal plinth: a band of glyphs, a sigil in the middle, blood runes that glow. */
export function plinthFace(width: number, height: number, seed: number) {
  const carve = createEngraver(width, height, { resolution: 150, seed, palette: vaalPalette });
  carve.shape(rect(0, 0, width, height));
  carve.engrave(rect(.05, .05, width - .1, height - .1), .008);
  carve.socket(chamfered(.12, .1, width - .24, height - .2, .05), 1.2);
  const middle = width / 2;
  sigil(carve, middle, height / 2, height * .36);
  for (let k = 0, x = .3; x < middle - height * .55; k++, x += .22) {
    carve.glowLine(glyph(k * 5 + seed, x, height / 2, height * .3, (k % 3 - 1) * .1), .007);
    carve.glowLine(glyph(k * 3 + seed + 1, width - x, height / 2, height * .3, (1 - k % 3) * .1), .007);
  }
  carve.crack(cracks(seed + 9, Math.round(width * 2), [0, 0, width, height], .25), .006);
  return carve.buildAsync();
}

/** The band around a drum of the hourglass: a frieze of glyphs between two engraved lines. */
export function drumBand(radius: number, height: number, seed: number) {
  const width = Math.PI * 2 * radius;
  const carve = createEngraver(width, height, { resolution: 110, seed, palette: vaalPalette });
  carve.shape(rect(0, 0, width, height));
  carve.engrave(polyline([[0, .06], [width, .06]]), .01);
  carve.engrave(polyline([[0, height - .06], [width, height - .06]]), .01);
  for (let k = 0, x = .18; x < width - .1; k++, x += .26) {
    if (k % 5 === 4) { carve.plate(polygon([[x, height / 2 - .09], [x + .07, height / 2], [x, height / 2 + .09], [x - .07, height / 2]]), 1.2); carve.gem(circle(x, height / 2, .025)); }
    else carve.engrave(glyph(k * 7 + seed, x, height / 2, height * .42), .008);
  }
  carve.crack(cracks(seed + 2, 8, [0, 0, width, height], .2), .006);
  return carve.buildAsync();
}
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

export async function createPriest(canvas: HTMLCanvasElement, options: {
  variant: PriestVariant
  /** The card in reprieve (by name); Headhunter for the studio. */
  card?: string
  /** No card at first: the hourglass rests, its sand run out, until a card is destroyed. */
  idle?: boolean
  /** What is left of the reprieve, from 1 to 0: the sand follows it instead of a demo countdown. */
  countdown?: () => number
}) {
  const stage = createStage(canvas, { fov: 30, bloom: .9 });
  await prepareStone();
  const { scene } = stage;
  scene.fog = new THREE.Fog(0x070304, 11, 24);
  scene.background = new THREE.Color(0x070304);
  // The hall of the Labyrinth, as for the other ascendancies: carved masonry, a Vaal frieze, torches.
  keyLight(stage, [0, 2, 0], 40);
  await masonryWall(stage, { width: 26, height: 9, z: -2.6, frieze: 7.2, seed: 41, soot: [-4.4, 4.4] });
  await slabFloor(stage, { from: -2.8, seed: 47 });
  torches(stage, [[-4.4, 3.2, -2.45], [4.4, 3.2, -2.45]]);
  const blood = new THREE.PointLight(RED, 2, 7, 1.5);
  scene.add(blood);

  const { mesh: card, front } = await createCard(stage, options.card ?? 'Headhunter');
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
  let topSurface: THREE.Mesh | undefined, bottomSurface: THREE.Mesh | undefined, topPlane: THREE.Plane | undefined, bottomPlane: THREE.Plane | undefined;
  let interiorAt = (_: number) => 1, trickle: ReturnType<typeof motes> | undefined, trickleSeeds: number[][] = [];
  let topLevel = 2.37, bottomLevel = .4;
  const glassParts: THREE.Mesh[] = [];
  const plinthMaterials: THREE.MeshStandardMaterial[] = [];
  let crown: THREE.Mesh | undefined;
  let glassBase = 0;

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
    stage.frame([0, 3.6, 17.6], [0, 2.45, 0]);
    // The Vaal plinth: two carved steps, blood runes in their faces.
    const stone = sideStoneMaterial();
    const LIFT = .85;
    let y = 0;
    for (const [index, [width, height]] of ([[3.6, .45], [2.9, .4]] as const).entries()) {
      const face = await plinthFace(width, height, 50 + index * 7);
      const material = face.material({ glowColour: 0xc8200f, glowIntensity: .3 });
      plinthMaterials.push(material);
      const step = new THREE.Mesh(new THREE.BoxGeometry(width, height, width), [material, material, stone, stone, material, material]);
      step.position.y = y + height / 2;
      step.castShadow = step.receiveShadow = true;
      scene.add(step);
      y += height;
    }
    const hourglass = new THREE.Group();
    hourglass.position.y = LIFT;
    // The page buys the card back when the hourglass is clicked.
    hourglass.userData.action = 'redeem';
    scene.add(hourglass);
    // The glass turned from a profile, blood sand in both bulbs.
    const profile: THREE.Vector2[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, py = t * 4;
      // Two bulbs (widest at a quarter and three quarters of the height), a thin neck between.
      const bulb = Math.pow(Math.abs(Math.sin(t * Math.PI * 2)), .8);
      profile.push(new THREE.Vector2(.07 + bulb * .98, py));
    }
    const glass = new THREE.Mesh(new THREE.LatheGeometry(profile, 96), new THREE.MeshPhysicalMaterial({
      color: 0xfff6ec, transmission: 1, thickness: .18, roughness: .04, ior: 1.5, clearcoat: 1, clearcoatRoughness: .05,
      attenuationColor: new THREE.Color(0xffe2c4), attenuationDistance: 4, envMapIntensity: 1.4, specularIntensity: 1,
      transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false,
    }));
    glass.position.y = .35;
    hourglass.add(glass);
    glassParts.push(glass);
    // Two drums of carved stone hold the glass, banded with glyphs.
    for (const [index, py] of [.2, 4.5].entries()) {
      const band = (await drumBand(1.45, .42, 60 + index * 5)).material({ glowColour: 0xc8200f, glowIntensity: .3 });
      plinthMaterials.push(band);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.5, .42, 64), [band, stone, stone]);
      drum.position.y = py;
      drum.castShadow = drum.receiveShadow = true;
      hourglass.add(drum);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.47, .035, 8, 64), bronzeMaterial(index + 21));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = py + (index ? -.22 : .22);
      hourglass.add(rim);
    }
    // Three bronze posts, ringed, and a blood gem crowning the top drum.
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + Math.PI / 6;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 4.3, 12), goldMaterial(i, 0xc89a5a, .35));
      post.position.set(Math.cos(a) * 1.3, 2.35, Math.sin(a) * 1.3);
      post.castShadow = true;
      hourglass.add(post);
      for (const ry of [1.2, 2.35, 3.5]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(.085, .025, 8, 20), bronzeMaterial(i + 30));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(post.position.x, ry, post.position.z);
        hourglass.add(ring);
      }
    }
    crown = new THREE.Mesh(new THREE.OctahedronGeometry(.2), new THREE.MeshPhysicalMaterial({
      color: 0x8a0c10, emissive: 0xff2a1a, emissiveIntensity: .6, roughness: .12, clearcoat: 1,
    }));
    crown.scale.y = 1.5;
    crown.position.y = 5.05;
    hourglass.add(crown);
    // Vaal blood-sand: dark crimson grains, faintly alive. Each bulb holds a solid of sand that
    // fills its glass, cut at its level, with its surface on top: a funnel above, a mound below.
    stage.renderer.localClippingEnabled = true;
    const sandMaterial = (plane: THREE.Plane) => {
      const material = stoneMaterial(5, { tint: [104, 16, 18] });
      material.emissive = new THREE.Color(0x8a0c08);
      material.emissiveIntensity = .22;
      material.roughness = .8;
      material.clippingPlanes = [plane];
      return material;
    };
    const surfaceMaterial = stoneMaterial(6, { tint: [112, 18, 20] });
    surfaceMaterial.emissive = new THREE.Color(0x8a0c08);
    surfaceMaterial.emissiveIntensity = .26;
    const interior = (y: number) => Math.max(.03, .07 + Math.pow(Math.abs(Math.sin((y - .35) / 4 * Math.PI * 2)), .8) * .98 - .06);
    const solid = (from: number, to: number) => {
      const points = [new THREE.Vector2(0, from)];
      for (let k = 0; k <= 30; k++) { const y = from + (to - from) * k / 30; points.push(new THREE.Vector2(interior(y), y)); }
      points.push(new THREE.Vector2(0, to));
      return new THREE.LatheGeometry(points, 64);
    };
    topPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    bottomPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    sandTop = new THREE.Mesh(solid(2.37, 4.22), sandMaterial(topPlane));
    sandBottom = new THREE.Mesh(solid(.4, 2.3), sandMaterial(bottomPlane));
    const funnel = new THREE.ConeGeometry(1, .26, 64, 1, true);
    funnel.rotateX(Math.PI);
    funnel.translate(0, -.13, 0);
    topSurface = new THREE.Mesh(funnel, surfaceMaterial);
    const mound = new THREE.ConeGeometry(1, .34, 64, 1, true);
    mound.translate(0, .17, 0);
    bottomSurface = new THREE.Mesh(mound, surfaceMaterial);
    interiorAt = interior;
    // The grains falling through the neck.
    trickle = motes(stage, 70, { size: .028, colour: 0xc8241a, opacity: 0 });
    trickle.material.blending = THREE.NormalBlending;
    trickleSeeds = Array.from({ length: 70 }, () => [Math.random(), (Math.random() - .5) * .03, (Math.random() - .5) * .03]);
    hourglass.add(sandTop, sandBottom, topSurface, bottomSurface, trickle.points);
    stream = undefined;
    held = new THREE.Vector3(0, 3.8 + LIFT, 0);
    free = new THREE.Vector3(0, 2.6 + LIFT, 2.4);
    glassBase = LIFT;
  }
  card.position.copy(free);
  blood.position.copy(held).add(new THREE.Vector3(0, 0, 1));

  stage.onTick((time, delta) => {
    if (state === 'free') { card.rotation.y = Math.sin(time * .6) * .2; card.position.y = free.y + Math.sin(time * 1.2) * .05; }
    // Held, the card rests on the sand of the upper bulb and sinks with it toward the neck.
    if (state === 'held' && !busy) { card.rotation.y = Math.sin(time * .4) * .5; card.position.y = glassBase + Math.max(2.72, topLevel + .3) + Math.sin(time * 1.6) * .015; }
    if (trickle) {
      const falling = state === 'held' && countdown > .01;
      trickle.material.opacity += ((falling ? .95 : 0) - trickle.material.opacity) * Math.min(1, delta * 4);
      trickleSeeds.forEach(([phase, dx, dz], i) => {
        const t = (time * 1.1 + phase!) % 1;
        trickle!.positions.set([dx!, 2.34 - t * (2.34 - bottomLevel), dz!], i * 3);
      });
      trickle.update();
    }
    if (vortex) (vortex.material as THREE.ShaderMaterial).uniforms.uTime!.value = time;
    if (pyramidMaterial) pyramidMaterial.emissiveIntensity = .35 + Math.sin(time * 1.6) * .12 + (state === 'held' ? .25 : 0);
    // The blood runes breathe; while a card waits in reprieve they burn, faster as time runs out.
    const urgency = state === 'held' ? 1 - countdown : 0;
    const pulse = Math.sin(time * (1.4 + urgency * 5)) * .5 + .5;
    for (const material of plinthMaterials) material.emissiveIntensity = state === 'held' ? .45 + pulse * (.3 + urgency * .5) : .18 + pulse * .1;
    if (crown) { crown.rotation.y += delta * (state === 'held' ? 1.2 : .3); (crown.material as THREE.MeshPhysicalMaterial).emissiveIntensity = state === 'held' ? 1.2 + pulse : .5; }
    blood.intensity = state === 'held' ? 1.4 + pulse * .9 : .7;
    if (state === 'held' && !busy && options.countdown) setCountdown(Math.max(0, Math.min(1, options.countdown())));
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

  let sandShown = true;
  function setCountdown(value: number) {
    countdown = value;
    const lit = Math.ceil(value * RUNES);
    runes.forEach((rune, i) => { (rune.material as THREE.MeshBasicMaterial).opacity = i < lit ? 1 : .08; });
    if (sandTop && sandBottom && topSurface && bottomSurface && topPlane && bottomPlane) {
      // The levels of sand in both bulbs, in the hourglass's own height.
      topLevel = 2.37 + 1.15 * Math.pow(Math.max(0, value), .62);
      bottomLevel = .4 + 1.5 * Math.pow(Math.max(0, 1 - value), .7);
      topPlane.constant = topLevel + glassBase;
      bottomPlane.constant = bottomLevel + glassBase;
      const topShown = value > .01, bottomShown = value < .99;
      sandTop.visible = topSurface.visible = topShown && sandShown;
      sandBottom.visible = bottomSurface.visible = bottomShown && sandShown;
      const rt = interiorAt(topLevel), rb = interiorAt(bottomLevel);
      topSurface.position.y = topLevel;
      topSurface.scale.set(rt, Math.min(1, rt * 1.4), rt);
      bottomSurface.position.y = bottomLevel - .02;
      bottomSurface.scale.set(rb, Math.min(1, (bottomLevel - .4) * 2.4 + .15), rb);
    }
  }

  async function destroy() {
    if (busy || state !== 'free') return;
    busy = true;
    // The card arrives from the Altar, whole, and the sand rises back into the upper bulb.
    if (card.scale.x < .5) {
      card.visible = true;
      card.position.copy(free).add(new THREE.Vector3(0, 1.4, 0));
      await tween(stage, .7, t => {
        card.scale.setScalar(Math.max(.001, t));
        card.position.y = free.y + 1.4 * (1 - t);
        if (sandTop) setCountdown(t);
      }, ease.out);
    }
    // The Altar destroys the card: it cracks with red light and is drawn up to the reprieve.
    stage.shake(.6);
    await tween(stage, .5, t => { front.emissive = new THREE.Color(0xff2010); front.emissiveIntensity = t * 1.5; });
    const from = card.position.clone();
    await tween(stage, 1.4, t => {
      card.position.lerpVectors(from, held, t);
      card.scale.setScalar(options.variant === 'hourglass' ? 1 - t * .42 : 1 - t * .3);
      card.rotation.y = t * Math.PI * 4;
    }, ease.inOut);
    state = 'held';
    front.emissiveIntensity = .06;
    if (vortex) await tween(stage, .6, t => { (vortex!.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = t; });
    if (stream) stream.visible = true;
    setCountdown(options.countdown ? options.countdown() : 1);
    // In the studio, the countdown runs on its own, in a few seconds instead of ten minutes.
    if (!options.countdown) void tween(stage, 14, t => { if (state === 'held' && !busy) setCountdown(Math.min(countdown, 1 - t)); }, x => x);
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
        const a = Math.random() * Math.PI * 2, y = glassBase + .5 + Math.random() * 3.8;
        mesh.position.set(Math.cos(a) * 1, y, Math.sin(a) * 1);
        scene.add(mesh);
        shards.push({ mesh, v: new THREE.Vector3(Math.cos(a) * (2 + Math.random() * 3), Math.random() * 3, Math.sin(a) * 3 + 2) });
      }
      glassParts.forEach(part => { part.visible = false; });
      sandShown = false;
      setCountdown(countdown);
      void tween(stage, 1.6, t => shards.forEach(shard => {
        shard.v.y -= .25;
        shard.mesh.position.addScaledVector(shard.v, .016);
        shard.mesh.rotation.x += .2;
        if (shard.mesh.position.y < .05) shard.mesh.position.y = .05;
        (shard.mesh.material as THREE.MeshPhysicalMaterial).opacity = 1 - Math.max(0, t - .6) / .4;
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
    if (options.idle) { await wait(stage, 1.6); await rest(); }
    busy = false;
  }

  // The card leaves for the Altar, and the hourglass forms again, its sand run out: it waits.
  async function rest() {
    const from = card.position.clone();
    for (const part of glassParts) { part.visible = true; (part.material as THREE.MeshPhysicalMaterial).opacity = 0; }
    sandShown = true;
    setCountdown(0);
    await tween(stage, 1.1, t => {
      if (card.visible) {
        card.position.set(from.x, from.y + t * 1.6, from.z + t * 1.2);
        card.scale.setScalar(Math.max(.001, card.scale.x * (1 - t * .25)));
      }
      for (const part of glassParts) (part.material as THREE.MeshPhysicalMaterial).opacity = t;
    }, ease.inOut);
    card.visible = false;
    card.scale.setScalar(.001);
    front.emissiveIntensity = 0;
    state = 'free';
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
      card.scale.setScalar(Math.max(.001, (options.variant === 'hourglass' ? .58 : .7) * (1 - t)));
      ash.material.opacity = 1 - t * .9;
      if (vortex) (vortex.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 1 - t;
    }, ease.in);
    ash.material.opacity = 0;
    if (stream) stream.visible = false;
    state = 'gone';
    if (options.idle) { card.visible = false; await wait(stage, .8); await rest(); }
    busy = false;
  }

  function reset() {
    if (busy) return;
    state = 'free';
    card.position.copy(free);
    card.scale.setScalar(1);
    card.rotation.set(0, 0, 0);
    card.visible = true;
    front.emissiveIntensity = 0;
    glassParts.forEach(part => { part.visible = true; (part.material as THREE.MeshPhysicalMaterial).opacity = 1; });
    sandShown = true;
    if (vortex) (vortex.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0;
    setCountdown(1);
    if (sandTop) { setCountdown(1); }
    runes.forEach(rune => { (rune.material as THREE.MeshBasicMaterial).opacity = 0; });
  }
  setCountdown(options.idle ? 0 : 1);
  runes.forEach(rune => { (rune.material as THREE.MeshBasicMaterial).opacity = 0; });
  if (options.idle) { card.visible = false; card.scale.setScalar(.001); }

  await stage.compile();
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
