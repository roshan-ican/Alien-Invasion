import * as THREE from 'three';
import { CAMPAIGN_CONFIG, FLIGHT_CONFIG } from '../core/Config';
import { GameContext } from '../core/GameContext';
import { InputSnapshot } from '../core/InputManager';
import {
  buildDetailedEarth,
  buildDetailedMars,
  buildDetailedMoon,
  DetailedEarth,
  DetailedMars,
  DetailedMoon,
} from '../entities/CelestialBuilder';
import { createAsteroidGeometry, SharedVisualPools } from '../entities/InstancedPools';
import { buildScoutDrone, ScoutDroneRig } from '../entities/ScoutDroneBuilder';
import { StarfighterRig } from '../entities/StarfighterBuilder';
import { SoundEngine } from '../audio/SoundEngine';
import { AimTarget, findAimAssistTarget, sphereIntersects } from '../systems/CollisionSystem';
import { FlightPhysics } from '../systems/FlightPhysics';
import { FuelSystem } from '../systems/FuelSystem';
import { SlipstreamSystem } from '../systems/SlipstreamSystem';
import { MaterialLibrary } from '../visuals/MaterialLibrary';

interface AsteroidItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  spinX: number;
  spinY: number;
  radius: number;
  hp: number;
  breakable: boolean;
}

interface FuelRingItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  spin: number;
}

interface FuelCellItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  spin: number;
}

interface TransitDrone {
  active: boolean;
  rig: ScoutDroneRig;
  x: number;
  y: number;
  z: number;
  baseX: number;
  baseY: number;
  phase: number;
  hp: number;
  fireCooldown: number;
}

export interface TransitCallbacks {
  onComms(sender: string, message: string): void;
  onHitFeedback(kind: 'damage' | 'fuel' | 'hit'): void;
  onReticleUpdate(locked: boolean, hitFlash: boolean): void;
}

export class TransitController {
  public readonly group = new THREE.Group();
  public progress01 = 0;
  public remainingKm: number = CAMPAIGN_CONFIG.earthToMoonKm;
  public stageLabel = 'LEO DEPARTURE';

  private mode: 'earth_to_moon' | 'moon_to_mars' = 'earth_to_moon';
  private distanceTraveled = 0;
  private targetDistance: number = CAMPAIGN_CONFIG.earthToMoonDist;

  private readonly earth: DetailedEarth;
  private readonly moon: DetailedMoon;
  private readonly mars: DetailedMars;

  private readonly asteroidMesh: THREE.InstancedMesh;
  private readonly asteroids: AsteroidItem[] = [];
  private readonly maxAsteroids = 96;

  private readonly ringGroup = new THREE.Group();
  private readonly rings: Array<{ data: FuelRingItem; mesh: THREE.Group }> = [];
  private readonly cellMesh: THREE.InstancedMesh;
  private readonly cells: FuelCellItem[] = [];
  private readonly maxCells = 24;

  private readonly drones: TransitDrone[] = [];

  private nextRingAt = 1650;
  private nextAsteroidIn = 0.25;
  private nextDroneWaveAt = 2400;
  private anomalySent = false;
  private fireCooldown = 0;
  private fireSide: 'left' | 'right' = 'left';
  private trauma = 0;
  private hitMarkerTimer = 0;

  private readonly dummy = new THREE.Object3D();
  private readonly zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly camPos = new THREE.Vector3(0, 3.2, 12.5);
  private readonly camLook = new THREE.Vector3(0, 0.5, -42);
  private readonly scratchVec = new THREE.Vector3();

  constructor(
    mats: MaterialLibrary,
    private readonly pools: SharedVisualPools,
    private readonly sound: SoundEngine,
    private readonly callbacks: TransitCallbacks,
  ) {
    this.earth = buildDetailedEarth(1024, 512, 4, 88);
    this.group.add(this.earth.root);

    this.moon = buildDetailedMoon(768, 384, 4, 44);
    this.group.add(this.moon.root);

    this.mars = buildDetailedMars(1024, 512, 4, 72);
    this.group.add(this.mars.root);

    // Instanced asteroid field
    const astGeo = createAsteroidGeometry(7717);
    this.asteroidMesh = new THREE.InstancedMesh(astGeo, mats.asteroidMat, this.maxAsteroids);
    this.asteroidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.asteroidMesh.frustumCulled = false;
    this.group.add(this.asteroidMesh);

    for (let i = 0; i < this.maxAsteroids; i++) {
      this.asteroids.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        rx: 0,
        ry: 0,
        spinX: 0,
        spinY: 0,
        radius: 2,
        hp: 20,
        breakable: true,
      });
      this.asteroidMesh.setMatrixAt(i, this.zeroMat);
    }

    // Orbital Fuel Rings (pool of 5 rich glowing ring gates)
    this.group.add(this.ringGroup);
    for (let i = 0; i < 5; i++) {
      const gate = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.32, 10, 28), mats.stationDark);
      gate.add(outer);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(4.55, 0.24, 10, 28), mats.fuelRingMat);
      gate.add(inner);

      // Four glowing indicator brackets
      for (let b = 0; b < 4; b++) {
        const ang = (b / 4) * Math.PI * 2;
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.15, 0.5), mats.fuelRingMat);
        tab.position.set(Math.cos(ang) * 5.2, Math.sin(ang) * 5.2, 0);
        tab.rotation.z = ang;
        gate.add(tab);
      }

      gate.visible = false;
      this.ringGroup.add(gate);
      this.rings.push({
        data: { active: false, x: 0, y: 0, z: 0, collected: false, spin: 0 },
        mesh: gate,
      });
    }

    // Floating Fuel Cells (InstancedMesh)
    const cellGeo = new THREE.OctahedronGeometry(1.05, 0);
    this.cellMesh = new THREE.InstancedMesh(cellGeo, mats.fuelCellMat, this.maxCells);
    this.cellMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cellMesh.frustumCulled = false;
    this.group.add(this.cellMesh);
    for (let i = 0; i < this.maxCells; i++) {
      this.cells.push({ active: false, x: 0, y: 0, z: 0, spin: 0 });
      this.cellMesh.setMatrixAt(i, this.zeroMat);
    }

    // Pool of 8 Scout Drones for Moon -> Mars transit
    for (let i = 0; i < 8; i++) {
      const rig = buildScoutDrone(mats);
      rig.root.visible = false;
      this.group.add(rig.root);
      this.drones.push({
        active: false,
        rig,
        x: 0,
        y: 0,
        z: 0,
        baseX: 0,
        baseY: 0,
        phase: i * 0.9,
        hp: 25,
        fireCooldown: 1.5,
      });
    }

    this.group.visible = false;
  }

  enter(
    mode: 'earth_to_moon' | 'moon_to_mars',
    camera: THREE.PerspectiveCamera,
    ship: StarfighterRig,
    physics: FlightPhysics,
  ): void {
    this.mode = mode;
    this.group.visible = true;
    this.distanceTraveled = 0;
    this.targetDistance =
      mode === 'earth_to_moon' ? CAMPAIGN_CONFIG.earthToMoonDist : CAMPAIGN_CONFIG.moonToMarsDist;
    this.progress01 = 0;
    this.remainingKm =
      mode === 'earth_to_moon' ? CAMPAIGN_CONFIG.earthToMoonKm : CAMPAIGN_CONFIG.moonToMarsKm;
    this.stageLabel = mode === 'earth_to_moon' ? 'LEO DEPARTURE' : 'LUNAR DEPARTURE';

    this.nextRingAt = 1600;
    this.nextAsteroidIn = 0.45;
    this.nextDroneWaveAt = 2400;
    this.anomalySent = false;
    this.fireCooldown = 0;
    this.trauma = 0;

    physics.reset();
    this.pools.clearDynamic();
    this.clearEntities();

    // Configure visible planets for this transit leg
    this.earth.root.visible = mode === 'earth_to_moon';
    this.moon.root.visible = true;
    this.mars.root.visible = mode === 'moon_to_mars';

    if (mode === 'earth_to_moon') {
      this.earth.root.position.set(-76, -12, -55);
      this.moon.root.position.set(16, 22, -310);
      this.moon.root.scale.setScalar(0.32);
      this.callbacks.onComms(
        'EARTH ORBIT CONTROL',
        'Smooth cislunar trajectory locked. Hold clean flight to build Slipstream velocity and fly through cyan Fuel Rings.',
      );
    } else {
      this.moon.root.position.set(-68, -18, -50);
      this.moon.root.scale.setScalar(1.3);
      this.mars.root.position.set(18, 16, -320);
      this.mars.root.scale.setScalar(0.28);
      this.callbacks.onComms(
        'LUNAR COMMAND',
        'Course set for Mars. Hostile Alien Scout Drones detected along the transit corridor — stay sharp!',
      );
    }

    ship.root.visible = true;
    ship.root.position.set(0, 0, 0);
    ship.root.rotation.set(0, 0, 0);

    this.camPos.set(0, 2.9, 11.8);
    camera.position.copy(this.camPos);
    camera.fov = 60;
    camera.updateProjectionMatrix();

    // Pre-seed a few distant scenic asteroids so space immediately feels alive
    for (let i = 0; i < 12; i++) {
      this.spawnAsteroid(-85 - i * 16, true);
    }
  }

  private clearEntities(): void {
    for (let i = 0; i < this.asteroids.length; i++) {
      this.asteroids[i].active = false;
      this.asteroidMesh.setMatrixAt(i, this.zeroMat);
    }
    this.asteroidMesh.instanceMatrix.needsUpdate = true;

    for (const r of this.rings) {
      r.data.active = false;
      r.mesh.visible = false;
    }

    for (let i = 0; i < this.cells.length; i++) {
      this.cells[i].active = false;
      this.cellMesh.setMatrixAt(i, this.zeroMat);
    }
    this.cellMesh.instanceMatrix.needsUpdate = true;

    for (const d of this.drones) {
      d.active = false;
      d.rig.root.visible = false;
    }
  }

  /**
   * Fixed-timestep update. Returns 'reached_destination' | 'player_dead' | 'running'.
   */
  fixedUpdate(
    dt: number,
    time: number,
    input: InputSnapshot,
    ctx: GameContext,
    physics: FlightPhysics,
    fuel: FuelSystem,
    slipstream: SlipstreamSystem,
    ship: StarfighterRig,
  ): 'running' | 'reached_destination' | 'player_dead' {
    ctx.updateShieldRecharge(dt);
    if (this.mode === 'earth_to_moon') {
      ctx.earthToMoonElapsed += dt;
    }

    // 1. Flight physics & barrel roll
    const startedRoll = physics.step(
      dt,
      input,
      { halfX: FLIGHT_CONFIG.corridorHalfX, halfY: FLIGHT_CONFIG.corridorHalfY },
      fuel.canRoll(),
    );
    if (startedRoll) {
      fuel.consumeRoll();
      this.sound.playBarrelRoll();
    }

    // 2. Fuel & Slipstream
    const isBoosting = input.boost && fuel.canBoost();
    const leveledUp = slipstream.update(dt, fuel.isLimpMode);
    if (leveledUp) {
      this.sound.playSlipstreamTierUp();
    }
    if (slipstream.multiplier > ctx.peakSlipstream) {
      ctx.peakSlipstream = slipstream.multiplier;
    }

    fuel.update(dt, isBoosting, slipstream.tier, physics.isSurging);
    const fuelAlert = fuel.alertLevel;
    if (fuelAlert === 'low' || fuelAlert === 'critical') {
      this.sound.playLowFuelPulse(fuelAlert === 'critical');
    }

    // 3. Forward corridor progress
    const forwardSpeed = physics.computeForwardSpeed(
      slipstream.multiplier,
      isBoosting,
      fuel.isLimpMode,
    );
    this.distanceTraveled += forwardSpeed * dt;
    this.progress01 = Math.min(1, this.distanceTraveled / this.targetDistance);
    const totalKm =
      this.mode === 'earth_to_moon' ? CAMPAIGN_CONFIG.earthToMoonKm : CAMPAIGN_CONFIG.moonToMarsKm;
    this.remainingKm = Math.max(0, Math.round(totalKm * (1 - this.progress01)));

    if (this.mode === 'earth_to_moon') {
      if (this.progress01 < 0.25) this.stageLabel = 'EARTH ORBIT DEPARTURE';
      else if (this.progress01 < 0.75) this.stageLabel = 'CISLUNAR ASTEROID BELT';
      else {
        this.stageLabel = 'LUNAR STATION APPROACH';
        if (!this.anomalySent) {
          this.anomalySent = true;
          this.callbacks.onComms(
            'LONG-RANGE SENSOR',
            'Static anomaly detected past Lagrange-4... docking beacon for Lunar Station Alpha is ahead.',
          );
        }
      }
    } else {
      if (this.progress01 < 0.35) this.stageLabel = 'TRANS-MARS INJECTION';
      else if (this.progress01 < 0.72) this.stageLabel = 'ALIEN SCOUT INTERCEPT';
      else this.stageLabel = 'RED HORIZON APPROACH';
    }

    // Update planet scenic parallax
    if (this.mode === 'earth_to_moon') {
      this.earth.update(dt);
      this.moon.update(dt);
      this.earth.root.position.set(
        -76 - this.progress01 * 55,
        -12 - this.progress01 * 18,
        -55 + this.progress01 * 210,
      );
      const mScale = 0.28 + this.progress01 * 1.45;
      this.moon.root.scale.setScalar(mScale);
      this.moon.root.position.set(
        18 - this.progress01 * 14,
        24 - this.progress01 * 14,
        -310 + this.progress01 * 165,
      );
    } else {
      this.moon.update(dt);
      this.mars.update(dt);
      this.moon.root.position.set(
        -68 - this.progress01 * 50,
        -18,
        -50 + this.progress01 * 200,
      );
      const marsScale = 0.26 + this.progress01 * 1.55;
      this.mars.root.scale.setScalar(marsScale);
      this.mars.root.position.set(
        18 - this.progress01 * 14,
        16 - this.progress01 * 12,
        -320 + this.progress01 * 160,
      );
    }

    // Update ship world transform
    ship.root.position.set(physics.x, physics.y, 0);
    const throttle = fuel.isLimpMode ? 0.35 : isBoosting ? 1.65 : 0.75 + slipstream.tier * 0.16;
    ship.update(
      dt,
      time,
      physics.roll,
      physics.pitch,
      physics.yaw,
      throttle,
      ctx.shieldMax > 0 ? ctx.shield / ctx.shieldMax : 0,
    );
    this.sound.updateEngine(true, throttle, physics.vx / FLIGHT_CONFIG.maxVx, dt);
    this.pools.updateStars(dt, forwardSpeed);

    // 4. Spawn Orbital Fuel Rings (plus anti-softlock director)
    const hasRingAhead = this.rings.some((r) => r.data.active && r.data.z < -15);
    if (
      this.distanceTraveled >= this.nextRingAt ||
      (fuel.needsEmergencyRing() && !hasRingAhead && this.progress01 < 0.92)
    ) {
      this.spawnFuelRing(fuel.needsEmergencyRing());
      this.nextRingAt = this.distanceTraveled + (this.mode === 'earth_to_moon' ? 1850 : 2100);
    }

    // 5. Spawn Asteroids
    this.nextAsteroidIn -= dt * (forwardSpeed / FLIGHT_CONFIG.baseForwardSpeed);
    if (this.nextAsteroidIn <= 0 && this.progress01 < 0.94) {
      this.spawnAsteroid(-215, false);
      const density = this.mode === 'earth_to_moon' ? 0.34 : 0.28;
      this.nextAsteroidIn = density * (0.65 + Math.random() * 0.75);
    }

    // 6. Spawn Alien Scout Drones during Moon -> Mars leg
    if (this.mode === 'moon_to_mars' && this.distanceTraveled >= this.nextDroneWaveAt && this.progress01 < 0.88) {
      this.spawnDroneSquad();
      this.nextDroneWaveAt += 2450;
    }

    // 7. Weapons & aim-assist
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);

    const aimTargets: AimTarget[] = [];
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      if (d.active && d.z < -6) {
        aimTargets.push({ id: `d${i}`, position: d, radius: 1.8 });
      }
    }
    for (let i = 0; i < this.asteroids.length; i++) {
      const a = this.asteroids[i];
      if (a.active && a.breakable && a.z < -8 && a.z > -150) {
        aimTargets.push({ id: `a${i}`, position: a, radius: a.radius });
      }
    }
    const lockedTarget = findAimAssistTarget(
      { x: physics.x, y: physics.y, z: 0 },
      aimTargets,
      FLIGHT_CONFIG.aimConeRad,
    );
    this.callbacks.onReticleUpdate(lockedTarget !== null, this.hitMarkerTimer > 0);

    const fireInterval = fuel.isLimpMode ? ctx.fireInterval * 1.35 : ctx.fireInterval;
    if (input.fire && this.fireCooldown <= 0) {
      this.fireCooldown = fireInterval;
      this.firePlayerLaser(ship, ctx, lockedTarget);
    }

    // 8. Update Lasers & Particles
    this.pools.updateDynamic(dt);

    // 9. Update Asteroids + Collisions
    const shipPos = { x: physics.x, y: physics.y, z: 0 };
    const shipRadius = 1.65;

    for (let i = 0; i < this.asteroids.length; i++) {
      const a = this.asteroids[i];
      if (!a.active) continue;
      a.z += forwardSpeed * 0.65 * dt;
      a.rx += a.spinX * dt;
      a.ry += a.spinY * dt;

      if (a.z > 22) {
        a.active = false;
        this.asteroidMesh.setMatrixAt(i, this.zeroMat);
        continue;
      }

      // Check player lasers hitting breakable asteroid
      if (a.breakable) {
        for (let li = 0; li < this.pools.lasers.length; li++) {
          const l = this.pools.lasers[li];
          if (!l.active || !l.isPlayer) continue;
          if (sphereIntersects(l, 0.7, a, a.radius * 1.05)) {
            l.active = false;
            a.hp -= l.damage;
            this.hitMarkerTimer = 0.14;
            this.pools.spawnBurst(l.x, l.y, l.z, 6, 0xffaa44, 16, 0.6);
            if (a.hp <= 0) {
              a.active = false;
              this.asteroidMesh.setMatrixAt(i, this.zeroMat);
              ctx.score += 75;
              this.sound.playExplosion(0.65);
              this.pools.spawnBurst(a.x, a.y, a.z, 18, 0xffb36b, 22, 1.1);
              if (Math.random() < 0.42) {
                this.spawnFuelCell(a.x, a.y, a.z);
              }
            }
            break;
          }
        }
      }

      if (!a.active) continue;

      // Check ship collision
      if (!physics.isInvulnerable && sphereIntersects(shipPos, shipRadius, a, a.radius * 0.88)) {
        a.active = false;
        this.asteroidMesh.setMatrixAt(i, this.zeroMat);
        const dmg = a.breakable ? 18 : 25;
        const hitRes = ctx.applyDamage(dmg);
        slipstream.onHit(hitRes.shieldAbsorbedOnly);
        physics.triggerStagger();
        this.trauma = Math.min(1, this.trauma + 0.75);
        this.sound.playHullHit(hitRes.shieldAbsorbedOnly);
        this.pools.spawnBurst(shipPos.x, shipPos.y, -1, 18, 0xff5a2b, 24, 1.0);
        this.callbacks.onHitFeedback('damage');
        if (hitRes.destroyed) {
          ctx.defeatReason = 'hull';
          return 'player_dead';
        }
        continue;
      }

      this.dummy.position.set(a.x, a.y, a.z);
      this.dummy.rotation.set(a.rx, a.ry, 0);
      this.dummy.scale.setScalar(a.radius);
      this.dummy.updateMatrix();
      this.asteroidMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.asteroidMesh.instanceMatrix.needsUpdate = true;

    // 10. Update Orbital Fuel Rings
    for (const r of this.rings) {
      if (!r.data.active) continue;
      r.data.z += forwardSpeed * 0.62 * dt;
      r.data.spin += dt * 1.4;
      r.mesh.position.set(r.data.x, r.data.y, r.data.z);
      r.mesh.rotation.z = r.data.spin;

      if (!r.data.collected && Math.abs(r.data.z) < 4.5) {
        const dx = physics.x - r.data.x;
        const dy = physics.y - r.data.y;
        if (dx * dx + dy * dy <= 5.4 * 5.4) {
          r.data.collected = true;
          r.data.active = false;
          r.mesh.visible = false;
          fuel.collectRing();
          physics.triggerSurge();
          const tierUp = slipstream.addRingBonus(3.0);
          ctx.score += 150;
          this.sound.playFuelPickup(true);
          if (tierUp) this.sound.playSlipstreamTierUp();
          this.pools.spawnBurst(r.data.x, r.data.y, 0, 22, 0x3bf0d8, 20, 0.9);
          this.callbacks.onHitFeedback('fuel');
        }
      }

      if (r.data.z > 20) {
        r.data.active = false;
        r.mesh.visible = false;
      }
    }

    // 11. Update Floating Fuel Cells (with tractor magnetism)
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      if (!c.active) continue;
      c.z += forwardSpeed * 0.52 * dt;
      c.spin += dt * 3.0;

      const dx = physics.x - c.x;
      const dy = physics.y - c.y;
      const dz = -c.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 7.5 && dist > 0.1) {
        const pull = 28 * dt;
        c.x += (dx / dist) * pull;
        c.y += (dy / dist) * pull;
      }

      if (dist < 2.9) {
        c.active = false;
        this.cellMesh.setMatrixAt(i, this.zeroMat);
        fuel.collectCell();
        ctx.score += 80;
        this.sound.playFuelPickup(false);
        this.pools.spawnBurst(c.x, c.y, c.z, 12, 0x2df5c8, 16, 0.7);
        this.callbacks.onHitFeedback('fuel');
        continue;
      }

      if (c.z > 18) {
        c.active = false;
        this.cellMesh.setMatrixAt(i, this.zeroMat);
        continue;
      }

      this.dummy.position.set(c.x, c.y, c.z);
      this.dummy.rotation.set(c.spin, c.spin * 1.4, 0);
      this.dummy.scale.setScalar(1.0);
      this.dummy.updateMatrix();
      this.cellMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.cellMesh.instanceMatrix.needsUpdate = true;

    // 12. Update Alien Scout Drones (Moon -> Mars leg)
    for (const d of this.drones) {
      if (!d.active) continue;
      d.z += forwardSpeed * 0.34 * dt;
      d.x = d.baseX + Math.sin(time * 2.2 + d.phase) * 4.5;
      d.y = d.baseY + Math.cos(time * 1.8 + d.phase) * 2.2;
      d.rig.root.position.set(d.x, d.y, d.z);
      d.rig.update(dt, time);

      d.fireCooldown -= dt;
      if (d.fireCooldown <= 0 && d.z < -24 && d.z > -145) {
        d.fireCooldown = 1.6 + Math.random() * 0.9;
        const dirX = physics.x - d.x;
        const dirY = physics.y - d.y;
        const dirZ = -d.z;
        const len = Math.max(1, Math.hypot(dirX, dirY, dirZ));
        const spd = 76;
        this.pools.spawnLaser(
          false,
          d.x,
          d.y,
          d.z + 1.5,
          (dirX / len) * spd,
          (dirY / len) * spd,
          (dirZ / len) * spd,
          14,
        );
      }

      // Check player lasers hitting drone
      for (let li = 0; li < this.pools.lasers.length; li++) {
        const l = this.pools.lasers[li];
        if (!l.active || !l.isPlayer) continue;
        if (sphereIntersects(l, 0.85, d, 2.0)) {
          l.active = false;
          d.hp -= l.damage;
          this.hitMarkerTimer = 0.14;
          this.pools.spawnBurst(l.x, l.y, l.z, 7, 0xff7b1a, 18, 0.7);
          if (d.hp <= 0) {
            d.active = false;
            d.rig.root.visible = false;
            ctx.score += 180;
            this.sound.playExplosion(0.85);
            this.pools.spawnBurst(d.x, d.y, d.z, 22, 0xff7a14, 26, 1.2);
            if (Math.random() < 0.55) this.spawnFuelCell(d.x, d.y, d.z);
          }
          break;
        }
      }

      if (d.z > 16) {
        d.active = false;
        d.rig.root.visible = false;
      }
    }

    // 13. Check Enemy Lasers hitting player
    if (!physics.isInvulnerable) {
      for (let li = 0; li < this.pools.lasers.length; li++) {
        const l = this.pools.lasers[li];
        if (!l.active || l.isPlayer) continue;
        if (sphereIntersects(l, 0.75, shipPos, shipRadius)) {
          l.active = false;
          const hitRes = ctx.applyDamage(l.damage);
          slipstream.onHit(hitRes.shieldAbsorbedOnly);
          physics.triggerStagger();
          this.trauma = Math.min(1, this.trauma + 0.55);
          this.sound.playHullHit(hitRes.shieldAbsorbedOnly);
          this.pools.spawnBurst(shipPos.x, shipPos.y, -0.5, 14, 0xff5a2b, 20, 0.9);
          this.callbacks.onHitFeedback('damage');
          if (hitRes.destroyed) {
            ctx.defeatReason = 'hull';
            return 'player_dead';
          }
        }
      }
    }

    if (this.progress01 >= 1) {
      return 'reached_destination';
    }
    return 'running';
  }

  updateCamera(
    dt: number,
    camera: THREE.PerspectiveCamera,
    physics: FlightPhysics,
    slipstream: SlipstreamSystem,
    boosting: boolean,
  ): void {
    const targetX = physics.x * 0.62;
    const targetY = physics.y * 0.58 + 2.75;
    const targetZ = 11.8;
    const follow = 1 - Math.exp(-6.5 * dt);
    this.camPos.x += (targetX - this.camPos.x) * follow;
    this.camPos.y += (targetY - this.camPos.y) * follow;
    this.camPos.z += (targetZ - this.camPos.z) * follow;

    this.trauma = Math.max(0, this.trauma - dt * 2.6);
    const shake = this.trauma * this.trauma * 0.65;
    camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shake,
      this.camPos.y + (Math.random() - 0.5) * shake,
      this.camPos.z,
    );

    this.camLook.set(physics.x * 0.85, physics.y * 0.78 + 0.6, -42);
    camera.lookAt(this.camLook);
    camera.rotation.z += physics.roll * 0.2;

    const targetFov = boosting ? 74 : 60 + slipstream.tier * 2.8;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-5 * dt));
      camera.updateProjectionMatrix();
    }
  }

  private firePlayerLaser(
    ship: StarfighterRig,
    ctx: GameContext,
    lockedTarget: AimTarget | null,
  ): void {
    const muzzle = this.fireSide === 'left' ? ship.muzzleL : ship.muzzleR;
    muzzle.getWorldPosition(this.scratchVec);
    ship.triggerRecoil(this.fireSide);
    this.fireSide = this.fireSide === 'left' ? 'right' : 'left';
    this.sound.playLaser(ctx.selectedUpgrade === 'overcharge' && ctx.moonCheckpointUnlocked);

    const speed = 215;
    let vx = 0;
    let vy = 0;
    let vz = -speed;

    if (lockedTarget) {
      const dx = lockedTarget.position.x - this.scratchVec.x;
      const dy = lockedTarget.position.y - this.scratchVec.y;
      const dz = lockedTarget.position.z - this.scratchVec.z;
      const len = Math.max(1, Math.hypot(dx, dy, dz));
      vx = (dx / len) * speed;
      vy = (dy / len) * speed;
      vz = (dz / len) * speed;
    } else {
      // Converge gently toward 65u ahead of ship center
      const dx = ship.root.position.x - this.scratchVec.x;
      const dy = ship.root.position.y - this.scratchVec.y;
      const dz = -65 - this.scratchVec.z;
      const len = Math.max(1, Math.hypot(dx, dy, dz));
      vx = (dx / len) * speed;
      vy = (dy / len) * speed;
      vz = (dz / len) * speed;
    }

    this.pools.spawnLaser(
      true,
      this.scratchVec.x,
      this.scratchVec.y,
      this.scratchVec.z,
      vx,
      vy,
      vz,
      ctx.laserDamage,
    );
  }

  private spawnAsteroid(zPos: number, keepOuterLane: boolean): void {
    for (let i = 0; i < this.asteroids.length; i++) {
      const a = this.asteroids[i];
      if (a.active) continue;
      a.active = true;
      let x = (Math.random() - 0.5) * 44;
      let y = (Math.random() - 0.5) * 24;
      if (keepOuterLane && Math.abs(x) < 7 && Math.abs(y) < 5) {
        x = x >= 0 ? 11 + Math.random() * 9 : -11 - Math.random() * 9;
      }
      const isLarge = Math.random() < 0.28;
      a.x = x;
      a.y = y;
      a.z = zPos;
      a.radius = isLarge ? 3.2 + Math.random() * 1.8 : 1.5 + Math.random() * 1.3;
      a.breakable = !isLarge;
      a.hp = isLarge ? 999 : 26;
      a.rx = Math.random() * Math.PI;
      a.ry = Math.random() * Math.PI;
      a.spinX = (Math.random() - 0.5) * 1.4;
      a.spinY = (Math.random() - 0.5) * 1.4;
      return;
    }
  }

  private spawnFuelRing(centered: boolean): void {
    for (const r of this.rings) {
      if (r.data.active) continue;
      r.data.active = true;
      r.data.collected = false;
      r.data.x = centered ? (Math.random() - 0.5) * 6 : (Math.random() - 0.5) * 22;
      r.data.y = centered ? (Math.random() - 0.5) * 4 : (Math.random() - 0.5) * 11;
      r.data.z = -220;
      r.mesh.visible = true;
      r.mesh.position.set(r.data.x, r.data.y, r.data.z);
      return;
    }
  }

  private spawnFuelCell(x: number, y: number, z: number): void {
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      if (!c.active) {
        c.active = true;
        c.x = x;
        c.y = y;
        c.z = z;
        c.spin = 0;
        return;
      }
    }
  }

  private spawnDroneSquad(): void {
    let spawned = 0;
    const baseY = (Math.random() - 0.5) * 8;
    for (const d of this.drones) {
      if (d.active) continue;
      d.active = true;
      d.baseX = -10 + spawned * 10;
      d.baseY = baseY + (spawned % 2 === 0 ? 1.8 : -1.8);
      d.x = d.baseX;
      d.y = d.baseY;
      d.z = -185 - spawned * 14;
      d.hp = 28;
      d.fireCooldown = 1.0 + spawned * 0.4;
      d.rig.root.visible = true;
      spawned++;
      if (spawned >= 3) break;
    }
  }

  exit(): void {
    this.group.visible = false;
    this.clearEntities();
    this.pools.clearDynamic();
  }
}
