# 3D Scene & B-Rep CAD Asset Contract (`src/scene/`)

`powertrain-sim-3d` ships verified OpenCASCADE / Build123d B-Rep `.glb` models in `public/models/` (generated from `cad/build_*.py`, alongside 1:1 mm `.step` exports in `cad/exports/`), with exact geometric dimensions recorded in `src/scene/assets/cadMetadata.json`. Procedural Three.js meshes remain built in as a zero-asset fallback.

## Coordinate System & Grounding
- **Units:** Meters (SI) in `.glb` (1:1 mm in `.step`, scaled via `cadMetadata.json` `displayScale` so built-in `.glb`s retain authentic SI scale inside Blender/CAD viewers).
- **Axes:** `+X` = vehicle forward / engine front, `+Y` = up, `+Z` = vehicle right (`+Z` intake side, `-Z` exhaust side).
- **Driveline Centerline:** `POWERTRAIN_Y = 0.68 m` above the dyno floor (`y = 0`).
- **Wheel & Dyno Roller Geometry:** Scene tire outer radius `0.445 m` (bottom at `y = 0.235 m`), tangent to dyno roller radius `0.095 m` (center `y = 0.140 m`, base plate flush on `y = 0`).

## Required & Optional Named `.glb` Nodes

| Assembly | Node Names | Driven DOF |
| --- | --- | --- |
| ICE Power Unit | `Crankshaft`, `Flywheel`, `IntakeCam`, `ExhaustCam`, `ThrottlePlate` | `Crankshaft`/`Flywheel` `rotation.x = +theta`, `Cams` `+0.5*theta`, `ThrottlePlate` `rotation.y` |
| ICE Pistons & Valves | `Piston_1`..`Piston_4`, `ConRod_1`..`ConRod_4`, `Valve_In_1..4`, `Valve_Ex_1..4` | Slider-crank `y`, `-atan2(pinZ, pistonY-pinY)`, `±18°` valve lift |
| ICE Housing (Cutaway) | `Block`, `OilPan`, `CylinderHead`, `ValveCover` | Opacity toggle on cutaway |
| EV Power Unit | `EvMotor`, `InverterCover`, `StatorCore`, `InverterInternals`, `Rotor` | Cutaway on `EvMotor`/`InverterCover`; `Rotor` `rotation.x = +rotorPhase` |
| Wheels & Brakes | `Wheel_L` (child `Wheel_L_Tire`), `Wheel_R` (child `Wheel_R_Tire`), `Caliper_L`, `Caliper_R` | `Wheel_*` spins `-wheelAngle` on Z; `Caliper_*` stays stationary |
