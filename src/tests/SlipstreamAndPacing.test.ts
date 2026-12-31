import { describe, expect, it } from 'vitest';
import { CAMPAIGN_CONFIG } from '../core/Config';
import { FlightPhysics } from '../systems/FlightPhysics';
import { SlipstreamSystem } from '../systems/SlipstreamSystem';

describe('SlipstreamSystem & Earth-to-Moon Pacing', () => {
  it('ramps clean-flight multiplier up to 1.85x and resets/halves on hit', () => {
    const slip = new SlipstreamSystem();
    expect(slip.multiplier).toBeCloseTo(1.0, 3);
    expect(slip.tier).toBe(0);

    slip.update(10, false);
    expect(slip.tier).toBe(1);

    slip.update(20, false);
    expect(slip.tier).toBe(3);
    expect(slip.multiplier).toBeCloseTo(1.85, 2);

    // Shield-only hit halves clean time
    slip.onHit(true);
    expect(slip.cleanSeconds).toBeCloseTo(15, 2);

    // Hull hit resets clean time completely
    slip.onHit(false);
    expect(slip.cleanSeconds).toBe(0);
    expect(slip.multiplier).toBeCloseTo(1.0, 3);
  });

  it('reaches the Moon in ~48-55s on a flawless cruise without hits', () => {
    const phys = new FlightPhysics();
    const slip = new SlipstreamSystem();

    let dist = 0;
    let elapsed = 0;
    const dt = 1 / 60;
    while (dist < CAMPAIGN_CONFIG.earthToMoonDist && elapsed < 120) {
      slip.update(dt, false);
      dist += phys.computeForwardSpeed(slip.multiplier, false, false) * dt;
      elapsed += dt;
    }

    expect(elapsed).toBeGreaterThan(45);
    expect(elapsed).toBeLessThan(58);
  });
});
