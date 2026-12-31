import * as THREE from 'three';
import { MaterialLibrary } from '../visuals/MaterialLibrary';

export interface StarfighterRig {
  root: THREE.Group;
  bankPivot: THREE.Group;
  muzzleL: THREE.Object3D;
  muzzleR: THREE.Object3D;
  muzzleFlashL: THREE.Sprite;
  muzzleFlashR: THREE.Sprite;
  shieldShell: THREE.Mesh;
  update(
    dt: number,
    time: number,
    roll: number,
    pitch: number,
    yaw: number,
    throttle: number,
    shieldRatio: number,
  ): void;
  triggerRecoil(side: 'left' | 'right' | 'both'): void;
}

/**
 * Builds the procedural Split-Lance Starfighter faithful to the user's reference:
 * - Twin long forward tapered nose lances + exposed cross-truss framing
 * - Central beveled hull with twin amber/ruby canopy pods
 * - Wide swept main wings with accent stripes + downturned wingtip stabilizer/gun pods
 * - Rear micro-winglets with triple missile pylons + twin heavy thruster nacelles
 */
export function buildStarfighter(mats: MaterialLibrary): StarfighterRig {
  const root = new THREE.Group();
  const bankPivot = new THREE.Group();
  root.add(bankPivot);

  // 1. Central fuselage spine
  const spineGeo = new THREE.BoxGeometry(0.95, 0.52, 4.1);
  const spine = new THREE.Mesh(spineGeo, mats.shipPrimary);
  spine.position.set(0, 0, 0.35);
  bankPivot.add(spine);

  // Tapered forward nose cone between the twin lances
  const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.85, 6), mats.shipSecondary);
  noseCone.rotation.x = -Math.PI / 2;
  noseCone.scale.set(1.0, 1.0, 0.55);
  noseCone.position.set(0, -0.02, -2.2);
  bankPivot.add(noseCone);

  // Dorsal spine accent strip
  const dorsalStrip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 2.2), mats.shipAccent);
  dorsalStrip.position.set(0, 0.3, 0.75);
  bankPivot.add(dorsalStrip);

  // Dual tandem reflective canopy pods (matches reference double-pod silhouette!)
  const canopyGeo = new THREE.SphereGeometry(0.42, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const rearCanopy = new THREE.Mesh(canopyGeo, mats.shipCanopy);
  rearCanopy.scale.set(0.85, 0.65, 2.15);
  rearCanopy.position.set(0, 0.24, 0.55);
  bankPivot.add(rearCanopy);

  const frontCanopy = new THREE.Mesh(canopyGeo, mats.shipCanopy);
  frontCanopy.scale.set(0.68, 0.52, 1.65);
  frontCanopy.position.set(0, 0.2, -0.82);
  bankPivot.add(frontCanopy);

  // 2. Twin Forward Split-Lances (left & right)
  const lanceShape = new THREE.Shape();
  lanceShape.moveTo(0, 0.55);
  lanceShape.lineTo(0.42, 0.15);
  lanceShape.lineTo(0.32, -1.65);
  lanceShape.lineTo(0.06, -3.75);
  lanceShape.lineTo(-0.18, -1.45);
  lanceShape.lineTo(-0.22, 0.45);
  lanceShape.closePath();

  const lanceGeo = new THREE.ExtrudeGeometry(lanceShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  lanceGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1] as const) {
    const lanceGroup = new THREE.Group();
    lanceGroup.position.set(side * 0.98, 0.05, -0.25);
    lanceGroup.scale.x = side;
    bankPivot.add(lanceGroup);

    const lanceMesh = new THREE.Mesh(lanceGeo, mats.shipPrimary);
    lanceGroup.add(lanceMesh);

    // Bold accent stripe running along outer forward lance blade
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 2.35), mats.shipAccent);
    stripe.position.set(0.12, 0.04, -1.7);
    stripe.rotation.y = -0.06;
    lanceGroup.add(stripe);

    // Exposed structural truss cross-ties between central spine and lance
    for (let t = 0; t < 4; t++) {
      const zPos = -0.15 - t * 0.56;
      const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.68, 6), mats.shipTruss);
      tie.rotation.z = Math.PI / 2;
      tie.position.set(-0.34, -0.05, zPos);
      lanceGroup.add(tie);

      if (t < 3) {
        const diag = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 6), mats.shipTruss);
        diag.rotation.z = Math.PI / 2;
        diag.rotation.y = t % 2 === 0 ? 0.65 : -0.65;
        diag.position.set(-0.34, -0.05, zPos - 0.28);
        lanceGroup.add(diag);
      }
    }
  }

  // 3. Wide Swept Main Wings + Downturned Wingtip Stabilizer/Gun Pods
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.55);
  wingShape.lineTo(3.35, -0.45);
  wingShape.lineTo(3.45, -0.92);
  wingShape.lineTo(0.8, -0.75);
  wingShape.lineTo(0, -0.5);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2);

  const aileronL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.24), mats.shipSecondary);
  const aileronR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.24), mats.shipSecondary);

  const gunPodL = new THREE.Group();
  const gunPodR = new THREE.Group();
  const muzzleL = new THREE.Object3D();
  const muzzleR = new THREE.Object3D();

  const flashMatL = new THREE.SpriteMaterial({
    map: mats.sprites.softGlow,
    color: mats.currentLivery.laserHex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashMatR = flashMatL.clone();
  const muzzleFlashL = new THREE.Sprite(flashMatL);
  muzzleFlashL.scale.set(1.2, 1.2, 1);
  const muzzleFlashR = new THREE.Sprite(flashMatR);
  muzzleFlashR.scale.set(1.2, 1.2, 1);

  for (const side of [-1, 1] as const) {
    const wg = new THREE.Group();
    wg.position.set(side * 0.72, 0.04, 1.15);
    bankPivot.add(wg);

    const wingMesh = new THREE.Mesh(wingGeo, mats.shipPrimary);
    wingMesh.scale.x = side;
    wg.add(wingMesh);

    // Bold accent chevron band on outer wing
    const wingBand = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.16, 0.48), mats.shipAccent);
    wingBand.position.set(side * 2.35, -0.05, 0.48);
    wingBand.rotation.y = side * -0.27;
    wg.add(wingBand);

    // Trailing aileron
    const ail = side === -1 ? aileronL : aileronR;
    ail.position.set(side * 1.9, -0.05, 0.85);
    wg.add(ail);

    // Downturned wingtip stabilizer + weapon pod
    const podGroup = side === -1 ? gunPodL : gunPodR;
    podGroup.position.set(side * 3.42, -0.1, 0.58);
    wg.add(podGroup);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.95, 1.35), mats.shipSecondary);
    fin.position.set(0, -0.22, 0.12);
    fin.rotation.z = side * 0.25;
    podGroup.add(fin);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 1.75, 8), mats.shipTruss);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.65);
    podGroup.add(barrel);

    const muzzle = side === -1 ? muzzleL : muzzleR;
    muzzle.position.set(0, 0.02, -1.55);
    podGroup.add(muzzle);

    const flash = side === -1 ? muzzleFlashL : muzzleFlashR;
    flash.position.copy(muzzle.position);
    podGroup.add(flash);

    // Mid-forward micro-winglets + triple ordnance pylons
    const microWing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 0.42), mats.shipAccent);
    microWing.position.set(side * 1.65, -0.06, -0.65);
    bankPivot.add(microWing);

    for (let m = 0; m < 3; m++) {
      const missile = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.52, 6), mats.shipTruss);
      missile.rotation.x = Math.PI / 2;
      missile.position.set(side * (1.55 + m * 0.19), -0.14, -0.78);
      bankPivot.add(missile);
    }
  }

  // 4. Twin Rear Heavy Thruster Nacelles + Dual-Tone Plasma Plumes
  const plumeGroupL = new THREE.Group();
  const plumeGroupR = new THREE.Group();
  const glowSprites: THREE.Sprite[] = [];

  for (const side of [-1, 1] as const) {
    const nacelle = new THREE.Group();
    nacelle.position.set(side * 0.88, 0.04, 2.05);
    bankPivot.add(nacelle);

    const shroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.44, 1.35, 12),
      mats.shipSecondary,
    );
    shroud.rotation.x = Math.PI / 2;
    nacelle.add(shroud);

    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.065, 8, 12),
      mats.shipAccent,
    );
    collar.position.z = 0.64;
    nacelle.add(collar);

    const throat = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    throat.position.z = 0.66;
    nacelle.add(throat);

    // Exhaust plume cone
    const pg = side === -1 ? plumeGroupL : plumeGroupR;
    pg.position.set(0, 0, 0.68);
    nacelle.add(pg);

    const plumeGeo = new THREE.ConeGeometry(0.33, 2.6, 12, 1, true);
    plumeGeo.translate(0, -1.3, 0);
    plumeGeo.rotateX(-Math.PI / 2);
    const plumeMesh = new THREE.Mesh(plumeGeo, mats.shipPlumeMat);
    pg.add(plumeMesh);

    const glowMat = new THREE.SpriteMaterial({
      map: mats.sprites.softGlow,
      color: mats.currentLivery.plumeOuterHex,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.position.z = 0.72;
    glow.scale.set(1.35, 1.35, 1);
    nacelle.add(glow);
    glowSprites.push(glow);
  }

  // Twin vertical tail stabilizer spikes (matching top silhouette of reference)
  for (const side of [-1, 1] as const) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.15, 5), mats.shipPrimary);
    spike.rotation.x = Math.PI / 2;
    spike.position.set(side * 0.32, 0.28, 2.55);
    bankPivot.add(spike);
  }

  // Optional Aegis Deflector Shield bubble (sleek translucent sheen, non-intrusive)
  const shieldShell = new THREE.Mesh(
    new THREE.SphereGeometry(4.35, 24, 16),
    new THREE.MeshBasicMaterial({
      color: 0x48e0e8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    }),
  );
  shieldShell.scale.set(1.06, 0.44, 1.04);
  bankPivot.add(shieldShell);

  let recoilL = 0;
  let recoilR = 0;
  let flashTimerL = 0;
  let flashTimerR = 0;

  return {
    root,
    bankPivot,
    muzzleL,
    muzzleR,
    muzzleFlashL,
    muzzleFlashR,
    shieldShell,
    triggerRecoil(side) {
      if (side === 'left' || side === 'both') {
        recoilL = 0.22;
        flashTimerL = 0.065;
      }
      if (side === 'right' || side === 'both') {
        recoilR = 0.22;
        flashTimerR = 0.065;
      }
    },
    update(dt, time, roll, pitch, yaw, throttle, shieldRatio) {
      bankPivot.rotation.z = roll;
      bankPivot.rotation.x = pitch;
      bankPivot.rotation.y = yaw;

      // Subtle boost micro-vibration
      const vibe = throttle > 1.2 ? Math.sin(time * 42) * 0.025 : 0;
      bankPivot.position.y = Math.sin(time * 2.6) * 0.06 + vibe;

      // Deflect ailerons opposite roll
      aileronL.rotation.x = THREE.MathUtils.clamp(-roll * 0.45, -0.35, 0.35);
      aileronR.rotation.x = THREE.MathUtils.clamp(roll * 0.45, -0.35, 0.35);

      // Update thruster plumes & exhaust halo color from active livery
      mats.shipPlumeMat.uniforms.uTime.value = time;
      mats.shipPlumeMat.uniforms.uThrottle.value = throttle;
      const plumeZScale = 0.55 + throttle * 0.95;
      plumeGroupL.scale.set(1, 1, plumeZScale);
      plumeGroupR.scale.set(1, 1, plumeZScale);

      const haloSize = 1.0 + throttle * 0.65;
      for (const gs of glowSprites) {
        gs.material.color.set(mats.currentLivery.plumeOuterHex);
        gs.scale.set(haloSize, haloSize, 1);
      }

      // Gun recoil + muzzle flash fade
      const damp = Math.exp(-18 * dt);
      recoilL *= damp;
      recoilR *= damp;
      gunPodL.position.z = 0.58 + recoilL;
      gunPodR.position.z = 0.58 + recoilR;

      flashTimerL = Math.max(0, flashTimerL - dt);
      flashTimerR = Math.max(0, flashTimerR - dt);
      flashMatL.color.set(mats.currentLivery.laserHex);
      flashMatR.color.set(mats.currentLivery.laserHex);
      flashMatL.opacity = flashTimerL > 0 ? flashTimerL / 0.065 : 0;
      flashMatR.opacity = flashTimerR > 0 ? flashTimerR / 0.065 : 0;

      // Subtle shield shimmer when Aegis Shield is equipped
      const sMat = shieldShell.material as THREE.MeshBasicMaterial;
      if (shieldRatio > 0) {
        sMat.opacity = 0.06 + 0.04 * Math.sin(time * 4.5);
        shieldShell.rotation.y += dt * 0.35;
      } else {
        sMat.opacity = 0;
      }
    },
  };
}
