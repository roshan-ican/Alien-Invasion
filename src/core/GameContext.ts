import {
  CAMPAIGN_CONFIG,
  DEFAULT_LIVERY_ID,
  LiveryId,
  QualityPreset,
  UpgradeId,
} from './Config';

const STORAGE_KEYS = {
  livery: 'ai3d_livery',
  quality: 'ai3d_quality',
  invertY: 'ai3d_invert_y',
  checkpoint: 'ai3d_moon_checkpoint',
  muted: 'ai3d_muted',
} as const;

function readStorage(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // ignore private browsing quota errors
  }
}

export class GameContext {
  public hull: number = CAMPAIGN_CONFIG.baseHullMax;
  public hullMax: number = CAMPAIGN_CONFIG.baseHullMax;
  public shield = 0;
  public shieldMax = 0;
  public timeSinceDamage = 99;

  public score = 0;
  public earthToMoonElapsed = 0;
  public moonTransitRecorded = 0;
  public peakSlipstream = 1.0;

  public moonCheckpointUnlocked = false;
  public selectedUpgrade: UpgradeId = 'overcharge';
  public marsColonyHp: number = CAMPAIGN_CONFIG.marsColonyMaxHp;
  public defeatReason: 'hull' | 'colony' = 'hull';

  public liveryId: LiveryId = DEFAULT_LIVERY_ID;
  public quality: QualityPreset = 'balanced';
  public invertY = false;
  public muted = false;

  constructor() {
    const savedLivery = readStorage(STORAGE_KEYS.livery) as LiveryId | null;
    if (savedLivery) this.liveryId = savedLivery;

    const savedQuality = readStorage(STORAGE_KEYS.quality) as QualityPreset | null;
    if (savedQuality === 'low' || savedQuality === 'balanced' || savedQuality === 'high') {
      this.quality = savedQuality;
    }

    this.invertY = readStorage(STORAGE_KEYS.invertY) === '1';
    this.muted = readStorage(STORAGE_KEYS.muted) === '1';
    this.moonCheckpointUnlocked = readStorage(STORAGE_KEYS.checkpoint) === '1';
  }

  setLivery(id: LiveryId): void {
    this.liveryId = id;
    writeStorage(STORAGE_KEYS.livery, id);
  }

  setQuality(preset: QualityPreset): void {
    this.quality = preset;
    writeStorage(STORAGE_KEYS.quality, preset);
  }

  setInvertY(invert: boolean): void {
    this.invertY = invert;
    writeStorage(STORAGE_KEYS.invertY, invert ? '1' : '0');
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    writeStorage(STORAGE_KEYS.muted, muted ? '1' : '0');
  }

  unlockMoonCheckpoint(): void {
    this.moonCheckpointUnlocked = true;
    this.moonTransitRecorded = this.earthToMoonElapsed;
    writeStorage(STORAGE_KEYS.checkpoint, '1');
  }

  resetForNewMission(): void {
    this.hullMax = CAMPAIGN_CONFIG.baseHullMax;
    this.hull = this.hullMax;
    this.shieldMax = 0;
    this.shield = 0;
    this.timeSinceDamage = 99;
    this.score = 0;
    this.earthToMoonElapsed = 0;
    this.peakSlipstream = 1.0;
    this.marsColonyHp = CAMPAIGN_CONFIG.marsColonyMaxHp;
    this.defeatReason = 'hull';
  }

  applyMoonServiceAndUpgrade(upgrade: UpgradeId): void {
    this.selectedUpgrade = upgrade;
    this.hullMax = CAMPAIGN_CONFIG.baseHullMax;
    this.hull = this.hullMax;
    this.marsColonyHp = CAMPAIGN_CONFIG.marsColonyMaxHp;
    this.timeSinceDamage = 99;
    if (upgrade === 'shield') {
      this.shieldMax = CAMPAIGN_CONFIG.aegisShieldMax;
      this.shield = this.shieldMax;
    } else {
      this.shieldMax = 0;
      this.shield = 0;
    }
  }

  /**
   * Apply incoming damage to shield first, then hull.
   * Returns { shieldAbsorbedOnly, destroyed }.
   */
  applyDamage(amount: number): { shieldAbsorbedOnly: boolean; destroyed: boolean } {
    this.timeSinceDamage = 0;
    let remaining = Math.max(0, amount);
    let shieldHit = false;
    if (this.shield > 0 && remaining > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
      shieldHit = absorbed > 0;
    }
    if (remaining > 0) {
      this.hull = Math.max(0, this.hull - remaining);
    }
    return {
      shieldAbsorbedOnly: shieldHit && remaining <= 0,
      destroyed: this.hull <= 0,
    };
  }

  updateShieldRecharge(dt: number): void {
    this.timeSinceDamage += dt;
    if (this.shieldMax > 0 && this.shield < this.shieldMax && this.timeSinceDamage >= CAMPAIGN_CONFIG.aegisRechargeDelay) {
      this.shield = Math.min(this.shieldMax, this.shield + CAMPAIGN_CONFIG.aegisRechargeRate * dt);
    }
  }

  get fireInterval(): number {
    return this.selectedUpgrade === 'overcharge' && this.moonCheckpointUnlocked
      ? CAMPAIGN_CONFIG.overchargeFireInterval
      : CAMPAIGN_CONFIG.baseFireInterval;
  }

  get laserDamage(): number {
    return this.selectedUpgrade === 'overcharge' && this.moonCheckpointUnlocked
      ? CAMPAIGN_CONFIG.overchargeLaserDamage
      : CAMPAIGN_CONFIG.baseLaserDamage;
  }
}
