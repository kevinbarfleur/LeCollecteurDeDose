import * as THREE from 'three';
import { createCard } from '~/utils/labyrinth3d/card';
import { bronzeMaterial, goldMaterial, stoneMaterial, woodMaterial, paint, canvasTexture } from '~/utils/labyrinth3d/materials';
import { noise } from '~/utils/altar3d/stoneMaps';
import { createStage, ease, glowTexture, motes, tween, wait, type Stage } from '~/utils/labyrinth3d/stage';

// The Karui Guardian's protection, in two proposals.
//   A · "shield": a carved Karui shield rises in green ancestral flames and closes a dome over
//       the card; a threat strikes, the dome bursts into shards, the card stays.
//   B · "totems": three totems of Tukohama rise around the card, their eyes light, green arcs join
//       them into a barrier; the strike glances off, the totems crumble and sink.
// Actions: raise, strike, reset.

export type KaruiVariant = 'shield' | 'totems';
const GREEN = new THREE.Color(0x3fe0b0);

/** A jagged bolt from the sky to a point, as a glowing tube. */
function bolt(from: THREE.Vector3, to: THREE.Vector3, colour: THREE.Color, power = 7) {
  let points = [from.clone(), to.clone()];
  let spread = from.distanceTo(to) * .18;
  for (let level = 0; level < 5; level++) {
    const next: THREE.Vector3[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!, b = points[i + 1]!;
      next.push(a, a.clone().lerp(b, .5).add(new THREE.Vector3((Math.random() - .5) * spread, (Math.random() - .5) * spread * .3, (Math.random() - .5) * spread)));
    }
    next.push(points.at(-1)!);
    points = next;
    spread *= .55;
  }
  const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0), points.length * 2, .045, 6);
  const material = new THREE.MeshBasicMaterial({ color: colour.clone().multiplyScalar(power), toneMapped: false, transparent: true });
  return new THREE.Mesh(geometry, material);
}

/** The Karui shield: wood, a painted koru, a bronze rim and studs, three feathers. */
function karuiShield(stage: Stage) {
  const group = new THREE.Group();
  const n = noise(3);
  const paintCanvas = paint(512, (x, y) => {
    const dx = x - .5, dy = y - .5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const grain = .7 + n(x * 3, y * 40, 3) * .4;
    let colour: [number, number, number] = [96 * grain, 58 * grain, 34 * grain];
    // The koru: a spiral of ochre and black, with rings of triangles near the rim.
    const spiral = Math.sin(a * 1 - r * 34);
    if (r < .36 && spiral > .55) colour = [214 * grain, 150 * grain, 70 * grain];
    if (r < .36 && spiral < -.75) colour = [20, 14, 10];
    if (r > .4 && r < .46 && Math.sin(a * 24) > 0) colour = [170 * grain, 40 * grain, 28 * grain];
    return colour.map(v => Math.max(0, Math.min(255, v))) as [number, number, number];
  });
  const face = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, .5), new THREE.MeshStandardMaterial({ map: stage.keep(canvasTexture(paintCanvas, true)), roughness: .75 }));
  // The cap sits at the top of its sphere: bring its base to the origin, then flatten it.
  face.geometry.translate(0, -Math.cos(.5), 0);
  face.rotation.x = Math.PI / 2;
  face.scale.set(1, .35, 1);
  // Spherical UVs wrap the painted disc badly: project the paint flat instead.
  const uv = face.geometry.attributes.uv!, pos = face.geometry.attributes.position!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / (2 * Math.sin(.5)) + .5, pos.getZ(i) / (2 * Math.sin(.5)) + .5);
  group.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.sin(.5), .045, 12, 96), bronzeMaterial(7));
  rim.position.z = -.0;
  group.add(rim);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const stud = new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), goldMaterial(i));
    stud.position.set(Math.cos(a) * .42, Math.sin(a) * .42, .05);
    group.add(stud);
  }
  for (const x of [-.25, 0, .25]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .35, 6), new THREE.MeshStandardMaterial({ color: 0x3a2418 }));
    cord.position.set(x, -.62, .02);
    const outline = new THREE.Shape();
    outline.moveTo(0, .16); outline.quadraticCurveTo(.06, .02, 0, -.16); outline.quadraticCurveTo(-.06, .02, 0, .16);
    const feather = new THREE.Mesh(new THREE.ShapeGeometry(outline, 12), new THREE.MeshStandardMaterial({ color: x === 0 ? 0xb8402a : 0xd9c8a8, side: THREE.DoubleSide, roughness: .9 }));
    feather.position.set(x, -.92, .02);
    group.add(cord, feather);
  }
  group.traverse(object => { object.castShadow = true; });
  return group;
}

const domeShader = {
  vertex: /* glsl */ `
    varying vec3 vNormalView; varying vec3 vView; varying vec3 vLocal;
    void main() {
      vLocal = position;
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vView = normalize(-view.xyz);
      vNormalView = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * view;
    }`,
  fragment: /* glsl */ `
    uniform float uTime, uOpacity, uFlash;
    uniform vec3 uColour;
    varying vec3 vNormalView; varying vec3 vView; varying vec3 vLocal;
    void main() {
      float rim = pow(1.0 - abs(dot(vNormalView, vView)), 2.2);
      // Interlaced koru bands, drifting upward.
      float a = atan(vLocal.z, vLocal.x);
      float bands = sin(a * 9.0 + vLocal.y * 14.0 - uTime * 1.6) * sin(a * 5.0 - vLocal.y * 9.0 + uTime);
      float lines = smoothstep(0.82, 0.98, bands);
      float strength = rim * 0.9 + lines * 0.32 + 0.02;
      gl_FragColor = vec4(uColour * (0.9 + uFlash * 6.0), strength * uOpacity);
    }`,
};

export async function createKarui(canvas: HTMLCanvasElement, options: { variant: KaruiVariant }) {
  const stage = createStage(canvas, { fov: 30, bloom: .9 });
  const { scene } = stage;
  stage.frame([0, 2.4, 10.5], [0, 1.7, 0]);
  scene.fog = new THREE.Fog(0x06080a, 8, 20);
  scene.add(new THREE.HemisphereLight(0x5a7a70, 0x080606, .22));
  const key = new THREE.SpotLight(0xffd8b0, 26, 18, .5, .6, 1.6);
  key.position.set(-3, 8, 4);
  key.target.position.set(0, 1, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  scene.add(key, key.target);
  const ancestral = new THREE.PointLight(GREEN, 0, 7, 1.5);
  ancestral.position.set(0, 2, 1);
  scene.add(ancestral);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), stoneMaterial(19, { tint: [56, 54, 48], blocks: 5, repeat: 3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.7, .85, .9, 8), stoneMaterial(27, { tint: [80, 70, 60] }));
  pedestal.position.y = .45;
  pedestal.castShadow = pedestal.receiveShadow = true;
  scene.add(pedestal);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.72, .03, 8, 8), goldMaterial(5));
  band.rotation.x = Math.PI / 2;
  band.position.y = .86;
  scene.add(band);

  const { mesh: card } = await createCard(stage, 'Headhunter');
  card.position.set(0, 1.95, 0);
  scene.add(card);

  // Ancestral flames: green motes that rise in a spiral.
  const FLAMES = 260;
  const flames = motes(stage, FLAMES, { size: .07, colour: GREEN, opacity: 0 });
  const seeds = Array.from({ length: FLAMES }, () => [Math.random() * Math.PI * 2, Math.random(), .6 + Math.random() * .9, Math.random()]);
  scene.add(flames.points);
  let flameLevel = 0, time0 = 0;

  // ---- A · Shield and dome ----
  const shield = karuiShield(stage);
  shield.position.set(0, -1.5, -.55);
  shield.scale.setScalar(2.1);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.55, 64, 32, 0, Math.PI * 2, 0, Math.PI * .62), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uFlash: { value: 0 }, uColour: { value: GREEN.clone() } },
    vertexShader: domeShader.vertex, fragmentShader: domeShader.fragment, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  dome.position.y = .9;
  let shards: { mesh: THREE.Mesh, v: THREE.Vector3, s: THREE.Vector3, life: number }[] = [];

  // ---- B · Totems ----
  const totems: THREE.Group[] = [];
  const eyes: THREE.Mesh[] = [];
  const barrier = new THREE.Group();
  if (options.variant === 'shield') {
    scene.add(shield, dome);
  } else {
    const carving = woodMaterial(33, [74, 52, 36]);
    carving.bumpScale = .6;
    for (let i = 0; i < 3; i++) {
      // One totem behind the card, two in front on the sides: the card stays in view.
      const a = i / 3 * Math.PI * 2 - Math.PI / 2;
      const totem = new THREE.Group();
      totem.position.set(Math.cos(a) * 1.9, -3.2, Math.sin(a) * 1.9 * .7);
      // The carved faces look at the hall, toward the player.
      for (let k = 0; k < 3; k++) {
        const block = new THREE.Mesh(new THREE.CylinderGeometry(.32 - k * .03, .36 - k * .03, .9, 10), carving);
        block.position.y = .45 + k * .92;
        block.castShadow = true;
        totem.add(block);
        // A carved face on each block: brow, eyes, mouth.
        const brow = new THREE.Mesh(new THREE.BoxGeometry(.5 - k * .05, .08, .12), carving);
        brow.position.set(0, .7 + k * .92, .3 - k * .025);
        totem.add(brow);
        const mouth = new THREE.Mesh(new THREE.BoxGeometry(.3, .1, .1), new THREE.MeshStandardMaterial({ color: 0x140c08 }));
        mouth.position.set(0, .28 + k * .92, .31 - k * .025);
        totem.add(mouth);
        for (const x of [-.12, .12]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 8), new THREE.MeshStandardMaterial({ color: 0x0a1a14, emissive: GREEN, emissiveIntensity: 0 }));
          eye.position.set(x, .55 + k * .92, .31 - k * .025);
          totem.add(eye);
          eyes.push(eye);
        }
      }
      const crown = new THREE.Mesh(new THREE.ConeGeometry(.3, .5, 8), carving);
      crown.position.y = 3.0;
      totem.add(crown);
      scene.add(totem);
      totems.push(totem);
    }
    scene.add(barrier);
  }

  let raised = false, busy = false;
  stage.onTick((time, delta) => {
    time0 = time;
    card.rotation.y = Math.sin(time * .5) * .25;
    card.position.y = 1.95 + Math.sin(time * 1.2) * .04;
    (dome.material as THREE.ShaderMaterial).uniforms.uTime!.value = time;
    if (options.variant === 'shield' && raised) {
      shield.position.x = Math.sin(time * .7) * .06;
      shield.rotation.y = Math.sin(time * .9) * .12;
    }
    seeds.forEach(([a, h, r, phase], i) => {
      const t = (time * .25 + phase!) % 1;
      const angle = a! + time * .9 * r!;
      flames.positions.set([Math.cos(angle) * r! * (1.2 - t * .4), .2 + t * 3.2, Math.sin(angle) * r! * .9 * (1.2 - t * .4)], i * 3);
    });
    flames.update();
    flames.material.opacity = flameLevel * .9;
    for (const shard of shards) {
      shard.life -= delta;
      shard.v.y -= 3 * delta;
      shard.mesh.position.addScaledVector(shard.v, delta);
      shard.mesh.rotation.x += shard.s.x * delta;
      shard.mesh.rotation.z += shard.s.z * delta;
      (shard.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, shard.life);
    }
    barrier.children.forEach((arc, i) => { arc.visible = Math.sin(time * 30 + i * 7) > -.6; });
  });

  function arcs() {
    barrier.clear();
    for (let i = 0; i < 3; i++) {
      const a = totems[i]!.position.clone().setY(3.1), b = totems[(i + 1) % 3]!.position.clone().setY(3.1);
      for (let k = 0; k < 2; k++) barrier.add(bolt(a, b, GREEN, 3));
    }
  }

  async function raise() {
    if (raised || busy) return;
    busy = true;
    if (options.variant === 'shield') {
      await Promise.all([
        tween(stage, 2.2, t => { flameLevel = Math.min(1, t * 1.6); ancestral.intensity = t * 4; }),
        tween(stage, 2.2, t => { shield.position.y = -1.5 + t * 3.55; shield.rotation.y = (1 - t) * Math.PI * 4; }, ease.out),
      ]);
      stage.shake(.4);
      await tween(stage, 1.2, t => {
        const material = dome.material as THREE.ShaderMaterial;
        material.uniforms.uOpacity!.value = t;
        material.uniforms.uFlash!.value = (1 - t) * .8;
        dome.scale.setScalar(.6 + t * .4);
        flameLevel = 1 - t * .6;
      }, ease.back);
    } else {
      await tween(stage, 2.4, t => { totems.forEach((totem, i) => { totem.position.y = -3.2 + ease.out(Math.min(1, Math.max(0, t * 1.4 - i * .2))) * 3.2; }); flameLevel = t * .6; }, x => x);
      stage.shake(.6);
      for (let k = 0; k < eyes.length; k++) {
        const material = eyes[k]!.material as THREE.MeshStandardMaterial;
        void tween(stage, .5, t => { material.emissiveIntensity = t * 2.2; });
        await wait(stage, .06);
      }
      arcs();
      await tween(stage, .8, t => { ancestral.intensity = t * 1.8; });
    }
    raised = true;
    busy = false;
  }

  async function strike() {
    if (busy) return;
    if (!raised) await raise();
    busy = true;
    const red = new THREE.Color(0xff3020);
    const target = options.variant === 'shield' ? new THREE.Vector3(.25, 2.4, .55) : new THREE.Vector3(.2, 3.1, .3);
    const lightning = bolt(new THREE.Vector3(1.5, 9, -1), target, red);
    scene.add(lightning);
    const flash = new THREE.PointLight(0xff4a30, 30, 10, 1.4);
    flash.position.copy(target);
    scene.add(flash);
    stage.shake(1.1);
    if (options.variant === 'shield') {
      const material = dome.material as THREE.ShaderMaterial;
      await tween(stage, .35, t => { material.uniforms.uFlash!.value = t; flash.intensity = 30 * (1 - t); }, ease.out);
      // The dome bursts into luminous shards.
      const shardGeometry = new THREE.TetrahedronGeometry(.06);
      for (let i = 0; i < 90; i++) {
        const u = Math.random() * Math.PI * 2, v = Math.random() * Math.PI * .6;
        const p = new THREE.Vector3(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)).multiplyScalar(1.55).add(dome.position);
        const mesh = new THREE.Mesh(shardGeometry, new THREE.MeshBasicMaterial({ color: GREEN.clone().multiplyScalar(3), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        mesh.position.copy(p);
        scene.add(mesh);
        shards.push({ mesh, v: p.clone().sub(dome.position).normalize().multiplyScalar(2 + Math.random() * 3), s: new THREE.Vector3(Math.random() * 10, 0, Math.random() * 10), life: 1.6 });
      }
      material.uniforms.uOpacity!.value = 0;
      await tween(stage, 1.6, t => { flameLevel = .4 * (1 - t); ancestral.intensity = 4 * (1 - t); shield.position.y = 2.05 - t * 3.6; shield.rotation.x = -t * 1.2; }, ease.in);
      for (const shard of shards) { scene.remove(shard.mesh); (shard.mesh.material as THREE.Material).dispose(); }
      shards = [];
      shield.rotation.x = 0;
    } else {
      await tween(stage, .35, t => { flash.intensity = 30 * (1 - t); }, ease.out);
      barrier.clear();
      await tween(stage, 1.8, t => {
        totems.forEach((totem, i) => { totem.position.y = -ease.in(Math.min(1, Math.max(0, t * 1.3 - i * .15))) * 3.2; totem.rotation.z = Math.sin(t * 30 + i) * .03 * (1 - t); });
        eyes.forEach(eye => { (eye.material as THREE.MeshStandardMaterial).emissiveIntensity = 5 * (1 - t); });
        ancestral.intensity = 3.5 * (1 - t);
        flameLevel = .6 * (1 - t);
      });
    }
    scene.remove(lightning, flash);
    lightning.geometry.dispose();
    (lightning.material as THREE.Material).dispose();
    raised = false;
    busy = false;
  }

  async function reset() {
    if (busy) return;
    raised = false;
    flameLevel = 0;
    ancestral.intensity = 0;
    (dome.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0;
    shield.position.set(0, -1.5, -.55);
    totems.forEach(totem => { totem.position.y = -3.2; });
    eyes.forEach(eye => { (eye.material as THREE.MeshStandardMaterial).emissiveIntensity = 0; });
    barrier.clear();
  }

  await wait(stage, .05);
  void time0;
  return {
    stage,
    act(name: string) {
      if (name === 'raise') return raise();
      if (name === 'strike') return strike();
      if (name === 'reset') return reset();
    },
    pointer: stage.pointer,
    dispose: stage.dispose,
  };
}
