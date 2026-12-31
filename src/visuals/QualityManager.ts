import * as THREE from 'three';
import { QUALITY_SPECS, QualityPreset, QualitySpec } from '../core/Config';

export class QualityManager {
  public preset: QualityPreset;
  public currentDpr: number;
  private emaFrameMs = 16.0;
  private slowSeconds = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    initialPreset: QualityPreset = 'balanced',
  ) {
    this.preset = initialPreset;
    this.currentDpr = Math.min(window.devicePixelRatio || 1, QUALITY_SPECS[initialPreset].dprCap);
    this.renderer.setPixelRatio(this.currentDpr);
  }

  get spec(): QualitySpec {
    return QUALITY_SPECS[this.preset];
  }

  setPreset(preset: QualityPreset): void {
    this.preset = preset;
    this.slowSeconds = 0;
    this.currentDpr = Math.min(window.devicePixelRatio || 1, QUALITY_SPECS[preset].dprCap);
    this.renderer.setPixelRatio(this.currentDpr);
  }

  /**
   * 90-frame EMA guard: if sustained frame time exceeds 19ms (<52 FPS) on a MacBook Air,
   * gently steps DPR down to keep gameplay buttery smooth.
   */
  recordFrame(frameDtSec: number): void {
    const ms = frameDtSec * 1000;
    if (ms <= 0 || ms > 200) return;
    this.emaFrameMs = this.emaFrameMs * 0.96 + ms * 0.04;

    if (this.emaFrameMs > 19.2) {
      this.slowSeconds += frameDtSec;
      if (this.slowSeconds >= 3.0 && this.currentDpr > 0.85) {
        this.currentDpr = Math.max(0.85, Number((this.currentDpr - 0.25).toFixed(2)));
        this.renderer.setPixelRatio(this.currentDpr);
        this.slowSeconds = 0;
      }
    } else {
      this.slowSeconds = Math.max(0, this.slowSeconds - frameDtSec * 0.5);
    }
  }

  get avgFrameMs(): number {
    return this.emaFrameMs;
  }
}
