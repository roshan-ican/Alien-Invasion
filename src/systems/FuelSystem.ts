import { CAMPAIGN_CONFIG, FLIGHT_CONFIG } from '../core/Config';

export type FuelAlertLevel = 'none' | 'low' | 'critical' | 'empty';

export class FuelSystem {
  public fuel: number = CAMPAIGN_CONFIG.baseFuelMax;
  public maxFuel: number = CAMPAIGN_CONFIG.baseFuelMax;
  public expandedUpgrade = false;

  reset(expandedUpgrade = false): void {
    this.expandedUpgrade = expandedUpgrade;
    this.maxFuel = expandedUpgrade
      ? CAMPAIGN_CONFIG.expandedFuelMax
      : CAMPAIGN_CONFIG.baseFuelMax;
    this.fuel = this.maxFuel;
  }

  refillFull(): void {
    this.fuel = this.maxFuel;
  }

  get ratio(): number {
    return this.maxFuel > 0 ? this.fuel / this.maxFuel : 0;
  }

  get percent(): number {
    return Math.round(this.ratio * 100);
  }

  get isLimpMode(): boolean {
    return this.fuel <= 0;
  }

  get alertLevel(): FuelAlertLevel {
    const pct = this.ratio * 100;
    if (this.fuel <= 0) return 'empty';
    if (pct <= CAMPAIGN_CONFIG.criticalFuelThreshold) return 'critical';
    if (pct <= CAMPAIGN_CONFIG.lowFuelThreshold) return 'low';
    return 'none';
  }

  canBoost(): boolean {
    return this.fuel > 0;
  }

  canRoll(): boolean {
    return this.fuel >= FLIGHT_CONFIG.rollFuelCost;
  }

  consumeRoll(): boolean {
    if (!this.canRoll()) return false;
    this.fuel = Math.max(0, this.fuel - FLIGHT_CONFIG.rollFuelCost);
    return true;
  }

  /**
   * Drain fuel during flight.
   * Slipstream Tier 2+ reduces standard cruise burn by 15%.
   * Free micro-surge from an Orbital Fuel Ring pauses fuel burn while surging.
   */
  update(
    dt: number,
    boosting: boolean,
    slipstreamTier: number,
    isSurging: boolean,
  ): void {
    if (isSurging) return;
    const cruiseDiscount = slipstreamTier >= 2 ? 0.85 : 1.0;
    let burn = CAMPAIGN_CONFIG.baseFuelBurnPerSec * cruiseDiscount;
    if (boosting && this.fuel > 0) {
      const boostScale = this.expandedUpgrade ? 0.8 : 1.0;
      burn += CAMPAIGN_CONFIG.boostFuelBurnExtra * boostScale;
    }
    this.fuel = Math.max(0, this.fuel - burn * dt);
  }

  collectRing(): number {
    const gain = this.expandedUpgrade
      ? CAMPAIGN_CONFIG.ringFuelExpanded
      : CAMPAIGN_CONFIG.ringFuelBase;
    const before = this.fuel;
    this.fuel = Math.min(this.maxFuel, this.fuel + gain);
    return this.fuel - before;
  }

  collectCell(): number {
    const before = this.fuel;
    this.fuel = Math.min(this.maxFuel, this.fuel + CAMPAIGN_CONFIG.cellFuelAmount);
    return this.fuel - before;
  }

  needsEmergencyRing(): boolean {
    return this.ratio * 100 < 22;
  }
}
