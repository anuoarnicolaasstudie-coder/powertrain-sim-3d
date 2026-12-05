# 3D Scene & Future Blender `.glb` Asset Convention

By default, `powertrain-sim-3d` renders zero-asset procedural Three.js meshes so the app works 100% offline with fast builds. To drop in custom Blender `.glb` assemblies later without rewriting kinematics, follow this node and coordinate contract.

## Coordinate System & Grounding
- **Units:** Meters (SI).
- **Axes:** `+X` = vehicle forward, `+Y` = up, `+Z` = vehicle right.
- **Driveline Centerline:** `POWERTRAIN_Y = 0.68 m` above the dyno floor (`y = 0`).
- **Wheel & Dyno Roller Geometry:** Tire outer radius `0.445 m` (bottom at `y = 0.235 m`), tangent to dyno roller radius `0.095 m` (center `y = 0.140 m`, base plate flush on `y = 0`).

## Drop-In `.glb` Path & Required Node Names
Place optional `.glb` bundles in `public/models/` (e.g., `public/models/ice-i4.glb`, `public/models/ev-motor.glb`, `public/models/driveline.glb`) using these exact Three.js `Object3D.name` identifiers so `useFrame` kinematic drivers bind directly:

| Assembly | Node Names | Driven DOF |
| --- | --- | --- |
| ICE Power Unit | `Crankshaft`, `Flywheel` | `rotation.x = +crankPhase` |
| ICE Pistons & Rods | `Piston_1`..`Piston_4`, `ConRod_1`..`ConRod_4` | `position.y` + `rotation.x = -atan2(pinZ, pistonY - pinY)` |
| EV Power Unit | `EvMotor`, `Rotor` | `rotation.x = +rotorPhase` |
| 2-Stage Coaxial Gearbox | `InputGear`, `Countershaft`, `OutputGear` | Tooth-locked `rotation.x` ratios |
| Rear Driveline | `Driveshaft`, `DiffPinion`, `DiffRing` | `rotation.x` (shaft/pinion), `rotation.z` (ring) |
| Wheels & Brakes | `Wheel_L`, `Wheel_R`, `Caliper_L`, `Caliper_R` | `Wheel_*` spins `-wheelAngle` on Z; `Caliper_*` stays stationary |
