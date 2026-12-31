export type MarsWaveNumber = 1 | 2 | 3;

export type BossPhase = 'sub_optics' | 'cyclops_core' | 'overdrive' | 'defeated';

export interface DreadnoughtState {
  active: boolean;
  subOpticsHp: [number, number, number];
  subOpticsMaxHp: number;
  coreHp: number;
  coreMaxHp: number;
  phase: BossPhase;
  dronesSummonedAtHalf: boolean;
}

export interface WaveSnapshot {
  wave: MarsWaveNumber;
  dronesRemaining: number;
  stalkersRemaining: number;
  boss: DreadnoughtState;
  victory: boolean;
}

export class WaveDirector {
  public wave: MarsWaveNumber = 1;
  public dronesRemaining = 0;
  public stalkersRemaining = 0;
  public boss: DreadnoughtState = this.makeBossState(false);
  public victory = false;

  private makeBossState(active: boolean): DreadnoughtState {
    return {
      active,
      subOpticsHp: [160, 160, 160],
      subOpticsMaxHp: 160,
      coreHp: 420,
      coreMaxHp: 420,
      phase: 'sub_optics',
      dronesSummonedAtHalf: false,
    };
  }

  startCampaign(): void {
    this.victory = false;
    this.startWave(1);
  }

  startWave(wave: MarsWaveNumber): void {
    this.wave = wave;
    if (wave === 1) {
      this.dronesRemaining = 6;
      this.stalkersRemaining = 1;
      this.boss = this.makeBossState(false);
    } else if (wave === 2) {
      this.dronesRemaining = 6;
      this.stalkersRemaining = 2;
      this.boss = this.makeBossState(false);
    } else {
      this.dronesRemaining = 2;
      this.stalkersRemaining = 0;
      this.boss = this.makeBossState(true);
    }
  }

  onDroneDestroyed(): boolean {
    if (this.dronesRemaining > 0) this.dronesRemaining--;
    return this.checkWaveAdvance();
  }

  onStalkerDestroyed(): boolean {
    if (this.stalkersRemaining > 0) this.stalkersRemaining--;
    return this.checkWaveAdvance();
  }

  /**
   * Damage one of the Dreadnought's 3 sub-optics (Phase 1).
   * Returns { destroyed, phaseChanged }.
   */
  damageBossSubOptic(index: 0 | 1 | 2, amount: number): { destroyed: boolean; phaseChanged: boolean } {
    if (!this.boss.active || this.boss.phase !== 'sub_optics') {
      return { destroyed: false, phaseChanged: false };
    }
    const prev = this.boss.subOpticsHp[index];
    if (prev <= 0) return { destroyed: false, phaseChanged: false };

    this.boss.subOpticsHp[index] = Math.max(0, prev - amount);
    const destroyed = this.boss.subOpticsHp[index] <= 0;
    const allDestroyed = this.boss.subOpticsHp.every((hp) => hp <= 0);
    let phaseChanged = false;
    if (allDestroyed) {
      this.boss.phase = 'cyclops_core';
      phaseChanged = true;
    }
    return { destroyed, phaseChanged };
  }

  /**
   * Damage the exposed Dreadnought central Cyclops core (Phase 2 & 3).
   * If the core is currently charging a Mars Station Heat-Ray, deals 1.5x interrupt damage.
   */
  damageBossCore(
    amount: number,
    isChargingBeam = false,
  ): {
    effectiveDamage: number;
    spawnSupportDrones: boolean;
    enteredOverdrive: boolean;
    defeated: boolean;
  } {
    if (!this.boss.active || this.boss.phase === 'sub_optics' || this.boss.phase === 'defeated') {
      return {
        effectiveDamage: 0,
        spawnSupportDrones: false,
        enteredOverdrive: false,
        defeated: false,
      };
    }

    const effectiveDamage = isChargingBeam ? amount * 1.5 : amount;
    this.boss.coreHp = Math.max(0, this.boss.coreHp - effectiveDamage);

    let spawnSupportDrones = false;
    if (!this.boss.dronesSummonedAtHalf && this.boss.coreHp <= this.boss.coreMaxHp * 0.5 && this.boss.coreHp > 0) {
      this.boss.dronesSummonedAtHalf = true;
      this.dronesRemaining += 3;
      spawnSupportDrones = true;
    }

    let enteredOverdrive = false;
    if (this.boss.phase === 'cyclops_core' && this.boss.coreHp <= 120 && this.boss.coreHp > 0) {
      this.boss.phase = 'overdrive';
      enteredOverdrive = true;
    }

    let defeated = false;
    if (this.boss.coreHp <= 0) {
      this.boss.phase = 'defeated';
      this.victory = true;
      defeated = true;
    }

    return { effectiveDamage, spawnSupportDrones, enteredOverdrive, defeated };
  }

  get bossTotalHpRatio(): number {
    if (!this.boss.active) return 0;
    const totalMax = this.boss.subOpticsMaxHp * 3 + this.boss.coreMaxHp;
    const current =
      this.boss.subOpticsHp[0] +
      this.boss.subOpticsHp[1] +
      this.boss.subOpticsHp[2] +
      this.boss.coreHp;
    return Math.max(0, Math.min(1, current / totalMax));
  }

  private checkWaveAdvance(): boolean {
    if (this.wave === 1 && this.dronesRemaining <= 0 && this.stalkersRemaining <= 0) {
      this.startWave(2);
      return true;
    }
    if (this.wave === 2 && this.dronesRemaining <= 0 && this.stalkersRemaining <= 0) {
      this.startWave(3);
      return true;
    }
    return false;
  }

  getSnapshot(): WaveSnapshot {
    return {
      wave: this.wave,
      dronesRemaining: this.dronesRemaining,
      stalkersRemaining: this.stalkersRemaining,
      boss: {
        ...this.boss,
        subOpticsHp: [...this.boss.subOpticsHp] as [number, number, number],
      },
      victory: this.victory,
    };
  }
}
