# Powertrain Sim 3D

**Live Simulator (Auto-Updated on Every Push):** https://anuoarnicolaasstudie-coder.github.io/powertrain-sim-3d/

Interactive 3D Automotive Powertrain Simulator featuring real parametric Build123d / OpenCASCADE B-Rep CAD assemblies, coupled SI-unit dynamics, and live KaTeX / Recharts engineering diagnostics.

- **Always-Latest Web App:** https://anuoarnicolaasstudie-coder.github.io/powertrain-sim-3d/ *(auto-built and deployed to GitHub Pages via `.github/workflows/deploy.yml` on every push to `main`)*
- **GitHub Repository:** https://github.com/anuoarnicolaasstudie-coder/powertrain-sim-3d

## Key Capabilities
- **Parametric B-Rep 3D Driveline (`cad/`, `public/models/`):**
  - **2.0L DOHC 16V I4 (`ice-i4.glb`):** Switchable Naturally Aspirated or Turbocharged (`TurboHousing` + spinning `TurboWheel` + wastegate), reciprocating pistons/rods/crankshaft, 16 valvetrain springs/camshafts, smooth C2 intake manifold, swept 4-1 headers, and cutaway combustion bore glow.
  - **800V 8-Pole IPMSM & SiC Inverter (`ev-motor.glb`):** Translucent stator core revealing Dual-V `RotorMagnets`, interwoven copper hairpin windings, rotating electromagnetic flux field, and cutaway SiC inverter coldplate, busbars, capacitors, gate-driver PCB, and HV orange interlocks.
  - **6-Speed Coaxial Gearbox, Driveshaft & Differential (`gearbox-diff.glb`):** Articulated `Synchro_12`/`34`/`56` & `ShiftFork_*` sleeves sliding per gear (`G1`–`G6`), U-joint driveshaft, and bevel/ring differential carrier.
  - **Rolling Motorsport Chassis (`chassis-rig.glb`) & Forged Wheel/Brake End (`wheel-assembly.glb`):** 3-state `CHASSIS` view (`Off` | `X-Ray` | `Solid`), 2×2 twill carbon monocoque, double-wishbone & compressing coilovers, spinning front/rear 10-spoke wheels, ICE cooling/exhaust vs. EV skateboard battery pack, and glowing brake rotors above 250 °C.
- **Pure SI Physics & Thermodynamics (`src/physics/`):** Zero React/Three imports, deterministic SI units (`g = 9.81 m/s²`, `ρ = 1.225 kg/m³`), RK4 longitudinal integration, dynamic turbocharger spool lag, blended EV regen + hydraulic braking + rotor thermal capacitance, weight transfer pitch squat/dive, 4-stroke Wiebe $P\text{–}V$ cycle, and SciPy `DOP853` cross-verification.
- **Ferrari Editorial Study HUD (`src/components/`):** Live 0–100 / 100–200 km/h benchmarks, automated `WOT DYNO PULL` (`G1`–`G6` auto-upshift) & `HARD BRAKE` panic stop, KaTeX symbol/equation breakdowns, Recharts Dyno / Tractive / Cycle & EV Loss charts, Interactive 3D Part Inspector, and validated JSON preset import/export.

## Local Development & Verification
```powershell
npm.cmd install
npm.cmd run dev
```

Verification gates:
```powershell
npx.cmd tsc --noEmit
npx.cmd vitest run
npm.cmd run build
```
