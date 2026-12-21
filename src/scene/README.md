# 3D Scene & B-Rep CAD Asset Contract (`src/scene/`)

`powertrain-sim-3d` ships verified OpenCASCADE / Build123d B-Rep `.glb` models in `public/models/` (generated from `cad/build_*.py`, alongside 1:1 mm `.step` exports in `cad/exports/`), with exact geometric dimensions recorded in `src/scene/assets/cadMetadata.json`. Procedural Three.js meshes remain built in as a zero-asset fallback.

The shipped `.glb` files are compressed with `EXT_meshopt_compression`. Run `npm run models:compress` after every `cad/build_*.py` export. Blender's built-in glTF importer may not open the compressed files: use the `.step` files there, or export again from `cad/` without compressing.

## Coordinate System & Grounding
- **Units:** Meters (SI) in `.glb` (1:1 mm in `.step`, scaled via `cadMetadata.json` `displayScale` so built-in `.glb`s retain authentic SI scale inside Blender/CAD viewers).
- **Axes:** `+X` = vehicle forward / engine front, `+Y` = up, `+Z` = vehicle right (`+Z` intake side, `-Z` exhaust side).
- **Driveline Centerline:** `POWERTRAIN_Y = 0.68 m` above the dyno floor (`y = 0`).
- **Wheel & Twin-Roller Dyno Geometry:** Scene tire outer radius `0.445 m` cradled between twin knurled dyno rollers (`ROLLER_R = 0.095 m`, `dx = ±0.18 m`, `y = 0.171 m`, base flush on `y = 0`).

## Required & Optional Named `.glb` Nodes

| Assembly | Node Names | Driven DOF |
| --- | --- | --- |
| ICE Power Unit | `Crankshaft`, `Flywheel`, `IntakeCam`, `ExhaustCam`, `ThrottlePlate`, `FuelSystem`, `IgnitionCoils`, `TimingDrive`, `Accessories`, `OilDipstick` | `Crankshaft`/`Flywheel` `rotation.x = +theta`, `Cams` `+0.5*theta`, `ThrottlePlate` `rotation.y` |
| ICE Turbocharger | `TurboHousing` (`TurboCompressor`, `TurboWastegate`, `TurboOilFeed`), `TurboWheel` | Toggled ON when `boostMaxPa > 0`; `TurboWheel` `rotation.x` synced to `turboRpm` + turbine heat glow |
| ICE Pistons & Valves | `Piston_1..4`, `ConRod_1..4`, `Valve_I1..I8` / `Valve_In_1..4`, `Valve_E1..E8` / `Valve_Ex_1..4` | Slider-crank `y`, `-atan2(pinZ, pistonY-pinY)`, `±18°` valve lift |
| ICE Housing (Cutaway) | `Block`, `OilPan`, `CylinderHead`, `ValveCover`, `IntakeManifold`, `ExhaustHeader` | Cutaway opacity on `Block`/`Head`/`Cover`/`OilPan`; thermal heat tint on `ExhaustHeader` + internal cutaway lights |
| EV Power Unit | `EvMotor`, `InverterCover`, `StatorCore`, `CopperHairpins`, `InverterInternals`, `HvCables`, `Rotor`, `RotorMagnets` | Cutaway on `EvMotor`/`InverterCover`; `Rotor` `rotation.x = +rotorPhase` + stator air-gap flux FX |
| Gearbox & Diff | `GearboxHousing`, `InputShaft`, `CounterShaft`, `OutputShaft`, `MainGear_1..6`, `CounterGear_1..6`, `Synchro_12/34/56`, `ShiftFork_12/34/56`, `Driveshaft`, `DiffHousing`, `DiffPinion`, `DiffRingCarrier` | Exact shaft/gear ratios, axial synchro/fork slide on G1–G6, active gear torque highlight |
| Wheels & Brakes | `Wheel_L`/`R` (child `Wheel_*_Tire`, `Rotor_*`), `Caliper_L`/`R`, `Upright_L`/`R` | `Wheel_*` spins `-wheelAngle` on Z; cherry-red brake rotor glow above `250 °C` |
| Rolling Chassis Rig | `ChassisSubframe`, `ChassisMonocoque`, `RearSusp_L/R`, `Coilover_L/R` (`*_Spring`), `IceCoolingExhaust`, `EvBatteryPack`, `FrontAxleSteering` | `OFF \| X-RAY \| SOLID` modes (Fresnel ghost carbon vs 2x2 twill carbon), live `pitchRad` & `rearCompM` coilover travel |
