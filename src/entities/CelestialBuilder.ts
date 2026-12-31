import * as THREE from 'three';
import { MaterialLibrary } from '../visuals/MaterialLibrary';
import { createAtmosphereMaterial, createSunMaterial } from '../visuals/shaders/GameShaders';
import {
  generateBandedPlanetTexture,
  generateEarthMaps,
  generateMarsMaps,
  generateMoonMaps,
  generateSaturnRingTexture,
} from '../visuals/textures/PlanetTextureGen';

export interface SolarSystemOrrery {
  root: THREE.Group;
  earthWorldPos: THREE.Vector3;
  marsWorldPos: THREE.Vector3;
  update(dt: number, time: number): void;
}

export interface DetailedEarth {
  root: THREE.Group;
  clouds: THREE.Mesh;
  update(dt: number): void;
}

export interface DetailedMoon {
  root: THREE.Group;
  update(dt: number): void;
}

export interface DetailedMars {
  root: THREE.Group;
  update(dt: number): void;
}

export function buildSolarSystemOrrery(mats: MaterialLibrary): SolarSystemOrrery {
  const root = new THREE.Group();

  // Glowing animated Sun at origin
  const sunMat = createSunMaterial();
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(8.5, 32, 24), sunMat);
  root.add(sunMesh);

  const coronaA = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mats.sprites.sunCorona,
      color: 0xffc86b,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  coronaA.scale.set(34, 34, 1);
  root.add(coronaA);

  const coronaB = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mats.sprites.softGlow,
      color: 0xff6a1a,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  coronaB.scale.set(52, 52, 1);
  root.add(coronaB);

  interface OrbitNode {
    pivot: THREE.Group;
    mesh: THREE.Mesh;
    orbitSpeed: number;
    spinSpeed: number;
    name: string;
  }

  const orbits: OrbitNode[] = [];

  const earthMaps = generateEarthMaps(512, 256, 2);
  const moonMaps = generateMoonMaps(256, 128, 2);
  const marsMaps = generateMarsMaps(512, 256, 2);

  const specs: Array<{
    name: string;
    dist: number;
    radius: number;
    orbitSpeed: number;
    spinSpeed: number;
    angle: number;
    material: THREE.Material;
    ring?: boolean;
  }> = [
    {
      name: 'mercury',
      dist: 15,
      radius: 0.9,
      orbitSpeed: 0.34,
      spinSpeed: 0.2,
      angle: 0.6,
      material: new THREE.MeshStandardMaterial({
        map: generateBandedPlanetTexture(['#6b6661', '#8e8881', '#5c5752'], 11),
        roughness: 0.92,
      }),
    },
    {
      name: 'venus',
      dist: 21,
      radius: 1.45,
      orbitSpeed: 0.24,
      spinSpeed: 0.14,
      angle: 2.3,
      material: new THREE.MeshStandardMaterial({
        map: generateBandedPlanetTexture(['#c49956', '#e6c385', '#a67b3c'], 22),
        roughness: 0.78,
      }),
    },
    {
      name: 'earth',
      dist: 30,
      radius: 2.15,
      orbitSpeed: 0.12,
      spinSpeed: 0.4,
      angle: 0.92,
      material: new THREE.MeshStandardMaterial({
        map: earthMaps.albedo,
        roughness: 0.65,
        metalness: 0.1,
      }),
    },
    {
      name: 'mars',
      dist: 41,
      radius: 1.65,
      orbitSpeed: 0.09,
      spinSpeed: 0.38,
      angle: 0.48,
      material: new THREE.MeshStandardMaterial({
        map: marsMaps.albedo,
        roughness: 0.88,
      }),
    },
    {
      name: 'jupiter',
      dist: 56,
      radius: 4.1,
      orbitSpeed: 0.055,
      spinSpeed: 0.75,
      angle: -0.95,
      material: new THREE.MeshStandardMaterial({
        map: generateBandedPlanetTexture(['#b38862', '#d9b58d', '#9e5d3a'], 55),
        roughness: 0.72,
      }),
    },
    {
      name: 'saturn',
      dist: 72,
      radius: 3.4,
      orbitSpeed: 0.038,
      spinSpeed: 0.65,
      angle: 2.75,
      material: new THREE.MeshStandardMaterial({
        map: generateBandedPlanetTexture(['#c7b07b', '#e6d4a3', '#a8905c'], 66),
        roughness: 0.75,
      }),
      ring: true,
    },
    {
      name: 'uranus',
      dist: 88,
      radius: 2.2,
      orbitSpeed: 0.025,
      spinSpeed: 0.5,
      angle: -2.15,
      material: new THREE.MeshStandardMaterial({
        map: generateBandedPlanetTexture(['#68c4d9', '#9be4f2', '#4fa5bd'], 77),
        roughness: 0.7,
      }),
    },
    {
      name: 'neptune',
      dist: 102,
      radius: 2.1,
      orbitSpeed: 0.018,
      spinSpeed: 0.5,
      angle: 1.7,
      material: new THREE.MeshStandardMaterial({
        map: generateBandedPlanetTexture(['#2b55b8', '#4476e0', '#1e3e91'], 88),
        roughness: 0.7,
      }),
    },
  ];

  let earthMeshRef!: THREE.Mesh;
  let marsMeshRef!: THREE.Mesh;
  let moonPivotRef!: THREE.Group;

  for (const s of specs) {
    // Crisp orbital ring track
    const orbitRing = new THREE.Mesh(
      new THREE.RingGeometry(s.dist - 0.08, s.dist + 0.08, 96),
      new THREE.MeshBasicMaterial({
        color: s.name === 'earth' ? 0x4db8ff : s.name === 'mars' ? 0xff6a38 : 0x3b4a62,
        transparent: true,
        opacity: s.name === 'earth' || s.name === 'mars' ? 0.52 : 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    orbitRing.rotation.x = -Math.PI / 2;
    root.add(orbitRing);

    const pivot = new THREE.Group();
    pivot.rotation.y = s.angle;
    root.add(pivot);

    const mesh = new THREE.Mesh(new THREE.SphereGeometry(s.radius, 24, 18), s.material);
    mesh.position.set(s.dist, 0, 0);
    pivot.add(mesh);

    if (s.name === 'earth') {
      earthMeshRef = mesh;
      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(s.radius * 1.08, 22, 16),
        createAtmosphereMaterial('#52b4ff', 2.8, 1.3),
      );
      mesh.add(atmo);

      // Orbiting Moon around Earth
      moonPivotRef = new THREE.Group();
      mesh.add(moonPivotRef);
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 16, 12),
        new THREE.MeshStandardMaterial({ map: moonMaps.albedo, roughness: 0.92 }),
      );
      moon.position.set(4.1, 0.35, 0);
      moonPivotRef.add(moon);
    }

    if (s.name === 'mars') {
      marsMeshRef = mesh;
      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(s.radius * 1.08, 20, 14),
        createAtmosphereMaterial('#ff7b3b', 2.4, 1.25),
      );
      mesh.add(atmo);
    }

    if (s.ring) {
      const ringGeo = new THREE.RingGeometry(s.radius * 1.32, s.radius * 2.25, 48);
      const pos = ringGeo.attributes.position;
      const uv = ringGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const r = Math.hypot(vx, vy);
        const norm = (r - s.radius * 1.32) / (s.radius * 0.93);
        uv.setXY(i, norm, 0.5);
      }
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          map: generateSaturnRingTexture(),
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = Math.PI / 2 - 0.38;
      mesh.add(ring);
    }

    orbits.push({
      pivot,
      mesh,
      orbitSpeed: s.orbitSpeed,
      spinSpeed: s.spinSpeed,
      name: s.name,
    });
  }

  // Subtle ambient point light from the Sun for the Solar System overview
  const sunLight = new THREE.PointLight(0xfff1d4, 3.2, 260, 0.35);
  root.add(sunLight);

  const earthWorldPos = new THREE.Vector3();
  const marsWorldPos = new THREE.Vector3();

  return {
    root,
    earthWorldPos,
    marsWorldPos,
    update(dt, time) {
      sunMat.uniforms.uTime.value = time;
      coronaA.material.rotation = time * 0.04;
      for (const o of orbits) {
        o.pivot.rotation.y += dt * o.orbitSpeed;
        o.mesh.rotation.y += dt * o.spinSpeed;
      }
      moonPivotRef.rotation.y += dt * 0.9;
      earthMeshRef.getWorldPosition(earthWorldPos);
      marsMeshRef.getWorldPosition(marsWorldPos);
    },
  };
}

export function buildDetailedEarth(
  texW: number,
  texH: number,
  anisotropy: number,
  radius = 85,
): DetailedEarth {
  const root = new THREE.Group();
  const maps = generateEarthMaps(texW, texH, anisotropy);

  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 44, 32),
    new THREE.MeshStandardMaterial({
      map: maps.albedo,
      roughness: 0.68,
      metalness: 0.08,
      emissiveMap: maps.nightLights,
      emissive: new THREE.Color(0xffb861),
      emissiveIntensity: 0.38,
    }),
  );
  root.add(surface);

  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.014, 40, 28),
    new THREE.MeshStandardMaterial({
      map: maps.clouds,
      transparent: true,
      opacity: 0.85,
      roughness: 0.95,
      depthWrite: false,
    }),
  );
  root.add(clouds);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.055, 36, 26),
    createAtmosphereMaterial('#4eaeff', 3.1, 1.4),
  );
  root.add(atmosphere);

  return {
    root,
    clouds,
    update(dt) {
      surface.rotation.y += dt * 0.015;
      clouds.rotation.y += dt * 0.022;
    },
  };
}

export function buildDetailedMoon(
  texW: number,
  texH: number,
  anisotropy: number,
  radius = 48,
): DetailedMoon {
  const root = new THREE.Group();
  const maps = generateMoonMaps(texW, texH, anisotropy);

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 40, 28),
    new THREE.MeshStandardMaterial({
      map: maps.albedo,
      bumpMap: maps.bump,
      bumpScale: 0.42,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  root.add(sphere);

  return {
    root,
    update(dt) {
      sphere.rotation.y += dt * 0.01;
    },
  };
}

export function buildDetailedMars(
  texW: number,
  texH: number,
  anisotropy: number,
  radius = 78,
): DetailedMars {
  const root = new THREE.Group();
  const maps = generateMarsMaps(texW, texH, anisotropy);

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 44, 32),
    new THREE.MeshStandardMaterial({
      map: maps.albedo,
      bumpMap: maps.bump,
      bumpScale: 0.45,
      roughness: 0.9,
      metalness: 0.04,
    }),
  );
  root.add(sphere);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.048, 36, 26),
    createAtmosphereMaterial('#e87838', 2.4, 1.35),
  );
  root.add(atmosphere);

  // Phobos mini-moon
  const phobos = new THREE.Mesh(
    new THREE.IcosahedronGeometry(3.2, 1),
    new THREE.MeshStandardMaterial({ color: 0x7b655c, roughness: 0.95, flatShading: true }),
  );
  phobos.position.set(radius * 1.38, radius * 0.24, -12);
  root.add(phobos);

  return {
    root,
    update(dt) {
      sphere.rotation.y += dt * 0.014;
      phobos.rotation.y += dt * 0.25;
    },
  };
}
