import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// The Vaal Orb of the site in the round: public/models/vaal-orb.glb. Its shape was generated from
// the picture public/images/vaal-risitas.png (the three laughing faces) by an image-to-3D model
// (Hunyuan3D-2), then made whole and light in Blender by tools/models/vaal-orb-make.py: the relief
// deepened and closed with its mirror around a rounded core, so the faces show on both sides,
// remeshed, decimated, the picture projected as its colour and the fine relief baked into a
// normal map. Here it gets a glassy finish and the faint fire of the Vaal.

const MODEL = '/models/vaal-orb.glb';

export type VaalOrbModel = { geometry: THREE.BufferGeometry, material: THREE.MeshPhysicalMaterial, radius: number };

let loaded: Promise<THREE.Mesh> | undefined;

/** The model, `size` wide in world units. Shared by every orb of a scene. */
export async function vaalOrbModel(size = .3): Promise<VaalOrbModel> {
  loaded ??= new GLTFLoader().loadAsync(MODEL).then(gltf => {
    let found: THREE.Mesh | undefined;
    gltf.scene.traverse(object => { if (!found && (object as THREE.Mesh).isMesh) found = object as THREE.Mesh; });
    if (!found) throw new Error('The Vaal Orb model holds no mesh');
    return found;
  });
  const mesh = await loaded;
  const geometry = mesh.geometry.clone();
  geometry.center();
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const width = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z);
  geometry.scale(size / width, size / width, size / width);
  const source = mesh.material as THREE.MeshStandardMaterial;
  const material = new THREE.MeshPhysicalMaterial({
    map: source.map, normalMap: source.normalMap, normalScale: new THREE.Vector2(1, 1),
    roughness: .38, metalness: 0, clearcoat: .6, clearcoatRoughness: .22,
    emissive: 0x3a0504, emissiveIntensity: .45, emissiveMap: source.map,
  });
  return { geometry, material, radius: size * .5 };
}
