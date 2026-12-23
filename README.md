# Powertrain Sim 3D

**Live Simulator (Auto-Updated on Every Push):** https://anuoarnicolaasstudie-coder.github.io/powertrain-sim-3d/

Interactive 3D Automotive Powertrain Simulator featuring real parametric Build123d / OpenCASCADE B-Rep CAD assemblies, coupled SI-unit dynamics, and live KaTeX / Recharts engineering diagnostics.

- **Always-Latest Web App:** https://anuoarnicolaasstudie-coder.github.io/powertrain-sim-3d/ *(auto-built and deployed to GitHub Pages via `.github/workflows/deploy.yml` on every push to `main`)*
- **GitHub Repository:** https://github.com/anuoarnicolaasstudie-coder/powertrain-sim-3d

## Key Capabilities
- **Parametric B-Rep 3D Driveline (`cad/`, `public/models/`):**
  - **2.0L DOHC 16V I4 (`ice-i4.glb`):** 86 × 86 mm open-deck block with iron liners, eight-counterweight crankshaft in five main bearings, I-beam rods, slipper pistons with ring packs, pent-roof head with real ports, seats and guides, bucket tappets, roller cam chain with guides and tensioner, serpentine accessory drive, starter, filter and clutch. Switchable between a tubular 4-1 header and a cast-manifold turbocharger with bladed turbine and compressor wheels in true volutes.
  - **800V 8-Pole IPMSM & SiC Inverter (`ev-motor.glb`):** 48-slot laminated stator with an eight-layer hairpin winding (192 formed and welded pins), step-skewed double-V rotor, spiral water jacket, resolver, and an inverter with three SiC half-bridges, film DC-link capacitor, laminated busbars, current sensors, gate-driver and control boards.
  - **6-Speed Constant-Mesh Gearbox, Propshaft & Differential (`gearbox-diff.glb`):** Involute helical gear pairs that mesh tooth for tooth, dog-clutch synchronizers with blocker rings, forks and rails sliding per gear (`G1`–`G6`), ribbed split case with bellhousing, U-joint propshaft and a 41:10 bevel final drive with spider gears.
  - **Museum cutaway:** housings, stator and winding switch to true B-Rep sections with red cut faces instead of turning translucent.
  - **Rolling Motorsport Chassis (`chassis-rig.glb`) & Forged Wheel/Brake End (`wheel-assembly.glb`):** 3-state `CHASSIS` view (`Off` | `X-Ray` | `Solid`), 2×2 twill carbon monocoque, double-wishbone & compressing coilovers, spinning front/rear 10-spoke wheels, ICE cooling/exhaust vs. EV skateboard battery pack, and glowing brake rotors above 250 °C.
- **Pure SI Physics & Thermodynamics (`src/physics/`):** Zero React/Three imports, deterministic SI units (`g = 9.81 m/s²`, `ρ = 1.225 kg/m³`), RK4 longitudinal integration, dynamic turbocharger spool lag, blended EV regen + hydraulic braking + rotor thermal capacitance, weight transfer pitch squat/dive, 4-stroke Wiebe $P\text{–}V$ cycle, and SciPy `DOP853` cross-verification.
- **Ferrari Editorial Study HUD (`src/components/`):** Live 0–100 / 100–200 km/h benchmarks, automated `WOT DYNO PULL` (`G1`–`G6` auto-upshift) & `HARD BRAKE` panic stop, KaTeX symbol/equation breakdowns, Recharts Dyno / Tractive / Cycle & EV Loss charts, Interactive 3D Part Inspector, and validated JSON preset import/export.

## Regenerating the CAD Models
The models are committed, so this is only needed after editing `cad/`. Each script builds in parallel, audits every solid pair for interference and writes the `.glb`, `.step` and metadata (pass `--no-audit` for a quick look):
```bash
pip install -r cad/requirements.txt
python cad/build_ice_i4.py
python cad/build_gearbox.py
python cad/build_ev_motor.py
```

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
