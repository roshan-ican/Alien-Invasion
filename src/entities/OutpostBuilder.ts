import * as THREE from 'three';
import { MaterialLibrary } from '../visuals/MaterialLibrary';

export interface LunarStationRig {
  root: THREE.Group;
  dockRing: THREE.Mesh;
  update(dt: number, time: number): void;
}

export interface MarsColonyRig {
  root: THREE.Group;
  shieldDome: THREE.Mesh;
  shieldMat: THREE.MeshBasicMaterial;
  beaconLights: THREE.Mesh[];
  update(dt: number, time: number, integrity01: number): void;
}

/**
 * Builds Lunar Station Alpha (pressurized modules, solar wings, amber docking bay ring).
 */
export function buildLunarStation(mats: MaterialLibrary): LunarStationRig {
  const root = new THREE.Group();

  // Central pressurized spine
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 16, 16), mats.stationWhite);
  spine.rotation.z = Math.PI / 2;
  root.add(spine);

  // Vertical habitat core
  const habCore = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 12, 16), mats.stationWhite);
  root.add(habCore);

  // Structural collars
  for (const x of [-5.5, -2.5, 2.5, 5.5]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.25, 8, 18), mats.stationDark);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = x;
    root.add(ring);
  }

  // Illuminated amber orbital docking bay ring facing the arriving ship (+Z)
  const dockHousing = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.7, 2.2, 20), mats.stationDark);
  dockHousing.rotation.x = Math.PI / 2;
  dockHousing.position.z = 3.2;
  root.add(dockHousing);

  const dockRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.8, 0.34, 10, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffa838,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  dockRing.position.z = 4.35;
  root.add(dockRing);

  const dockInnerGlow = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 20),
    new THREE.MeshBasicMaterial({
      color: 0x5ce1e6,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  dockInnerGlow.position.z = 3.5;
  root.add(dockInnerGlow);

  // Solar array wings (4 panels)
  const panelGeo = new THREE.BoxGeometry(9.5, 0.12, 2.8);
  const wingPositions: Array<[number, number, number]> = [
    [-9.5, 2.6, -1.5],
    [-9.5, -2.6, -1.5],
    [9.5, 2.6, -1.5],
    [9.5, -2.6, -1.5],
  ];
  for (const [wx, wy, wz] of wingPositions) {
    const panel = new THREE.Mesh(panelGeo, mats.stationSolar);
    panel.position.set(wx, wy, wz);
    panel.rotation.x = 0.35;
    root.add(panel);
  }

  // Comms dish
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), mats.stationWhite);
  dish.position.set(-4.5, 4.6, 0);
  dish.rotation.x = -0.6;
  root.add(dish);

  // Navigation beacon sprites
  const beaconMat = new THREE.SpriteMaterial({
    map: mats.sprites.softGlow,
    color: 0x3bf0d8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beaconA = new THREE.Sprite(beaconMat);
  beaconA.position.set(0, 6.8, 0);
  beaconA.scale.set(2.4, 2.4, 1);
  root.add(beaconA);

  return {
    root,
    dockRing,
    update(dt, time) {
      root.rotation.y += dt * 0.04;
      const pulse = 0.78 + 0.22 * Math.sin(time * 3.5);
      (dockRing.material as THREE.MeshBasicMaterial).opacity = pulse;
      beaconMat.opacity = 0.45 + 0.55 * Math.max(0, Math.sin(time * 4.5));
    },
  };
}

/**
 * Builds Ares-1 Mars Colony Station: geodesic habitat domes, comm spire,
 * warm interior lights, and translucent hexagonal cyan energy shield dome.
 */
export function buildMarsColony(mats: MaterialLibrary): MarsColonyRig {
  const root = new THREE.Group();

  // Base platform foundation
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(16, 18.5, 1.8, 24), mats.stationDark);
  pad.position.y = -0.9;
  root.add(pad);

  // Central comm spire
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.1, 10, 12), mats.stationWhite);
  tower.position.set(0, 5.0, 0);
  root.add(tower);

  // Three geodesic habitat domes
  const domeSpecs: Array<[number, number, number]> = [
    [-5.5, 0, 2.8],
    [5.8, 0, 2.2],
    [0.4, 0, -5.2],
  ];
  const warmMat = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xff9d2e,
    emissiveIntensity: 0.75,
    roughness: 0.35,
  });

  for (const [dx, dy, dz] of domeSpecs) {
    const hab = new THREE.Mesh(
      new THREE.SphereGeometry(3.6, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mats.stationWhite,
    );
    hab.position.set(dx, dy, dz);
    root.add(hab);

    const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.1, 0.55, 14), warmMat);
    coreGlow.position.set(dx, dy + 0.35, dz);
    root.add(coreGlow);
  }

  // Outer perimeter protective energy shield dome
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x45dcff,
    transparent: true,
    opacity: 0.24,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(16.8, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    shieldMat,
  );
  root.add(shieldDome);

  // Inner soft translucent dome membrane
  const innerShield = new THREE.Mesh(
    new THREE.SphereGeometry(16.5, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshBasicMaterial({
      color: 0x26b4ff,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  root.add(innerShield);

  const beaconLights: THREE.Mesh[] = [];
  const beaconGeo = new THREE.SphereGeometry(0.42, 8, 8);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const bMat = new THREE.MeshBasicMaterial({ color: 0x45dcff });
    const b = new THREE.Mesh(beaconGeo, bMat);
    b.position.set(Math.cos(ang) * 15.2, 0.6, Math.sin(ang) * 15.2);
    root.add(b);
    beaconLights.push(b);
  }

  return {
    root,
    shieldDome,
    shieldMat,
    beaconLights,
    update(dt, time, integrity01) {
      shieldDome.rotation.y += dt * 0.08;
      if (integrity01 > 0.35) {
        shieldMat.color.setHex(0x45dcff);
        shieldMat.opacity = (0.14 + 0.14 * integrity01) * (0.9 + 0.1 * Math.sin(time * 3.5));
      } else {
        shieldMat.color.setHex(0xff5b2e);
        shieldMat.opacity = 0.1 + 0.18 * Math.abs(Math.sin(time * 9));
      }
      for (const b of beaconLights) {
        (b.material as THREE.MeshBasicMaterial).color.setHex(integrity01 > 0.35 ? 0x45dcff : 0xff4020);
      }
    },
  };
}
