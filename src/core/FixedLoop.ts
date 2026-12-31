export class FixedLoop {
  public readonly fixedDt: number;
  private readonly maxFrameDt: number;
  private readonly maxSubSteps: number;
  private accumulator = 0;
  private lastTimeMs = 0;
  private rafId: number | null = null;
  private running = false;

  constructor(fixedHz = 60, maxFrameDt = 0.05, maxSubSteps = 4) {
    this.fixedDt = 1 / fixedHz;
    this.maxFrameDt = maxFrameDt;
    this.maxSubSteps = maxSubSteps;
  }

  start(
    onFixedUpdate: (dt: number) => void,
    onRender: (alpha: number, frameDt: number) => void,
  ): void {
    if (this.running) return;
    this.running = true;
    this.accumulator = 0;
    this.lastTimeMs = performance.now();

    const tick = (nowMs: number) => {
      if (!this.running) return;
      const rawDt = Math.max(0, (nowMs - this.lastTimeMs) / 1000);
      this.lastTimeMs = nowMs;
      const frameDt = Math.min(rawDt, this.maxFrameDt);

      this.accumulator += frameDt;
      let steps = 0;
      while (this.accumulator >= this.fixedDt && steps < this.maxSubSteps) {
        onFixedUpdate(this.fixedDt);
        this.accumulator -= this.fixedDt;
        steps++;
      }
      if (steps >= this.maxSubSteps && this.accumulator > this.fixedDt) {
        this.accumulator = 0;
      }

      onRender(this.accumulator / this.fixedDt, frameDt);
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
