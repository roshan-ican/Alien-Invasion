import { describe, expect, it } from 'vitest';
import { DEFAULT_LIVERY_ID, getLiveryById, SHIP_LIVERIES } from '../core/Config';
import { GameContext } from '../core/GameContext';
import { GameState } from '../core/GameState';
import { StateMachine } from '../core/StateMachine';

describe('StateMachine & Livery Defaults', () => {
  it('defaults to Obsidian Crimson (black and red) livery and exposes multiple options', () => {
    expect(DEFAULT_LIVERY_ID).toBe('obsidian-crimson');
    const def = getLiveryById(DEFAULT_LIVERY_ID);
    expect(def.name).toBe('OBSIDIAN CRIMSON');
    expect(def.primaryHex).toBe('#12151c');
    expect(def.accentHex).toBe('#e62636');
    expect(SHIP_LIVERIES.length).toBeGreaterThanOrEqual(5);
  });

  it('enforces valid campaign state transitions', () => {
    const fsm = new StateMachine(GameState.TITLE_SOLAR_SYSTEM);
    expect(fsm.transition(GameState.VICTORY)).toBe(false);
    expect(fsm.transition(GameState.LAUNCH_ZOOM)).toBe(true);
    expect(fsm.transition(GameState.EARTH_TO_MOON)).toBe(true);
    expect(fsm.transition(GameState.MOON_CHECKPOINT)).toBe(true);
    expect(fsm.transition(GameState.MOON_TO_MARS)).toBe(true);
    expect(fsm.transition(GameState.MARS_DEFENSE)).toBe(true);
    expect(fsm.transition(GameState.VICTORY)).toBe(true);
  });

  it('supports Moon Station checkpoint respawn from Game Over', () => {
    const fsm = new StateMachine(GameState.MARS_DEFENSE);
    expect(fsm.transition(GameState.GAME_OVER)).toBe(true);
    expect(fsm.transition(GameState.MOON_CHECKPOINT)).toBe(true);
    expect(fsm.state).toBe(GameState.MOON_CHECKPOINT);
  });

  it('applies Aegis shield damage before hull and recharges after delay', () => {
    const ctx = new GameContext();
    ctx.applyMoonServiceAndUpgrade('shield');
    expect(ctx.shield).toBe(50);

    const hit1 = ctx.applyDamage(20);
    expect(hit1.shieldAbsorbedOnly).toBe(true);
    expect(hit1.destroyed).toBe(false);
    expect(ctx.shield).toBe(30);
    expect(ctx.hull).toBe(100);

    // Recharge after 5s delay
    ctx.updateShieldRecharge(5.5);
    expect(ctx.shield).toBeGreaterThan(30);
  });
});
