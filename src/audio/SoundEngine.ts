/**
 * Procedural Web Audio API sound effects engine — zero external MP3/WAV files.
 * Features first-gesture unlock, DynamicsCompressorNode limiter, smooth mute ramp,
 * and reactive engine thruster hum + combat/Tripod SFX.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous engine nodes
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineNoise: AudioBufferSourceNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private enginePanner: StereoPannerNode | null = null;
  private engineLevel: GainNode | null = null;

  private muted = false;
  private lastLaserTime = 0;
  private lowFuelCooldown = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) {
          void this.ctx.suspend();
        } else if (!this.muted) {
          void this.ctx.resume();
        }
      });
    }
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.85;

      this.engineBus = this.ctx.createGain();
      this.engineBus.gain.value = 0.28;

      this.sfxBus.connect(comp);
      this.engineBus.connect(comp);
      comp.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      this.initEngineLoop();
    }

    if (this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.025);
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 1.4;
    }
    return buf;
  }

  private initEngineLoop(): void {
    if (!this.ctx || !this.engineBus || !this.noiseBuffer) return;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 280;
    this.engineFilter.Q.value = 1.2;

    this.enginePanner = this.ctx.createStereoPanner();
    this.enginePanner.pan.value = 0;

    this.engineLevel = this.ctx.createGain();
    this.engineLevel.gain.value = 0.0001;

    this.engineOscA = this.ctx.createOscillator();
    this.engineOscA.type = 'sawtooth';
    this.engineOscA.frequency.value = 56;

    this.engineOscB = this.ctx.createOscillator();
    this.engineOscB.type = 'triangle';
    this.engineOscB.frequency.value = 112;

    this.engineNoise = this.ctx.createBufferSource();
    this.engineNoise.buffer = this.noiseBuffer;
    this.engineNoise.loop = true;

    const oscGain = this.ctx.createGain();
    oscGain.gain.value = 0.32;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = 0.38;

    this.engineOscA.connect(oscGain);
    this.engineOscB.connect(oscGain);
    this.engineNoise.connect(noiseGain);
    oscGain.connect(this.engineFilter);
    noiseGain.connect(this.engineFilter);

    this.engineFilter.connect(this.enginePanner);
    this.enginePanner.connect(this.engineLevel);
    this.engineLevel.connect(this.engineBus);

    this.engineOscA.start();
    this.engineOscB.start();
    this.engineNoise.start();
  }

  updateEngine(active: boolean, throttle: number, bankNorm: number, dt: number): void {
    if (this.lowFuelCooldown > 0) this.lowFuelCooldown -= dt;
    if (!this.ctx || !this.engineLevel || !this.engineOscA || !this.engineOscB || !this.engineFilter || !this.enginePanner) {
      return;
    }
    const now = this.ctx.currentTime;
    const targetGain = active && !this.muted ? 0.24 + Math.min(0.45, throttle * 0.22) : 0.0001;
    this.engineLevel.gain.setTargetAtTime(targetGain, now, 0.08);

    const pitchScale = 0.85 + Math.min(1.8, throttle) * 0.48;
    this.engineOscA.frequency.setTargetAtTime(54 * pitchScale, now, 0.06);
    this.engineOscB.frequency.setTargetAtTime(109 * pitchScale + Math.abs(bankNorm) * 14, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(240 + throttle * 640 + Math.abs(bankNorm) * 160, now, 0.08);
    this.enginePanner.pan.setTargetAtTime(Math.max(-0.3, Math.min(0.3, bankNorm * 0.28)), now, 0.06);
  }

  playLaser(overcharged = false): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastLaserTime < 0.045) return;
    this.lastLaserTime = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const variance = 0.94 + Math.random() * 0.12;
    osc.type = overcharged ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime((overcharged ? 1320 : 1080) * variance, now);
    osc.frequency.exponentialRampToValueAtTime(175 * variance, now + 0.085);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playBarrelRoll(): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.18);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.42);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.46);
  }

  playExplosion(scale = 1.0): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.28 + scale * 0.26;

    // Sub-bass thump
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + dur * 0.85);
    oGain.gain.setValueAtTime(Math.min(0.45, 0.28 * scale), now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(oGain);
    oGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    // Filtered crackle noise
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1100, now);
    filt.frequency.exponentialRampToValueAtTime(140, now + dur);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(Math.min(0.38, 0.24 * scale), now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt);
    filt.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  playFuelPickup(isRing = true): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = isRing ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 880.0];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const t = now + i * 0.045;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  playSlipstreamTierUp(): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;
    [440, 659.25, 987.77].forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  playLowFuelPulse(critical = false): void {
    if (!this.ctx || !this.sfxBus || this.muted || this.lowFuelCooldown > 0) return;
    this.lowFuelCooldown = critical ? 0.65 : 1.35;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(critical ? 920 : 760, now);
    osc.frequency.setValueAtTime(critical ? 660 : 580, now + 0.06);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playHullHit(shieldAbsorbed = false): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = shieldAbsorbed ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(shieldAbsorbed ? 420 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(shieldAbsorbed ? 140 : 48, now + 0.22);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /**
   * Iconic ominous War-of-the-Worlds–style Tripod bass horn.
   */
  playTripodHorn(): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [56, 56.8, 28];

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.linearRampToValueAtTime(620, now + 0.55);
    filter.frequency.exponentialRampToValueAtTime(140, now + 1.65);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.24);
    g.gain.setValueAtTime(0.28, now + 1.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.75);

    filter.connect(g);
    g.connect(this.sfxBus);

    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.94, now + 1.65);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 1.8);
    }
  }

  playHeatRayFire(): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(750, now);
    filt.frequency.exponentialRampToValueAtTime(1650, now + 0.35);
    filt.Q.value = 2.0;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.88);
  }

  playStationDock(): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [293.66, 440.0, 587.33, 739.99];
    chord.forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const t = now + i * 0.08;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 1.15);
    });
  }

  playVictoryFanfare(): void {
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99, 987.77].forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const t = now + i * 0.1;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.8);
    });
  }
}
