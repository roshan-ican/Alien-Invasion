import { FLIGHT_CONFIG } from '../core/Config';
import { InputSnapshot } from '../core/InputManager';

export interface FlightBounds {
  halfX: number;
  halfY: number;
}

export class FlightPhysics {
  public x = 0;
  public y = 0;
  public vx = 0;
  public vy = 0;

  public roll = 0;
  public pitch = 0;
  public yaw = 0;

  public rollTimer = 0;
  public rollDir: -1 | 0 | 1 = 0;
  public rollCooldown = 0;
  public staggerTimer = 0;
  public surgeTimer = 0;

  reset(): void {
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.roll = 0;
    this.pitch = 0;
    this.yaw = 0;
    this.rollTimer = 0;
    this.rollDir = 0;
    this.rollCooldown = 0;
    this.staggerTimer = 0;
    this.surgeTimer = 0;
  }

  get isRolling(): boolean {
    return this.rollTimer > 0;
  }

  get isInvulnerable(): boolean {
    if (this.rollTimer <= 0) return false;
    const elapsed = FLIGHT_CONFIG.rollDuration - this.rollTimer;
    return elapsed >= FLIGHT_CONFIG.rollIFrameStart && elapsed <= FLIGHT_CONFIG.rollIFrameEnd;
  }

  get isRollReady(): boolean {
    return this.rollCooldown <= 0 && this.rollTimer <= 0;
  }

  get isStaggered(): boolean {
    return this.staggerTimer > 0;
  }

  get isSurging(): boolean {
    return this.surgeTimer > 0;
  }

  triggerStagger(): void {
    this.staggerTimer = FLIGHT_CONFIG.staggerDuration;
  }

  triggerSurge(): void {
    this.surgeTimer = FLIGHT_CONFIG.surgeDuration;
  }

  /**
   * Step flight kinematics for one fixed timestep.
   * Returns true if a barrel roll was initiated this tick.
   */
  step(
    dt: number,
    input: InputSnapshot,
    bounds: FlightBounds,
    canRoll: boolean,
  ): boolean {
    let startedRoll = false;

    if (this.rollCooldown > 0) this.rollCooldown = Math.max(0, this.rollCooldown - dt);
    if (this.staggerTimer > 0) this.staggerTimer = Math.max(0, this.staggerTimer - dt);
    if (this.surgeTimer > 0) this.surgeTimer = Math.max(0, this.surgeTimer - dt);

    if (input.rollDir !== 0 && this.isRollReady && canRoll) {
      this.rollDir = input.rollDir;
      this.rollTimer = FLIGHT_CONFIG.rollDuration;
      this.rollCooldown = FLIGHT_CONFIG.rollCooldown;
      this.vx = input.rollDir * FLIGHT_CONFIG.rollImpulse;
      startedRoll = true;
    }

    // Horizontal acceleration & release damping
    if (this.rollTimer > 0) {
      this.rollTimer = Math.max(0, this.rollTimer - dt);
      // Slight deceleration during barrel roll burst
      this.vx *= Math.exp(-2.8 * dt);
      if (this.rollTimer <= 0) {
        this.rollDir = 0;
      }
    } else if (input.moveX !== 0) {
      this.vx += input.moveX * FLIGHT_CONFIG.accelX * dt;
      this.vx = Math.max(-FLIGHT_CONFIG.maxVx, Math.min(FLIGHT_CONFIG.maxVx, this.vx));
    } else {
      this.vx *= Math.exp(-FLIGHT_CONFIG.dragRate * dt);
      if (Math.abs(this.vx) < 0.02) this.vx = 0;
    }

    // Vertical acceleration & release damping
    if (input.moveY !== 0) {
      this.vy += input.moveY * FLIGHT_CONFIG.accelY * dt;
      this.vy = Math.max(-FLIGHT_CONFIG.maxVy, Math.min(FLIGHT_CONFIG.maxVy, this.vy));
    } else {
      this.vy *= Math.exp(-FLIGHT_CONFIG.dragRate * dt);
      if (Math.abs(this.vy) < 0.02) this.vy = 0;
    }

    // Integrate positions
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Soft boundary spring-back + hard clamp
    const softX = bounds.halfX - FLIGHT_CONFIG.softMargin;
    if (this.x > softX) {
      const pen = this.x - softX;
      this.vx -= pen * 24 * dt;
    } else if (this.x < -softX) {
      const pen = -softX - this.x;
      this.vx += pen * 24 * dt;
    }

    const softY = bounds.halfY - FLIGHT_CONFIG.softMargin;
    if (this.y > softY) {
      const pen = this.y - softY;
      this.vy -= pen * 24 * dt;
    } else if (this.y < -softY) {
      const pen = -softY - this.y;
      this.vy += pen * 24 * dt;
    }

    if (this.x > bounds.halfX) {
      this.x = bounds.halfX;
      if (this.vx > 0) this.vx = 0;
    } else if (this.x < -bounds.halfX) {
      this.x = -bounds.halfX;
      if (this.vx < 0) this.vx = 0;
    }

    if (this.y > bounds.halfY) {
      this.y = bounds.halfY;
      if (this.vy > 0) this.vy = 0;
    } else if (this.y < -bounds.halfY) {
      this.y = -bounds.halfY;
      if (this.vy < 0) this.vy = 0;
    }

    // Attitude smoothing (banking, pitch, subtle vectored yaw)
    const nx = Math.max(-1, Math.min(1, this.vx / FLIGHT_CONFIG.maxVx));
    const ny = Math.max(-1, Math.min(1, this.vy / FLIGHT_CONFIG.maxVy));

    if (this.rollTimer > 0) {
      const progress = 1 - this.rollTimer / FLIGHT_CONFIG.rollDuration;
      // Full 2*PI barrel roll in direction of rollDir
      this.roll = -this.rollDir * progress * Math.PI * 2;
    } else {
      const targetRoll = -nx * FLIGHT_CONFIG.maxRoll;
      const rollAlpha = 1 - Math.exp(-10 * dt);
      this.roll += (targetRoll - this.roll) * rollAlpha;
    }

    const targetPitch = ny * FLIGHT_CONFIG.maxPitch;
    const pitchAlpha = 1 - Math.exp(-9 * dt);
    this.pitch += (targetPitch - this.pitch) * pitchAlpha;

    const targetYaw = -nx * FLIGHT_CONFIG.maxYaw;
    const yawAlpha = 1 - Math.exp(-9 * dt);
    this.yaw += (targetYaw - this.yaw) * yawAlpha;

    return startedRoll;
  }

  /**
   * Forward corridor velocity in units/sec.
   */
  computeForwardSpeed(
    slipstreamMult: number,
    boosting: boolean,
    isLimpMode: boolean,
  ): number {
    const mBoost = boosting && !isLimpMode ? FLIGHT_CONFIG.boostSpeedMult : 1.0;
    const mFuel = isLimpMode ? FLIGHT_CONFIG.limpSpeedMult : 1.0;
    const mSlip = isLimpMode ? 1.0 : slipstreamMult;
    const mStagger = this.staggerTimer > 0 ? FLIGHT_CONFIG.staggerSpeedMult : 1.0;
    const mSurge = this.surgeTimer > 0 ? FLIGHT_CONFIG.surgeSpeedMult : 1.0;
    return FLIGHT_CONFIG.baseForwardSpeed * mSlip * mBoost * mFuel * mStagger * mSurge;
  }
}
