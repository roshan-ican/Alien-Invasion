import { ALLOWED_TRANSITIONS, GameState } from './GameState';

export interface StateHandler {
  enter?(prev: GameState | null): void;
  fixedUpdate?(dt: number): void;
  render?(alpha: number, frameDt: number): void;
  exit?(next: GameState): void;
}

export class StateMachine {
  private current: GameState;
  private handlers = new Map<GameState, StateHandler>();
  private paused = false;
  private onChangeListeners: Array<(next: GameState, prev: GameState) => void> = [];

  constructor(initial: GameState = GameState.TITLE_SOLAR_SYSTEM) {
    this.current = initial;
  }

  register(state: GameState, handler: StateHandler): void {
    this.handlers.set(state, handler);
  }

  onChange(listener: (next: GameState, prev: GameState) => void): () => void {
    this.onChangeListeners.push(listener);
    return () => {
      this.onChangeListeners = this.onChangeListeners.filter((fn) => fn !== listener);
    };
  }

  get state(): GameState {
    return this.current;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(): void {
    this.handlers.get(this.current)?.enter?.(null);
  }

  canTransition(next: GameState): boolean {
    if (next === this.current) return false;
    return ALLOWED_TRANSITIONS[this.current].includes(next);
  }

  transition(next: GameState, force = false): boolean {
    if (!force && !this.canTransition(next)) {
      return false;
    }
    const prev = this.current;
    this.handlers.get(prev)?.exit?.(next);
    this.current = next;
    this.paused = false;
    this.handlers.get(next)?.enter?.(prev);
    for (const listener of this.onChangeListeners) {
      listener(next, prev);
    }
    return true;
  }

  fixedUpdate(dt: number): void {
    if (this.paused) return;
    this.handlers.get(this.current)?.fixedUpdate?.(dt);
  }

  render(alpha: number, frameDt: number): void {
    this.handlers.get(this.current)?.render?.(alpha, this.paused ? 0 : frameDt);
  }
}
