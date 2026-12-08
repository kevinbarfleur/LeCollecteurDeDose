import * as THREE from 'three';
import { setCards } from '~/utils/staticCardCatalog';
import type { Stage } from '~/utils/labyrinth3d/stage';

// A card of the game in the scene: a gilded frame, the real art of the catalogue, the name.
// The back is the dark card back of the site.

const tierColours: Record<string, string> = { T0: '#e8a640', T1: '#b07ae0', T2: '#5aa0e0', T3: '#9a9a9a' };

function loadImage(url: string) {
  return new Promise<HTMLImageElement | null>(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

export async function createCard(stage: Stage, name = 'Headhunter') {
  const card = setCards.find(entry => entry.name === name) ?? setCards[0]!;
  const data = typeof card.gameData === 'string' ? JSON.parse(card.gameData) : card.gameData as { img?: string } | undefined;
  const art = data?.img ? await loadImage(data.img) : null;
  const tint = tierColours[card.tier] ?? '#c99a5b';

  const face = document.createElement('canvas');
  face.width = 512; face.height = 716;
  const c = face.getContext('2d')!;
  const back = c.createLinearGradient(0, 0, 0, 716);
  back.addColorStop(0, '#1c1612'); back.addColorStop(1, '#0c0a08');
  c.fillStyle = back; c.fillRect(0, 0, 512, 716);
  const glow = c.createRadialGradient(256, 300, 20, 256, 300, 260);
  glow.addColorStop(0, tint + '55'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = glow; c.fillRect(0, 0, 512, 716);
  if (art) {
    const scale = Math.min(380 / art.width, 420 / art.height);
    c.drawImage(art, 256 - art.width * scale / 2, 300 - art.height * scale / 2, art.width * scale, art.height * scale);
  }
  c.strokeStyle = '#c99a5b'; c.lineWidth = 10; c.strokeRect(14, 14, 484, 688);
  c.strokeStyle = '#5c4630'; c.lineWidth = 3; c.strokeRect(30, 30, 452, 656);
  c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(30, 560, 452, 126);
  c.fillStyle = '#f3e2c4'; c.font = '700 44px Cinzel, Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(card.name.toUpperCase(), 256, 606, 430);
  c.fillStyle = tint; c.font = '600 22px Cinzel, Georgia, serif';
  c.fillText(String(card.itemClass ?? '').toUpperCase(), 256, 650, 430);

  const backCanvas = document.createElement('canvas');
  backCanvas.width = 256; backCanvas.height = 358;
  const b = backCanvas.getContext('2d')!;
  b.fillStyle = '#16100d'; b.fillRect(0, 0, 256, 358);
  b.strokeStyle = '#8a6a44'; b.lineWidth = 6; b.strokeRect(10, 10, 236, 338);
  b.fillStyle = '#c99a5b'; b.font = '700 90px Cinzel, Georgia, serif'; b.textAlign = 'center'; b.textBaseline = 'middle'; b.fillText('✧', 128, 179);

  const texture = (canvas: HTMLCanvasElement) => {
    const map = stage.keep(new THREE.CanvasTexture(canvas));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  };
  const edge = new THREE.MeshStandardMaterial({ color: 0x6a4a2a, metalness: .6, roughness: .4 });
  const front = new THREE.MeshStandardMaterial({ map: texture(face), roughness: .45, metalness: .05 });
  const rear = new THREE.MeshStandardMaterial({ map: texture(backCanvas), roughness: .6 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1.4, .02), [edge, edge, edge, edge, front, rear]);
  mesh.castShadow = true;
  return { mesh, card, front };
}
