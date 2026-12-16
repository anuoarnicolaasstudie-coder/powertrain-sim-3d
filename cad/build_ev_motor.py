"""Build 150 kW 8-Pole IPMSM Traction Motor & SiC Inverter B-Rep CAD (.STEP + .GLB)."""
from __future__ import annotations

import math
import sys
from pathlib import Path

ROOT = Path(r"C:\Users\anuoa\.gemini\antigravity\scratch\powertrain-sim-3d")
if str(ROOT / "cad") not in sys.path:
    sys.path.insert(0, str(ROOT / "cad"))

from build123d import (
    Box,
    BuildLine,
    BuildPart,
    BuildSketch,
    Circle,
    Compound,
    Cylinder,
    Locations,
    Mode,
    Plane,
    Shape,
    Spline,
    sweep,
)

from export_utils import NodeSpec, export_assembly_step_and_glb, merge_metadata

DISPLAY_SCALE = 2.65


def build_ev_motor_parts():
    """Construct housing, separate dark steel stator, copper hairpins, Dual-V IPM rotor, & connected SiC inverter."""
    # 1. EvMotor outer finned barrel housing + pedestal legs + side HV terminal bosses
    with BuildPart() as housing:
        Cylinder(144.0, 360.0, rotation=(0, 90, 0))
        Cylinder(126.5, 342.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((-174.0, 0, 0)):
            Cylinder(26.0, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for sz in (-154.0, 154.0):
            with Locations((70.0, 48.0, sz)):
                Box(74.0, 48.0, 30.0)
        for fx in (-135.0, -90.0, -45.0, 0.0, 45.0, 90.0, 135.0):
            with Locations((fx, 0, 0)):
                Cylinder(161.0, 7.0, rotation=(0, 90, 0))
            with Locations((fx, 0, 0)):
                Cylinder(126.5, 10.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for mx in (-105.0, 105.0):
            with Locations((mx, -158.0, 0)):
                Box(46.0, 50.0, 210.0)

    # 2A. StatorCore (smooth laminated dark silicon steel barrel with inner 24 slots)
    with BuildPart() as stator_steel:
        Cylinder(125.5, 250.0, rotation=(0, 90, 0))
        Cylinder(80.0, 256.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for idx in range(24):
            a = idx * (2.0 * math.pi / 24.0)
            sy = 84.0 * math.cos(a)
            sz = 84.0 * math.sin(a)
            with Locations((0, sy, sz)):
                Box(254.0, 9.0, 7.5, rotation=(math.degrees(a), 0, 0), mode=Mode.SUBTRACT)

    # 2B. Separate CopperHairpins node (bright copper end-turn crowns on both stator ends)
    hairpins: list[Shape] = []
    for end_x in (-142.0, 142.0):
        for idx in range(24):
            a = idx * (2.0 * math.pi / 24.0)
            hy = 104.0 * math.cos(a)
            hz = 104.0 * math.sin(a)
            with BuildPart() as hp:
                with Locations((end_x, hy, hz)):
                    Box(30.0, 8.5, 13.0, rotation=(math.degrees(a) + 18.0, 0, 12.0))
            hairpins.append(hp.part)

    # 3. Spinning 8-pole Dual-V IPM Rotor + splined output shaft extending to gearbox
    with BuildPart() as rotor_core:
        Cylinder(77.5, 290.0, rotation=(0, 90, 0))
        Cylinder(22.0, 296.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((-56.0, 0, 0)):
            Cylinder(21.5, 368.0, rotation=(0, 90, 0))
        for p in range(8):
            ang = p * (2.0 * math.pi / 8.0)
            for sgn in (-1.0, 1.0):
                my = 58.0 * math.cos(ang + sgn * 0.17)
                mz = 58.0 * math.sin(ang + sgn * 0.17)
                with Locations((0, my, mz)):
                    Box(284.0, 6.0, 16.0, rotation=(math.degrees(ang) + sgn * 24.0, 0, 0), mode=Mode.SUBTRACT)

    magnets: list[Shape] = []
    for p in range(8):
        ang = p * (2.0 * math.pi / 8.0)
        for sgn in (-1.0, 1.0):
            my = 58.0 * math.cos(ang + sgn * 0.17)
            mz = 58.0 * math.sin(ang + sgn * 0.17)
            with BuildPart() as mag:
                with Locations((0, my, mz)):
                    Box(276.0, 5.2, 14.5, rotation=(math.degrees(ang) + sgn * 24.0, 0, 0))
            magnets.append(mag.part)

    # 4. Top-mounted SiC Inverter Cover + connected internals & terminal bridge
    with BuildPart() as inv_cover:
        with Locations((0, 206.0, 0)):
            Box(264.0, 82.0, 174.0)
        with Locations((0, 196.0, 0)):
            Box(246.0, 68.0, 156.0, mode=Mode.SUBTRACT)
        for fx in range(-105, 115, 22):
            with Locations((float(fx), 251.0, 0)):
                Box(6.0, 8.0, 164.0)

    with BuildPart() as inv_internals:
        with Locations((-50.0, 184.0, 0)):
            Box(102.0, 26.0, 110.0)
        for cz in (-45.0, 0.0, 45.0):
            with Locations((58.0, 190.0, cz)):
                Cylinder(17.0, 42.0, rotation=(90, 0, 0))
        # Copper busbars extended all the way to +122 mm front HV header block
        for bz in (-36.0, 0.0, 36.0):
            with Locations((18.0, 214.0, bz)):
                Box(206.0, 6.0, 12.0)
        # Front bulkhead HV junction bar bridging busbars cleanly to side HV glands at z=+-56 mm
        with Locations((116.0, 200.0, 0.0)):
            Box(14.0, 32.0, 134.0)

    # Twin smooth Safety Orange HV cables anchored cleanly outside housing walls
    hv_cables: list[Shape] = []
    for sz in (-1.0, 1.0):
        with BuildPart() as cable:
            with BuildLine():
                sp = Spline(
                    (142.0, 198.0, 56.0 * sz),
                    (182.0, 170.0, 128.0 * sz),
                    (142.0, 96.0, 188.0 * sz),
                    (74.0, 48.0, 178.0 * sz),
                )
            with BuildSketch(Plane(sp.position_at(0), z_dir=sp.tangent_at(0))):
                Circle(8.5)
            sweep()
            with Locations((138.0, 198.0, 56.0 * sz)):
                Cylinder(14.0, 10.0, rotation=(0, 90, 0))
            with Locations((74.0, 48.0, 175.0 * sz)):
                Cylinder(14.0, 10.0)
        hv_cables.append(cable.part)

    return (
        housing.part,
        stator_steel.part,
        hairpins,
        rotor_core.part,
        magnets,
        inv_cover.part,
        inv_internals.part,
        hv_cables,
    )


def build_and_export() -> dict:
    housing, stator_steel, hairpins, rotor_core, magnets, inv_cover, inv_int, hv_cables = build_ev_motor_parts()
    nodes: list[NodeSpec] = [
        NodeSpec("EvMotor", [housing], (92, 102, 118, 255), 0.78, 0.30, (0, 0, 0), 0.45),
        NodeSpec("StatorCore", [stator_steel], (66, 74, 86, 255), 0.84, 0.32, (0, 0, 0), 0.4),
        NodeSpec("CopperHairpins", hairpins, (217, 119, 6, 255), 0.92, 0.20, (0, 0, 0), 0.5),
        NodeSpec("Rotor", [rotor_core, *magnets], (76, 152, 185, 255), 0.86, 0.20, (0, 0, 0), 0.4),
        NodeSpec("InverterCover", [inv_cover], (75, 85, 99, 255), 0.80, 0.28, (0, 0, 0), 0.6),
        NodeSpec("InverterInternals", [inv_int], (208, 128, 42, 255), 0.86, 0.24, (0, 0, 0), 0.5),
        NodeSpec("HvCables", hv_cables, (255, 88, 0, 255), 0.08, 0.42, (0, 0, 0), 0.28),
    ]

    step_path = ROOT / "cad" / "exports" / "ev-motor.step"
    glb_path = ROOT / "public" / "models" / "ev-motor.glb"
    stats = export_assembly_step_and_glb(nodes, step_path, glb_path, material_prefix="ev")
    meta = {
        "displayScale": DISPLAY_SCALE,
        "statorOdMm": 252.0,
        "rotorOdMm": 155.0,
        "poleCount": 8,
        "slotCount": 24,
        "glbBytes": stats["glbBytes"],
        "totalTriangles": stats["totalTriangles"],
    }
    merge_metadata(ROOT / "src" / "scene" / "assets" / "cadMetadata.json", "ev", meta)
    return {"stats": stats, "meta": meta}


out = build_and_export()
print("EV_EXPORT_OK", out["stats"]["glbBytes"], out["stats"]["totalTriangles"])
result = Compound(children=[])
