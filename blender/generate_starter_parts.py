"""
Generate metric-scaled, Draco-compressed starter .glb assemblies for powertrain-sim-3d.
Run headless with Blender 4.x:
    blender --background --python blender/generate_starter_parts.py
"""
import math
import os
import bpy


OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "public", "models"))


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0


def make_material(name, rgba, metallic=0.8, roughness=0.28):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def export_glb(filepath):
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_draco_mesh_compression_enable=True,
    )


def build_ice_i4():
    reset_scene()
    mat_block = make_material("CastAluminum", (0.48, 0.52, 0.58, 1.0), 0.75, 0.34)
    mat_steel = make_material("MachinedSteel", (0.82, 0.84, 0.88, 1.0), 0.9, 0.2)
    mat_iron = make_material("CastIron", (0.28, 0.3, 0.34, 1.0), 0.82, 0.32)

    # EngineBlock (cutaway-aware)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.27))
    block = bpy.context.active_object
    block.name = "EngineBlock"
    block.scale = (1.34, 0.6, 0.82)
    block.data.materials.append(mat_block)

    # Crankshaft along X
    bpy.ops.mesh.primitive_cylinder_add(radius=0.045, depth=1.48, location=(0.0, 0.0, 0.0), rotation=(0.0, math.pi / 2, 0.0))
    crank = bpy.context.active_object
    crank.name = "Crankshaft"
    crank.data.materials.append(mat_steel)

    # Flywheel at rear (-X)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.28, depth=0.06, location=(-0.72, 0.0, 0.0), rotation=(0.0, math.pi / 2, 0.0))
    flywheel = bpy.context.active_object
    flywheel.name = "Flywheel"
    flywheel.data.materials.append(mat_iron)

    # 4 Pistons & Connecting Rods
    for idx, cx in enumerate([-0.45, -0.15, 0.15, 0.45], start=1):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.1, depth=0.14, location=(cx, 0.0, 0.45))
        piston = bpy.context.active_object
        piston.name = f"Piston_{idx}"
        piston.data.materials.append(mat_steel)

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, 0.0, 0.22))
        rod = bpy.context.active_object
        rod.name = f"ConRod_{idx}"
        rod.scale = (0.035, 0.04, 0.38)
        rod.data.materials.append(mat_steel)

    export_glb(os.path.join(OUT_DIR, "ice-i4.glb"))


def build_ev_motor():
    reset_scene()
    mat_stator = make_material("StatorHousing", (0.32, 0.36, 0.42, 1.0), 0.78, 0.3)
    mat_rotor = make_material("RotorCore", (0.3, 0.6, 0.73, 1.0), 0.85, 0.22)

    bpy.ops.mesh.primitive_cylinder_add(radius=0.38, depth=1.0, location=(0.0, 0.0, 0.0), rotation=(0.0, math.pi / 2, 0.0))
    stator = bpy.context.active_object
    stator.name = "EvMotor"
    stator.data.materials.append(mat_stator)

    bpy.ops.mesh.primitive_cylinder_add(radius=0.21, depth=0.86, location=(0.0, 0.0, 0.0), rotation=(0.0, math.pi / 2, 0.0))
    rotor = bpy.context.active_object
    rotor.name = "Rotor"
    rotor.data.materials.append(mat_rotor)

    export_glb(os.path.join(OUT_DIR, "ev-motor.glb"))


def build_wheel_assembly():
    reset_scene()
    mat_tire = make_material("TireRubber", (0.08, 0.09, 0.1, 1.0), 0.08, 0.88)
    mat_caliper = make_material("RossoCaliper", (0.85, 0.16, 0.11, 1.0), 0.45, 0.3)

    for side, y_pos in [("L", -1.0), ("R", 1.0)]:
        bpy.ops.mesh.primitive_cylinder_add(radius=0.445, depth=0.22, location=(0.0, y_pos, 0.0), rotation=(math.pi / 2, 0.0, 0.0))
        wheel = bpy.context.active_object
        wheel.name = f"Wheel_{side}"
        wheel.data.materials.append(mat_tire)

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.17, y_pos * 0.91, 0.04))
        cal = bpy.context.active_object
        cal.name = f"Caliper_{side}"
        cal.scale = (0.11, 0.09, 0.17)
        cal.data.materials.append(mat_caliper)

    export_glb(os.path.join(OUT_DIR, "wheel-assembly.glb"))


if __name__ == "__main__":
    build_ice_i4()
    build_ev_motor()
    build_wheel_assembly()
    print(f"Exported starter .glb assets to {OUT_DIR}")
