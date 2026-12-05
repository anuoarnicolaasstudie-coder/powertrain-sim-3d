# Powertrain Sim 3D

Interactive 3D Automotive Powertrain Simulator with live SI-unit physics derivations and performance curves.

- **Live Website (GitHub Pages):** https://anuoarnicolaasstudie-coder.github.io/powertrain-sim-3d/
- **Repository:** https://github.com/anuoarnicolaasstudie-coder/powertrain-sim-3d

## Features (v1)
- **Procedural 3D Driveline Viewport:** Switchable 4-cylinder inline ICE crank/piston assembly and EV permanent-magnet motor, meshing gearbox gears scaled by active gear ratio, driveshaft, differential, driven wheels, cutaway/exploded views, and live 3D tractive vs. resistive force arrows.
- **Pure SI-Unit Physics Solver (`src/physics/`):** Deterministic TypeScript solver with zero React or Three.js imports (`g = 9.81 m/s²`, `ρ = 1.225 kg/m³`), clutch-slip ICE launch floor, redline rev-limiter, and golden hand-calculated Vitest unit tests.
- **Study HUD:** Parameter sliders & SI overrides, live KaTeX formula breakdown with real-time symbol substitution, dual-axis Recharts Torque & Power vs. RPM chart with active operating-point markers, and validated JSON preset import/export.

## Folder Layout
- `src/types/` — Core TypeScript interfaces (`powertrain.ts`)
- `src/physics/` — Pure SI physics solver, piecewise torque curves, and Vitest benchmarks
- `src/presets/` — Built-in JSON vehicle presets (`ice-2l-na.json`, `ev-150kw.json`), schema validator, and `localStorage` persistence
- `src/scene/` — React Three Fiber / Three.js procedural 3D components
- `src/components/` — Study HUD (controls, KaTeX math panel, Recharts performance chart, preset import/export)

## Local Development & Verification
```bash
npm install
npm run dev
```

Run checks:
```bash
npx tsc --noEmit
npx vitest run
npm run build
```
