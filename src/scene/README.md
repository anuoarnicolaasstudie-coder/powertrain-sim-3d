# 3D Scene & B-Rep CAD Asset Contract (`src/scene/`)

`powertrain-sim-3d` ships verified OpenCASCADE / Build123d B-Rep `.glb` models in `public/models/` (generated from `cad/build_*.py`, alongside 1:1 mm `.step` exports in `cad/exports/`), with exact geometric dimensions recorded in `src/scene/assets/cadMetadata.json`. Procedural Three.js meshes remain built in as a zero-asset fallback.

## Camera
| Input | Action |
| --- | --- |
| Drag / one finger | Orbit. The pivot sits at the depth of the part you grabbed. |
| Right-drag, middle-drag or Shift+drag / two fingers | Slide |
| Scroll or pinch | Zoom to the pointer; scrolling on passes through surfaces |
| `W A S D`, `Q` / `E`, arrow keys | Fly along the view direction, down / up. `Shift` is 3x faster. |
| Double-click a part | Glide in and centre on it |

The view buttons glide back to a preset. After a manual move no preset is active, so switching vehicle or exploding the assembly leaves the camera alone. The camera maths is in `camera/freeCamera.ts` (unit tested); `components/CameraRig.tsx` connects it to drei's `CameraControls`.

## Coordinate System & Grounding
- **Units:** Meters (SI) in `.glb` (1:1 mm in `.step`, scaled via `cadMetadata.json` `displayScale` so built-in `.glb`s retain authentic SI scale inside Blender/CAD viewers).
- **Axes:** `+X` = vehicle forward / engine front, `+Y` = up, `+Z` = vehicle right (`+Z` intake side, `-Z` exhaust side).
- **Driveline Centerline:** `POWERTRAIN_Y = 0.68 m` above the dyno floor (`y = 0`).
- **Wheel & Twin-Roller Dyno Geometry:** Scene tire outer radius `0.445 m` cradled between twin knurled dyno rollers (`ROLLER_R = 0.095 m`, `dx = ±0.18 m`, `y = 0.171 m`, base flush on `y = 0`).

## Required & Optional Named `.glb` Nodes

| Assembly | Node Names | Driven DOF |
| --- | --- | --- |
| ICE Power Unit | `Crankshaft`, `Flywheel`, `IntakeCam`, `ExhaustCam`, `ThrottlePlate`, `FuelSystem`, `IgnitionCoils`, `SparkPlugs`, `TimingDrive`, `ChainLinkInner/Outer`, `Accessories`, `Pulley*`, `StarterMotorUnit`, `OilFilter`, `OilDipstick` | SAE J824 rotation (clockwise seen from the front): `Crankshaft`/`Flywheel` `rotation.x = -theta`, cams `-theta/2`; chain links are instanced along the sprocket path, pulleys turn at their belt ratio, `ThrottlePlate` `rotation.y` |
| ICE Turbocharger | `TurboHousing` (`TurboCompressor`, `TurboWastegate`, `TurboOilFeed`), `TurboWheel` | Toggled ON when `boostMaxPa > 0`; `TurboWheel` `rotation.x` synced to `turboRpm` + turbine heat glow |
| ICE Pistons & Valves | `Piston_1..4`, `ConRod_1..4`, `Valve_I1..I8` / `Valve_In_1..4`, `Valve_E1..E8` / `Valve_Ex_1..4`, `ValveSpring_*` | Exact slider-crank and cam-law lift from `src/physics/valvetrain.ts`; valves slide along their `±18°` axis, springs compress against the head seat |
| ICE Housing (Cutaway) | `Block`, `CrankMainCaps`, `HeadGasket`, `OilPan`, `CylinderHead`, `CamCaps`, `ValveCover`, `TimingCover`, `IntakeManifold`, `ExhaustHeader`, `TurboManifold` | Swapped for their `*_Section` twins in cutaway mode; thermal glow on `ExhaustHeader` / `TurboManifold` |
| EV Power Unit | `EvMotor`, `EvEndShield`, `ResolverStator`, `InverterCover`, `StatorCore`, `CopperHairpins`, `InverterInternals` (`InverterSiCModules`, `InverterCaps`, `InverterGatePcb`, …), `HvCables`, `Rotor`, `RotorMagnets` | Section twins for housing, stator, winding and inverter lid; `Rotor` `rotation.x = -rotorPhase`; air-gap flux shell locked to the rotor, leading by the torque angle |
| Gearbox & Diff | `GearboxHousing`, `InputShaft`, `CounterShaft`, `OutputShaft`, `MainGear_1..6`, `CounterGear_1..6`, `Synchro_12/34/56`, `ShiftFork_12/34/56`, `Driveshaft`, `DiffHousing`, `DiffPinion`, `DiffRingCarrier` | `InputShaft` `-theta`, `CounterShaft` `+theta/1.5`; every `MainGear_*` is a child of `OutputShaft` and free-runs at its own constant-mesh speed; axial synchro/fork slide on G1–G6, active gear torque highlight, `ShiftActuator` and selectors hidden in EV mode |
| Wheels & Brakes | `Wheel_L`/`R` (child `Wheel_*_Tire`, `Rotor_*`), `Caliper_L`/`R`, `Upright_L`/`R` | `Wheel_*` spins `-wheelAngle` on Z; cherry-red brake rotor glow above `250 °C` |
| Rolling Chassis Rig | `ChassisSubframe`, `ChassisMonocoque`, `RearSusp_L/R`, `Coilover_L/R` (`*_Spring`), `IceCoolingExhaust`, `EvBatteryPack`, `FrontAxleSteering` | `OFF \| X-RAY \| SOLID` modes (Fresnel ghost carbon vs 2x2 twill carbon), live `pitchRad` & `rearCompM` coilover travel |

## Museum Cutaway
Housings ship twice: the full part and a `<Name>_Section` twin that is a real B-Rep boolean section with display-red cut faces. `cadMetadata.json` lists the removed region of each sectioned part under `<assembly>.sections` as `[minX, minY, minZ, maxX, maxY, maxZ]` in node-space metres. `cutaway/sectionCutaway.ts` shows the twin and keeps the removed volume legible as a Fresnel ghost; listed nodes without a twin become a ghost completely. Custom GLBs without `*_Section` nodes fall back to translucent housings.

## Materials
Material names in the built-in GLBs are finish roles (`castAluminum`, `carburizedGear`, `enamelCopper`, …). `materials/pbrRoles.json` is the single source for their colour, metalness and roughness, shared by the CAD exporter and the runtime. `materials/surfaceDetail.ts` adds the micro-surface (sand-cast grain, fly-cut and turned marks, plateau hone, crinkle coat, lamination edges, temper colours) procedurally in object space, so the models need neither UVs nor textures.

## Ambient Occlusion
`components/AmbientOcclusion.tsx` adds ground-truth ambient occlusion (`GTAOPass`) for contact shading in ribs, gear gaps and opened housings. It turns itself off when the frame rate stays below 34 fps. Set `localStorage['powertrain-sim-ambient-occlusion']` to `on` or `off` to pin it.
