import * as THREE from 'three';
import { CAMPAIGN_CONFIG, FLIGHT_CONFIG } from '../core/Config';
import { GameContext } from '../core/GameContext';
import { InputSnapshot } from '../core/InputManager';
import { SharedVisualPools } from '../entities/InstancedPools';
import { buildMarsColony, MarsColonyRig } from '../entities/OutpostBuilder';
import { buildScoutDrone, ScoutDroneRig } from '../entities/ScoutDroneBuilder';
import { StarfighterRig } from '../entities/StarfighterBuilder';
import { buildTripod, TripodRig } from '../entities/TripodBuilder';
import { SoundEngine } from '../audio/SoundEngine';
import {
  AimTarget,
  capsuleIntersectsSphere,
  findAimAssistTarget,
  sphereIntersects,
} from '../systems/CollisionSystem';
import { FlightPhysics } from '../systems/FlightPhysics';
import { FuelSystem } from '../systems/FuelSystem';
import { SlipstreamSystem } from '../systems/SlipstreamSystem';
import { WaveDirector } from '../systems/WaveDirector';
import { MaterialLibrary } from '../visuals/MaterialLibrary';
import { fbm3D } from '../visuals/textures/NoiseUtils';

interface ActiveDrone {
  active: boolean;
  rig: ScoutDroneRig;
  x: number;
  y: number;
  z: number;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  phase: number;
  hp: number;
  fireTimer: number;
}

interface ActiveStalker {
  active: boolean;
  rig: TripodRig;
  x: number;
  y: number;
  z: number;
  anchorX: number;
  hp: number;
  maxHp: number;
  beamState: 'idle' | 'charging' | 'firing';
  beamTimer: number;
  chargeDamageTaken: number;
  beamTargetColony: boolean;
  beamSweepStart: THREE.Vector3;
  beamSweepEnd: THREE.Vector3;
  beamCurrentTip: THREE.Vector3;
}

interface SupplyPod {
  active: boolean;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
}

export interface MarsDefenseCallbacks {
  onComms(sender: string, message: string): void;
  onHitFeedback(kind: 'damage' | 'fuel' | 'hit'): void;
  onReticleUpdate(locked: boolean, hitFlash: boolean): void;
}

/**
 * Controls MARS_DEFENSE: smoky rust-orange Martian canyon landscape,
 * Ares-1 Mars Colony Station with glowing dome shield, periodic supply pods,
 * Wave 1-2 Scout Drones & Stalker Tripods, and Wave 3 colossal Dreadnought Tripod Boss!
 */
export class MarsDefenseController {
  public readonly group = new THREE.Group();
  public readonly director = new WaveDirector();

  private readonly colony: MarsColonyRig;
  private readonly terrain: THREE.Mesh;
  private readonly horizonGlow: THREE.Sprite;

  private readonly drones: ActiveDrone[] = [];
  private readonly stalkers: ActiveStalker[] = [];
  private readonly bossRig: TripodRig;
  private bossBeamState: 'idle' | 'charging' | 'firing' = 'idle';
  private bossBeamTimer = 2.5;
  private bossChargeDamage = 0;
  private bossTargetsColony = false;
  private bossPlasmaTimer = 1.4;
  private readonly bossBeamTip = new THREE.Vector3();
  private readonly bossBeamStart = new THREE.Vector3();
  private readonly bossBeamEnd = new THREE.Vector3();

  private readonly supplyPod: SupplyPod;
  private supplyTimer = 16;

  private fireCooldown = 0;
  private fireSide: 'left' | 'right' = 'left';
  private trauma = 0;
  private hitMarkerTimer = 0;
  private lastWave: number = 0;

  private readonly camPos = new THREE.Vector3(0, 3.2, 12.6);
  private readonly camLook = new THREE.Vector3(0, 1.5, -60);
  private readonly scratchVec = new THREE.Vector3();
  private readonly colonyTargetPoint = new THREE.Vector3(0, -10.5, -72);

  constructor(
    mats: MaterialLibrary,
    private readonly pools: SharedVisualPools,
    private readonly sound: SoundEngine,
    private readonly callbacks: MarsDefenseCallbacks,
  ) {
    // 1. Mars Canyon Terrain Ground Plane (procedural vertex-displaced ridges)
    const terrGeo = new THREE.PlaneGeometry(360, 260, 48, 36);
    terrGeo.rotateX(-Math.PI / 2);
    const pos = terrGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      // Keep a flat basin around Ares-1 Colony at (0, -72)
      const distColony = Math.hypot(vx, vz + 72);
      const basinMask = Math.min(1, Math.max(0, (distColony - 24) / 38));
      const n = fbm3D(vx * 0.025, 0.5, vz * 0.025, 3, 613);
      const canyonWall = Math.abs(vx) > 48 ? (Math.abs(vx) - 48) * 0.24 : 0;
      const h = (n * 16 + canyonWall) * basinMask;
      pos.setY(i, h);
    }
    terrGeo.computeVertexNormals();
    const terrMat = new THREE.MeshStandardMaterial({
      color: 0xa64a2a,
      roughness: 0.94,
      metalness: 0.03,
      flatShading: true,
    });
    this.terrain = new THREE.Mesh(terrGeo, terrMat);
    this.terrain.position.set(0, -21, -70);
    this.group.add(this.terrain);

    // Smoky dusk-orange Martian sky glow
    this.horizonGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: mats.sprites.softGlow,
        color: 0xff8138,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.horizonGlow.position.set(0, 24, -195);
    this.horizonGlow.scale.set(290, 120, 1);
    this.group.add(this.horizonGlow);

    // 2. Ares-1 Mars Colony Station seated in Martian basin
    this.colony = buildMarsColony(mats);
    this.colony.root.position.set(0, -19.5, -72);
    this.group.add(this.colony.root);

    // 3. Scout Drones pool (8)
    for (let i = 0; i < 8; i++) {
      const rig = buildScoutDrone(mats);
      rig.root.visible = false;
      this.group.add(rig.root);
      this.drones.push({
        active: false,
        rig,
        x: 0,
        y: 0,
        z: -60,
        anchorX: 0,
        anchorY: 0,
        anchorZ: -55,
        phase: i * 1.1,
        hp: 30,
        fireTimer: 1.5,
      });
    }

    // 4. Stalker Tripods pool (2)
    for (let i = 0; i < 2; i++) {
      const rig = buildTripod(mats, 1.35);
      rig.root.visible = false;
      this.group.add(rig.root);
      this.group.add(rig.heatRayMesh);
      this.stalkers.push({
        active: false,
        rig,
        x: 0,
        y: -14,
        z: -74,
        anchorX: 0,
        hp: 180,
        maxHp: 180,
        beamState: 'idle',
        beamTimer: 3.2,
        chargeDamageTaken: 0,
        beamTargetColony: false,
        beamSweepStart: new THREE.Vector3(),
        beamSweepEnd: new THREE.Vector3(),
        beamCurrentTip: new THREE.Vector3(),
      });
    }

    // 5. Colossal Dreadnought Tripod Boss
    this.bossRig = buildTripod(mats, 3.0);
    this.bossRig.root.position.set(0, -15, -92);
    this.bossRig.root.visible = false;
    this.group.add(this.bossRig.root);
    this.group.add(this.bossRig.heatRayMesh);

    // 6. Mars Station Fuel Supply Pod
    const podGroup = new THREE.Group();
    const podRing = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.25, 8, 22), mats.fuelRingMat);
    podGroup.add(podRing);
    const podCore = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), mats.fuelCellMat);
    podGroup.add(podCore);
    podGroup.visible = false;
    this.group.add(podGroup);
    this.supplyPod = { active: false, mesh: podGroup, x: 0, y: 0, z: -120 };

    this.group.visible = false;
  }

  enter(
    camera: THREE.PerspectiveCamera,
    ship: StarfighterRig,
    physics: FlightPhysics,
    ctx: GameContext,
  ): void {
    this.group.visible = true;
    physics.reset();
    this.pools.clearDynamic();
    ctx.marsColonyHp = CAMPAIGN_CONFIG.marsColonyMaxHp;

    this.fireCooldown = 0;
    this.trauma = 0;
    this.supplyTimer = 16;
    this.supplyPod.active = false;
    this.supplyPod.mesh.visible = false;

    this.clearEnemies();
    this.director.startCampaign();
    this.lastWave = 0;
    this.spawnCurrentWave();

    ship.root.visible = true;
    ship.root.position.set(0, 0, 0);
    ship.root.rotation.set(0, 0, 0);

    this.camPos.set(0, 3.1, 12.6);
    camera.position.copy(this.camPos);
    camera.fov = 62;
    camera.updateProjectionMatrix();
  }

  private clearEnemies(): void {
    for (const d of this.drones) {
      d.active = false;
      d.rig.root.visible = false;
    }
    for (const s of this.stalkers) {
      s.active = false;
      s.rig.root.visible = false;
      s.rig.setHeatRay(false, null);
    }
    this.bossRig.root.visible = false;
    this.bossRig.setHeatRay(false, null);
    this.bossRig.setCharge(0);
    for (const idx of [0, 1, 2] as const) {
      this.bossRig.setSubOpticAlive(idx, true);
    }
  }

  private spawnCurrentWave(): void {
    if (this.lastWave === this.director.wave) return;
    this.lastWave = this.director.wave;

    if (this.director.wave === 1) {
      this.spawnDrones(6);
      this.activateStalker(0, 18);
      this.sound.playTripodHorn();
      this.callbacks.onComms(
        'ARES-1 MARS COLONY',
        'Wave 1 — Alien Stalker Tripod breaching our perimeter! Shoot its glowing orange eye to draw aggro and protect our dome!',
      );
    } else if (this.director.wave === 2) {
      this.spawnDrones(6);
      this.activateStalker(0, -24);
      this.activateStalker(1, 24);
      this.launchSupplyPod();
      this.sound.playTripodHorn();
      this.callbacks.onComms(
        'ARES-1 MARS COLONY',
        'Wave 2 — Pincer Tripod assault detected! Supply Pod launched into your flight lane.',
      );
    } else if (this.director.wave === 3) {
      for (const s of this.stalkers) {
        s.active = false;
        s.rig.root.visible = false;
        s.rig.setHeatRay(false, null);
      }
      this.spawnDrones(2);
      this.bossRig.root.visible = true;
      this.bossRig.root.position.set(0, -11, -90);
      this.bossBeamState = 'idle';
      this.bossBeamTimer = 3.0;
      this.bossChargeDamage = 0;
      this.bossRig.setCharge(0);
      for (const idx of [0, 1, 2] as const) {
        this.bossRig.setSubOpticAlive(idx, true);
      }
      this.launchSupplyPod();
      this.sound.playTripodHorn();
      this.callbacks.onComms(
        'ARES-1 COMMAND',
        'DREADNOUGHT TRIPOD ARRIVING! Destroy its 3 lower orange Sub-Optics first to expose the Cyclops Core!',
      );
    }
  }

  private spawnDrones(count: number): void {
    let spawned = 0;
    for (const d of this.drones) {
      if (d.active) continue;
      d.active = true;
      d.anchorX = -18 + (spawned % 4) * 12;
      d.anchorY = 3 + (spawned % 2) * 5.5;
      d.anchorZ = -48 - (spawned % 3) * 10;
      d.x = d.anchorX;
      d.y = d.anchorY + 12;
      d.z = -125;
      d.hp = 30;
      d.fireTimer = 1.2 + Math.random() * 1.4;
      d.rig.root.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private activateStalker(slot: number, anchorX: number): void {
    const s = this.stalkers[slot];
    if (!s) return;
    s.active = true;
    s.anchorX = anchorX;
    s.x = anchorX;
    s.y = -14;
    s.z = -76;
    s.hp = s.maxHp;
    s.beamState = 'idle';
    s.beamTimer = 2.6 + slot * 1.3;
    s.chargeDamageTaken = 0;
    s.rig.root.visible = true;
    s.rig.root.position.set(s.x, s.y, s.z);
    s.rig.setCharge(0);
    s.rig.setHeatRay(false, null);
  }

  private launchSupplyPod(): void {
    this.supplyPod.active = true;
    this.supplyPod.x = (Math.random() - 0.5) * 16;
    this.supplyPod.y = (Math.random() - 0.5) * 8;
    this.supplyPod.z = -115;
    this.supplyPod.mesh.visible = true;
  }

  fixedUpdate(
    dt: number,
    time: number,
    input: InputSnapshot,
    ctx: GameContext,
    physics: FlightPhysics,
    fuel: FuelSystem,
    slipstream: SlipstreamSystem,
    ship: StarfighterRig,
  ): 'running' | 'victory' | 'player_dead' {
    ctx.updateShieldRecharge(dt);

    // 1. Flight physics in expanded Mars Defense arena
    const startedRoll = physics.step(
      dt,
      input,
      { halfX: FLIGHT_CONFIG.marsHalfX, halfY: FLIGHT_CONFIG.marsHalfY },
      fuel.canRoll(),
    );
    if (startedRoll) {
      fuel.consumeRoll();
      this.sound.playBarrelRoll();
    }

    const isBoosting = input.boost && fuel.canBoost();
    slipstream.update(dt, fuel.isLimpMode);
    if (slipstream.multiplier > ctx.peakSlipstream) ctx.peakSlipstream = slipstream.multiplier;
    fuel.update(dt * 0.72, isBoosting, slipstream.tier, physics.isSurging);

    const fuelAlert = fuel.alertLevel;
    if (fuelAlert === 'low' || fuelAlert === 'critical') {
      this.sound.playLowFuelPulse(fuelAlert === 'critical');
    }

    // Periodic Ares-1 Fuel Supply Pod
    this.supplyTimer -= dt;
    if (!this.supplyPod.active && (this.supplyTimer <= 0 || fuel.ratio < 0.3)) {
      this.launchSupplyPod();
      this.supplyTimer = 21;
    }

    // Update ship
    ship.root.position.set(physics.x, physics.y, 0);
    const throttle = fuel.isLimpMode ? 0.4 : isBoosting ? 1.55 : 0.85;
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
    this.pools.updateStars(dt, 45);

    // Update Mars Colony Shield
    this.colony.update(dt, time, ctx.marsColonyHp / CAMPAIGN_CONFIG.marsColonyMaxHp);

    // Update Supply Pod
    if (this.supplyPod.active) {
      this.supplyPod.z += 42 * dt;
      this.supplyPod.mesh.position.set(this.supplyPod.x, this.supplyPod.y, this.supplyPod.z);
      this.supplyPod.mesh.rotation.z += dt * 1.8;

      if (Math.abs(this.supplyPod.z) < 4.8) {
        const dx = physics.x - this.supplyPod.x;
        const dy = physics.y - this.supplyPod.y;
        if (dx * dx + dy * dy <= 5.2 * 5.2) {
          this.supplyPod.active = false;
          this.supplyPod.mesh.visible = false;
          fuel.collectRing();
          physics.triggerSurge();
          this.sound.playFuelPickup(true);
          this.pools.spawnBurst(this.supplyPod.x, this.supplyPod.y, 0, 20, 0x3bf0d8, 18, 0.9);
          this.callbacks.onHitFeedback('fuel');
        }
      }
      if (this.supplyPod.z > 16) {
        this.supplyPod.active = false;
        this.supplyPod.mesh.visible = false;
      }
    }

    // 2. Gather aim-assist weak points
    const aimTargets: AimTarget[] = [];
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      if (d.active) aimTargets.push({ id: `md${i}`, position: d, radius: 2.0 });
    }
    for (let i = 0; i < this.stalkers.length; i++) {
      const s = this.stalkers[i];
      if (s.active) aimTargets.push({ id: `ms${i}`, position: s.rig.eyeWorldPos, radius: 3.4 });
    }
    if (this.director.boss.active && this.bossRig.root.visible) {
      if (this.director.boss.phase === 'sub_optics') {
        for (let i = 0; i < 3; i++) {
          if (this.director.boss.subOpticsHp[i] > 0) {
            aimTargets.push({
              id: `sub${i}`,
              position: this.bossRig.subOpticWorldPos[i],
              radius: 2.8,
            });
          }
        }
      } else if (this.director.boss.phase !== 'defeated') {
        aimTargets.push({ id: 'core', position: this.bossRig.eyeWorldPos, radius: 5.5 });
      }
    }

    const lockedTarget = findAimAssistTarget(
      { x: physics.x, y: physics.y, z: 0 },
      aimTargets,
      FLIGHT_CONFIG.aimConeRad * 1.35,
      190,
    );
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.callbacks.onReticleUpdate(lockedTarget !== null, this.hitMarkerTimer > 0);

    // 3. Fire Player Cannons
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (input.fire && this.fireCooldown <= 0) {
      this.fireCooldown = fuel.isLimpMode ? ctx.fireInterval * 1.3 : ctx.fireInterval;
      this.firePlayerLaser(ship, ctx, lockedTarget);
    }

    this.pools.updateDynamic(dt);

    const shipPos = { x: physics.x, y: physics.y, z: 0 };
    const shipWorld = this.scratchVec.set(physics.x, physics.y, 0);
    const shipRadius = 1.65;

    // 4. Update Scout Drones
    for (const d of this.drones) {
      if (!d.active) continue;
      d.z += (d.anchorZ - d.z) * Math.min(1, dt * 1.8);
      d.x = d.anchorX + Math.sin(time * 2.0 + d.phase) * 5.5;
      d.y = d.anchorY + Math.cos(time * 1.7 + d.phase) * 2.4;
      d.rig.root.position.set(d.x, d.y, d.z);
      d.rig.update(dt, time);

      d.fireTimer -= dt;
      if (d.fireTimer <= 0 && d.z > -95) {
        d.fireTimer = 1.85 + Math.random() * 1.1;
        const dx = physics.x - d.x;
        const dy = physics.y - d.y;
        const dz = -d.z;
        const len = Math.max(1, Math.hypot(dx, dy, dz));
        const spd = 72;
        this.pools.spawnLaser(false, d.x, d.y, d.z + 1.4, (dx / len) * spd, (dy / len) * spd, (dz / len) * spd, 12);
      }

      for (let li = 0; li < this.pools.lasers.length; li++) {
        const l = this.pools.lasers[li];
        if (!l.active || !l.isPlayer) continue;
        if (sphereIntersects(l, 0.9, d, 2.2)) {
          l.active = false;
          d.hp -= l.damage;
          this.hitMarkerTimer = 0.14;
          this.pools.spawnBurst(l.x, l.y, l.z, 7, 0xff7b1a, 18, 0.7);
          if (d.hp <= 0) {
            d.active = false;
            d.rig.root.visible = false;
            ctx.score += 200;
            this.sound.playExplosion(0.8);
            this.pools.spawnBurst(d.x, d.y, d.z, 22, 0xff7a14, 24, 1.2);
            if (this.director.onDroneDestroyed()) this.spawnCurrentWave();
          }
          break;
        }
      }
    }

    // 5. Update Stalker Tripods (Waves 1 & 2)
    for (const s of this.stalkers) {
      if (!s.active) continue;
      s.x = s.anchorX + Math.sin(time * 0.7 + s.anchorX) * 5.2;
      s.rig.root.position.set(s.x, s.y, s.z);
      s.rig.update(dt, time, 'mars_stride', s.beamTargetColony ? this.colonyTargetPoint : shipWorld);

      // Heat-ray AI state machine
      s.beamTimer -= dt;
      if (s.beamState === 'idle') {
        s.rig.setCharge(0);
        s.rig.setHeatRay(false, null);
        if (s.beamTimer <= 0) {
          s.beamState = 'charging';
          s.beamTimer = 1.6;
          s.chargeDamageTaken = 0;
          s.beamTargetColony = Math.random() < 0.48;
          s.beamSweepStart.set(physics.x - 7, physics.y - 2, 0);
          s.beamSweepEnd.set(physics.x + 7, physics.y + 2, 0);
          this.sound.playTripodHorn();
        }
      } else if (s.beamState === 'charging') {
        const c01 = 1 - Math.max(0, s.beamTimer) / 1.6;
        s.rig.setCharge(c01);
        const lockTarget = s.beamTargetColony ? this.colonyTargetPoint : shipWorld;
        // Thin warning laser line while charging
        s.rig.setHeatRay(true, lockTarget, 0.25 + c01 * 0.25);
        if (s.beamTimer <= 0) {
          s.beamState = 'firing';
          s.beamTimer = 1.15;
          this.sound.playHeatRayFire();
        }
      } else if (s.beamState === 'firing') {
        s.rig.setCharge(1.0);
        if (s.beamTargetColony) {
          s.rig.setHeatRay(true, this.colonyTargetPoint, 1.25);
          ctx.marsColonyHp = Math.max(0, ctx.marsColonyHp - 9.5 * dt);
          if (Math.random() < 0.35) {
            this.pools.spawnBurst(this.colonyTargetPoint.x + (Math.random() - 0.5) * 6, this.colonyTargetPoint.y + 3, this.colonyTargetPoint.z, 3, 0xff7b1a, 14, 0.8);
          }
          if (ctx.marsColonyHp <= 0) {
            ctx.defeatReason = 'colony';
            return 'player_dead';
          }
        } else {
          const sweepT = 1 - Math.max(0, s.beamTimer) / 1.15;
          s.beamCurrentTip.lerpVectors(s.beamSweepStart, s.beamSweepEnd, sweepT);
          s.rig.setHeatRay(true, s.beamCurrentTip, 1.25);
          if (
            !physics.isInvulnerable &&
            capsuleIntersectsSphere(s.rig.eyeWorldPos, s.beamCurrentTip, 1.15, shipPos, shipRadius)
          ) {
            const hitRes = ctx.applyDamage(24 * dt * 2.5);
            slipstream.onHit(hitRes.shieldAbsorbedOnly);
            this.trauma = Math.min(1, this.trauma + 0.35);
            this.callbacks.onHitFeedback('damage');
            if (hitRes.destroyed) {
              ctx.defeatReason = 'hull';
              return 'player_dead';
            }
          }
        }
        if (s.beamTimer <= 0) {
          s.beamState = 'idle';
          s.beamTimer = 3.2;
          s.rig.setHeatRay(false, null);
        }
      }

      // Check player lasers hitting Stalker dome / Cyclops eye
      for (let li = 0; li < this.pools.lasers.length; li++) {
        const l = this.pools.lasers[li];
        if (!l.active || !l.isPlayer) continue;
        const hitEye = sphereIntersects(l, 0.9, s.rig.eyeWorldPos, 3.6);
        const hitDome = !hitEye && sphereIntersects(l, 0.9, { x: s.x, y: s.y + 8.5, z: s.z }, 5.8);
        if (hitEye || hitDome) {
          l.active = false;
          const dmg = hitEye ? l.damage * 1.45 : l.damage * 0.75;
          s.hp -= dmg;
          s.rig.setHitFlash(0.8);
          this.hitMarkerTimer = 0.14;
          this.pools.spawnBurst(l.x, l.y, l.z, 8, 0xff9b38, 18, 0.8);

          if (s.beamState === 'charging' && hitEye) {
            s.chargeDamageTaken += dmg;
            if (s.chargeDamageTaken >= 55) {
              s.beamState = 'idle';
              s.beamTimer = 3.4;
              s.rig.setCharge(0);
              s.rig.setHeatRay(false, null);
              ctx.score += 120;
            }
          }

          if (s.hp <= 0) {
            s.active = false;
            s.rig.root.visible = false;
            s.rig.setHeatRay(false, null);
            ctx.score += 650;
            this.sound.playExplosion(1.3);
            this.pools.spawnBurst(s.x, s.y + 8, s.z, 40, 0xff7a14, 34, 1.8);
            if (this.director.onStalkerDestroyed()) this.spawnCurrentWave();
          }
          break;
        }
      }
    }

    // 6. Update Colossal Dreadnought Tripod Boss (Wave 3)
    if (this.director.boss.active && this.bossRig.root.visible) {
      const bossX = Math.sin(time * 0.45) * 9.5;
      this.bossRig.root.position.set(bossX, -11, -90);
      this.bossRig.update(dt, time, 'mars_stride', this.bossTargetsColony ? this.colonyTargetPoint : shipWorld);

      // Periodic plasma volleys from sub-optics
      this.bossPlasmaTimer -= dt;
      if (this.bossPlasmaTimer <= 0) {
        this.bossPlasmaTimer = this.director.boss.phase === 'overdrive' ? 1.1 : 1.7;
        const origin = this.bossRig.eyeWorldPos;
        for (const offset of [-4, 0, 4]) {
          const dx = physics.x + offset - origin.x;
          const dy = physics.y - origin.y;
          const dz = -origin.z;
          const len = Math.max(1, Math.hypot(dx, dy, dz));
          this.pools.spawnLaser(false, origin.x, origin.y, origin.z + 2, (dx / len) * 68, (dy / len) * 68, (dz / len) * 68, 13);
        }
      }

      // Boss Heat-Ray Telegraph & Sweep
      this.bossBeamTimer -= dt;
      if (this.bossBeamState === 'idle') {
        this.bossRig.setCharge(0);
        this.bossRig.setHeatRay(false, null);
        if (this.bossBeamTimer <= 0) {
          this.bossBeamState = 'charging';
          this.bossBeamTimer = this.director.boss.phase === 'overdrive' ? 1.55 : 1.75;
          this.bossChargeDamage = 0;
          this.bossTargetsColony =
            this.director.boss.phase === 'overdrive' || Math.random() < 0.45;
          const dir = Math.random() < 0.5 ? 1 : -1;
          this.bossBeamStart.set(-18 * dir, physics.y - 3, 0);
          this.bossBeamEnd.set(18 * dir, physics.y + 3, 0);
          this.sound.playTripodHorn();
          if (this.bossTargetsColony && this.director.boss.phase !== 'sub_optics') {
            this.callbacks.onComms(
              'ARES-1 ALERT',
              'Dreadnought charging Cyclops Heat-Ray on Mars Station! Shoot the glowing eye now to interrupt!',
            );
          }
        }
      } else if (this.bossBeamState === 'charging') {
        const dur = this.director.boss.phase === 'overdrive' ? 1.55 : 1.75;
        const c01 = 1 - Math.max(0, this.bossBeamTimer) / dur;
        this.bossRig.setCharge(c01);
        this.bossRig.setHeatRay(
          true,
          this.bossTargetsColony ? this.colonyTargetPoint : this.bossBeamStart,
          0.25 + c01 * 0.3,
        );
        if (this.bossBeamTimer <= 0) {
          this.bossBeamState = 'firing';
          this.bossBeamTimer = 1.4;
          this.sound.playHeatRayFire();
        }
      } else if (this.bossBeamState === 'firing') {
        this.bossRig.setCharge(1.0);
        if (this.bossTargetsColony) {
          this.bossRig.setHeatRay(true, this.colonyTargetPoint, 1.5);
          ctx.marsColonyHp = Math.max(0, ctx.marsColonyHp - 11.5 * dt);
          if (Math.random() < 0.45) {
            this.pools.spawnBurst(this.colonyTargetPoint.x + (Math.random() - 0.5) * 9, this.colonyTargetPoint.y + 4, this.colonyTargetPoint.z, 4, 0xff7a14, 18, 1.1);
          }
          if (ctx.marsColonyHp <= 0) {
            ctx.defeatReason = 'colony';
            return 'player_dead';
          }
        } else {
          const sweepT = 1 - Math.max(0, this.bossBeamTimer) / 1.4;
          this.bossBeamTip.lerpVectors(this.bossBeamStart, this.bossBeamEnd, sweepT);
          this.bossRig.setHeatRay(true, this.bossBeamTip, 1.45);
          if (
            !physics.isInvulnerable &&
            capsuleIntersectsSphere(this.bossRig.eyeWorldPos, this.bossBeamTip, 1.45, shipPos, shipRadius)
          ) {
            const hitRes = ctx.applyDamage(28 * dt * 2.4);
            slipstream.onHit(hitRes.shieldAbsorbedOnly);
            this.trauma = Math.min(1, this.trauma + 0.45);
            this.callbacks.onHitFeedback('damage');
            if (hitRes.destroyed) {
              ctx.defeatReason = 'hull';
              return 'player_dead';
            }
          }
        }

        if (this.bossBeamTimer <= 0) {
          this.bossBeamState = 'idle';
          this.bossBeamTimer = this.director.boss.phase === 'overdrive' ? 2.4 : 3.3;
          this.bossRig.setHeatRay(false, null);
        }
      }

      // Check player lasers hitting Boss weak points
      for (let li = 0; li < this.pools.lasers.length; li++) {
        const l = this.pools.lasers[li];
        if (!l.active || !l.isPlayer) continue;

        if (this.director.boss.phase === 'sub_optics') {
          let hitSub = false;
          for (const idx of [0, 1, 2] as const) {
            if (this.director.boss.subOpticsHp[idx] <= 0) continue;
            if (sphereIntersects(l, 1.0, this.bossRig.subOpticWorldPos[idx], 3.4)) {
              l.active = false;
              hitSub = true;
              this.hitMarkerTimer = 0.16;
              this.bossRig.setHitFlash(0.6);
              const res = this.director.damageBossSubOptic(idx, l.damage);
              this.pools.spawnBurst(l.x, l.y, l.z, 9, 0xffaa38, 22, 0.9);
              if (res.destroyed) {
                this.bossRig.setSubOpticAlive(idx, false);
                this.sound.playExplosion(1.1);
                this.pools.spawnBurst(
                  this.bossRig.subOpticWorldPos[idx].x,
                  this.bossRig.subOpticWorldPos[idx].y,
                  this.bossRig.subOpticWorldPos[idx].z,
                  28,
                  0xff7a14,
                  28,
                  1.5,
                );
                ctx.score += 400;
              }
              if (res.phaseChanged) {
                this.sound.playTripodHorn();
                this.callbacks.onComms(
                  'ARES-1 COMMAND',
                  'All 3 Sub-Optics destroyed! The central Cyclops Core is exposed — focus fire on the main eye!',
                );
              }
              break;
            }
          }
          if (!hitSub && sphereIntersects(l, 1.0, this.bossRig.eyeWorldPos, 5.5)) {
            // Armored ricochet spark in Phase 1
            l.active = false;
            this.pools.spawnBurst(l.x, l.y, l.z, 5, 0x8fa8c2, 16, 0.5);
          }
        } else if (this.director.boss.phase !== 'defeated') {
          if (sphereIntersects(l, 1.1, this.bossRig.eyeWorldPos, 6.2)) {
            l.active = false;
            this.hitMarkerTimer = 0.16;
            this.bossRig.setHitFlash(0.95);
            const charging = this.bossBeamState === 'charging';
            const res = this.director.damageBossCore(l.damage, charging);
            this.pools.spawnBurst(l.x, l.y, l.z, 10, 0xffd266, 24, 1.0);

            if (charging) {
              this.bossChargeDamage += res.effectiveDamage;
              if (this.bossChargeDamage >= 65) {
                this.bossBeamState = 'idle';
                this.bossBeamTimer = 3.2;
                this.bossRig.setCharge(0);
                this.bossRig.setHeatRay(false, null);
                ctx.score += 250;
                this.callbacks.onComms('ARES-1 COMMAND', 'Heat-Ray interrupted! Keep hammering the core!');
              }
            }

            if (res.spawnSupportDrones) {
              this.spawnDrones(3);
            }
            if (res.enteredOverdrive) {
              this.sound.playTripodHorn();
              this.callbacks.onComms('ARES-1 COMMAND', 'Dreadnought entering Overdrive! Finish it before it breaches the dome!');
            }
            if (res.defeated) {
              this.bossRig.setHeatRay(false, null);
              this.bossRig.root.visible = false;
              ctx.score += 2500;
              this.sound.playExplosion(1.8);
              this.sound.playVictoryFanfare();
              this.pools.spawnBurst(bossX, 4, -92, 90, 0xff9a2e, 46, 2.6);
              return 'victory';
            }
          }
        }
      }
    }

    // 7. Enemy Lasers hitting player
    if (!physics.isInvulnerable) {
      for (let li = 0; li < this.pools.lasers.length; li++) {
        const l = this.pools.lasers[li];
        if (!l.active || l.isPlayer) continue;
        if (sphereIntersects(l, 0.85, shipPos, shipRadius)) {
          l.active = false;
          const hitRes = ctx.applyDamage(l.damage);
          slipstream.onHit(hitRes.shieldAbsorbedOnly);
          this.trauma = Math.min(1, this.trauma + 0.5);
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

    return 'running';
  }

  updateCamera(
    dt: number,
    camera: THREE.PerspectiveCamera,
    physics: FlightPhysics,
    boosting: boolean,
  ): void {
    const targetX = physics.x * 0.6;
    const targetY = physics.y * 0.55 + 3.0;
    const targetZ = 12.6;
    const follow = 1 - Math.exp(-6.5 * dt);
    this.camPos.x += (targetX - this.camPos.x) * follow;
    this.camPos.y += (targetY - this.camPos.y) * follow;
    this.camPos.z += (targetZ - this.camPos.z) * follow;

    this.trauma = Math.max(0, this.trauma - dt * 2.5);
    const shake = this.trauma * this.trauma * 0.7;
    camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shake,
      this.camPos.y + (Math.random() - 0.5) * shake,
      this.camPos.z,
    );

    this.camLook.set(physics.x * 0.7, physics.y * 0.6 + 0.8, -68);
    camera.lookAt(this.camLook);
    camera.rotation.z += physics.roll * 0.18;

    const targetFov = boosting ? 72 : 62;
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
    this.sound.playLaser(ctx.selectedUpgrade === 'overcharge');

    const speed = 225;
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
      const dx = ship.root.position.x - this.scratchVec.x;
      const dy = ship.root.position.y - this.scratchVec.y;
      const dz = -75 - this.scratchVec.z;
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

  exit(): void {
    this.group.visible = false;
    this.clearEnemies();
    this.supplyPod.active = false;
    this.supplyPod.mesh.visible = false;
    this.pools.clearDynamic();
  }
}
