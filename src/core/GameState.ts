export enum GameState {
  TITLE_SOLAR_SYSTEM = 'TITLE_SOLAR_SYSTEM',
  LAUNCH_ZOOM = 'LAUNCH_ZOOM',
  EARTH_TO_MOON = 'EARTH_TO_MOON',
  MOON_CHECKPOINT = 'MOON_CHECKPOINT',
  MOON_TO_MARS = 'MOON_TO_MARS',
  MARS_DEFENSE = 'MARS_DEFENSE',
  VICTORY = 'VICTORY',
  GAME_OVER = 'GAME_OVER',
}

export const ALLOWED_TRANSITIONS: Record<GameState, readonly GameState[]> = {
  [GameState.TITLE_SOLAR_SYSTEM]: [
    GameState.LAUNCH_ZOOM,
    GameState.MOON_CHECKPOINT,
    GameState.EARTH_TO_MOON,
    GameState.MOON_TO_MARS,
    GameState.MARS_DEFENSE,
  ],
  [GameState.LAUNCH_ZOOM]: [GameState.EARTH_TO_MOON, GameState.TITLE_SOLAR_SYSTEM],
  [GameState.EARTH_TO_MOON]: [
    GameState.MOON_CHECKPOINT,
    GameState.GAME_OVER,
    GameState.TITLE_SOLAR_SYSTEM,
  ],
  [GameState.MOON_CHECKPOINT]: [GameState.MOON_TO_MARS, GameState.TITLE_SOLAR_SYSTEM],
  [GameState.MOON_TO_MARS]: [
    GameState.MARS_DEFENSE,
    GameState.GAME_OVER,
    GameState.MOON_CHECKPOINT,
    GameState.TITLE_SOLAR_SYSTEM,
  ],
  [GameState.MARS_DEFENSE]: [
    GameState.VICTORY,
    GameState.GAME_OVER,
    GameState.MOON_CHECKPOINT,
    GameState.TITLE_SOLAR_SYSTEM,
  ],
  [GameState.VICTORY]: [
    GameState.LAUNCH_ZOOM,
    GameState.MOON_CHECKPOINT,
    GameState.TITLE_SOLAR_SYSTEM,
  ],
  [GameState.GAME_OVER]: [
    GameState.LAUNCH_ZOOM,
    GameState.MOON_CHECKPOINT,
    GameState.TITLE_SOLAR_SYSTEM,
  ],
};

export function isFlightState(state: GameState): boolean {
  return (
    state === GameState.EARTH_TO_MOON ||
    state === GameState.MOON_TO_MARS ||
    state === GameState.MARS_DEFENSE
  );
}
