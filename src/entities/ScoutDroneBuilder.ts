import * as THREE from 'three';
import { MaterialLibrary } from '../visuals/MaterialLibrary';

export interface ScoutDroneRig {
  root: THREE.Group;
  update(dt: number, time: number): void;
}

/**
 * Compact hovering Alien Scout Drone matching the Tripod design language
 * (metallic ovoid saucer dome, fiery orange Cyclops eye, 4 trailing tendrils).
 */
export function buildScoutDrone(mats: MaterialLibrary): ScoutDroneRig {
  const root = new THREE.Group();

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10), mats.tripodDome);
  dome.scale.set(1.25, 0.72, 1.15);
  root.add(dome);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.14, 6, 14), mats.tripodLeg);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.1;
  root.add(rim);

  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xff7b1a }),
  );
  eye.position.set(0, 0.02, 1.12);
  root.add(eye);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mats.sprites.softGlow,
      color: 0xff6e12,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.position.set(0, 0.02, 1.45);
  glow.scale.set(1.8, 1.8, 1);
  root.add(glow);

  const tendrils: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.4;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.02, 1.35, 5), mats.tripodTendril);
    t.position.set(Math.cos(ang) * 0.55, -0.95, Math.sin(ang) * 0.55);
    root.add(t);
    tendrils.push(t);
  }

  return {
    root,
    update(_dt, time) {
      for (let i = 0; i < tendrils.length; i++) {
        tendrils[i].rotation.x = Math.sin(time * 4.2 + i * 1.4) * 0.32;
        tendrils[i].rotation.z = Math.cos(time * 3.5 + i * 1.1) * 0.25;
      }
    },
  };
}
