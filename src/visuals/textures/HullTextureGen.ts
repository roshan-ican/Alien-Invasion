import * as THREE from 'three';
import { mulberry32 } from './NoiseUtils';

export interface HullTextureSet {
  starfighterMap: THREE.CanvasTexture;
  starfighterBump: THREE.CanvasTexture;
  tripodMap: THREE.CanvasTexture;
  tripodBump: THREE.CanvasTexture;
  stationMap: THREE.CanvasTexture;
}

export function createHullTextures(anisotropy = 4): HullTextureSet {
  const { map: starfighterMap, bump: starfighterBump } = buildStarfighterPanelMaps(anisotropy);
  const { map: tripodMap, bump: tripodBump } = buildTripodMetalMaps(anisotropy);
  const stationMap = buildStationPanelMap(anisotropy);

  return {
    starfighterMap,
    starfighterBump,
    tripodMap,
    tripodBump,
    stationMap,
  };
}

function buildStarfighterPanelMaps(anisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  // Neutral white/light-grey base so material.color tints the hull cleanly for any livery!
  ctx.fillStyle = '#e8ecf2';
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = mulberry32(4201);

  // Subtle metallic panel shade variation
  for (let i = 0; i < 28; i++) {
    const x = Math.floor(rand() * 8) * 64;
    const y = Math.floor(rand() * 8) * 64;
    const w = (1 + Math.floor(rand() * 3)) * 64;
    const h = (1 + Math.floor(rand() * 2)) * 64;
    const v = 218 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, w, h);

    const bv = 118 + Math.floor(rand() * 22);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, w, h);
  }

  // Crisp aerospace panel seam grid
  ctx.strokeStyle = 'rgba(30, 38, 48, 0.42)';
  ctx.lineWidth = 2;
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 2;

  for (let g = 64; g < size; g += 64) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, size);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(g, 0);
    bctx.lineTo(g, size);
    bctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(size, g);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(0, g);
    bctx.lineTo(size, g);
    bctx.stroke();
  }

  // Micro rivets & vents
  ctx.fillStyle = 'rgba(40, 48, 60, 0.35)';
  bctx.fillStyle = '#a8a8a8';
  for (let y = 16; y < size; y += 64) {
    for (let x = 16; x < size; x += 32) {
      ctx.fillRect(x, y, 3, 3);
      bctx.fillRect(x, y, 3, 3);
    }
  }

  // Crisp white technical stencil markings
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '700 18px monospace';
  ctx.fillText('SDC-04', 20, 52);
  ctx.fillText('NO STEP', 274, 180);
  ctx.fillRect(140, 340, 62, 5);
  ctx.fillRect(140, 350, 38, 3);

  const mapTex = new THREE.CanvasTexture(albedo);
  mapTex.wrapS = THREE.RepeatWrapping;
  mapTex.wrapT = THREE.RepeatWrapping;
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = anisotropy;

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.anisotropy = anisotropy;

  return { map: mapTex, bump: bumpTex };
}

function buildTripodMetalMaps(anisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  ctx.fillStyle = '#555d66';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = mulberry32(9907);

  // Horizontal alien metallic armor bands (like the War-of-the-Worlds dome ribbing)
  for (let y = 0; y < size; y += 16) {
    const shade = 74 + Math.floor(rand() * 24);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
    ctx.fillRect(0, y, size, 14);
    ctx.fillStyle = 'rgba(12, 16, 20, 0.55)';
    ctx.fillRect(0, y + 14, size, 2);

    bctx.fillStyle = '#a0a0a0';
    bctx.fillRect(0, y, size, 13);
    bctx.fillStyle = '#262626';
    bctx.fillRect(0, y + 13, size, 3);
  }

  // Vertical ribbed armor segments
  for (let x = 0; x < size; x += 32) {
    ctx.fillStyle = 'rgba(14, 18, 22, 0.32)';
    ctx.fillRect(x, 0, 2, size);
    bctx.fillStyle = '#404040';
    bctx.fillRect(x, 0, 2, size);
  }

  // Brushed directional grain
  for (let i = 0; i < 600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 18 + rand() * 52;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(220,230,240,0.06)' : 'rgba(10,12,16,0.08)';
    ctx.fillRect(x, y, w, 1);
  }

  const mapTex = new THREE.CanvasTexture(albedo);
  mapTex.wrapS = THREE.RepeatWrapping;
  mapTex.wrapT = THREE.RepeatWrapping;
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.anisotropy = anisotropy;

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.anisotropy = anisotropy;

  return { map: mapTex, bump: bumpTex };
}

function buildStationPanelMap(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#d8dee6';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(40, 50, 64, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Warm illuminated station viewport windows
  ctx.fillStyle = '#ffe3a3';
  for (let y = 10; y < size; y += 64) {
    for (let x = 8; x < size; x += 32) {
      ctx.fillRect(x, y, 14, 6);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
