import * as THREE from 'three';
import { buildDetailedEarth, buildDetailedMoon, DetailedEarth, DetailedMoon } from '../entities/CelestialBuilder';
import { buildLunarStation, LunarStationRig } from '../entities/OutpostBuilder';
import { StarfighterRig } from '../entities/StarfighterBuilder';
import { MaterialLibrary } from '../visuals/MaterialLibrary';

/**
 * Controls MOON_CHECKPOINT: smooth docking approach to Lunar Station Alpha above the cratered Moon,
 * with Earth glowing in the background sky and the player's starfighter idling in front of the docking ring.
 */
export class MoonStationController {
  public readonly group = new THREE.Group();
  private readonly station: LunarStationRig;
  private readonly moon: DetailedMoon;
  private readonly distantEarth: DetailedEarth;
  private elapsed = 0;

  constructor(mats: MaterialLibrary) {
    this.station = buildLunarStation(mats);
    this.station.root.position.set(1.5, 2.2, -16);
    this.station.root.rotation.y = -0.35;
    this.group.add(this.station.root);

    this.moon = buildDetailedMoon(768, 384, 4, 62);
    this.moon.root.position.set(-4, -66, -24);
    this.group.add(this.moon.root);

    this.distantEarth = buildDetailedEarth(512, 256, 2, 11);
    this.distantEarth.root.position.set(-34, 24, -85);
    this.group.add(this.distantEarth.root);

    this.group.visible = false;
  }

  enter(camera: THREE.PerspectiveCamera, ship: StarfighterRig): void {
    this.group.visible = true;
    this.elapsed = 0;
    camera.fov = 56;
    camera.updateProjectionMatrix();
    ship.root.visible = true;
    ship.root.rotation.set(0, 0, 0);
  }

  update(
    dt: number,
    time: number,
    camera: THREE.PerspectiveCamera,
    ship: StarfighterRig,
    shieldRatio: number,
  ): void {
    this.elapsed += dt;
    this.station.update(dt, time);
    this.moon.update(dt);
    this.distantEarth.update(dt);

    // Smooth docking glide-in over first 2.2s, then gentle orbital hover
    const dockT = Math.min(1, this.elapsed / 2.2);
    const ease = 1 - Math.pow(1 - dockT, 3);

    ship.root.position.set(
      THREE.MathUtils.lerp(-14, -4.4, ease),
      THREE.MathUtils.lerp(-4.0, -0.6, ease) + Math.sin(time * 1.5) * 0.2,
      THREE.MathUtils.lerp(12, -3.5, ease),
    );
    ship.root.rotation.set(
      0.06,
      -0.38 + Math.sin(time * 0.45) * 0.05,
      THREE.MathUtils.lerp(-0.42, -0.14, ease),
    );
    ship.update(dt, time, 0, 0, 0, 0.32, shieldRatio);

    camera.position.set(
      -9.5 + Math.sin(time * 0.22) * 1.2,
      3.4 + Math.cos(time * 0.25) * 0.5,
      11.5,
    );
    camera.lookAt(1.8, 0.8, -12);
  }

  exit(): void {
    this.group.visible = false;
  }
}
