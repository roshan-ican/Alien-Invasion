import * as THREE from 'three';
import { MaterialLibrary } from '../visuals/MaterialLibrary';
import { createHeatRayMaterial, createTripodEyeMaterial } from '../visuals/shaders/GameShaders';

export interface TripodRig {
  root: THREE.Group;
  headPivot: THREE.Group;
  eyeMesh: THREE.Mesh;
  eyeWorldPos: THREE.Vector3;
  subOptics: THREE.Mesh[];
  subOpticWorldPos: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  heatRayMesh: THREE.Mesh;
  heatRayOuter: THREE.Mesh;
  heatRayMat: THREE.ShaderMaterial;
  eyeMat: THREE.ShaderMaterial;
  setSubOpticAlive(index: 0 | 1 | 2, alive: boolean): void;
  setCharge(charge01: number): void;
  setHitFlash(amount: number): void;
  setHeatRay(active: boolean, targetWorld: THREE.Vector3 | null, intensity?: number): void;
  update(dt: number, time: number, mode: 'orbital' | 'mars_stride', lookTarget: THREE.Vector3): void;
}

interface LegRig {
  hipPivot: THREE.Group;
  kneePivot: THREE.Group;
  azimuth: number;
  phaseOffset: number;
}

interface TendrilRig {
  segments: THREE.Object3D[];
  phase: number;
}

/**
 * Builds the War-of-the-Worlds–inspired biomechanical Alien Tripod:
 * - Bulbous brushed-titanium ribbed ovoid dome
 * - Huge fiery amber-orange Cyclops eye + 3 glowing orange sub-optics beneath it
 * - Metallic underside collar with 5 articulated energy/harvester tendrils
 * - 3 multi-jointed dark mechanical legs with analytical 2-bone motion & sweeping Heat-Ray
 */
export function buildTripod(mats: MaterialLibrary, scale = 1.0): TripodRig {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 6.4, 0);
  root.add(headPivot);

  // 1. Bulbous Ovoid Dome (LatheGeometry matching the heavy domed saucer-head reference)
  const lathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 2.55),
    new THREE.Vector2(1.45, 2.48),
    new THREE.Vector2(2.85, 2.08),
    new THREE.Vector2(3.75, 1.32),
    new THREE.Vector2(4.05, 0.35),
    new THREE.Vector2(3.72, -0.62),
    new THREE.Vector2(2.85, -1.38),
    new THREE.Vector2(1.75, -1.85),
    new THREE.Vector2(1.42, -2.05),
  ];
  const domeGeo = new THREE.LatheGeometry(lathePoints, 22);
  const dome = new THREE.Mesh(domeGeo, mats.tripodDome);
  dome.scale.set(1.06, 0.96, 1.12);
  headPivot.add(dome);

  // Armored brow ring framing the Cyclops eye (facing +Z toward player)
  const eyeBezel = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.24, 10, 22), mats.tripodLeg);
  eyeBezel.position.set(0, 0.38, 3.88);
  eyeBezel.rotation.x = 0.08;
  headPivot.add(eyeBezel);

  // Central fiery Cyclops eye
  const eyeMat = createTripodEyeMaterial();
  const eyeMesh = new THREE.Mesh(new THREE.SphereGeometry(1.22, 18, 14), eyeMat);
  eyeMesh.scale.set(1.0, 1.0, 0.42);
  eyeMesh.position.set(0, 0.38, 3.92);
  headPivot.add(eyeMesh);

  // Additive Cyclops corona halo
  const eyeGlowMat = new THREE.SpriteMaterial({
    map: mats.sprites.softGlow,
    color: 0xff7a14,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const eyeGlow = new THREE.Sprite(eyeGlowMat);
  eyeGlow.position.set(0, 0.38, 4.35);
  eyeGlow.scale.set(4.5, 4.5, 1);
  headPivot.add(eyeGlow);

  // 2. Three glowing orange Sub-Optics arrayed directly beneath the Cyclops eye
  const subOptics: THREE.Mesh[] = [];
  const subPositions: Array<[number, number, number]> = [
    [-0.95, -0.92, 3.45],
    [0.0, -1.08, 3.65],
    [0.95, -0.92, 3.45],
  ];

  for (let i = 0; i < 3; i++) {
    const [sx, sy, sz] = subPositions[i];
    const subBezel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 14), mats.tripodLeg);
    subBezel.position.set(sx, sy, sz - 0.04);
    headPivot.add(subBezel);

    const subMat = new THREE.MeshStandardMaterial({
      color: 0xff6e12,
      emissive: 0xff5e00,
      emissiveIntensity: 2.1,
      roughness: 0.2,
      metalness: 0.1,
    });
    const subMesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), subMat);
    subMesh.position.set(sx, sy, sz + 0.04);
    headPivot.add(subMesh);
    subOptics.push(subMesh);
  }

  // 3. Central metallic underside collar + radial struts
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.26, 8, 18), mats.tripodLeg);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, -2.08, 0);
  headPivot.add(collar);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.85, 0.55, 12), mats.tripodLeg);
  hub.position.set(0, -2.18, 0);
  headPivot.add(hub);

  // 4. Five dangling biomechanical harvester tendrils
  const tendrils: TendrilRig[] = [];
  for (let t = 0; t < 5; t++) {
    const ang = (t / 5) * Math.PI * 2 + 0.35;
    const base = new THREE.Group();
    base.position.set(Math.cos(ang) * 0.72, -2.35, Math.sin(ang) * 0.72);
    headPivot.add(base);

    const segments: THREE.Object3D[] = [];
    let parent: THREE.Object3D = base;
    for (let s = 0; s < 3; s++) {
      const segPivot = new THREE.Group();
      if (s > 0) segPivot.position.y = -1.15;
      parent.add(segPivot);

      const segMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11 - s * 0.025, 0.08 - s * 0.02, 1.2, 6),
        mats.tripodTendril,
      );
      segMesh.position.y = -0.6;
      segPivot.add(segMesh);

      segments.push(segPivot);
      parent = segPivot;
    }
    tendrils.push({ segments, phase: t * 1.35 });
  }

  // 5. Three towering multi-jointed mechanical legs
  const legs: LegRig[] = [];
  const legAzimuths = [-Math.PI * 0.28, Math.PI * 0.28, Math.PI];

  for (let i = 0; i < 3; i++) {
    const az = legAzimuths[i];
    const hipPivot = new THREE.Group();
    hipPivot.position.set(Math.sin(az) * 2.1, -1.65, Math.cos(az) * 2.1);
    hipPivot.rotation.y = az;
    headPivot.add(hipPivot);

    // Upper armored strut + hydraulic piston
    const upperLeg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.3, 0.65), mats.tripodLeg);
    upperLeg.position.set(0, -1.9, 1.45);
    upperLeg.rotation.x = 0.62;
    hipPivot.add(upperLeg);

    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8), mats.tripodDome);
    piston.position.set(0, -1.4, 1.85);
    piston.rotation.x = 0.62;
    hipPivot.add(piston);

    // Knee joint
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -3.55, 2.75);
    hipPivot.add(kneePivot);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.58, 10, 8), mats.tripodDome);
    kneePivot.add(kneeCap);

    // Lower long tapered carapace shaft
    const lowerLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.18, 6.2, 8), mats.tripodLeg);
    lowerLeg.position.set(0, -3.1, 0.35);
    lowerLeg.rotation.x = 0.12;
    kneePivot.add(lowerLeg);

    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.9, 5), mats.tripodLeg);
    claw.rotation.x = Math.PI;
    claw.position.set(0, -6.25, 0.72);
    kneePivot.add(claw);

    legs.push({
      hipPivot,
      kneePivot,
      azimuth: az,
      phaseOffset: i * ((Math.PI * 2) / 3),
    });
  }

  // 6. Sweeping Incandescent Orange Heat-Ray Beam (lives in root space, anchored to eye)
  const heatRayMat = createHeatRayMaterial();
  const rayGeo = new THREE.CylinderGeometry(0.24, 0.42, 1, 10, 1, true);
  rayGeo.translate(0, 0.5, 0);
  rayGeo.rotateX(Math.PI / 2);
  const heatRayMesh = new THREE.Mesh(rayGeo, heatRayMat);
  heatRayMesh.visible = false;

  const outerRayGeo = new THREE.CylinderGeometry(0.58, 0.92, 1, 10, 1, true);
  outerRayGeo.translate(0, 0.5, 0);
  outerRayGeo.rotateX(Math.PI / 2);
  const heatRayOuter = new THREE.Mesh(
    outerRayGeo,
    new THREE.MeshBasicMaterial({
      color: 0xff6208,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  heatRayOuter.visible = false;
  heatRayMesh.add(heatRayOuter);

  const eyeWorldPos = new THREE.Vector3();
  const subOpticWorldPos: [THREE.Vector3, THREE.Vector3, THREE.Vector3] = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];

  let hitFlash = 0;
  let charge = 0;
  const scratchDir = new THREE.Vector3();
  const scratchLocal = new THREE.Vector3();

  return {
    root,
    headPivot,
    eyeMesh,
    eyeWorldPos,
    subOptics,
    subOpticWorldPos,
    heatRayMesh,
    heatRayOuter,
    heatRayMat,
    eyeMat,
    setSubOpticAlive(index, alive) {
      const m = subOptics[index];
      const mat = m.material as THREE.MeshStandardMaterial;
      if (alive) {
        mat.color.setHex(0xff6e12);
        mat.emissive.setHex(0xff5e00);
        mat.emissiveIntensity = 2.1;
      } else {
        mat.color.setHex(0x1b1e24);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    },
    setCharge(c) {
      charge = THREE.MathUtils.clamp(c, 0, 1);
      eyeMat.uniforms.uCharge.value = charge;
      const gScale = 4.4 + charge * 5.2;
      eyeGlow.scale.set(gScale, gScale, 1);
      eyeGlowMat.opacity = 0.65 + charge * 0.35;
    },
    setHitFlash(amount) {
      hitFlash = Math.max(hitFlash, amount);
    },
    setHeatRay(active, targetWorld, intensity = 1.0) {
      if (!active || !targetWorld) {
        heatRayMesh.visible = false;
        heatRayOuter.visible = false;
        return;
      }
      eyeMesh.getWorldPosition(eyeWorldPos);
      heatRayMesh.visible = true;
      heatRayOuter.visible = true;
      heatRayMesh.position.copy(eyeWorldPos);
      heatRayMesh.lookAt(targetWorld);
      const dist = eyeWorldPos.distanceTo(targetWorld);
      heatRayMesh.scale.set(1, 1, Math.max(1, dist));
      heatRayMat.uniforms.uIntensity.value = intensity;
    },
    update(dt, time, mode, lookTarget) {
      eyeMat.uniforms.uTime.value = time;
      heatRayMat.uniforms.uTime.value = time;

      if (hitFlash > 0) {
        hitFlash = Math.max(0, hitFlash - dt * 5.5);
        eyeMat.uniforms.uHitFlash.value = hitFlash;
      }

      // Gently turn head toward target
      scratchLocal.copy(lookTarget);
      root.worldToLocal(scratchLocal);
      scratchDir.subVectors(scratchLocal, headPivot.position);
      const desiredYaw = THREE.MathUtils.clamp(Math.atan2(scratchDir.x, Math.max(4, scratchDir.z)), -0.55, 0.55);
      const desiredPitch = THREE.MathUtils.clamp(-Math.atan2(scratchDir.y, Math.max(6, scratchDir.z)) * 0.35, -0.25, 0.25);
      headPivot.rotation.y += (desiredYaw - headPivot.rotation.y) * Math.min(1, dt * 4);
      headPivot.rotation.x += (desiredPitch - headPivot.rotation.x) * Math.min(1, dt * 4);

      if (mode === 'mars_stride') {
        headPivot.position.y = 6.4 + Math.sin(time * 2.2) * 0.38;
        for (const leg of legs) {
          const cycle = time * 1.9 + leg.phaseOffset;
          const lift = Math.max(0, Math.sin(cycle));
          leg.hipPivot.rotation.x = -0.15 + lift * 0.32;
          leg.kneePivot.rotation.x = 0.1 - lift * 0.45;
        }
      } else {
        // Zero-G predatory leg undulation
        headPivot.position.y = 6.4 + Math.sin(time * 1.7) * 0.5;
        for (const leg of legs) {
          const wave = Math.sin(time * 1.8 + leg.phaseOffset);
          leg.hipPivot.rotation.x = 0.15 + wave * 0.24;
          leg.kneePivot.rotation.x = -0.22 + Math.cos(time * 1.8 + leg.phaseOffset) * 0.25;
        }
      }

      // Swaying harvester tendrils
      for (const td of tendrils) {
        for (let s = 0; s < td.segments.length; s++) {
          td.segments[s].rotation.x = Math.sin(time * 2.3 + td.phase + s * 0.85) * 0.24;
          td.segments[s].rotation.z = Math.cos(time * 1.9 + td.phase + s * 0.7) * 0.22;
        }
      }

      // Cache world positions of weak points for collision checks
      eyeMesh.getWorldPosition(eyeWorldPos);
      for (let i = 0; i < 3; i++) {
        subOptics[i].getWorldPosition(subOpticWorldPos[i]);
      }
    },
  };
}
