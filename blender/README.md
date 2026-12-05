# Blender 4.x Asset Pipeline (`powertrain-sim-3d`)

This folder provides a starter Blender `bpy` script to generate metric-scaled, Draco-compressed `.glb` powertrain assemblies that bind directly to the live kinematics in `powertrain-sim-3d`.

## Export Standards
- **Units:** Metric (`1.0 Blender unit = 1.0 m`).
- **Orientation:** `+X` = vehicle forward, `+Y` = up on glTF export (`export_yup=True`), `+Z` = vehicle right.
- **Compression:** Draco mesh compression enabled (`export_draco_mesh_compression_enable=True`).
- **Outliner Node Names:**
  - `ice-i4.glb`: `Crankshaft`, `Flywheel`, `Piston_1`..`Piston_4`, `ConRod_1`..`ConRod_4` (plus optional `EngineBlock` for cutaway opacity)
  - `ev-motor.glb`: `EvMotor`, `Rotor`
  - `wheel-assembly.glb`: `Wheel_L`, `Wheel_R`, `Caliper_L`, `Caliper_R`

## Generate Starter `.glb` Files Headless
```powershell
blender --background --python blender/generate_starter_parts.py
```

Generated `.glb` files are written to `public/models/` and can also be dragged and dropped directly into the **Presets → 3D Models (GLB)** panel in the browser for instant live node validation.
