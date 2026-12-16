"""Build 6-Speed Coaxial Manual Gearbox + Bevel Differential B-Rep CAD (.STEP) in 1:1 mm."""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(r"C:\Users\anuoa\.gemini\antigravity\scratch\powertrain-sim-3d")
if str(ROOT / "cad") not in sys.path:
    sys.path.insert(0, str(ROOT / "cad"))

from build123d import Axis, Box, BuildPart, Compound, Cylinder, Locations, Mode, Shape, export_step
from ice_parts import make_spur_gear_solid


def build_gearbox_and_diff() -> Compound:
    """Create 1:1 mm coaxial 6-speed gearbox + differential housing assembly with clean clearances."""
    solids: list[Shape] = []
    center_dist = 112.0  # mm between main axis (y=0) and countershaft (y=-112)

    with BuildPart() as in_shaft:
        with Locations((110.0, 0, 0)):
            Cylinder(17.5, 216.0, rotation=(0, 90, 0))
    solids.append(in_shaft.part)

    with BuildPart() as counter_shaft:
        with Locations((-25.0, -center_dist, 0)):
            Cylinder(15.5, 286.0, rotation=(0, 90, 0))
    solids.append(counter_shaft.part)

    with BuildPart() as out_shaft:
        with Locations((-125.0, 0, 0)):
            Cylinder(17.5, 236.0, rotation=(0, 90, 0))
    solids.append(out_shaft.part)

    gear_x = [85.0, 35.0, -15.0, -65.0, -115.0]
    r_main = [32.0, 26.0, 35.0, 44.0, 52.0]
    for gx, rm in zip(gear_x, r_main):
        rc = center_dist - rm - 3.8
        zm = max(14, round(rm * 0.65))
        zc = max(14, round(rc * 0.65))
        g_top = make_spur_gear_solid(rm, zm, 18.0, 18.1).translate((gx, 0, 0))
        g_bot = (
            make_spur_gear_solid(rc, zc, 18.0, 16.0)
            .rotate(Axis.X, 180.0 / zc)
            .translate((gx, -center_dist, 0))
        )
        solids.extend([g_top, g_bot])

    for sx in (10.0, -90.0):
        with BuildPart() as synchro:
            with Locations((sx, 0, 0)):
                Cylinder(32.0, 20.0, rotation=(0, 90, 0))
                Cylinder(18.2, 24.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        solids.append(synchro.part)

    # Enlarged hollowed gearbox casing clearing all countershaft gears & shafts cleanly
    with BuildPart() as case:
        with Locations((0, -70.0, 0)):
            Box(350.0, 322.0, 224.0)
            Box(322.0, 292.0, 194.0, mode=Mode.SUBTRACT)
        with Locations((168.0, 0, 0)):
            Cylinder(20.0, 24.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((-168.0, 0, 0)):
            Cylinder(20.0, 24.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((-168.0, -center_dist, 0)):
            Cylinder(17.5, 24.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    solids.append(case.part)

    # Rear differential housing clearing ring & pinion gears cleanly
    diff_x = -470.0
    with BuildPart() as diff_case:
        with Locations((diff_x, 0, 0)):
            Cylinder(132.0, 210.0, rotation=(90, 0, 0))
            Cylinder(114.0, 184.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
            Cylinder(22.0, 240.0, mode=Mode.SUBTRACT)
            Cylinder(22.0, 150.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    solids.append(diff_case.part)

    ring = make_spur_gear_solid(78.0, 34, 18.0, 22.0).rotate(Axis.Y, 90).translate((diff_x, 0, 32.0))
    pinion = make_spur_gear_solid(24.0, 13, 22.0, 12.0).translate((diff_x + 96.0, 0, 0))
    solids.extend([ring, pinion])

    for i, s in enumerate(solids):
        s.label = f"GearboxPart_{i + 1}"
    return Compound(children=solids)


step_path = ROOT / "cad" / "exports" / "gearbox-diff.step"
step_path.parent.mkdir(parents=True, exist_ok=True)
asm = build_gearbox_and_diff()
export_step(asm, str(step_path))
print("GEARBOX_STEP_OK", len(asm.children), step_path.stat().st_size)
result = Compound(children=[])
