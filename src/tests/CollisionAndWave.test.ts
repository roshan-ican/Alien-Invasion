import { describe, expect, it } from 'vitest';
import {
  capsuleIntersectsSphere,
  findAimAssistTarget,
  sphereIntersects,
} from '../systems/CollisionSystem';
import { WaveDirector } from '../systems/WaveDirector';

describe('CollisionSystem & Mars WaveDirector', () => {
  it('detects sphere, beam capsule, and forward aim-cone locks accurately', () => {
    expect(sphereIntersects({ x: 0, y: 0, z: 0 }, 2, { x: 3, y: 0, z: 0 }, 1.5)).toBe(true);
    expect(sphereIntersects({ x: 0, y: 0, z: 0 }, 1, { x: 5, y: 0, z: 0 }, 1)).toBe(false);

    // Heat-ray from (0, 0, -80) to (0, 0, 0) hits ship at (0.5, 0, -10)
    expect(
      capsuleIntersectsSphere(
        { x: 0, y: 0, z: -80 },
        { x: 0, y: 0, z: 0 },
        1.0,
        { x: 0.5, y: 0, z: -10 },
        1.5,
      ),
    ).toBe(true);

    const locked = findAimAssistTarget(
      { x: 0, y: 0, z: 0 },
      [
        { id: 'far-off', position: { x: 30, y: 0, z: -50 }, radius: 2 },
        { id: 'in-cone', position: { x: 1.5, y: 0.5, z: -60 }, radius: 2 },
      ],
      (5 * Math.PI) / 180,
    );
    expect(locked?.id).toBe('in-cone');
  });

  it('progresses through Waves 1 -> 2 -> Dreadnought Boss Sub-Optics -> Cyclops Core -> Victory', () => {
    const dir = new WaveDirector();
    dir.startCampaign();
    expect(dir.wave).toBe(1);

    // Clear Wave 1
    for (let i = 0; i < 6; i++) dir.onDroneDestroyed();
    expect(dir.onStalkerDestroyed()).toBe(true);
    expect(dir.wave).toBe(2);

    // Clear Wave 2
    for (let i = 0; i < 6; i++) dir.onDroneDestroyed();
    dir.onStalkerDestroyed();
    expect(dir.onStalkerDestroyed()).toBe(true);
    expect(dir.wave).toBe(3);
    expect(dir.boss.active).toBe(true);
    expect(dir.boss.phase).toBe('sub_optics');

    // Core is shielded during Phase 1
    expect(dir.damageBossCore(100).effectiveDamage).toBe(0);

    // Destroy all 3 Sub-Optics -> Phase 2 exposes Cyclops Core
    dir.damageBossSubOptic(0, 160);
    dir.damageBossSubOptic(1, 160);
    const pChange = dir.damageBossSubOptic(2, 160);
    expect(pChange.phaseChanged).toBe(true);
    expect(dir.boss.phase).toBe('cyclops_core');

    // Damage core -> triggers support drones at <=50%, overdrive at <=120, victory at 0
    const mid = dir.damageBossCore(220, false);
    expect(mid.spawnSupportDrones).toBe(true);

    const over = dir.damageBossCore(100, true); // 1.5x interrupt damage = 150
    expect(over.effectiveDamage).toBe(150);
    expect(over.enteredOverdrive).toBe(true);

    const fin = dir.damageBossCore(100, false);
    expect(fin.defeated).toBe(true);
    expect(dir.victory).toBe(true);
  });
});
