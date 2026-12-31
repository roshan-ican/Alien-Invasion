import * as THREE from 'three';
import { buildSolarSystemOrrery, SolarSystemOrrery } from '../entities/CelestialBuilder';
import { StarfighterRig } from '../entities/StarfighterBuilder';
import { MaterialLibrary } from '../visuals/MaterialLibrary';

/**
 * Controls TITLE_SOLAR_SYSTEM (live 3D Solar System + orbiting starfighter showcase for livery picking)
 * and LAUNCH_ZOOM (smooth cinematic camera swoop into Earth orbit).
 */
export class SolarSystemController {
  public readonly group = new THREE.Group();
  private readonly orrery: SolarSystemOrrery;
  private zoomTimer = 0;
  private readonly zoomDuration = 3.2;

  private readonly startCamPos = new THREE.Vector3(46, 32, 76);
  private readonly startLookAt = new THREE.Vector3(10, 0, 0);
  private readonly curLookAt = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();

  constructor(mats: MaterialLibrary) {
    this.orrery = buildSolarSystemOrrery(mats);
    this.group.add(this.orrery.root);
    this.group.visible = false;
  }

  enterTitle(camera: THREE.PerspectiveCamera, ship: StarfighterRig): void {
    this.group.visible = true;
    camera.fov = 54;
    camera.updateProjectionMatrix();
    ship.root.visible = true;
    ship.root.scale.setScalar(1.35);
  }

  updateTitle(
    dt: number,
    time: number,
    camera: THREE.PerspectiveCamera,
    ship: StarfighterRig,
  ): void {
    this.orrery.update(dt * 0.65, time);

    // Gentle orbital panorama of the Solar System
    const angle = time * 0.08;
    camera.position.set(
      Math.cos(angle) * 68 + 14,
      26 + Math.sin(time * 0.16) * 4,
      Math.sin(angle) * 68 + 34,
    );
    this.curLookAt.set(8, -1, 0);
    camera.lookAt(this.curLookAt);

    // Showcase the player's starfighter in the lower-right foreground so livery changes show live!
    const camDir = this.tmpVec.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);

    ship.root.position
      .copy(camera.position)
      .addScaledVector(camDir, 15.5)
      .addScaledVector(camRight, 4.8)
      .addScaledVector(camUp, -2.0 + Math.sin(time * 1.4) * 0.35);

    ship.root.quaternion.copy(camera.quaternion);
    ship.root.rotateY(-0.55 + Math.sin(time * 0.45) * 0.18);
    ship.root.rotateX(0.18);
    ship.root.rotateZ(0.24 + Math.sin(time * 0.7) * 0.08);
    ship.update(dt, time, 0, 0, 0, 0.7, 0);
  }

  enterLaunchZoom(camera: THREE.PerspectiveCamera, ship: StarfighterRig): void {
    this.group.visible = true;
    this.zoomTimer = 0;
    this.startCamPos.copy(camera.position);
    this.startLookAt.copy(this.curLookAt);
    ship.root.visible = true;
    ship.root.scale.setScalar(1.0);
  }

  /**
   * Returns true once the cinematic zoom into Earth orbit finishes.
   */
  updateLaunchZoom(
    dt: number,
    time: number,
    camera: THREE.PerspectiveCamera,
    ship: StarfighterRig,
  ): boolean {
    this.orrery.update(dt * 0.35, time);
    this.zoomTimer += dt;
    const t = Math.min(1, this.zoomTimer / this.zoomDuration);
    // Smooth quintic ease-in-out
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const earth = this.orrery.earthWorldPos;
    const targetCam = this.tmpVec.set(earth.x + 2.8, earth.y + 1.4, earth.z + 5.6);

    camera.position.lerpVectors(this.startCamPos, targetCam, ease);
    this.curLookAt.lerpVectors(this.startLookAt, earth, ease);
    camera.lookAt(this.curLookAt);

    camera.fov = THREE.MathUtils.lerp(54, 72, ease);
    camera.updateProjectionMatrix();

    // Ship accelerates ahead toward Earth launch corridor
    const forward = new THREE.Vector3().subVectors(earth, camera.position).normalize();
    ship.root.position.copy(camera.position).addScaledVector(forward, 7.5 + ease * 4.5);
    ship.root.position.y -= 1.4;
    ship.root.lookAt(earth);
    ship.update(dt, time, Math.sin(t * Math.PI) * 0.3, -0.05, 0, 1.45, 0);

    return t >= 1;
  }

  exit(ship: StarfighterRig): void {
    this.group.visible = false;
    ship.root.scale.setScalar(1.0);
    ship.root.rotation.set(0, 0, 0);
  }
}
