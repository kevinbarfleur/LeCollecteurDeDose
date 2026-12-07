import * as THREE from 'three';
import { createCard } from '~/utils/labyrinth3d/card';
import { bronzeMaterial, goldMaterial, leatherMaterial, parchmentCanvas, stoneMaterial, woodMaterial, canvasTexture } from '~/utils/labyrinth3d/materials';
import { createStage, ease, glowTexture, motes, tween, wait, type Stage } from '~/utils/labyrinth3d/stage';

// The Kalguuran Explorer's runes, in two proposals.
//   A · "book": an open grimoire on a lectern, rune stones in orbit above it. A pack bursts and
//       its runes join the orbit; a recipe sends runes into the book, the pages turn, a circle of
//       glyphs lights and the card rises, warded.
//   B · "forge": a round stone table with six sockets around an anvil; runes slot in, light one by
//       one and fuse into a column of blue fire that engraves the card lying on the anvil.
// Actions: pack, craft, reset.

export type ExplorerVariant = 'book' | 'forge';
const BLUE = new THREE.Color(0x5aa8ff);

// A glyph for each rune, drawn as strokes in a 0..1 box.
const glyphs: [number, number, number, number][][] = [
  [[.5, .1, .5, .9], [.5, .35, .2, .15], [.5, .35, .8, .15]],
  [[.3, .1, .3, .9], [.3, .1, .75, .3], [.75, .3, .3, .5]],
  [[.2, .2, .8, .8], [.8, .2, .2, .8], [.5, .1, .5, .9]],
  [[.25, .15, .75, .5], [.75, .5, .25, .85], [.25, .15, .25, .85]],
  [[.5, .1, .15, .5], [.15, .5, .5, .9], [.5, .9, .85, .5], [.85, .5, .5, .1]],
];

function glyphTexture(stage: Stage, index: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.strokeStyle = '#ffffff'; c.lineWidth = 11; c.lineCap = 'round';
  c.shadowColor = '#ffffff'; c.shadowBlur = 8;
  for (const [x1, y1, x2, y2] of glyphs[index % glyphs.length]!) {
    c.beginPath(); c.moveTo(14 + x1 * 100, 14 + y1 * 100); c.lineTo(14 + x2 * 100, 14 + y2 * 100); c.stroke();
  }
  return stage.keep(canvasTexture(canvas, true));
}

/** A rune: a hexagonal stone, its glyph glowing on both faces. */
function runeStone(stage: Stage, index: number, stone: THREE.Material) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.2, .22, .09, 6), stone);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  group.add(body);
  const map = glyphTexture(stage, index);
  for (const side of [1, -1]) {
    const glyph = new THREE.Mesh(new THREE.PlaneGeometry(.26, .26), new THREE.MeshBasicMaterial({
      map, color: BLUE.clone().multiplyScalar(2.6), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    }));
    glyph.position.z = side * .047;
    if (side < 0) glyph.rotation.y = Math.PI;
    group.add(glyph);
  }
  return group;
}

/** A ring of glyphs, painted once, for the circle that lights on a recipe. */
function glyphCircle(stage: Stage, radius: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  c.translate(512, 512);
  c.strokeStyle = '#fff'; c.lineWidth = 6; c.shadowColor = '#fff'; c.shadowBlur = 14;
  for (const r of [470, 430, 250]) { c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke(); }
  for (let i = 0; i < 18; i++) {
    c.save(); c.rotate(i / 18 * Math.PI * 2); c.translate(0, -450);
    for (const [x1, y1, x2, y2] of glyphs[i % glyphs.length]!) { c.beginPath(); c.moveTo((x1 - .5) * 28, (y1 - .5) * 28); c.lineTo((x2 - .5) * 28, (y2 - .5) * 28); c.stroke(); }
    c.restore();
  }
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, b = (i + 2) / 6 * Math.PI * 2;
    c.beginPath(); c.moveTo(Math.cos(a) * 250, Math.sin(a) * 250); c.lineTo(Math.cos(b) * 250, Math.sin(b) * 250); c.stroke();
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({
    map: stage.keep(canvasTexture(canvas, true)), color: BLUE.clone().multiplyScalar(2), transparent: true, opacity: 0,
    depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
  }));
  return mesh;
}

/** A pouch of runes that bursts in a flash. */
function pouch(stage: Stage) {
  const group = new THREE.Group();
  const leather = leatherMaterial(5, [96, 62, 38]);
  const bag = new THREE.Mesh(new THREE.SphereGeometry(.28, 24, 16), leather);
  bag.scale.set(1, .9, 1);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.09, .16, .16, 16), leather);
  neck.position.y = .27;
  const tie = new THREE.Mesh(new THREE.TorusGeometry(.1, .018, 8, 24), goldMaterial(3));
  tie.rotation.x = Math.PI / 2;
  tie.position.y = .25;
  group.add(bag, neck, tie);
  group.traverse(object => { object.castShadow = true; });
  return group;
}

export async function createExplorer(canvas: HTMLCanvasElement, options: { variant: ExplorerVariant }) {
  const stage = createStage(canvas, { fov: 30, bloom: .85 });
  const { scene } = stage;
  scene.fog = new THREE.Fog(0x05070c, 8, 20);
  scene.add(new THREE.HemisphereLight(0x6a7a9a, 0x080606, .2));
  const key = new THREE.SpotLight(0xffd2a0, 24, 18, .55, .6, 1.6);
  key.position.set(3, 8, 4);
  key.target.position.set(0, 1, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  scene.add(key, key.target);
  const runeLight = new THREE.PointLight(BLUE, 1.5, 6, 1.5);
  scene.add(runeLight);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), stoneMaterial(29, { tint: [50, 50, 54], blocks: 5, repeat: 3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const runeStoneMaterial = stoneMaterial(37, { tint: [70, 80, 96] });
  const motesBlue = motes(stage, 140, { size: .045, colour: BLUE, opacity: .5 });
  const moteSeeds = Array.from({ length: 140 }, () => [Math.random() * Math.PI * 2, Math.random() * 3, .4 + Math.random() * 1.8, Math.random()]);
  scene.add(motesBlue.points);

  const { mesh: card } = await createCard(stage, 'Mageblood');
  card.castShadow = true;
  scene.add(card);
  const wardRing = new THREE.Mesh(new THREE.TorusGeometry(.95, .02, 8, 96), new THREE.MeshBasicMaterial({ color: BLUE.clone().multiplyScalar(3), toneMapped: false, transparent: true, opacity: 0 }));
  scene.add(wardRing);

  const orbit: { rune: THREE.Group, angle: number, radius: number, height: number }[] = [];
  let centre = new THREE.Vector3();
  let busy = false;
  let runeIndex = 0;

  // ---------- A · The book ----------
  const pages: THREE.Mesh[] = [];
  let circle: THREE.Mesh | undefined;
  const sockets: { position: THREE.Vector3, light: THREE.Mesh, rune?: THREE.Group }[] = [];
  let column: THREE.Mesh | undefined;

  if (options.variant === 'book') {
    stage.frame([0, 4.3, 6.8], [0, 2.05, 0]);
    centre = new THREE.Vector3(0, 2.75, 0);
    // A lectern of dark wood and bronze.
    const wood = woodMaterial(8, [64, 40, 28]);
    const column0 = new THREE.Mesh(new THREE.CylinderGeometry(.18, .3, 1.4, 12), wood);
    column0.position.y = .7;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(.7, .8, .14, 24), wood);
    foot.position.y = .07;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, .1, 1.7), wood);
    desk.position.y = 1.45;
    desk.rotation.x = -.25;
    scene.add(column0, foot, desk);
    [column0, foot, desk].forEach(mesh => { mesh.castShadow = mesh.receiveShadow = true; });
    // The book: a leather cover, two curved pages, a gilded spine.
    const book = new THREE.Group();
    book.position.set(0, 1.56, 0);
    book.rotation.x = -.25;
    scene.add(book);
    const cover = new THREE.Mesh(new THREE.BoxGeometry(2.3, .06, 1.5), leatherMaterial(9, [70, 30, 26]));
    cover.castShadow = true;
    book.add(cover);
    // Parchment written with lines of runic script.
    const sheet = parchmentCanvas(4, 512);
    const ink = sheet.getContext('2d')!;
    ink.strokeStyle = 'rgba(52, 36, 24, .55)'; ink.lineWidth = 2;
    for (let row = 0; row < 22; row++) {
      let x = 40 + (row % 3) * 6;
      const y = 50 + row * 19;
      while (x < 470) {
        const w = 4 + Math.random() * 10;
        ink.beginPath(); ink.moveTo(x, y + Math.random() * 6); ink.lineTo(x + w, y + Math.random() * 8); ink.lineTo(x + w * .4, y + 9); ink.stroke();
        x += w + 4 + (Math.random() < .15 ? 12 : 0);
      }
    }
    const parchment = stage.keep(canvasTexture(sheet, true));
    const pageMaterial = new THREE.MeshStandardMaterial({ map: parchment, roughness: .9, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const geometry = new THREE.PlaneGeometry(1.08, 1.4, 24, 1);
      const position = geometry.attributes.position!;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i) + .54;
        position.setZ(i, Math.sin(x / 1.08 * Math.PI) * .07 + (1 - x / 1.08) * .05);
      }
      geometry.computeVertexNormals();
      geometry.translate(.54, 0, 0);
      const page = new THREE.Mesh(geometry, pageMaterial);
      page.rotation.x = -Math.PI / 2;
      page.rotation.z = side < 0 ? Math.PI : 0;
      page.position.y = .05;
      page.receiveShadow = true;
      book.add(page);
      pages.push(page);
    }
    // A candle beside the book, so the pages can be read.
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, .4, 16), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: .8 }));
    candle.position.set(-1.45, 1.7, -.45);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: stage.keep(glowTexture(64, .2)), color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.position.set(-1.45, 1.97, -.45);
    flame.scale.set(.12, .22, 1);
    const candleLight = new THREE.PointLight(0xffb060, 2.4, 4, 1.6);
    candleLight.position.set(-1.4, 2.1, -.3);
    scene.add(candle, flame, candleLight);
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.42, 12), goldMaterial(4, 0xc8964e, .5));
    spine.rotation.x = Math.PI / 2;
    spine.position.y = .06;
    book.add(spine);
    // The flipping leaf.
    const leafGeometry = new THREE.PlaneGeometry(1.08, 1.4, 24, 1);
    leafGeometry.translate(.54, 0, 0);
    const leaf = new THREE.Mesh(leafGeometry, pageMaterial);
    leaf.rotation.x = -Math.PI / 2;
    leaf.position.y = .09;
    leaf.visible = false;
    book.add(leaf);
    pages.push(leaf);
    circle = glyphCircle(stage, .7);
    circle.rotation.x = -Math.PI / 2 - .25;
    circle.position.set(0, 1.72, .04);
    scene.add(circle);
    card.position.set(0, 1.4, .05);
    card.rotation.x = -Math.PI / 2 - .25;
    card.scale.setScalar(.001);
    // Runes already in the book's orbit.
    for (let i = 0; i < 4; i++) {
      const rune = runeStone(stage, i, runeStoneMaterial);
      scene.add(rune);
      orbit.push({ rune, angle: i / 4 * Math.PI * 2, radius: 1.3, height: (i % 2) * .25 });
    }
    runeIndex = 4;
  } else {
    stage.frame([0, 4.6, 8.4], [0, 1.3, 0]);
    centre = new THREE.Vector3(0, 2.6, 0);
    // A round table of dark stone, six sockets around an anvil plate.
    const table = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.2, 1.1, 48), stoneMaterial(43, { tint: [66, 64, 66] }));
    table.position.y = .55;
    table.castShadow = table.receiveShadow = true;
    scene.add(table);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2, .05, 10, 96), bronzeMaterial(5));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.1;
    scene.add(rim);
    const anvil = new THREE.Mesh(new THREE.CylinderGeometry(.85, .9, .12, 48), bronzeMaterial(8));
    anvil.position.y = 1.16;
    anvil.receiveShadow = true;
    scene.add(anvil);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + Math.PI / 6;
      const position = new THREE.Vector3(Math.cos(a) * 1.45, 1.12, Math.sin(a) * 1.45);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(.26, .24, .06, 6), new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: .6 }));
      cup.position.copy(position);
      const light = new THREE.Mesh(new THREE.TorusGeometry(.27, .015, 6, 6), new THREE.MeshBasicMaterial({ color: BLUE.clone().multiplyScalar(3), toneMapped: false, transparent: true, opacity: .15 }));
      light.rotation.x = Math.PI / 2;
      light.rotation.z = Math.PI / 6;
      light.position.copy(position).setY(1.16);
      scene.add(cup, light);
      sockets.push({ position, light });
    }
    card.position.set(0, 1.235, 0);
    card.rotation.x = -Math.PI / 2;
    column = new THREE.Mesh(new THREE.CylinderGeometry(.5, .8, 4, 32, 1, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uColour: { value: BLUE.clone() } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uColour; varying vec2 vUv;
        void main(){ float s = sin(vUv.x * 40.0 + vUv.y * 12.0 - uTime * 9.0) * 0.5 + 0.5; float fade = (1.0 - vUv.y) * smoothstep(0.0, 0.1, vUv.y);
          gl_FragColor = vec4(uColour * 2.5, (0.25 + 0.75 * s) * fade * uOpacity); }`,
    }));
    column.position.set(0, 3.2, 0);
    scene.add(column);
    // Two runes are already set.
    for (let i = 0; i < 2; i++) {
      const rune = runeStone(stage, i, runeStoneMaterial);
      rune.rotation.x = -Math.PI / 2;
      rune.position.copy(sockets[i]!.position).setY(1.2);
      scene.add(rune);
      sockets[i]!.rune = rune;
      (sockets[i]!.light.material as THREE.MeshBasicMaterial).opacity = .8;
    }
    runeIndex = 2;
  }
  runeLight.position.copy(centre);

  stage.onTick((time, delta) => {
    for (const entry of orbit) {
      entry.angle += delta * .35;
      entry.rune.position.set(Math.cos(entry.angle) * entry.radius, centre.y + entry.height + Math.sin(time * 1.3 + entry.angle * 2) * .08, Math.sin(entry.angle) * entry.radius * .6);
      entry.rune.rotation.y = -entry.angle + Math.PI / 2;
      entry.rune.rotation.z = Math.sin(time + entry.angle) * .2;
    }
    moteSeeds.forEach(([a, h, r, p], i) => {
      const t = (time * .08 + p!) % 1;
      motesBlue.positions.set([Math.cos(a! + time * .2) * r!, .3 + h! + t * 1.2, Math.sin(a! + time * .2) * r! * .7], i * 3);
    });
    motesBlue.update();
    if (circle) circle.rotation.z += delta * .25;
    if (column) (column.material as THREE.ShaderMaterial).uniforms.uTime!.value = time;
    wardRing.rotation.z += delta * .8;
    runeLight.intensity = 1.4 + Math.sin(time * 2.3) * .2;
  });

  /** A rune flies along an arc from one point to another. */
  function fly(rune: THREE.Group, to: THREE.Vector3, seconds: number, lift = 1.4) {
    const from = rune.position.clone();
    return tween(stage, seconds, t => {
      rune.position.lerpVectors(from, to, t);
      rune.position.y += Math.sin(t * Math.PI) * lift;
      rune.rotation.y += .25;
    }, ease.inOut);
  }

  async function openPack() {
    if (busy) return;
    busy = true;
    const bag = pouch(stage);
    const at = options.variant === 'book' ? new THREE.Vector3(1.9, 2.2, 1.2) : new THREE.Vector3(1.6, 2.4, 1.5);
    bag.position.copy(at);
    bag.scale.setScalar(.001);
    scene.add(bag);
    await tween(stage, .5, t => bag.scale.setScalar(t), ease.back);
    await tween(stage, .5, t => { bag.rotation.z = Math.sin(t * 30) * .15 * (1 - t); });
    const burst = new THREE.PointLight(BLUE, 30, 4, 1.5);
    burst.position.copy(at);
    scene.add(burst);
    stage.shake(.3);
    const fresh = [0, 1, 2].map(() => runeStone(stage, runeIndex++, runeStoneMaterial));
    fresh.forEach(rune => { rune.position.copy(at); scene.add(rune); });
    void tween(stage, .5, t => { bag.scale.setScalar(1 - t); burst.intensity = 30 * (1 - t); });
    if (options.variant === 'book') {
      await Promise.all(fresh.map((rune, i) => {
        const angle = (orbit.length + i) / (orbit.length + 3) * Math.PI * 2;
        const target = new THREE.Vector3(Math.cos(angle) * 1.3, centre.y, Math.sin(angle) * .78);
        return wait(stage, i * .18).then(() => fly(rune, target, 1.1, 1)).then(() => { orbit.push({ rune, angle, radius: 1.3, height: (i % 2) * .25 }); });
      }));
    } else {
      const free = sockets.filter(socket => !socket.rune);
      await Promise.all(fresh.map((rune, i) => {
        const socket = free[i];
        if (!socket) return Promise.resolve();
        return wait(stage, i * .25).then(() => fly(rune, socket.position.clone().setY(1.2), 1, 1.6)).then(() => {
          rune.rotation.set(-Math.PI / 2, 0, 0);
          socket.rune = rune;
          stage.shake(.15);
          return tween(stage, .3, t => { (socket.light.material as THREE.MeshBasicMaterial).opacity = .15 + t * .65; });
        });
      }));
    }
    scene.remove(bag, burst);
    busy = false;
  }

  async function craft() {
    if (busy) return;
    busy = true;
    if (options.variant === 'book') {
      // Three runes leave the orbit and dive into the book.
      const used = orbit.splice(0, Math.min(3, orbit.length));
      const into = new THREE.Vector3(0, 1.75, .05);
      await Promise.all(used.map((entry, i) => wait(stage, i * .2).then(() => fly(entry.rune, into, .9, .5)).then(() => tween(stage, .2, t => entry.rune.scale.setScalar(1 - t)))));
      used.forEach(entry => scene.remove(entry.rune));
      stage.shake(.4);
      // The pages turn, faster and faster.
      const leaf = pages[2]!;
      leaf.visible = true;
      for (let k = 0; k < 5; k++) await tween(stage, .45 - k * .06, t => { leaf.rotation.y = -t * Math.PI; }, ease.inOut);
      leaf.visible = false;
      await tween(stage, .8, t => { (circle!.material as THREE.MeshBasicMaterial).opacity = t; runeLight.intensity = 1.5 + t * 4; }, ease.out);
      // The card rises from the book, warded.
      await tween(stage, 1.6, t => {
        card.scale.setScalar(Math.max(.001, t));
        card.position.set(0, 1.75 + t * 1.25, .05 + t * .5);
        card.rotation.x = (-Math.PI / 2 - .25) * (1 - t);
      }, ease.out);
      wardRing.position.copy(card.position);
      await tween(stage, .8, t => { (wardRing.material as THREE.MeshBasicMaterial).opacity = t; wardRing.scale.setScalar(.6 + t * .4); (circle!.material as THREE.MeshBasicMaterial).opacity = 1 - t * .7; });
    } else {
      const set = sockets.filter(socket => socket.rune);
      for (const socket of set) {
        await tween(stage, .18, t => { (socket.light.material as THREE.MeshBasicMaterial).opacity = .8 + t * 1.2; });
      }
      // The runes rise, spin around the anvil and fuse into the column.
      await Promise.all(set.map((socket, i) => {
        const rune = socket.rune!;
        const from = rune.position.clone();
        return tween(stage, 1.6, t => {
          const a = Math.atan2(from.z, from.x) + t * Math.PI * 3;
          const r = 1.45 * (1 - t);
          rune.position.set(Math.cos(a) * r, 1.2 + t * 2 + Math.sin(t * Math.PI) * .4, Math.sin(a) * r);
          rune.rotation.y += .3;
          if (t > .85) rune.scale.setScalar(Math.max(.001, (1 - t) / .15));
          void i;
        }, ease.in);
      }));
      set.forEach(socket => { scene.remove(socket.rune!); socket.rune = undefined; (socket.light.material as THREE.MeshBasicMaterial).opacity = .15; });
      stage.shake(.7);
      const material = column!.material as THREE.ShaderMaterial;
      await tween(stage, .5, t => { material.uniforms.uOpacity!.value = t; runeLight.intensity = 1.5 + t * 8; runeLight.position.set(0, 1.6, 0); });
      // The beam engraves the card: it lifts, the ward ring closes around it.
      await tween(stage, 1.4, t => {
        card.position.y = 1.235 + t * 1.3;
        card.rotation.x = -Math.PI / 2 * (1 - t);
        stage.bloom.strength = .85 + Math.sin(t * Math.PI) * 1.2;
      }, ease.out);
      wardRing.position.copy(card.position);
      await tween(stage, 1, t => { material.uniforms.uOpacity!.value = 1 - t; (wardRing.material as THREE.MeshBasicMaterial).opacity = t; wardRing.scale.setScalar(.6 + t * .4); runeLight.intensity = 9.5 - t * 8; });
      runeLight.position.copy(centre);
    }
    busy = false;
  }

  async function reset() {
    if (busy) return;
    (wardRing.material as THREE.MeshBasicMaterial).opacity = 0;
    if (options.variant === 'book') {
      (circle!.material as THREE.MeshBasicMaterial).opacity = 0;
      card.scale.setScalar(.001);
      card.position.set(0, 1.4, .05);
      card.rotation.x = -Math.PI / 2 - .25;
    } else {
      card.position.set(0, 1.235, 0);
      card.rotation.x = -Math.PI / 2;
    }
  }

  await wait(stage, .05);
  return {
    stage,
    act(name: string) {
      if (name === 'pack') return openPack();
      if (name === 'craft') return craft();
      if (name === 'reset') return reset();
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
