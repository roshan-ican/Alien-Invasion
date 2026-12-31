export interface SlipstreamStatus {
  cleanSeconds: number;
  multiplier: number;
  tier: 0 | 1 | 2 | 3;
  tierName: string;
  progress: number; // 0..1 toward Apex Cruise
}

const TIER_NAMES = ['NOMINAL', 'CLEAN FLOW', 'SLIPSTREAM', 'APEX CRUISE'] as const;

export class SlipstreamSystem {
  public cleanSeconds = 0;
  public peakMultiplier = 1.0;
  private lastTier: 0 | 1 | 2 | 3 = 0;

  reset(): void {
    this.cleanSeconds = 0;
    this.peakMultiplier = 1.0;
    this.lastTier = 0;
  }

  /**
   * Advance clean-flight timer. Returns true if the pilot stepped up into a higher Slipstream tier.
   */
  update(dt: number, isLimpMode: boolean): boolean {
    if (isLimpMode) {
      this.cleanSeconds = Math.max(0, this.cleanSeconds - dt * 2);
      this.lastTier = this.tier;
      return false;
    }

    this.cleanSeconds = Math.min(35, this.cleanSeconds + dt);
    const mult = this.multiplier;
    if (mult > this.peakMultiplier) {
      this.peakMultiplier = mult;
    }
    const newTier = this.tier;
    const leveledUp = newTier > this.lastTier;
    this.lastTier = newTier;
    return leveledUp;
  }

  addRingBonus(seconds = 3.0): boolean {
    const prevTier = this.tier;
    this.cleanSeconds = Math.min(35, this.cleanSeconds + seconds);
    const mult = this.multiplier;
    if (mult > this.peakMultiplier) {
      this.peakMultiplier = mult;
    }
    const newTier = this.tier;
    this.lastTier = newTier;
    return newTier > prevTier;
  }

  /**
   * On hull hit, resets streak completely; if Aegis Shield absorbed the entire hit, halves the streak instead.
   */
  onHit(shieldAbsorbedOnly: boolean): void {
    if (shieldAbsorbedOnly) {
      this.cleanSeconds *= 0.5;
    } else {
      this.cleanSeconds = 0;
    }
    this.lastTier = this.tier;
  }

  get multiplier(): number {
    const norm = Math.max(0, Math.min(1, this.cleanSeconds / 30));
    return 1.0 + 0.85 * Math.pow(norm, 0.85);
  }

  get tier(): 0 | 1 | 2 | 3 {
    if (this.cleanSeconds >= 30) return 3;
    if (this.cleanSeconds >= 18) return 2;
    if (this.cleanSeconds >= 8) return 1;
    return 0;
  }

  getStatus(): SlipstreamStatus {
    const t = this.tier;
    return {
      cleanSeconds: this.cleanSeconds,
      multiplier: this.multiplier,
      tier: t,
      tierName: TIER_NAMES[t],
      progress: Math.max(0, Math.min(1, this.cleanSeconds / 30)),
    };
  }
}
