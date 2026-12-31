export interface InputSnapshot {
  moveX: number; // -1 left .. +1 right
  moveY: number; // -1 down .. +1 up
  fire: boolean;
  boost: boolean;
  rollDir: -1 | 0 | 1; // edge trigger consumed once per fixed step
}

export class InputManager {
  private keys = new Set<string>();
  private mouseFire = false;
  private mouseBoost = false;
  private pendingRoll: -1 | 0 | 1 = 0;
  private lastLeftTapMs = 0;
  private lastRightTapMs = 0;
  private readonly doubleTapWindowMs = 240;

  public onPauseToggle?: () => void;
  public onMuteToggle?: () => void;
  public onPerfToggle?: () => void;
  public onFirstGesture?: () => void;
  public onQuickKey?: (code: string) => void;

  private gestureFired = false;

  constructor(target: Window = window) {
    target.addEventListener('keydown', this.handleKeyDown);
    target.addEventListener('keyup', this.handleKeyUp);
    target.addEventListener('mousedown', this.handleMouseDown);
    target.addEventListener('mouseup', this.handleMouseUp);
    target.addEventListener('contextmenu', this.handleContextMenu);
    target.addEventListener('blur', this.handleBlur);
  }

  private fireFirstGesture(): void {
    if (!this.gestureFired) {
      this.gestureFired = true;
      this.onFirstGesture?.();
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.fireFirstGesture();
    const code = e.code;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (code === 'KeyP' || code === 'Escape') {
        this.onPauseToggle?.();
        return;
      }
      if (code === 'KeyM') {
        this.onMuteToggle?.();
        return;
      }
      if (code === 'F3') {
        e.preventDefault();
        this.onPerfToggle?.();
        return;
      }
      if (code === 'KeyQ') {
        this.pendingRoll = -1;
      } else if (code === 'KeyE') {
        this.pendingRoll = 1;
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        const now = performance.now();
        if (now - this.lastLeftTapMs < this.doubleTapWindowMs) {
          this.pendingRoll = -1;
          this.lastLeftTapMs = 0;
        } else {
          this.lastLeftTapMs = now;
        }
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        const now = performance.now();
        if (now - this.lastRightTapMs < this.doubleTapWindowMs) {
          this.pendingRoll = 1;
          this.lastRightTapMs = 0;
        } else {
          this.lastRightTapMs = now;
        }
      }

      this.onQuickKey?.(code);
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    this.fireFirstGesture();
    const target = e.target as HTMLElement | null;
    if (target && (target.closest('button') || target.closest('input') || target.closest('.panel-card') || target.closest('.title-card'))) {
      return;
    }
    if (e.button === 0) this.mouseFire = true;
    if (e.button === 2) this.mouseBoost = true;
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseFire = false;
    if (e.button === 2) this.mouseBoost = false;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && target.id === 'game-canvas') {
      e.preventDefault();
    }
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.mouseFire = false;
    this.mouseBoost = false;
    this.pendingRoll = 0;
  };

  sample(invertY: boolean): InputSnapshot {
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const up = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;

    let moveY = up - down;
    if (invertY) moveY = -moveY;

    const rollDir = this.pendingRoll;
    this.pendingRoll = 0;

    return {
      moveX: right - left,
      moveY,
      fire: this.keys.has('Space') || this.mouseFire,
      boost: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mouseBoost,
      rollDir,
    };
  }
}
