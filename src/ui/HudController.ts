import {
  getLiveryById,
  LiveryId,
  QualityPreset,
  SHIP_LIVERIES,
  UpgradeId,
} from '../core/Config';
import { GameContext } from '../core/GameContext';
import { GameState } from '../core/GameState';
import { FuelAlertLevel } from '../systems/FuelSystem';
import { SlipstreamStatus } from '../systems/SlipstreamSystem';
import { WaveSnapshot } from '../systems/WaveDirector';

export interface HudActions {
  onLaunch(): void;
  onResumeMoonCheckpoint(): void;
  onSelectLivery(id: LiveryId): void;
  onSelectQuality(preset: QualityPreset): void;
  onSelectUpgrade(upgrade: UpgradeId): void;
  onUndockToMars(): void;
  onToggleMute(): void;
  onTogglePause(): void;
  onToggleInvertY(invert: boolean): void;
  onReturnTitle(): void;
}

export interface FlightHudData {
  state: GameState;
  hull: number;
  hullMax: number;
  shield: number;
  shieldMax: number;
  fuelRatio: number;
  fuelPercent: number;
  fuelAlert: FuelAlertLevel;
  slipstream: SlipstreamStatus;
  boosting: boolean;
  rollReady: boolean;
  transitProgress01: number;
  remainingKm: number;
  stageLabel: string;
  marsColonyHp: number;
  marsWave?: WaveSnapshot;
  bossHpRatio: number;
}

export class HudController {
  private readonly hudFlight = document.getElementById('hud-flight')!;
  private readonly overlayTitle = document.getElementById('overlay-title')!;
  private readonly overlayMoon = document.getElementById('overlay-moon')!;
  private readonly overlayPause = document.getElementById('overlay-pause')!;
  private readonly overlayEnd = document.getElementById('overlay-end')!;
  private readonly screenFx = document.getElementById('screen-fx')!;

  private readonly hudTransitBar = document.getElementById('hud-transit-bar')!;
  private readonly hudMarsBar = document.getElementById('hud-mars-bar')!;
  private readonly transitFill = document.getElementById('transit-fill')!;
  private readonly transitShipDot = document.getElementById('transit-ship-dot')!;
  private readonly transitStageLabel = document.getElementById('transit-stage-label')!;
  private readonly transitDistance = document.getElementById('transit-distance')!;
  private readonly nodeEarth = document.getElementById('transit-node-earth')!;
  private readonly nodeMoon = document.getElementById('transit-node-moon')!;
  private readonly nodeMars = document.getElementById('transit-node-mars')!;

  private readonly marsColonyPct = document.getElementById('mars-colony-pct')!;
  private readonly marsColonyFill = document.getElementById('mars-colony-fill')!;
  private readonly marsWaveLabel = document.getElementById('mars-wave-label')!;
  private readonly bossOpticsRow = document.getElementById('boss-optics-row')!;
  private readonly bossHpFill = document.getElementById('boss-hp-fill')!;
  private readonly opticDots = [
    document.getElementById('optic-dot-0')!,
    document.getElementById('optic-dot-1')!,
    document.getElementById('optic-dot-2')!,
  ];

  private readonly shieldRow = document.getElementById('shield-row')!;
  private readonly shieldVal = document.getElementById('shield-val')!;
  private readonly shieldFill = document.getElementById('shield-fill')!;
  private readonly hullVal = document.getElementById('hull-val')!;
  private readonly hullFill = document.getElementById('hull-fill')!;
  private readonly fuelVal = document.getElementById('fuel-val')!;
  private readonly fuelFill = document.getElementById('fuel-fill')!;
  private readonly fuelAlert = document.getElementById('fuel-alert')!;

  private readonly slipTier = document.getElementById('slipstream-tier')!;
  private readonly slipMult = document.getElementById('slipstream-mult')!;
  private readonly slipFill = document.getElementById('slipstream-fill')!;
  private readonly badgeBoost = document.getElementById('badge-boost')!;
  private readonly badgeRoll = document.getElementById('badge-roll')!;
  private readonly controlsHint = document.getElementById('controls-hint')!;
  private readonly reticle = document.getElementById('reticle')!;

  private readonly commsBanner = document.getElementById('comms-banner')!;
  private readonly commsSender = document.getElementById('comms-sender')!;
  private readonly commsText = document.getElementById('comms-text')!;
  private readonly btnMute = document.getElementById('btn-mute')!;
  private readonly btnSkipMars = document.getElementById('btn-skip-mars')!;
  private readonly btnPauseCheckpoint = document.getElementById('btn-pause-checkpoint')!;
  private readonly btnRetryCheckpoint = document.getElementById('btn-retry-checkpoint')!;

  private readonly moonTransitTime = document.getElementById('moon-transit-time')!;
  private readonly endEyebrow = document.getElementById('end-eyebrow')!;
  private readonly endTitle = document.getElementById('end-title')!;
  private readonly endSummary = document.getElementById('end-summary')!;
  private readonly endMoonTime = document.getElementById('end-moon-time')!;
  private readonly endPeakSlip = document.getElementById('end-peak-slip')!;
  private readonly endScore = document.getElementById('end-score')!;
  private readonly toggleInvertY = document.getElementById('toggle-invert-y') as HTMLInputElement;

  private readonly liveryContainers = [
    {
      swatches: document.getElementById('title-livery-swatches')!,
      label: document.getElementById('title-livery-name')!,
    },
    {
      swatches: document.getElementById('moon-livery-swatches')!,
      label: document.getElementById('moon-livery-name')!,
    },
    {
      swatches: document.getElementById('pause-livery-swatches')!,
      label: document.getElementById('pause-livery-name')!,
    },
  ];

  private commsTimer = 0;
  private fxTimer = 0;
  private hintTimer = 0;
  private lastHudDrawMs = 0;

  constructor(private readonly actions: HudActions, ctx: GameContext) {
    this.buildLiverySwatches(ctx.liveryId);
    this.bindButtons(ctx);
    this.syncQualityButtons(ctx.quality);
    this.syncMute(ctx.muted);
    this.toggleInvertY.checked = ctx.invertY;
  }

  private buildLiverySwatches(initialId: LiveryId): void {
    for (const container of this.liveryContainers) {
      container.swatches.innerHTML = '';
      for (const liv of SHIP_LIVERIES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `livery-swatch${liv.id === initialId ? ' selected' : ''}`;
        btn.dataset.livery = liv.id;
        btn.title = liv.name;
        btn.setAttribute('aria-label', liv.name);

        const split = document.createElement('span');
        split.className = 'swatch-split';
        split.style.background = `linear-gradient(135deg, ${liv.swatchPrimary} 52%, ${liv.swatchAccent} 52%)`;
        btn.appendChild(split);

        btn.addEventListener('click', () => {
          this.actions.onSelectLivery(liv.id);
          this.syncLiverySelection(liv.id);
        });
        container.swatches.appendChild(btn);
      }
      container.label.textContent = getLiveryById(initialId).name;
    }
  }

  syncLiverySelection(id: LiveryId): void {
    const name = getLiveryById(id).name;
    for (const container of this.liveryContainers) {
      container.label.textContent = name;
      container.swatches.querySelectorAll<HTMLButtonElement>('.livery-swatch').forEach((btn) => {
        btn.classList.toggle('selected', btn.dataset.livery === id);
      });
    }
  }

  syncQualityButtons(preset: QualityPreset): void {
    document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-quality]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.quality === preset);
    });
  }

  syncMute(muted: boolean): void {
    this.btnMute.textContent = muted ? 'SFX OFF' : 'SFX ON';
  }

  syncUpgradeSelection(upgrade: UpgradeId): void {
    document.querySelectorAll<HTMLButtonElement>('.upgrade-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.upgrade === upgrade);
    });
  }

  private bindButtons(ctx: GameContext): void {
    document.getElementById('btn-launch')!.addEventListener('click', () => this.actions.onLaunch());
    this.btnSkipMars.addEventListener('click', () => this.actions.onResumeMoonCheckpoint());
    document.getElementById('btn-undock-mars')!.addEventListener('click', () => this.actions.onUndockToMars());
    document.getElementById('btn-pause')!.addEventListener('click', () => this.actions.onTogglePause());
    document.getElementById('btn-resume')!.addEventListener('click', () => this.actions.onTogglePause());
    this.btnMute.addEventListener('click', () => this.actions.onToggleMute());
    this.btnPauseCheckpoint.addEventListener('click', () => this.actions.onResumeMoonCheckpoint());
    document.getElementById('btn-pause-title')!.addEventListener('click', () => this.actions.onReturnTitle());
    this.btnRetryCheckpoint.addEventListener('click', () => this.actions.onResumeMoonCheckpoint());
    document.getElementById('btn-play-again')!.addEventListener('click', () => this.actions.onLaunch());
    document.getElementById('btn-end-title')!.addEventListener('click', () => this.actions.onReturnTitle());

    this.toggleInvertY.addEventListener('change', () => {
      this.actions.onToggleInvertY(this.toggleInvertY.checked);
    });

    document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quality as QualityPreset;
        this.actions.onSelectQuality(q);
        this.syncQualityButtons(q);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('.upgrade-card').forEach((card) => {
      card.addEventListener('click', () => {
        const upg = card.dataset.upgrade as UpgradeId;
        this.actions.onSelectUpgrade(upg);
        this.syncUpgradeSelection(upg);
      });
    });

    this.syncUpgradeSelection(ctx.selectedUpgrade);
  }

  onStateChanged(state: GameState, ctx: GameContext): void {
    this.overlayTitle.classList.toggle('hidden', state !== GameState.TITLE_SOLAR_SYSTEM);
    this.overlayMoon.classList.toggle('hidden', state !== GameState.MOON_CHECKPOINT);
    this.overlayEnd.classList.toggle('hidden', state !== GameState.VICTORY && state !== GameState.GAME_OVER);
    this.overlayPause.classList.add('hidden');

    const inFlight =
      state === GameState.EARTH_TO_MOON ||
      state === GameState.MOON_TO_MARS ||
      state === GameState.MARS_DEFENSE;
    this.hudFlight.classList.toggle('hidden', !inFlight);

    this.btnSkipMars.classList.toggle('hidden', !ctx.moonCheckpointUnlocked);
    this.btnPauseCheckpoint.classList.toggle('hidden', !ctx.moonCheckpointUnlocked);

    if (state === GameState.EARTH_TO_MOON) {
      this.hintTimer = 7.0;
      this.controlsHint.classList.remove('hidden');
    } else {
      this.hintTimer = 0;
      this.controlsHint.classList.add('hidden');
    }

    if (state === GameState.MOON_CHECKPOINT) {
      this.moonTransitTime.textContent = formatTime(ctx.moonTransitRecorded || ctx.earthToMoonElapsed);
      this.syncUpgradeSelection(ctx.selectedUpgrade);
    }

    if (state === GameState.VICTORY || state === GameState.GAME_OVER) {
      const won = state === GameState.VICTORY;
      this.endEyebrow.textContent = won ? 'MISSION ACCOMPLISHED' : 'MISSION FAILED';
      this.endTitle.textContent = won ? 'MARS SAVED' : ctx.defeatReason === 'colony' ? 'ARES-1 COLONY LOST' : 'STARFIGHTER DESTROYED';
      this.endSummary.textContent = won
        ? 'The Dreadnought Tripod is destroyed and Ares-1 Mars Colony is secure. Welcome back to the classic Alien Invasion legacy — reborn in 3D.'
        : ctx.defeatReason === 'colony'
          ? 'The Alien Tripods breached Ares-1 Mars Station. Respawn at Lunar Station Checkpoint to swap upgrades and intercept them again.'
          : 'Your hull gave out in deep space. Respawn from your Lunar Station Checkpoint or launch a fresh flight from Earth.';

      this.endMoonTime.textContent =
        ctx.moonTransitRecorded > 0 ? formatTime(ctx.moonTransitRecorded) : '--:--';
      this.endPeakSlip.textContent = `${ctx.peakSlipstream.toFixed(2)}×`;
      this.endScore.textContent = ctx.score.toLocaleString();
      this.btnRetryCheckpoint.classList.toggle('hidden', !ctx.moonCheckpointUnlocked || won);
    }
  }

  setPaused(paused: boolean): void {
    this.overlayPause.classList.toggle('hidden', !paused);
  }

  showComms(sender: string, text: string): void {
    this.commsSender.textContent = sender;
    this.commsText.textContent = text;
    this.commsBanner.classList.remove('hidden');
    this.commsTimer = 5.5;
  }

  triggerScreenFx(kind: 'damage' | 'fuel' | 'hit'): void {
    if (kind === 'hit') return;
    this.screenFx.classList.remove('fx-damage', 'fx-fuel');
    this.screenFx.classList.add(kind === 'damage' ? 'fx-damage' : 'fx-fuel');
    this.fxTimer = 0.25;
  }

  updateReticle(locked: boolean, hitFlash: boolean): void {
    this.reticle.classList.toggle('locked', locked);
    this.reticle.classList.toggle('hit', hitFlash);
  }

  tickTimers(dt: number): void {
    if (this.commsTimer > 0) {
      this.commsTimer -= dt;
      if (this.commsTimer <= 0) this.commsBanner.classList.add('hidden');
    }
    if (this.fxTimer > 0) {
      this.fxTimer -= dt;
      if (this.fxTimer <= 0) this.screenFx.classList.remove('fx-damage', 'fx-fuel');
    }
    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) this.controlsHint.classList.add('hidden');
    }
  }

  updateFlightHud(data: FlightHudData): void {
    const now = performance.now();
    if (now - this.lastHudDrawMs < 50) return; // Cap DOM updates to ~20Hz for 60 FPS WebGL smoothness
    this.lastHudDrawMs = now;

    // Top bar mode
    const isMars = data.state === GameState.MARS_DEFENSE;
    this.hudTransitBar.classList.toggle('hidden', isMars);
    this.hudMarsBar.classList.toggle('hidden', !isMars);

    if (!isMars) {
      const overallPct =
        data.state === GameState.EARTH_TO_MOON
          ? data.transitProgress01 * 50
          : 50 + data.transitProgress01 * 50;
      this.transitFill.style.width = `${overallPct.toFixed(1)}%`;
      this.transitShipDot.style.left = `${overallPct.toFixed(1)}%`;
      this.transitStageLabel.textContent = data.stageLabel;
      this.transitDistance.textContent = `${data.remainingKm.toLocaleString()} KM`;

      this.nodeEarth.classList.toggle('active', data.state === GameState.EARTH_TO_MOON);
      this.nodeMoon.classList.toggle('active', data.state === GameState.MOON_TO_MARS);
      this.nodeMars.classList.toggle('mars-alert', data.state === GameState.MOON_TO_MARS);
    } else if (data.marsWave) {
      const colonyPct = Math.round(data.marsColonyHp);
      this.marsColonyPct.textContent = `${colonyPct}%`;
      this.marsColonyFill.style.width = `${colonyPct}%`;
      this.marsColonyFill.className = `bar-fill ${colonyPct <= 35 ? 'fill-crimson' : 'fill-cyan'}`;

      if (data.marsWave.wave < 3) {
        this.marsWaveLabel.textContent = `WAVE ${data.marsWave.wave} / 3 — TRIPODS: ${data.marsWave.stalkersRemaining} · DRONES: ${data.marsWave.dronesRemaining}`;
        this.bossOpticsRow.classList.add('hidden');
      } else {
        const phaseTxt =
          data.marsWave.boss.phase === 'sub_optics'
            ? 'DESTROY 3 SUB-OPTICS'
            : data.marsWave.boss.phase === 'overdrive'
              ? 'OVERDRIVE — SHOOT EYE!'
              : 'CYCLOPS CORE EXPOSED';
        this.marsWaveLabel.textContent = `BOSS WAVE — ${phaseTxt}`;
        this.bossOpticsRow.classList.remove('hidden');
        this.bossHpFill.style.width = `${Math.round(data.bossHpRatio * 100)}%`;
        for (let i = 0; i < 3; i++) {
          this.opticDots[i].classList.toggle('active', data.marsWave.boss.subOpticsHp[i] > 0);
        }
      }
    }

    // Shield / Hull / Fuel
    const hasShield = data.shieldMax > 0;
    this.shieldRow.classList.toggle('hidden', !hasShield);
    if (hasShield) {
      this.shieldVal.textContent = `${Math.round(data.shield)}`;
      this.shieldFill.style.width = `${Math.round((data.shield / data.shieldMax) * 100)}%`;
    }

    const hullPct = Math.round((data.hull / data.hullMax) * 100);
    this.hullVal.textContent = `${hullPct}%`;
    this.hullFill.style.width = `${hullPct}%`;
    this.hullFill.className = `bar-fill ${hullPct <= 30 ? 'fill-crimson' : 'fill-white'}`;

    this.fuelVal.textContent = `${data.fuelPercent}%`;
    this.fuelFill.style.width = `${Math.round(data.fuelRatio * 100)}%`;
    this.fuelFill.className = `bar-fill ${data.fuelAlert === 'critical' || data.fuelAlert === 'empty' ? 'fill-crimson' : 'fill-amber'}`;

    if (data.fuelAlert === 'none') {
      this.fuelAlert.classList.add('hidden');
    } else {
      this.fuelAlert.classList.remove('hidden');
      this.fuelAlert.classList.toggle('critical', data.fuelAlert === 'critical' || data.fuelAlert === 'empty');
      this.fuelAlert.textContent =
        data.fuelAlert === 'empty'
          ? 'RESERVE LIMP MODE — FLY THROUGH FUEL RING'
          : data.fuelAlert === 'critical'
            ? 'FUEL CRITICAL — REFUEL IMMEDIATELY'
            : 'LOW FUEL — SEEK ORBITAL RING';
    }

    // Slipstream & propulsion badges
    this.slipTier.textContent = data.slipstream.tierName;
    this.slipMult.textContent = `${data.slipstream.multiplier.toFixed(2)}×`;
    this.slipFill.style.width = `${Math.round(data.slipstream.progress * 100)}%`;
    this.badgeBoost.classList.toggle('active', data.boosting);
    this.badgeRoll.classList.toggle('ready', data.rollReady);
    this.badgeRoll.textContent = data.rollReady ? 'Q/E ROLL READY' : 'ROLL RECHARGING';
  }
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
