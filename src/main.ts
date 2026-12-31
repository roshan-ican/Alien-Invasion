import './ui/styles.css';
import * as THREE from 'three';
import { SoundEngine } from './audio/SoundEngine';
import { FixedLoop } from './core/FixedLoop';
import { GameContext } from './core/GameContext';
import { GameState, isFlightState } from './core/GameState';
import { InputManager } from './core/InputManager';
import { StateMachine } from './core/StateMachine';
import { SharedVisualPools } from './entities/InstancedPools';
import { buildStarfighter } from './entities/StarfighterBuilder';
import { MarsDefenseController } from './scenes/MarsDefenseController';
import { MoonStationController } from './scenes/MoonStationController';
import { SolarSystemController } from './scenes/SolarSystemController';
import { TransitController } from './scenes/TransitController';
import { FlightPhysics } from './systems/FlightPhysics';
import { FuelSystem } from './systems/FuelSystem';
import { SlipstreamSystem } from './systems/SlipstreamSystem';
import { HudController } from './ui/HudController';
import { PerfOverlay } from './ui/PerfOverlay';
import { MaterialLibrary } from './visuals/MaterialLibrary';
import { QualityManager } from './visuals/QualityManager';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const params = new URLSearchParams(window.location.search);

  // 1. Core state & simulation systems
  const ctx = new GameContext();
  const physics = new FlightPhysics();
  const fuel = new FuelSystem();
  const slipstream = new SlipstreamSystem();
  const sound = new SoundEngine(ctx.muted);
  const input = new InputManager(window);
  const fsm = new StateMachine(GameState.TITLE_SOLAR_SYSTEM);

  // 2. WebGL2 Renderer configured for locked 60 FPS on MacBook Air
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.shadowMap.enabled = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const quality = new QualityManager(renderer, ctx.quality);
  const perfOverlay = new PerfOverlay(params.get('perf') === '1');

  // 3. Shared Scene, Camera & Fixed 2-Light Rig
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050810);

  const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 1200);

  const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.7);
  sunLight.position.set(36, 42, 68);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0x6da6e8, 0x1a2234, 1.05);
  scene.add(hemiLight);

  // 4. Procedural Materials, Starfighter & Shared Instanced Pools
  const mats = new MaterialLibrary(renderer, ctx.liveryId, quality.spec.anisotropy);
  const pools = new SharedVisualPools(mats, quality.spec.starCount);
  pools.attachTo(scene);

  const ship = buildStarfighter(mats);
  scene.add(ship.root);

  // 5. HUD & Controllers
  const hud = new HudController(
    {
      onLaunch() {
        sound.unlock();
        ctx.resetForNewMission();
        fuel.reset(false);
        slipstream.reset();
        fsm.transition(GameState.LAUNCH_ZOOM, true);
      },
      onResumeMoonCheckpoint() {
        sound.unlock();
        ctx.moonCheckpointUnlocked = true;
        fsm.transition(GameState.MOON_CHECKPOINT, true);
      },
      onSelectLivery(id) {
        ctx.setLivery(id);
        mats.applyLivery(id);
      },
      onSelectQuality(preset) {
        ctx.setQuality(preset);
        quality.setPreset(preset);
      },
      onSelectUpgrade(upgrade) {
        ctx.selectedUpgrade = upgrade;
      },
      onUndockToMars() {
        sound.unlock();
        ctx.applyMoonServiceAndUpgrade(ctx.selectedUpgrade);
        fuel.reset(ctx.selectedUpgrade === 'fuel');
        slipstream.reset();
        fsm.transition(GameState.MOON_TO_MARS, true);
      },
      onToggleMute() {
        sound.unlock();
        const next = !ctx.muted;
        ctx.setMuted(next);
        sound.setMuted(next);
        hud.syncMute(next);
      },
      onTogglePause() {
        if (!isFlightState(fsm.state)) return;
        const next = !fsm.isPaused;
        fsm.setPaused(next);
        hud.setPaused(next);
        if (next) sound.updateEngine(false, 0, 0, 0.016);
      },
      onToggleInvertY(invert) {
        ctx.setInvertY(invert);
      },
      onReturnTitle() {
        fsm.setPaused(false);
        hud.setPaused(false);
        fsm.transition(GameState.TITLE_SOLAR_SYSTEM, true);
      },
    },
    ctx,
  );

  const solarCtrl = new SolarSystemController(mats);
  const moonCtrl = new MoonStationController(mats);
  const transitCtrl = new TransitController(mats, pools, sound, {
    onComms: (sender, msg) => hud.showComms(sender, msg),
    onHitFeedback: (kind) => hud.triggerScreenFx(kind),
    onReticleUpdate: (locked, hit) => hud.updateReticle(locked, hit),
  });
  const marsCtrl = new MarsDefenseController(mats, pools, sound, {
    onComms: (sender, msg) => hud.showComms(sender, msg),
    onHitFeedback: (kind) => hud.triggerScreenFx(kind),
    onReticleUpdate: (locked, hit) => hud.updateReticle(locked, hit),
  });

  scene.add(solarCtrl.group);
  scene.add(moonCtrl.group);
  scene.add(transitCtrl.group);
  scene.add(marsCtrl.group);

  // Dynamic sector lighting palettes
  function setSectorLighting(mode: 'space' | 'earth' | 'moon' | 'mars'): void {
    if (mode === 'mars') {
      scene.background = new THREE.Color(0x28130d);
      scene.fog = new THREE.FogExp2(0x3a1b11, 0.0042);
      sunLight.color.setHex(0xffa45c);
      sunLight.intensity = 2.6;
      hemiLight.color.setHex(0xff9b62);
      hemiLight.groundColor.setHex(0x6e2a16);
      hemiLight.intensity = 1.15;
    } else if (mode === 'moon') {
      scene.background = new THREE.Color(0x05070d);
      scene.fog = null;
      sunLight.color.setHex(0xfff8ee);
      sunLight.intensity = 2.55;
      hemiLight.color.setHex(0xaac4e6);
      hemiLight.groundColor.setHex(0x4b4e57);
      hemiLight.intensity = 0.85;
    } else if (mode === 'earth') {
      scene.background = new THREE.Color(0x040710);
      scene.fog = null;
      sunLight.color.setHex(0xfff6e8);
      sunLight.intensity = 2.6;
      hemiLight.color.setHex(0x66b4ff);
      hemiLight.groundColor.setHex(0x16243d);
      hemiLight.intensity = 0.95;
    } else {
      scene.background = new THREE.Color(0x04060c);
      scene.fog = null;
      sunLight.color.setHex(0xfff2dc);
      sunLight.intensity = 1.9;
      hemiLight.color.setHex(0x7ca6dc);
      hemiLight.groundColor.setHex(0x161c2a);
      hemiLight.intensity = 0.8;
    }
  }

  let simTime = 0;

  // 6. Register Campaign States
  fsm.register(GameState.TITLE_SOLAR_SYSTEM, {
    enter() {
      setSectorLighting('space');
      solarCtrl.enterTitle(camera, ship);
      sound.updateEngine(false, 0, 0, 0.016);
    },
    fixedUpdate(dt) {
      simTime += dt;
      solarCtrl.updateTitle(dt, simTime, camera, ship);
    },
    exit() {
      solarCtrl.exit(ship);
    },
  });

  fsm.register(GameState.LAUNCH_ZOOM, {
    enter() {
      setSectorLighting('space');
      solarCtrl.enterLaunchZoom(camera, ship);
      sound.updateEngine(true, 1.35, 0, 0.016);
    },
    fixedUpdate(dt) {
      simTime += dt;
      const done = solarCtrl.updateLaunchZoom(dt, simTime, camera, ship);
      if (done) {
        fsm.transition(GameState.EARTH_TO_MOON);
      }
    },
    exit() {
      solarCtrl.exit(ship);
    },
  });

  fsm.register(GameState.EARTH_TO_MOON, {
    enter() {
      setSectorLighting('earth');
      transitCtrl.enter('earth_to_moon', camera, ship, physics);
    },
    fixedUpdate(dt) {
      simTime += dt;
      const snap = input.sample(ctx.invertY);
      const outcome = transitCtrl.fixedUpdate(
        dt,
        simTime,
        snap,
        ctx,
        physics,
        fuel,
        slipstream,
        ship,
      );
      transitCtrl.updateCamera(dt, camera, physics, slipstream, snap.boost && fuel.canBoost());
      hud.tickTimers(dt);
      hud.updateFlightHud({
        state: GameState.EARTH_TO_MOON,
        hull: ctx.hull,
        hullMax: ctx.hullMax,
        shield: ctx.shield,
        shieldMax: ctx.shieldMax,
        fuelRatio: fuel.ratio,
        fuelPercent: fuel.percent,
        fuelAlert: fuel.alertLevel,
        slipstream: slipstream.getStatus(),
        boosting: snap.boost && fuel.canBoost(),
        rollReady: physics.isRollReady && fuel.canRoll(),
        transitProgress01: transitCtrl.progress01,
        remainingKm: transitCtrl.remainingKm,
        stageLabel: transitCtrl.stageLabel,
        marsColonyHp: ctx.marsColonyHp,
        bossHpRatio: 0,
      });

      if (outcome === 'reached_destination') {
        ctx.unlockMoonCheckpoint();
        sound.playStationDock();
        fsm.transition(GameState.MOON_CHECKPOINT);
      } else if (outcome === 'player_dead') {
        sound.playExplosion(1.4);
        fsm.transition(GameState.GAME_OVER);
      }
    },
    exit() {
      transitCtrl.exit();
    },
  });

  fsm.register(GameState.MOON_CHECKPOINT, {
    enter() {
      setSectorLighting('moon');
      ctx.hull = ctx.hullMax;
      fuel.refillFull();
      moonCtrl.enter(camera, ship);
      sound.updateEngine(false, 0, 0, 0.016);
    },
    fixedUpdate(dt) {
      simTime += dt;
      moonCtrl.update(
        dt,
        simTime,
        camera,
        ship,
        ctx.selectedUpgrade === 'shield' ? 1 : 0,
      );
    },
    exit() {
      moonCtrl.exit();
    },
  });

  fsm.register(GameState.MOON_TO_MARS, {
    enter() {
      setSectorLighting('moon');
      transitCtrl.enter('moon_to_mars', camera, ship, physics);
    },
    fixedUpdate(dt) {
      simTime += dt;
      const snap = input.sample(ctx.invertY);
      const outcome = transitCtrl.fixedUpdate(
        dt,
        simTime,
        snap,
        ctx,
        physics,
        fuel,
        slipstream,
        ship,
      );
      transitCtrl.updateCamera(dt, camera, physics, slipstream, snap.boost && fuel.canBoost());
      hud.tickTimers(dt);
      hud.updateFlightHud({
        state: GameState.MOON_TO_MARS,
        hull: ctx.hull,
        hullMax: ctx.hullMax,
        shield: ctx.shield,
        shieldMax: ctx.shieldMax,
        fuelRatio: fuel.ratio,
        fuelPercent: fuel.percent,
        fuelAlert: fuel.alertLevel,
        slipstream: slipstream.getStatus(),
        boosting: snap.boost && fuel.canBoost(),
        rollReady: physics.isRollReady && fuel.canRoll(),
        transitProgress01: transitCtrl.progress01,
        remainingKm: transitCtrl.remainingKm,
        stageLabel: transitCtrl.stageLabel,
        marsColonyHp: ctx.marsColonyHp,
        bossHpRatio: 0,
      });

      if (outcome === 'reached_destination') {
        fsm.transition(GameState.MARS_DEFENSE);
      } else if (outcome === 'player_dead') {
        sound.playExplosion(1.4);
        fsm.transition(GameState.GAME_OVER);
      }
    },
    exit() {
      transitCtrl.exit();
    },
  });

  fsm.register(GameState.MARS_DEFENSE, {
    enter() {
      setSectorLighting('mars');
      marsCtrl.enter(camera, ship, physics, ctx);
    },
    fixedUpdate(dt) {
      simTime += dt;
      const snap = input.sample(ctx.invertY);
      const outcome = marsCtrl.fixedUpdate(
        dt,
        simTime,
        snap,
        ctx,
        physics,
        fuel,
        slipstream,
        ship,
      );
      marsCtrl.updateCamera(dt, camera, physics, snap.boost && fuel.canBoost());
      hud.tickTimers(dt);
      hud.updateFlightHud({
        state: GameState.MARS_DEFENSE,
        hull: ctx.hull,
        hullMax: ctx.hullMax,
        shield: ctx.shield,
        shieldMax: ctx.shieldMax,
        fuelRatio: fuel.ratio,
        fuelPercent: fuel.percent,
        fuelAlert: fuel.alertLevel,
        slipstream: slipstream.getStatus(),
        boosting: snap.boost && fuel.canBoost(),
        rollReady: physics.isRollReady && fuel.canRoll(),
        transitProgress01: 1,
        remainingKm: 0,
        stageLabel: 'MARS COLONY DEFENSE',
        marsColonyHp: ctx.marsColonyHp,
        marsWave: marsCtrl.director.getSnapshot(),
        bossHpRatio: marsCtrl.director.bossTotalHpRatio,
      });

      if (outcome === 'victory') {
        fsm.transition(GameState.VICTORY);
      } else if (outcome === 'player_dead') {
        sound.playExplosion(1.6);
        fsm.transition(GameState.GAME_OVER);
      }
    },
    exit() {
      marsCtrl.exit();
    },
  });

  fsm.register(GameState.VICTORY, {
    enter() {
      setSectorLighting('mars');
      marsCtrl.group.visible = true;
      sound.updateEngine(false, 0, 0, 0.016);
    },
    fixedUpdate(dt) {
      simTime += dt;
      camera.position.set(Math.sin(simTime * 0.25) * 18, 8, 12);
      camera.lookAt(0, -10, -72);
      ship.root.position.set(0, -2, -26);
      ship.root.rotation.set(0.05, Math.sin(simTime * 0.4) * 0.25, Math.sin(simTime * 0.6) * 0.15);
      ship.update(dt, simTime, 0, 0, 0, 0.55, ctx.shieldMax > 0 ? 1 : 0);
    },
    exit() {
      marsCtrl.group.visible = false;
    },
  });

  fsm.register(GameState.GAME_OVER, {
    enter() {
      sound.updateEngine(false, 0, 0, 0.016);
      ship.root.visible = false;
    },
  });

  fsm.onChange((next) => {
    hud.onStateChanged(next, ctx);
  });

  // 7. Wire global hotkeys
  input.onFirstGesture = () => sound.unlock();
  input.onPerfToggle = () => perfOverlay.toggle();
  input.onMuteToggle = () => {
    sound.unlock();
    const next = !ctx.muted;
    ctx.setMuted(next);
    sound.setMuted(next);
    hud.syncMute(next);
  };
  input.onPauseToggle = () => {
    if (!isFlightState(fsm.state)) return;
    const next = !fsm.isPaused;
    fsm.setPaused(next);
    hud.setPaused(next);
    if (next) sound.updateEngine(false, 0, 0, 0.016);
  };
  input.onQuickKey = (code) => {
    if (fsm.state === GameState.MOON_CHECKPOINT) {
      if (code === 'Digit1') {
        ctx.selectedUpgrade = 'overcharge';
        hud.syncUpgradeSelection('overcharge');
      } else if (code === 'Digit2') {
        ctx.selectedUpgrade = 'fuel';
        hud.syncUpgradeSelection('fuel');
      } else if (code === 'Digit3') {
        ctx.selectedUpgrade = 'shield';
        hud.syncUpgradeSelection('shield');
      } else if (code === 'Enter') {
        ctx.applyMoonServiceAndUpgrade(ctx.selectedUpgrade);
        fuel.reset(ctx.selectedUpgrade === 'fuel');
        slipstream.reset();
        fsm.transition(GameState.MOON_TO_MARS, true);
      }
    } else if (fsm.state === GameState.GAME_OVER && code === 'KeyR' && ctx.moonCheckpointUnlocked) {
      fsm.transition(GameState.MOON_CHECKPOINT, true);
    }
  };

  // Resize handling
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  // 8. Start state machine (with optional ?state= dev jump for testing any act directly)
  fsm.start();
  hud.onStateChanged(fsm.state, ctx);

  const jumpState = params.get('state')?.toUpperCase();
  if (jumpState === 'EARTH_TO_MOON') {
    ctx.resetForNewMission();
    fuel.reset(false);
    fsm.transition(GameState.EARTH_TO_MOON, true);
  } else if (jumpState === 'MOON_CHECKPOINT') {
    ctx.unlockMoonCheckpoint();
    ctx.moonTransitRecorded = 48;
    fsm.transition(GameState.MOON_CHECKPOINT, true);
  } else if (jumpState === 'MOON_TO_MARS') {
    ctx.unlockMoonCheckpoint();
    ctx.applyMoonServiceAndUpgrade('overcharge');
    fuel.reset(false);
    fsm.transition(GameState.MOON_TO_MARS, true);
  } else if (jumpState === 'MARS_DEFENSE' || jumpState === 'MARS_BOSS') {
    ctx.unlockMoonCheckpoint();
    ctx.applyMoonServiceAndUpgrade('shield');
    fuel.reset(false);
    fsm.transition(GameState.MARS_DEFENSE, true);
    if (jumpState === 'MARS_BOSS') {
      marsCtrl.director.startWave(3);
      // Force spawn boss wave immediately for visual inspection
      (marsCtrl as unknown as { lastWave: number; spawnCurrentWave(): void }).lastWave = 0;
      (marsCtrl as unknown as { spawnCurrentWave(): void }).spawnCurrentWave();
    }
  }

  // 9. Start FixedLoop
  const loop = new FixedLoop(60, 0.05, 4);
  loop.start(
    (dt) => {
      fsm.fixedUpdate(dt);
    },
    (alpha, frameDt) => {
      fsm.render(alpha, frameDt);
      renderer.render(scene, camera);
      quality.recordFrame(frameDt);
      perfOverlay.update(renderer, quality);
    },
  );
}

bootstrap();
