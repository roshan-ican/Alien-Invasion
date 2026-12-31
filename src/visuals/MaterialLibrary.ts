import * as THREE from 'three';
import { getLiveryById, LiveryId, ShipLivery } from '../core/Config';
import { createHullTextures, HullTextureSet } from './textures/HullTextureGen';
import { createSpriteTextures, SpriteTextures } from './textures/SpriteAtlasGen';
import { createThrusterPlumeMaterial } from './shaders/GameShaders';

export class MaterialLibrary {
  public readonly hullTextures: HullTextureSet;
  public readonly sprites: SpriteTextures;
  public readonly envMap: THREE.Texture;

  // Starfighter shared materials (mutated live when user switches jet color/livery)
  public readonly shipPrimary: THREE.MeshStandardMaterial;
  public readonly shipSecondary: THREE.MeshStandardMaterial;
  public readonly shipAccent: THREE.MeshStandardMaterial;
  public readonly shipCanopy: THREE.MeshPhysicalMaterial;
  public readonly shipTruss: THREE.MeshStandardMaterial;
  public readonly shipPlumeMat: THREE.ShaderMaterial;
  public readonly playerLaserMat: THREE.MeshBasicMaterial;
  public readonly enemyLaserMat: THREE.MeshBasicMaterial;

  // Tripod & Drone shared materials
  public readonly tripodDome: THREE.MeshStandardMaterial;
  public readonly tripodLeg: THREE.MeshStandardMaterial;
  public readonly tripodTendril: THREE.MeshStandardMaterial;

  // Station & Asteroid materials
  public readonly stationWhite: THREE.MeshStandardMaterial;
  public readonly stationDark: THREE.MeshStandardMaterial;
  public readonly stationSolar: THREE.MeshStandardMaterial;
  public readonly asteroidMat: THREE.MeshStandardMaterial;
  public readonly fuelRingMat: THREE.MeshBasicMaterial;
  public readonly fuelCellMat: THREE.MeshStandardMaterial;

  public currentLivery: ShipLivery;

  constructor(renderer: THREE.WebGLRenderer, initialLivery: LiveryId, anisotropy = 4) {
    this.hullTextures = createHullTextures(anisotropy);
    this.sprites = createSpriteTextures();
    this.envMap = this.buildProceduralSpaceEnvMap(renderer);
    this.currentLivery = getLiveryById(initialLivery);

    this.shipPrimary = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.currentLivery.primaryHex),
      metalness: 0.62,
      roughness: 0.38,
      map: this.hullTextures.starfighterMap,
      bumpMap: this.hullTextures.starfighterBump,
      bumpScale: 0.018,
      envMap: this.envMap,
      envMapIntensity: 1.15,
    });

    this.shipSecondary = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.currentLivery.secondaryHex),
      metalness: 0.56,
      roughness: 0.44,
      map: this.hullTextures.starfighterMap,
      envMap: this.envMap,
      envMapIntensity: 1.0,
    });

    this.shipAccent = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.currentLivery.accentHex),
      metalness: 0.28,
      roughness: 0.32,
      emissive: new THREE.Color(this.currentLivery.accentHex),
      emissiveIntensity: 0.16,
      envMap: this.envMap,
      envMapIntensity: 0.9,
    });

    this.shipCanopy = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(this.currentLivery.canopyHex),
      metalness: 0.85,
      roughness: 0.12,
      clearcoat: 0.6,
      clearcoatRoughness: 0.12,
      emissive: new THREE.Color(this.currentLivery.canopyHex),
      emissiveIntensity: 0.28,
      envMap: this.envMap,
      envMapIntensity: 1.5,
    });

    this.shipTruss = new THREE.MeshStandardMaterial({
      color: 0x151922,
      metalness: 0.82,
      roughness: 0.48,
      envMap: this.envMap,
      envMapIntensity: 0.9,
    });

    this.shipPlumeMat = createThrusterPlumeMaterial(
      this.currentLivery.plumeInnerHex,
      this.currentLivery.plumeOuterHex,
    );

    this.playerLaserMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.currentLivery.laserHex),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.enemyLaserMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff6a1a'),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.tripodDome = new THREE.MeshStandardMaterial({
      color: 0x8d97a4,
      metalness: 0.62,
      roughness: 0.36,
      map: this.hullTextures.tripodMap,
      bumpMap: this.hullTextures.tripodBump,
      bumpScale: 0.036,
      envMap: this.envMap,
      envMapIntensity: 1.45,
    });

    this.tripodLeg = new THREE.MeshStandardMaterial({
      color: 0x3b4350,
      metalness: 0.65,
      roughness: 0.44,
      envMap: this.envMap,
      envMapIntensity: 1.25,
    });

    this.tripodTendril = new THREE.MeshStandardMaterial({
      color: 0x2a2f38,
      metalness: 0.65,
      roughness: 0.45,
      emissive: 0x993500,
      emissiveIntensity: 0.32,
    });

    this.stationWhite = new THREE.MeshStandardMaterial({
      color: 0xdce2eb,
      metalness: 0.35,
      roughness: 0.48,
      map: this.hullTextures.stationMap,
      envMap: this.envMap,
      envMapIntensity: 0.9,
    });

    this.stationDark = new THREE.MeshStandardMaterial({
      color: 0x262f3d,
      metalness: 0.72,
      roughness: 0.42,
      envMap: this.envMap,
      envMapIntensity: 1.0,
    });

    this.stationSolar = new THREE.MeshStandardMaterial({
      color: 0x16396b,
      metalness: 0.85,
      roughness: 0.2,
      emissive: 0x0b2247,
      emissiveIntensity: 0.35,
      envMap: this.envMap,
      envMapIntensity: 1.4,
    });

    this.asteroidMat = new THREE.MeshStandardMaterial({
      color: 0x7b7570,
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true,
    });

    this.fuelRingMat = new THREE.MeshBasicMaterial({
      color: 0x3bf0d8,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.fuelCellMat = new THREE.MeshStandardMaterial({
      color: 0x2df5c8,
      emissive: 0x18c4a0,
      emissiveIntensity: 0.85,
      metalness: 0.3,
      roughness: 0.25,
    });
  }

  /**
   * Live-update all starfighter hull, accent, canopy, thruster, and laser colors.
   */
  applyLivery(id: LiveryId): ShipLivery {
    const liv = getLiveryById(id);
    this.currentLivery = liv;

    this.shipPrimary.color.set(liv.primaryHex);
    this.shipSecondary.color.set(liv.secondaryHex);
    this.shipAccent.color.set(liv.accentHex);
    this.shipAccent.emissive.set(liv.accentHex);
    this.shipCanopy.color.set(liv.canopyHex);
    this.shipCanopy.emissive.set(liv.canopyHex);
    this.shipPlumeMat.uniforms.uInnerColor.value.set(liv.plumeInnerHex);
    this.shipPlumeMat.uniforms.uOuterColor.value.set(liv.plumeOuterHex);
    this.playerLaserMat.color.set(liv.laserHex);

    return liv;
  }

  private buildProceduralSpaceEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0b111d);

    // Overhead warm solar highlight dome
    const sunSpot = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff0d4 }),
    );
    sunSpot.position.set(8, 6, 8);
    envScene.add(sunSpot);

    // Cool planetary rim bounce
    const coolBounce = new THREE.Mesh(
      new THREE.SphereGeometry(4.0, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x26548c }),
    );
    coolBounce.position.set(-9, -4, 4);
    envScene.add(coolBounce);

    // Warm Martian/horizon rim accent
    const warmBounce = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x7d361d }),
    );
    warmBounce.position.set(4, -7, -6);
    envScene.add(warmBounce);

    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  }
}
