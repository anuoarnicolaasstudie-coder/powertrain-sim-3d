"""Build 225/45R18 Forged Wheel, Floating Cross-Drilled Brake Rotor & 6-Piston Caliper (.STEP + .GLB)."""
from __future__ import annotations

import math
import sys
from pathlib import Path

ROOT = Path(r"C:\Users\anuoa\.gemini\antigravity\scratch\powertrain-sim-3d")
if str(ROOT / "cad") not in sys.path:
    sys.path.insert(0, str(ROOT / "cad"))

from build123d import (
    Box,
    BuildPart,
    Compound,
    Cylinder,
    Locations,
    Mode,
    Shape,
)

from export_utils import NodeSpec, export_assembly_step_and_glb, merge_metadata

# True automotive scale (R = 315 mm matching ice-2l-na.json, 1416 mm track width)
TIRE_R_MM = 315.0
DISPLAY_SCALE = 0.445 / 0.315  # maps 315 mm -> 0.445 m scene radius
WHEEL_Z_MM = 1000.0 / DISPLAY_SCALE  # 707.865 mm -> 1.000 m scene track half-width


def build_single_wheel_and_caliper(side_sign: float) -> tuple[list[Shape], list[Shape], list[Shape], list[Shape]]:
    """Return (tire_shapes, rim_shapes, rotor_shapes, caliper_shapes) at side_sign (-1=L, +1=R)."""
    wz = side_sign * WHEEL_Z_MM
    inboard = -side_sign

    # 1. Tire carcass + shoulder bands
    with BuildPart() as tire:
        with Locations((0, 0, wz)):
            Cylinder(TIRE_R_MM, 152.0)
            Cylinder(218.0, 158.0, mode=Mode.SUBTRACT)
            # Central & lateral tread grooves
            for gz in (-40.0, 0.0, 40.0):
                with Locations((0, 0, wz + gz)):
                    pass
    # Carve radial circumferential grooves cleanly
    with BuildPart() as tire_cut:
        for gz in (-36.0, 0.0, 36.0):
            with Locations((0, 0, wz + gz)):
                Cylinder(TIRE_R_MM + 1.0, 6.0)
                Cylinder(TIRE_R_MM - 5.0, 8.0, mode=Mode.SUBTRACT)
    tire_final = tire.part - tire_cut.part

    # 2. Forged 5-split-spoke Y-alloy rim + center hub + 5 lug bolts
    with BuildPart() as rim_barrel:
        with Locations((0, 0, wz)):
            Cylinder(218.0, 156.0)
            Cylinder(204.0, 162.0, mode=Mode.SUBTRACT)
        # Hub bore + mounting flange
        with Locations((0, 0, wz + side_sign * 22.0)):
            Cylinder(68.0, 82.0)
        for a_idx in range(5):
            a = a_idx * (2.0 * math.pi / 5.0)
            for off in (-0.22, 0.22):
                ang = a + off * 0.55
                sx = 136.0 * math.cos(ang)
                sy = 136.0 * math.sin(ang)
                with Locations((sx, sy, wz + side_sign * 52.0)):
                    Box(148.0, 17.0, 16.0, rotation=(0, 0, math.degrees(a + off)))
            # Lug bolt
            lx = 46.0 * math.cos(a)
            ly = 46.0 * math.sin(a)
            with Locations((lx, ly, wz + side_sign * 66.0)):
                Cylinder(8.0, 18.0)

    # 3. Cross-drilled & slotted floating two-piece brake rotor (inboard side)
    rz = wz + inboard * 54.0
    with BuildPart() as rotor:
        with Locations((0, 0, rz)):
            Cylinder(162.0, 22.0)
            Cylinder(82.0, 28.0)
        # Radial cooling holes
        for h_idx in range(12):
            ha = h_idx * (2.0 * math.pi / 12.0)
            for rr in (110.0, 136.0):
                with Locations((rr * math.cos(ha), rr * math.sin(ha), rz)):
                    Cylinder(4.8, 26.0, mode=Mode.SUBTRACT)

    # 4. Stationary 6-Piston Rosso Corsa Monobloc Brake Caliper (clear of rotor +/-2.5 mm!)
    cal_shapes: list[Shape] = []
    with BuildPart() as caliper:
        # Outer body wrapping rotor arc at r = 132..192 mm on +X side
        with Locations((134.0, 18.0, rz)):
            Box(84.0, 152.0, 66.0, rotation=(0, 0, 8.0))
        # Open rotor channel slot (28mm wide around 22mm rotor)
        with Locations((120.0, 18.0, rz)):
            Box(102.0, 162.0, 28.0, rotation=(0, 0, 8.0), mode=Mode.SUBTRACT)
        # 3 outboard piston bosses
        for py in (-40.0, 18.0, 76.0):
            with Locations((138.0, py, rz + side_sign * 34.0)):
                Cylinder(15.0, 10.0)
    cal_shapes.append(caliper.part)

    return [tire_final], [rim_barrel.part], [rotor.part], cal_shapes


def build_and_export() -> dict:
    tire_l, rim_l, rotor_l, cal_l = build_single_wheel_and_caliper(-1.0)
    tire_r, rim_r, rotor_r, cal_r = build_single_wheel_and_caliper(1.0)

    nodes: list[NodeSpec] = [
        NodeSpec("Wheel_L", [*rim_l, *rotor_l], (208, 214, 224, 255), 0.92, 0.20, (0, 0, -WHEEL_Z_MM), 1.0),
        NodeSpec("Wheel_L_Tire", tire_l, (26, 28, 33, 255), 0.08, 0.85, (0, 0, -WHEEL_Z_MM), 1.4, parent_name="Wheel_L"),
        NodeSpec("Caliper_L", cal_l, (218, 41, 28, 255), 0.52, 0.28, (0, 0, -WHEEL_Z_MM), 1.0),
        NodeSpec("Wheel_R", [*rim_r, *rotor_r], (208, 214, 224, 255), 0.92, 0.20, (0, 0, WHEEL_Z_MM), 1.0),
        NodeSpec("Wheel_R_Tire", tire_r, (26, 28, 33, 255), 0.08, 0.85, (0, 0, WHEEL_Z_MM), 1.4, parent_name="Wheel_R"),
        NodeSpec("Caliper_R", cal_r, (218, 41, 28, 255), 0.52, 0.28, (0, 0, WHEEL_Z_MM), 1.0),
    ]

    step_path = ROOT / "cad" / "exports" / "wheel-brake.step"
    glb_path = ROOT / "public" / "models" / "wheel-assembly.glb"
    stats = export_assembly_step_and_glb(nodes, step_path, glb_path, material_prefix="wheel")
    meta = {
        "displayScale": round(DISPLAY_SCALE, 6),
        "tireRadiusMm": TIRE_R_MM,
        "wheelZ_Mm": round(WHEEL_Z_MM, 3),
        "glbBytes": stats["glbBytes"],
        "totalTriangles": stats["totalTriangles"],
    }
    merge_metadata(ROOT / "src" / "scene" / "assets" / "cadMetadata.json", "wheel", meta)
    return {"stats": stats, "meta": meta}


out = build_and_export()
print("WHEEL_EXPORT_OK", out["stats"]["glbBytes"], out["stats"]["totalTriangles"])
result = Compound(children=[])
