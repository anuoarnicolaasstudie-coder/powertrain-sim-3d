# `powertrain-sim-3d` — Engineering Guidelines (`AGENTS.md`)

## Stack & Architecture
- **Stack:** Vite + React 18 + TypeScript (`strict: true`), `@react-three/fiber`, `@react-three/drei`, `three`, `katex`, `recharts`, `tailwindcss`, `vitest`, and `vite-plugin-pwa`.
- **Zero Backend:** Fully static client-side web app. No runtime Python, FastAPI, Docker, or database servers. Runs via `npm run dev` (or `npm.cmd run dev` on Windows PowerShell).
- **Offline Build123d B-Rep CAD Pipeline (`cad/`):** Parametric OpenCASCADE B-Rep generators (`cad/build_*.py`) export 1:1 mm `.STEP` assemblies (`cad/exports/*.step`, audited zero-interference via `gemcad_check_step`) and uncompressed multi-node SI-meter `.glb` bundles (`public/models/*.glb`) auto-loaded offline with `src/scene/assets/cadMetadata.json` (with procedural fallbacks intact).

## Hard Boundaries
1. **Pure Physics Layer (`src/physics/`):**
   - MUST contain **zero** React or Three.js imports.
   - All physics calculations (`solver.ts`, `inertia.ts`, `traction.ts`, `iceCycle.ts`, `evDrive.ts`, `evDerate.ts`, `thermal.ts`, `torqueCurves.ts`) must be deterministic and directly unit-testable via Vitest.
2. **Strict SI Units Contract:**
   - Internal solver constants and state are strictly SI: `g = 9.81 m/s^2`, `rho = 1.225 kg/m^3`, mass (`kg`), length (`m`), force (`N`), pressure (`Pa`), torque (`N*m`), power (`W`), angular velocity (`rad/s`), linear speed (`m/s`), road grade (`rad`), energy (`J`).
   - Conversions to human display units (`kW`, `km/h`, `bar`, `g/kWh`, `RPM`, `deg`, `C`) happen **only** at the UI boundary (`src/components/`).
3. **Modularity:**
   - Every file under `src/` MUST remain strictly `< 250` lines.
4. **Data-Driven Presets (`src/presets/`):**
   - Vehicle presets live as validated JSON files (`src/presets/*.json`) checked by `validatePreset`.

## Folder Layout
- `cad/` — Parametric Build123d generators + verified `.step` exports in `cad/exports/`:
  - Pipeline: `assembly_build.py` (parallel build → audit → export), `export_utils.py` (multi-material GLB writer, STEP, interference audit), `cad_helpers.py`; dependencies in `cad/requirements.txt`
  - ICE: `ice_params.py`, `ice_rotating.py`, `ice_castings.py`, `ice_breathing.py`, `ice_ancillaries.py` → `build_ice_i4.py`
  - Gearbox & final drive: `gear_params.py`, `gear_train.py`, `gearbox_case.py`, `driveline_diff.py` → `build_gearbox.py`
  - EV: `ev_params.py`, `ev_machine.py`, `ev_housing.py` → `build_ev_motor.py`
  - Chassis & wheel ends: `build_chassis.py`, `build_wheel_brake.py`
- `matlab/` — Cross-verification scripts (`verify_powertrain_solver.m` for MATLAB R2026a `ode45`, `verify_powertrain_scipy.py` for SciPy `DOP853`)
- `public/models/` — Auto-loaded B-Rep `.glb` bundles (`ice-i4.glb`, `ev-motor.glb`, `wheel-assembly.glb`)
- `src/types/` — Shared TypeScript interfaces (`powertrain.ts`)
- `src/physics/` — Pure SI physics solver, ICE thermodynamics/crank, EV IPMSM dq-axis, thermal capacitance, and Vitest tests
- `src/presets/` — Built-in JSON vehicle presets, schema validator, and `localStorage` helpers
- `src/scene/` — Hybrid `.glb` + procedural Three.js / R3F driveline & grounded dyno rig
- `src/components/` — Ferrari Editorial (`DESIGN.md`) Study HUD

## Verification Commands
```powershell
npx.cmd tsc --noEmit
npx.cmd vitest run
npm.cmd run build
```
