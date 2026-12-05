# `powertrain-sim-3d` — Engineering Guidelines (`AGENTS.md`)

## Stack & Architecture
- **Stack:** Vite + React 18 + TypeScript (`strict: true`), `@react-three/fiber`, `@react-three/drei`, `three`, `katex`, `recharts`, `tailwindcss`, `vitest`, and `vite-plugin-pwa`.
- **Zero Backend:** Fully static client-side web app. No Python, FastAPI, Docker, or database servers. Runs via `npm run dev` (or `npm.cmd run dev` on Windows PowerShell).

## Hard Boundaries
1. **Pure Physics Layer (`src/physics/`):**
   - MUST contain **zero** React or Three.js imports.
   - All physics calculations must be deterministic and directly unit-testable in Node via Vitest.
2. **Strict SI Units Contract:**
   - Internal solver constants and state are strictly SI: `g = 9.81 m/s^2`, `rho = 1.225 kg/m^3`, mass (`kg`), length (`m`), force (`N`), torque (`N*m`), power (`W`), angular velocity (`rad/s`), linear speed (`m/s`), road grade (`rad`).
   - Conversions to human display units (`kW`, `km/h`, `RPM`, `deg`) happen **only** at the UI boundary (`src/components/`).
3. **Modularity:**
   - Keep individual source files concise and focused (target `< 250` lines per file).
4. **Data-Driven Presets (`src/presets/`):**
   - Vehicle presets live as validated JSON files (`src/presets/*.json`) validated by `validatePreset` so course examples can be added without modifying 3D or UI code.

## Folder Layout
- `src/types/` — Shared TypeScript interfaces (`powertrain.ts`)
- `src/physics/` — Pure SI physics solver, torque curve interpolation, and Vitest unit tests
- `src/presets/` — Built-in JSON vehicle presets, schema validator, and `localStorage` helpers
- `src/scene/` — Procedural Three.js / React Three Fiber 3D powertrain & force-arrow visualization
- `src/components/` — Study HUD (controls, live KaTeX math breakdown, Recharts curves, preset import/export)

## Verification Commands
```powershell
npx.cmd tsc --noEmit
npx.cmd vitest run
npm.cmd run build
```
