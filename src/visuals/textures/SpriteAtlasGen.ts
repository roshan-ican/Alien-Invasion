import * as THREE from 'three';

export interface SpriteTextures {
  softGlow: THREE.CanvasTexture;
  sunCorona: THREE.CanvasTexture;
  spark: THREE.CanvasTexture;
  smoke: THREE.CanvasTexture;
  shadowBlob: THREE.CanvasTexture;
}

export function createSpriteTextures(): SpriteTextures {
  return {
    softGlow: makeRadialTexture(128, [
      [0.0, 'rgba(255,255,255,1)'],
      [0.25, 'rgba(255,255,255,0.7)'],
      [0.6, 'rgba(255,255,255,0.18)'],
      [1.0, 'rgba(255,255,255,0)'],
    ]),
    sunCorona: makeSunCoronaTexture(256),
    spark: makeRadialTexture(64, [
      [0.0, 'rgba(255,255,255,1)'],
      [0.4, 'rgba(255,235,200,0.85)'],
      [1.0, 'rgba(255,160,60,0)'],
    ]),
    smoke: makeRadialTexture(128, [
      [0.0, 'rgba(190,125,92,0.52)'],
      [0.5, 'rgba(145,86,62,0.24)'],
      [1.0, 'rgba(120,70,50,0)'],
    ]),
    shadowBlob: makeRadialTexture(128, [
      [0.0, 'rgba(10,6,4,0.68)'],
      [0.55, 'rgba(10,6,4,0.28)'],
      [1.0, 'rgba(10,6,4,0)'],
    ]),
  };
}

function makeRadialTexture(
  size: number,
  stops: Array<[number, string]>,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSunCoronaTexture(size: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, half * 0.08, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 252, 232, 1)');
  grad.addColorStop(0.24, 'rgba(255, 198, 102, 0.85)');
  grad.addColorStop(0.55, 'rgba(255, 106, 26, 0.3)');
  grad.addColorStop(1.0, 'rgba(255, 64, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle solar flare rays
  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16);
    const rayGrad = ctx.createLinearGradient(0, 0, half, 0);
    rayGrad.addColorStop(0, 'rgba(255, 224, 150, 0.22)');
    rayGrad.addColorStop(0.6, 'rgba(255, 130, 40, 0.06)');
    rayGrad.addColorStop(1, 'rgba(255, 100, 0, 0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(half * (i % 2 === 0 ? 0.96 : 0.72), 0);
    ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
