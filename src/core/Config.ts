export type QualityPreset = 'low' | 'balanced' | 'high';

export type UpgradeId = 'overcharge' | 'fuel' | 'shield';

export type LiveryId =
  | 'obsidian-crimson'
  | 'valkyrie-orange'
  | 'cobalt-ghost'
  | 'polar-gold'
  | 'venom-emerald';

export interface ShipLivery {
  id: LiveryId;
  name: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  canopyHex: string;
  plumeInnerHex: string;
  plumeOuterHex: string;
  laserHex: string;
  swatchPrimary: string;
  swatchAccent: string;
}

/**
 * Starfighter liveries — defaults to Obsidian Crimson (Black & Red) per user preference.
 */
export const SHIP_LIVERIES: readonly ShipLivery[] = [
  {
    id: 'obsidian-crimson',
    name: 'OBSIDIAN CRIMSON',
    primaryHex: '#12151c',
    secondaryHex: '#202530',
    accentHex: '#e62636',
    canopyHex: '#ff5247',
    plumeInnerHex: '#ffd1cc',
    plumeOuterHex: '#ff2b3a',
    laserHex: '#ff3b4a',
    swatchPrimary: '#12151c',
    swatchAccent: '#e62636',
  },
  {
    id: 'valkyrie-orange',
    name: 'VALKYRIE ORANGE',
    primaryHex: '#1e2736',
    secondaryHex: '#2c3748',
    accentHex: '#eb6b24',
    canopyHex: '#f5a623',
    plumeInnerHex: '#7ce8ff',
    plumeOuterHex: '#ff7b1a',
    laserHex: '#5ce1e6',
    swatchPrimary: '#1e2736',
    swatchAccent: '#eb6b24',
  },
  {
    id: 'cobalt-ghost',
    name: 'COBALT GHOST',
    primaryHex: '#18212d',
    secondaryHex: '#283649',
    accentHex: '#35d0e8',
    canopyHex: '#7be8ff',
    plumeInnerHex: '#e0fbff',
    plumeOuterHex: '#1ea8ff',
    laserHex: '#4ef0ff',
    swatchPrimary: '#18212d',
    swatchAccent: '#35d0e8',
  },
  {
    id: 'polar-gold',
    name: 'POLAR GOLD',
    primaryHex: '#d9dee6',
    secondaryHex: '#8d99ab',
    accentHex: '#f0b12b',
    canopyHex: '#ffb938',
    plumeInnerHex: '#fff4cc',
    plumeOuterHex: '#ff9c1a',
    laserHex: '#ffd15c',
    swatchPrimary: '#d9dee6',
    swatchAccent: '#f0b12b',
  },
  {
    id: 'venom-emerald',
    name: 'VENOM EMERALD',
    primaryHex: '#161b1d',
    secondaryHex: '#252f31',
    accentHex: '#23d481',
    canopyHex: '#63f0aa',
    plumeInnerHex: '#d6ffea',
    plumeOuterHex: '#18c973',
    laserHex: '#3bff9c',
    swatchPrimary: '#161b1d',
    swatchAccent: '#23d481',
  },
] as const;

export const DEFAULT_LIVERY_ID: LiveryId = 'obsidian-crimson';

export function getLiveryById(id: string | null | undefined): ShipLivery {
  return SHIP_LIVERIES.find((l) => l.id === id) ?? SHIP_LIVERIES[0];
}

export interface QualitySpec {
  dprCap: number;
  planetTexW: number;
  planetTexH: number;
  anisotropy: number;
  starCount: number;
  nebulaCount: number;
  asteroidCount: number;
  particleCount: number;
  earthNightLights: boolean;
  earthAnimatedClouds: boolean;
  clearcoatCanopy: boolean;
}

export const QUALITY_SPECS: Record<QualityPreset, QualitySpec> = {
  low: {
    dprCap: 1.0,
    planetTexW: 512,
    planetTexH: 256,
    anisotropy: 1,
    starCount: 1500,
    nebulaCount: 8,
    asteroidCount: 120,
    particleCount: 260,
    earthNightLights: false,
    earthAnimatedClouds: false,
    clearcoatCanopy: false,
  },
  balanced: {
    dprCap: 1.5,
    planetTexW: 1024,
    planetTexH: 512,
    anisotropy: 4,
    starCount: 3500,
    nebulaCount: 14,
    asteroidCount: 220,
    particleCount: 560,
    earthNightLights: true,
    earthAnimatedClouds: true,
    clearcoatCanopy: false,
  },
  high: {
    dprCap: 2.0,
    planetTexW: 1536,
    planetTexH: 768,
    anisotropy: 8,
    starCount: 5500,
    nebulaCount: 20,
    asteroidCount: 340,
    particleCount: 900,
    earthNightLights: true,
    earthAnimatedClouds: true,
    clearcoatCanopy: true,
  },
};

export const FLIGHT_CONFIG = {
  corridorHalfX: 18,
  corridorHalfY: 10,
  marsHalfX: 22,
  marsHalfY: 12,
  softMargin: 2.0,
  maxVx: 26,
  maxVy: 18,
  accelX: 125,
  accelY: 95,
  dragRate: 7.5,
  maxRoll: 0.62,
  maxPitch: 0.32,
  maxYaw: 0.16,
  rollDuration: 0.48,
  rollIFrameStart: 0.04,
  rollIFrameEnd: 0.36,
  rollImpulse: 23,
  rollCooldown: 1.1,
  rollFuelCost: 4.0,
  baseForwardSpeed: 140,
  boostSpeedMult: 1.35,
  limpSpeedMult: 0.6,
  staggerSpeedMult: 0.65,
  staggerDuration: 1.4,
  surgeSpeedMult: 1.2,
  surgeDuration: 1.5,
  aimConeRad: (4.5 * Math.PI) / 180,
} as const;

export const CAMPAIGN_CONFIG = {
  earthToMoonDist: 12000,
  earthToMoonKm: 384400,
  moonToMarsDist: 9500,
  moonToMarsKm: 225000000,
  baseHullMax: 100,
  baseFuelMax: 100,
  expandedFuelMax: 140,
  aegisShieldMax: 50,
  aegisRechargeDelay: 5.0,
  aegisRechargeRate: 12.0,
  baseFuelBurnPerSec: 2.4,
  boostFuelBurnExtra: 5.6,
  ringFuelBase: 32,
  ringFuelExpanded: 42,
  cellFuelAmount: 14,
  lowFuelThreshold: 28,
  criticalFuelThreshold: 12,
  baseFireInterval: 1 / 6.5,
  overchargeFireInterval: 1 / 9.0,
  baseLaserDamage: 16,
  overchargeLaserDamage: 20,
  marsColonyMaxHp: 100,
} as const;
