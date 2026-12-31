import * as THREE from 'three';
import { QualityManager } from '../visuals/QualityManager';

export class PerfOverlay {
  private readonly el = document.getElementById('perf-overlay')!;
  private visible = false;
  private lastDraw = 0;

  constructor(initialVisible = false) {
    this.setVisible(initialVisible);
  }

  toggle(): void {
    this.setVisible(!this.visible);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.el.classList.toggle('hidden', !visible);
  }

  update(renderer: THREE.WebGLRenderer, quality: QualityManager): void {
    if (!this.visible) return;
    const now = performance.now();
    if (now - this.lastDraw < 200) return;
    this.lastDraw = now;

    const ms = quality.avgFrameMs;
    const fps = ms > 0 ? Math.min(120, Math.round(1000 / ms)) : 60;
    const info = renderer.info.render;
    this.el.innerHTML = [
      `FPS: ${fps} (${ms.toFixed(1)} ms)`,
      `PRESET: ${quality.preset.toUpperCase()} · DPR: ${quality.currentDpr.toFixed(2)}`,
      `DRAW CALLS: ${info.calls} · TRIS: ${(info.triangles / 1000).toFixed(1)}k`,
    ].join('<br/>');
  }
}
