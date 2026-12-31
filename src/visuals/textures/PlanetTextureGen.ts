import * as THREE from 'three';
import { fbm3D, mulberry32 } from './NoiseUtils';

export interface EarthMaps {
  albedo: THREE.CanvasTexture;
  clouds: THREE.CanvasTexture;
  nightLights: THREE.CanvasTexture;
}

export interface MoonMaps {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

export interface MarsMaps {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

function sphereCoords(u: number, v: number): [number, number, number] {
  const lon = u * Math.PI * 2;
  const lat = v * Math.PI;
  const sinLat = Math.sin(lat);
  return [Math.cos(lon) * sinLat, Math.cos(lat), Math.sin(lon) * sinLat];
}

export function generateEarthMaps(width: number, height: number, anisotropy = 4): EarthMaps {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const actx = albedoCanvas.getContext('2d')!;
  const aImg = actx.createImageData(width, height);

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = width;
  cloudCanvas.height = height;
  const cctx = cloudCanvas.getContext('2d')!;
  const cImg = cctx.createImageData(width, height);

  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = width;
  nightCanvas.height = height;
  const nctx = nightCanvas.getContext('2d')!;
  const nImg = nctx.createImageData(width, height);

  const rand = mulberry32(101);

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const poleFactor = Math.abs(v - 0.5) * 2; // 0 equator .. 1 poles

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const [sx, sy, sz] = sphereCoords(u, v);

      const warp = fbm3D(sx * 1.6, sy * 1.6, sz * 1.6, 3, 211) * 0.65;
      const elev = fbm3D(sx * 2.4 + warp, sy * 2.4 - warp, sz * 2.4 + warp, 4, 503);
      const moisture = fbm3D(sx * 3.8, sy * 3.8, sz * 3.8, 3, 811);
      const cloudN = fbm3D(sx * 4.2 + 1.2, sy * 3.6, sz * 4.2 - 0.8, 4, 1307);

      const idx = (y * width + x) * 4;
      const isIce = poleFactor + elev * 0.22 > 0.93;

      let r = 0;
      let g = 0;
      let b = 0;
      let isLand = false;

      if (isIce) {
        r = 226;
        g = 236;
        b = 246;
      } else if (elev < 0.51) {
        // Deep to shallow ocean
        const depth = Math.max(0, Math.min(1, elev / 0.51));
        r = Math.round(10 + depth * 18);
        g = Math.round(36 + depth * 64);
        b = Math.round(92 + depth * 86);
      } else {
        isLand = true;
        const h = (elev - 0.51) / 0.49;
        if (h > 0.56) {
          // Mountain ridges
          r = 126 + Math.round(h * 60);
          g = 122 + Math.round(h * 56);
          b = 116 + Math.round(h * 52);
        } else if (moisture < 0.46 && poleFactor < 0.55) {
          // Arid desert belts
          r = Math.round(166 + h * 34);
          g = Math.round(140 + h * 26);
          b = Math.round(98 + h * 18);
        } else {
          // Lush temperate & forest land
          r = Math.round(42 + h * 46);
          g = Math.round(96 + moisture * 46 - h * 18);
          b = Math.round(44 + h * 20);
        }
      }

      aImg.data[idx] = r;
      aImg.data[idx + 1] = g;
      aImg.data[idx + 2] = b;
      aImg.data[idx + 3] = 255;

      // Swirled cloud layer
      const cloudAlpha = Math.max(0, Math.min(255, Math.round((cloudN - 0.53) * 620)));
      cImg.data[idx] = 242;
      cImg.data[idx + 1] = 247;
      cImg.data[idx + 2] = 255;
      cImg.data[idx + 3] = cloudAlpha;

      // Coastal night city lights
      const nearCoast = isLand && elev < 0.62 && poleFactor < 0.72;
      const cityCluster = nearCoast && fbm3D(sx * 16, sy * 16, sz * 16, 2, 2203) > 0.65 && rand() > 0.45;
      if (cityCluster) {
        nImg.data[idx] = 255;
        nImg.data[idx + 1] = 198;
        nImg.data[idx + 2] = 110;
        nImg.data[idx + 3] = 220;
      } else {
        nImg.data[idx + 3] = 0;
      }
    }
  }

  actx.putImageData(aImg, 0, 0);
  cctx.putImageData(cImg, 0, 0);
  nctx.putImageData(nImg, 0, 0);

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = anisotropy;

  const clouds = new THREE.CanvasTexture(cloudCanvas);
  clouds.colorSpace = THREE.SRGBColorSpace;
  clouds.anisotropy = anisotropy;

  const nightLights = new THREE.CanvasTexture(nightCanvas);
  nightLights.colorSpace = THREE.SRGBColorSpace;

  return { albedo, clouds, nightLights };
}

export function generateMoonMaps(width: number, height: number, anisotropy = 4): MoonMaps {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const actx = albedoCanvas.getContext('2d')!;
  const aImg = actx.createImageData(width, height);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bctx = bumpCanvas.getContext('2d')!;
  const bImg = bctx.createImageData(width, height);

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const [sx, sy, sz] = sphereCoords(u, v);

      const maria = fbm3D(sx * 2.2, sy * 2.2, sz * 2.2, 3, 701);
      const grain = fbm3D(sx * 9.5, sy * 9.5, sz * 9.5, 3, 709);
      const base = maria < 0.46 ? 102 + grain * 36 : 148 + grain * 44;

      const idx = (y * width + x) * 4;
      aImg.data[idx] = Math.round(base);
      aImg.data[idx + 1] = Math.round(base + 2);
      aImg.data[idx + 2] = Math.round(base + 6);
      aImg.data[idx + 3] = 255;

      const bv = Math.round(115 + grain * 55);
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }

  actx.putImageData(aImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  // Stamp multi-scale lunar craters with raised rims
  const rand = mulberry32(31415);
  const craterCount = Math.round((width / 512) * 140);
  for (let i = 0; i < craterCount; i++) {
    const cx = rand() * width;
    const cy = (0.1 + rand() * 0.8) * height;
    const rad = (2 + Math.pow(rand(), 2.4) * 26) * (width / 1024);

    // Crater rim (bright) + bowl (dark)
    const gradA = actx.createRadialGradient(cx, cy, rad * 0.2, cx, cy, rad * 1.15);
    gradA.addColorStop(0, 'rgba(65, 68, 74, 0.52)');
    gradA.addColorStop(0.72, 'rgba(72, 75, 82, 0.35)');
    gradA.addColorStop(0.92, 'rgba(218, 222, 230, 0.38)');
    gradA.addColorStop(1, 'rgba(180, 184, 192, 0)');
    actx.fillStyle = gradA;
    actx.beginPath();
    actx.arc(cx, cy, rad * 1.15, 0, Math.PI * 2);
    actx.fill();

    const gradB = bctx.createRadialGradient(cx, cy, rad * 0.15, cx, cy, rad * 1.15);
    gradB.addColorStop(0, 'rgba(35, 35, 35, 0.72)');
    gradB.addColorStop(0.75, 'rgba(55, 55, 55, 0.45)');
    gradB.addColorStop(0.92, 'rgba(235, 235, 235, 0.65)');
    gradB.addColorStop(1, 'rgba(128, 128, 128, 0)');
    bctx.fillStyle = gradB;
    bctx.beginPath();
    bctx.arc(cx, cy, rad * 1.15, 0, Math.PI * 2);
    bctx.fill();
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = anisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.anisotropy = anisotropy;

  return { albedo, bump };
}

export function generateMarsMaps(width: number, height: number, anisotropy = 4): MarsMaps {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const actx = albedoCanvas.getContext('2d')!;
  const aImg = actx.createImageData(width, height);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bctx = bumpCanvas.getContext('2d')!;
  const bImg = bctx.createImageData(width, height);

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const poleFactor = Math.abs(v - 0.5) * 2;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const [sx, sy, sz] = sphereCoords(u, v);

      const macro = fbm3D(sx * 2.4, sy * 2.4, sz * 2.4, 4, 409);
      const ridge = Math.abs(fbm3D(sx * 5.2, sy * 5.2, sz * 5.2, 3, 919) - 0.5) * 2;
      const canyon = 1 - Math.min(1, ridge * 2.4);

      const idx = (y * width + x) * 4;
      if (poleFactor + macro * 0.12 > 0.96) {
        aImg.data[idx] = 232;
        aImg.data[idx + 1] = 222;
        aImg.data[idx + 2] = 214;
      } else {
        const darkBasalt = macro < 0.44 ? 0.72 : 1.0;
        const r = Math.min(255, Math.round((152 + macro * 68 - canyon * 38) * darkBasalt));
        const g = Math.min(255, Math.round((66 + macro * 42 - canyon * 24) * darkBasalt));
        const b = Math.min(255, Math.round((38 + macro * 24 - canyon * 14) * darkBasalt));
        aImg.data[idx] = r;
        aImg.data[idx + 1] = g;
        aImg.data[idx + 2] = b;
      }
      aImg.data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, Math.round(128 + (macro - 0.5) * 90 - canyon * 75)));
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }

  actx.putImageData(aImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = anisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.anisotropy = anisotropy;

  return { albedo, bump };
}

export function generateBandedPlanetTexture(
  palette: [string, string, string],
  seed: number,
): THREE.CanvasTexture {
  const width = 256;
  const height = 128;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, palette[0]);
  grad.addColorStop(0.25, palette[1]);
  grad.addColorStop(0.5, palette[2]);
  grad.addColorStop(0.75, palette[1]);
  grad.addColorStop(1, palette[0]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const rand = mulberry32(seed);
  for (let i = 0; i < 24; i++) {
    const y = rand() * height;
    const h = 2 + rand() * 8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y, width, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function generateSaturnRingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 4;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(210,185,145,0)');
  grad.addColorStop(0.18, 'rgba(215,190,152,0.75)');
  grad.addColorStop(0.45, 'rgba(235,212,175,0.9)');
  grad.addColorStop(0.55, 'rgba(80,70,58,0.15)'); // Cassini division
  grad.addColorStop(0.62, 'rgba(210,185,145,0.72)');
  grad.addColorStop(0.92, 'rgba(180,155,120,0.35)');
  grad.addColorStop(1.0, 'rgba(180,155,120,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
