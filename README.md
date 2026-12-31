# Alien Invasion 3D

A futuristic 3D Solar System remake of my very first Python *Alien Invasion* project — rebuilt with **Three.js (WebGL2)**, **TypeScript**, **Vite**, and **procedural Web Audio** to run at a smooth **60 FPS on a MacBook Air** with zero heavy engine downloads.

## Campaign Flow

1. **Solar System Overview → Earth Launch** — Begins with a live 3D view of the Solar System before zooming into Earth orbit.
2. **Act 1: Earth → Moon Transit** — Smooth orbital flight weaving through asteroids while managing fuel via glowing **Orbital Fuel Rings** and **Fuel Cells**. Flying hit-free builds **Slipstream** velocity (`1.00× → 1.85×`) so clean pilots reach the Moon faster.
3. **Act 2: Lunar Station Checkpoint** — Dock at **Lunar Station Alpha** for full hull repair, refuel, a persistent checkpoint, an upgrade pick (*Twin Lance Overcharge*, *Expanded Fuel Cells*, or *Aegis Deflector Shield*), and an incoming distress signal from Mars.
4. **Act 3: Moon → Mars & Mars Colony Defense** — Intercept alien Scout Drones and towering War-of-the-Worlds–inspired **Alien Tripods** attacking **Ares-1 Mars Colony**, targeting the Dreadnought Boss's three sub-optics and exposed Cyclops core to save Mars.

## Highlights

- **Customizable Starfighter Liveries**: Defaults to **Obsidian Crimson (Black & Red)**, with live switching between *Obsidian Crimson*, *Valkyrie Orange*, *Cobalt Ghost*, *Polar Gold*, and *Venom Emerald* from the title screen, Lunar Station, or pause menu.
- **Procedural 3D Visuals & Shaders**: Procedural split-lance starfighter with banking/pitch/aileron deflection, articulated 2-bone IK Alien Tripods with sweeping thermal Heat-Rays, and seam-free procedural planet maps (Sun, Earth, Moon, Mars).
- **Procedural Web Audio Soundscape**: Reactive thruster hum, twin plasma cannons, asteroid shatters, fuel chimes, low-fuel pulses, docking chord, Tripod war-horn, and Heat-Ray charge/roar — zero external audio files.
- **MacBook Air 60 FPS Budget**: Fixed 2-light PBR + procedural `PMREM` envMap, GPU instanced pools, capped DPR (`Balanced` default `1.5×` with adaptive FPS guard), and `Low / Balanced / High` presets. Press `F3` (or open `?perf=1`) to inspect live FPS, frame ms, and draw calls.

## Controls

| Action | Keys / Input |
|---|---|
| Bank Left / Right | `A` / `D` or `←` / `→` |
| Pitch Up / Down | `W` / `S` or `↑` / `↓` (Invert Y available in Pause) |
| Fire Twin Plasma | `Space` (hold) or Left Click |
| Afterburner Boost | `Shift` (hold) |
| Barrel Roll Evade (i-frames) | `Q` / `E` or Double-tap Left / Right |
| Mute / Unmute SFX | `M` |
| Pause & Settings | `P` or `Esc` |
| Performance Overlay | `F3` |

## Local Development

```bash
npm install
npm run dev
```

## Verification & Build

```bash
npm run verify   # runs TypeScript typecheck, Vitest unit tests, and Vite production build
npm run preview  # preview dist/ locally
```
