import * as THREE from 'three';
import { MaterialLibrary } from '../visuals/MaterialLibrary';
import { mulberry32 } from '../visuals/textures/NoiseUtils';

export interface LaserBolt {
  active: boolean;
  isPlayer: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
}

export interface ParticleItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

/**
 * High-performance GPU-instanced pools (zero per-frame heap allocations) for:
 * - Starfield (Points)
 * - Player & Enemy Laser Bolts (2 InstancedMeshes)
 * - Additive Sparks / Explosions (1 InstancedMesh)
 */
export class SharedVisualPools {
  public readonly starfield: THREE.Points;
  public readonly playerLaserMesh: THREE.InstancedMesh;
  public readonly enemyLaserMesh: THREE.InstancedMesh;
  public readonly particleMesh: THREE.InstancedMesh;

  public readonly lasers: LaserBolt[] = [];
  private readonly particles: ParticleItem[] = [];
  private readonly maxPlayerLasers = 120;
  private readonly maxEnemyLasers = 100;
  private readonly maxParticles = 520;

  private readonly dummy = new THREE.Object3D();
  private readonly zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly starPositions: Float32Array;
  private readonly starCount: number;

  constructor(mats: MaterialLibrary, starCount = 3500) {
    this.starCount = starCount;

    // 1. Starfield Points
    const rand = mulberry32(8088);
    this.starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const c = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      const spread = 240;
      this.starPositions[i * 3] = (rand() - 0.5) * spread * 2;
      this.starPositions[i * 3 + 1] = (rand() - 0.5) * spread * 1.4;
      this.starPositions[i * 3 + 2] = -rand() * 520 + 60;

      const temp = rand();
      if (temp < 0.25) c.setHex(0xb8dcff);
      else if (temp < 0.45) c.setHex(0xffe4bd);
      else c.setHex(0xf4f7ff);
      starColors[i * 3] = c.r;
      starColors[i * 3 + 1] = c.g;
      starColors[i * 3 + 2] = c.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(this.starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

    const starMat = new THREE.PointsMaterial({
      size: 1.75,
      map: mats.sprites.softGlow,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      depthWrite: false,
    });
    this.starfield = new THREE.Points(starGeo, starMat);
    this.starfield.frustumCulled = false;

    // 2. Lasers
    const boltGeo = new THREE.BoxGeometry(0.16, 0.16, 3.2);
    this.playerLaserMesh = new THREE.InstancedMesh(boltGeo, mats.playerLaserMat, this.maxPlayerLasers);
    this.playerLaserMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.playerLaserMesh.frustumCulled = false;

    const eBoltGeo = new THREE.BoxGeometry(0.28, 0.28, 2.8);
    this.enemyLaserMesh = new THREE.InstancedMesh(eBoltGeo, mats.enemyLaserMat, this.maxEnemyLasers);
    this.enemyLaserMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.enemyLaserMesh.frustumCulled = false;

    for (let i = 0; i < this.maxPlayerLasers + this.maxEnemyLasers; i++) {
      this.lasers.push({
        active: false,
        isPlayer: i < this.maxPlayerLasers,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        damage: 0,
        life: 0,
      });
    }

    // 3. Particles
    const partGeo = new THREE.OctahedronGeometry(0.45, 0);
    const partMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, this.maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 1,
        life: 0,
        maxLife: 1,
        color: new THREE.Color(0xffffff),
      });
      this.particleMesh.setMatrixAt(i, this.zeroMat);
      this.particleMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    this.clearDynamic();
  }

  attachTo(scene: THREE.Scene): void {
    scene.add(this.starfield);
    scene.add(this.playerLaserMesh);
    scene.add(this.enemyLaserMesh);
    scene.add(this.particleMesh);
  }

  clearDynamic(): void {
    for (const l of this.lasers) l.active = false;
    for (const p of this.particles) p.active = false;
    for (let i = 0; i < this.maxPlayerLasers; i++) this.playerLaserMesh.setMatrixAt(i, this.zeroMat);
    for (let i = 0; i < this.maxEnemyLasers; i++) this.enemyLaserMesh.setMatrixAt(i, this.zeroMat);
    for (let i = 0; i < this.maxParticles; i++) this.particleMesh.setMatrixAt(i, this.zeroMat);
    this.playerLaserMesh.instanceMatrix.needsUpdate = true;
    this.enemyLaserMesh.instanceMatrix.needsUpdate = true;
    this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  spawnLaser(
    isPlayer: boolean,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    damage: number,
  ): void {
    const start = isPlayer ? 0 : this.maxPlayerLasers;
    const end = isPlayer ? this.maxPlayerLasers : this.lasers.length;
    for (let i = start; i < end; i++) {
      const l = this.lasers[i];
      if (!l.active) {
        l.active = true;
        l.isPlayer = isPlayer;
        l.x = x;
        l.y = y;
        l.z = z;
        l.vx = vx;
        l.vy = vy;
        l.vz = vz;
        l.damage = damage;
        l.life = isPlayer ? 1.35 : 2.6;
        return;
      }
    }
  }

  spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 24,
    scale = 1.0,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = speed * (0.35 + Math.random() * 0.85);
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = Math.sin(phi) * Math.cos(theta) * spd;
        p.vy = Math.sin(phi) * Math.sin(theta) * spd;
        p.vz = Math.cos(phi) * spd;
        p.scale = scale * (0.45 + Math.random() * 0.9);
        p.maxLife = 0.32 + Math.random() * 0.45;
        p.life = p.maxLife;
        p.color.setHex(colorHex);
        spawned++;
      }
    }
  }

  updateStars(dt: number, forwardSpeed: number): void {
    if (forwardSpeed <= 0.1) return;
    const posAttr = this.starfield.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const dz = forwardSpeed * 0.55 * dt;

    for (let i = 0; i < this.starCount; i++) {
      const iz = i * 3 + 2;
      arr[iz] += dz;
      if (arr[iz] > 60) {
        arr[iz] -= 520;
      }
    }
    posAttr.needsUpdate = true;
  }

  updateDynamic(dt: number): void {
    // Lasers
    let pIdx = 0;
    let eIdx = 0;
    for (let i = 0; i < this.lasers.length; i++) {
      const l = this.lasers[i];
      if (l.isPlayer) {
        if (l.active) {
          l.x += l.vx * dt;
          l.y += l.vy * dt;
          l.z += l.vz * dt;
          l.life -= dt;
          if (l.life <= 0 || l.z < -260 || l.z > 40) {
            l.active = false;
            this.playerLaserMesh.setMatrixAt(pIdx, this.zeroMat);
          } else {
            this.dummy.position.set(l.x, l.y, l.z);
            this.dummy.rotation.set(0, 0, 0);
            this.dummy.scale.set(1, 1, 1);
            this.dummy.updateMatrix();
            this.playerLaserMesh.setMatrixAt(pIdx, this.dummy.matrix);
          }
        } else {
          this.playerLaserMesh.setMatrixAt(pIdx, this.zeroMat);
        }
        pIdx++;
      } else {
        if (l.active) {
          l.x += l.vx * dt;
          l.y += l.vy * dt;
          l.z += l.vz * dt;
          l.life -= dt;
          if (l.life <= 0 || l.z > 30 || l.z < -240) {
            l.active = false;
            this.enemyLaserMesh.setMatrixAt(eIdx, this.zeroMat);
          } else {
            this.dummy.position.set(l.x, l.y, l.z);
            this.dummy.rotation.set(0, 0, 0);
            this.dummy.scale.set(1, 1, 1);
            this.dummy.updateMatrix();
            this.enemyLaserMesh.setMatrixAt(eIdx, this.dummy.matrix);
          }
        } else {
          this.enemyLaserMesh.setMatrixAt(eIdx, this.zeroMat);
        }
        eIdx++;
      }
    }
    this.playerLaserMesh.instanceMatrix.needsUpdate = true;
    this.enemyLaserMesh.instanceMatrix.needsUpdate = true;

    // Particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.active) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= Math.exp(-2.2 * dt);
        p.vy *= Math.exp(-2.2 * dt);
        p.vz *= Math.exp(-2.2 * dt);
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          this.particleMesh.setMatrixAt(i, this.zeroMat);
        } else {
          const frac = p.life / p.maxLife;
          const s = p.scale * frac;
          this.dummy.position.set(p.x, p.y, p.z);
          this.dummy.rotation.set(p.life * 6, p.life * 4, 0);
          this.dummy.scale.set(s, s, s);
          this.dummy.updateMatrix();
          this.particleMesh.setMatrixAt(i, this.dummy.matrix);
          this.particleMesh.setColorAt(i, p.color);
        }
      } else {
        this.particleMesh.setMatrixAt(i, this.zeroMat);
      }
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }
}

export function createAsteroidGeometry(seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 1);
  const pos = geo.attributes.position;
  const rand = mulberry32(seed);
  // Deterministic vertex bucket map so shared vertices stay watertight
  const offsets = new Map<string, number>();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const key = `${Math.round(vx * 100)},${Math.round(vy * 100)},${Math.round(vz * 100)}`;
    let s = offsets.get(key);
    if (s === undefined) {
      s = 0.72 + rand() * 0.56;
      offsets.set(key, s);
    }
    pos.setXYZ(i, vx * s, vy * s * 0.88, vz * s);
  }
  geo.computeVertexNormals();
  return geo;
}
