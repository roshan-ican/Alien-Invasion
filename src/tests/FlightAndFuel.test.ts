import { describe, expect, it } from 'vitest';
import { CAMPAIGN_CONFIG, FLIGHT_CONFIG } from '../core/Config';
import { FlightPhysics } from '../systems/FlightPhysics';
import { FuelSystem } from '../systems/FuelSystem';

describe('FlightPhysics & FuelSystem', () => {
  it('banks left and right smoothly and settles back to 0 when released', () => {
    const phys = new FlightPhysics();
    const bounds = { halfX: FLIGHT_CONFIG.corridorHalfX, halfY: FLIGHT_CONFIG.corridorHalfY };

    // Bank right for 0.5s
    for (let i = 0; i < 30; i++) {
      phys.step(1 / 60, { moveX: 1, moveY: 0, fire: false, boost: false, rollDir: 0 }, bounds, true);
    }
    expect(phys.vx).toBeGreaterThan(15);
    expect(phys.x).toBeGreaterThan(5);
    expect(phys.roll).toBeLessThan(-0.3); // banking right rolls negative Z

    // Release for 0.6s
    for (let i = 0; i < 36; i++) {
      phys.step(1 / 60, { moveX: 0, moveY: 0, fire: false, boost: false, rollDir: 0 }, bounds, true);
    }
    expect(Math.abs(phys.vx)).toBeLessThan(0.8);
    expect(Math.abs(phys.roll)).toBeLessThan(0.05);
  });

  it('respects corridor bounds and grants barrel-roll invulnerability frames', () => {
    const phys = new FlightPhysics();
    const bounds = { halfX: 18, halfY: 10 };

    const started = phys.step(
      1 / 60,
      { moveX: 0, moveY: 0, fire: false, boost: false, rollDir: 1 },
      bounds,
      true,
    );
    expect(started).toBe(true);
    expect(phys.isRolling).toBe(true);

    // Step 0.1s into roll -> should be invulnerable
    for (let i = 0; i < 6; i++) {
      phys.step(1 / 60, { moveX: 0, moveY: 0, fire: false, boost: false, rollDir: 0 }, bounds, true);
    }
    expect(phys.isInvulnerable).toBe(true);

    // Hold hard right to verify boundary clamping
    for (let i = 0; i < 120; i++) {
      phys.step(1 / 60, { moveX: 1, moveY: 1, fire: false, boost: false, rollDir: 0 }, bounds, true);
    }
    expect(phys.x).toBeLessThanOrEqual(18);
    expect(phys.y).toBeLessThanOrEqual(10);
  });

  it('drains fuel faster on boost, supports Orbital Ring refuel, and enters Limp Mode at 0', () => {
    const fuel = new FuelSystem();
    fuel.reset(false);
    expect(fuel.fuel).toBe(CAMPAIGN_CONFIG.baseFuelMax);

    fuel.update(5, false, 0, false); // 5s * 2.4 = 12
    expect(fuel.fuel).toBeCloseTo(88, 2);

    fuel.update(5, true, 0, false); // 5s * 8.0 = 40 -> 48
    expect(fuel.fuel).toBeCloseTo(48, 2);

    const gained = fuel.collectRing();
    expect(gained).toBe(CAMPAIGN_CONFIG.ringFuelBase);
    expect(fuel.fuel).toBeCloseTo(80, 2);

    // Drain completely
    fuel.update(50, true, 0, false);
    expect(fuel.fuel).toBe(0);
    expect(fuel.isLimpMode).toBe(true);
    expect(fuel.alertLevel).toBe('empty');
  });
});
