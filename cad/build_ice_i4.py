"""Build 2.0L DOHC 16-Valve Inline-4 B-Rep CAD assembly (.STEP in mm + multi-node .GLB in m)."""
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
from ice_parts import (
    BORE_MM,
    CAM_Y_MM,
    CAM_Z_MM,
    CONROD_L_MM,
    CRANK_R_MM,
    CYL_PHASES_RAD,
    CYL_X_MM,
    DISPLAY_SCALE,
    STROKE_MM,
    TIMING_X_MM,
    VALVE_ANGLE_DEG,
    VALVE_SEAT_Y_MM,
    VALVE_SEAT_Z_MM,
    build_camshaft,
    build_conrod_at_origin,
    build_crankshaft,
    build_flywheel,
    build_piston_at_origin,
    build_valve_pair_solids,
    make_spur_gear_solid,
)

DECK_Y_MM = 219.0


def build_block_and_head() -> tuple[Shape, Shape, Shape, Shape]:
    """Build monolithic cast block, finned oil pan, DOHC cylinder head, and Rosso valve cover."""
    with BuildPart() as block:
        with Locations((0, 138.5, 0)):
            Box(404.0, 161.0, 164.0)
        with Locations((0, -14.0, 0)):
            Box(408.0, 144.0, 212.0)
        for rx in (-144.0, -96.0, -48.0, 0.0, 48.0, 96.0, 144.0):
            for sz in (-86.0, 86.0):
                with Locations((rx, 135.0, sz)):
                    Box(10.0, 140.0, 12.0)
        with Locations((-205.0, 0.0, 0.0)):
            Cylinder(152.0, 12.0, rotation=(0, 90, 0))
        for cx in CYL_X_MM:
            with Locations((cx, 136.0, 0)):
                Cylinder(BORE_MM * 0.5, 174.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        with Locations((0, -8.0, 0)):
            Cylinder(82.0, 396.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((-205.0, 0.0, 0.0)):
            Cylinder(44.0, 26.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((200.0, 0.0, 0.0)):
            Cylinder(27.0, 24.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((0, -52.0, 0)):
            Box(390.0, 74.0, 170.0, mode=Mode.SUBTRACT)

    with BuildPart() as oil_pan:
        with Locations((12.0, -94.0, 0)):
            Box(388.0, 12.0, 222.0)
        with Locations((12.0, -148.0, 0)):
            Box(368.0, 96.0, 184.0)
        for fx in range(-140, 160, 30):
            with Locations((float(fx), -201.0, 0)):
                Box(6.0, 10.0, 176.0)

    with BuildPart() as head:
        with Locations((0, DECK_Y_MM + 56.0, 0)):
            Box(406.0, 112.0, 176.0)
        for cx in CYL_X_MM:
            with Locations((cx, DECK_Y_MM + 56.0, 0)):
                Cylinder(12.0, 116.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
            with Locations((cx, DECK_Y_MM + 8.0, 0)):
                Cylinder(41.5, 18.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
            with Locations((cx, DECK_Y_MM + 48.0, 62.0)):
                Cylinder(20.0, 68.0, rotation=(-20, 0, 0), mode=Mode.SUBTRACT)
            with Locations((cx, DECK_Y_MM + 48.0, -62.0)):
                Cylinder(18.0, 68.0, rotation=(20, 0, 0), mode=Mode.SUBTRACT)
            # Ample valve & spring pockets
            with Locations((cx, VALVE_SEAT_Y_MM + 46.0, VALVE_SEAT_Z_MM + 16.0)):
                Box(64.0, 102.0, 44.0, rotation=(VALVE_ANGLE_DEG, 0, 0), mode=Mode.SUBTRACT)
            with Locations((cx, VALVE_SEAT_Y_MM + 46.0, -VALVE_SEAT_Z_MM - 16.0)):
                Box(64.0, 102.0, 44.0, rotation=(-VALVE_ANGLE_DEG, 0, 0), mode=Mode.SUBTRACT)
        for cz in (-CAM_Z_MM, CAM_Z_MM):
            with Locations((0, CAM_Y_MM, cz)):
                Cylinder(24.0, 420.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

    with BuildPart() as valve_cover:
        # Raised clearly above head top (y=331) with cam tunnel clearance
        for vz in (-56.0, 56.0):
            with Locations((0, DECK_Y_MM + 136.0, vz)):
                Box(398.0, 38.0, 58.0)
        with Locations((0, DECK_Y_MM + 150.0, 0)):
            Box(398.0, 14.0, 170.0)
        with Locations((160.0, DECK_Y_MM + 165.0, 56.0)):
            Cylinder(21.0, 16.0, rotation=(90, 0, 0))
        for cx in CYL_X_MM:
            with Locations((cx, DECK_Y_MM + 165.0, 0)):
                Box(36.0, 20.0, 36.0)
        for cz in (-CAM_Z_MM, CAM_Z_MM):
            with Locations((0, CAM_Y_MM, cz)):
                Cylinder(24.0, 420.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

    return block.part, oil_pan.part, head.part, valve_cover.part


def build_manifolds_and_timing() -> tuple[Shape, Shape, Shape, Shape]:
    """Build monolithic 4-runner intake, brass throttle plate, 4-1 exhaust header, and timing drive."""
    with BuildPart() as intake_asm:
        with Locations((0, 267.0, 94.0)):
            Box(372.0, 46.0, 10.0)
        for cx in CYL_X_MM:
            with BuildLine():
                sp = Spline((cx, 267.0, 98.0), (cx, 286.0, 134.0), (cx * 0.78, 304.0, 168.0))
            with BuildSketch(Plane(sp.position_at(0), z_dir=sp.tangent_at(0))):
                Circle(19.0)
            sweep()
        with Locations((0, 306.0, 178.0)):
            Cylinder(36.0, 320.0, rotation=(0, 90, 0))
        with Locations((186.0, 306.0, 178.0)):
            Cylinder(31.0, 54.0, rotation=(0, 90, 0))
        with Locations((0, 294.0, 118.0)):
            Cylinder(10.0, 336.0, rotation=(0, 90, 0))
        with Locations((192.0, 306.0, 178.0)):
            Cylinder(26.5, 68.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
            Cylinder(4.6, 84.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)

    with BuildPart() as tb_plate:
        Cylinder(24.5, 3.0, rotation=(0, 90, 0))
        Cylinder(4.0, 72.0, rotation=(90, 0, 0))

    with BuildPart() as exhaust_asm:
        with Locations((0, 266.0, -96.0)):
            Box(372.0, 44.0, 10.0)
        for cx in CYL_X_MM:
            with BuildLine():
                sp = Spline(
                    (cx, 266.0, -100.0),
                    (cx * 0.85, 224.0, -162.0),
                    (cx * 0.32, 138.0, -172.0),
                    (-115.0, 88.0, -158.0),
                )
            with BuildSketch(Plane(sp.position_at(0), z_dir=sp.tangent_at(0))):
                Circle(17.0)
            sweep()
        with Locations((-150.0, 86.0, -158.0)):
            Cylinder(30.0, 84.0, rotation=(0, 90, 0))

    crank_sprocket = make_spur_gear_solid(24.0, 18, 11.0, 19.6).translate((TIMING_X_MM, 0, 0))
    with BuildPart() as timing_rest:
        for iy, iz in ((130.0, -34.0), (190.0, 34.0)):
            with Locations((TIMING_X_MM, iy, iz)):
                Cylinder(15.0, 11.0, rotation=(0, 90, 0))
        # Curved continuous belt wrapping snugly outside crank (R=29) and cam sprockets (R=47)
        for zc in (-CAM_Z_MM, CAM_Z_MM):
            with Locations((TIMING_X_MM, CAM_Y_MM, zc)):
                Cylinder(50.5, 11.0, rotation=(0, 90, 0))
                Cylinder(46.5, 13.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((TIMING_X_MM, 0.0, 0.0)):
            Cylinder(31.5, 11.0, rotation=(0, 90, 0))
            Cylinder(27.5, 13.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for (y1, z1), (y2, z2) in (
            ((0.0, -29.5), (CAM_Y_MM, -CAM_Z_MM - 48.5)),
            ((0.0, 29.5), (CAM_Y_MM, CAM_Z_MM + 48.5)),
            ((CAM_Y_MM + 48.5, -CAM_Z_MM), (CAM_Y_MM + 48.5, CAM_Z_MM)),
        ):
            cy, cz = (y1 + y2) * 0.5, (z1 + z2) * 0.5
            length = math.hypot(y2 - y1, z2 - z1)
            ang = math.degrees(math.atan2(z2 - z1, y2 - y1))
            with Locations((TIMING_X_MM, cy, cz)):
                Box(11.0, length, 4.0, rotation=(ang, 0, 0))

    return (
        intake_asm.part,
        tb_plate.part.translate((192.0, 306.0, 178.0)),
        exhaust_asm.part,
        Compound(children=[crank_sprocket, timing_rest.part]),
    )


def build_and_export() -> dict:
    crank_parts = build_crankshaft()
    flywheel_parts = build_flywheel()
    intake_cam = build_camshaft(True).translate((0.0, CAM_Y_MM, CAM_Z_MM))
    exhaust_cam = build_camshaft(False).translate((0.0, CAM_Y_MM, -CAM_Z_MM))
    block, oil_pan, head, valve_cover = build_block_and_head()
    intake_man, tb_plate, exhaust_man, timing = build_manifolds_and_timing()

    nodes: list[NodeSpec] = [
        NodeSpec("Crankshaft", crank_parts, (216, 222, 232, 255), 0.94, 0.18, (0, 0, 0), 0.55),
        NodeSpec("Flywheel", flywheel_parts, (140, 145, 155, 255), 0.88, 0.24, (0, 0, 0), 0.65),
        NodeSpec("IntakeCam", [intake_cam], (190, 198, 210, 255), 0.92, 0.20, (0, CAM_Y_MM, CAM_Z_MM), 0.65),
        NodeSpec("ExhaustCam", [exhaust_cam], (190, 198, 210, 255), 0.92, 0.20, (0, CAM_Y_MM, -CAM_Z_MM), 0.65),
        NodeSpec("ThrottlePlate", [tb_plate], (218, 170, 62, 255), 0.92, 0.22, (192.0, 306.0, 178.0), 0.5),
        NodeSpec("Block", [block], (125, 134, 148, 255), 0.78, 0.34, (0, 0, 0), 1.0),
        NodeSpec("OilPan", [oil_pan], (58, 63, 74, 255), 0.75, 0.38, (0, 0, 0), 1.0),
        NodeSpec("CylinderHead", [head], (158, 166, 178, 255), 0.82, 0.28, (0, 0, 0), 1.0),
        NodeSpec("ValveCover", [valve_cover], (218, 41, 28, 255), 0.52, 0.32, (0, 0, 0), 0.85),
        NodeSpec("IntakeManifold", [intake_man], (176, 184, 196, 255), 0.86, 0.24, (0, 0, 0), 0.9),
        NodeSpec("ExhaustHeader", [exhaust_man], (188, 146, 112, 255), 0.90, 0.24, (0, 0, 0), 0.9),
        NodeSpec("TimingAssembly", [timing], (42, 46, 54, 255), 0.55, 0.45, (0, 0, 0), 0.8),
    ]

    for idx, (cx, phase) in enumerate(zip(CYL_X_MM, CYL_PHASES_RAD)):
        pin_y0 = CRANK_R_MM * math.cos(phase)
        piston_y0 = pin_y0 + CONROD_L_MM
        rod_mid_y0 = (pin_y0 + piston_y0) * 0.5

        piston_part, pin_part = build_piston_at_origin()
        rod_part = build_conrod_at_origin()
        v_in_solids = build_valve_pair_solids(True)
        v_ex_solids = build_valve_pair_solids(False)

        nodes.append(
            NodeSpec(
                f"Piston_{idx + 1}",
                [piston_part.translate((cx, piston_y0, 0)), pin_part.translate((cx, piston_y0, 0))],
                (226, 232, 240, 255),
                0.92,
                0.18,
                (cx, piston_y0, 0.0),
                0.5,
            )
        )
        nodes.append(
            NodeSpec(
                f"ConRod_{idx + 1}",
                [rod_part.translate((cx, rod_mid_y0, 0))],
                (172, 180, 192, 255),
                0.90,
                0.22,
                (cx, rod_mid_y0, 0.0),
                0.55,
            )
        )
        nodes.append(
            NodeSpec(
                f"Valve_In_{idx + 1}",
                [s.translate((cx, VALVE_SEAT_Y_MM, VALVE_SEAT_Z_MM)) for s in v_in_solids],
                (206, 214, 224, 255),
                0.92,
                0.18,
                (cx, VALVE_SEAT_Y_MM, VALVE_SEAT_Z_MM),
                0.55,
            )
        )
        nodes.append(
            NodeSpec(
                f"Valve_Ex_{idx + 1}",
                [s.translate((cx, VALVE_SEAT_Y_MM, -VALVE_SEAT_Z_MM)) for s in v_ex_solids],
                (198, 174, 152, 255),
                0.90,
                0.22,
                (cx, VALVE_SEAT_Y_MM, -VALVE_SEAT_Z_MM),
                0.55,
            )
        )

    step_path = ROOT / "cad" / "exports" / "ice-i4.step"
    glb_path = ROOT / "public" / "models" / "ice-i4.glb"
    stats = export_assembly_step_and_glb(nodes, step_path, glb_path, material_prefix="ice")

    meta = {
        "displayScale": DISPLAY_SCALE,
        "crankRadiusM": CRANK_R_MM * 0.001,
        "rodLengthM": CONROD_L_MM * 0.001,
        "boreM": BORE_MM * 0.001,
        "strokeM": STROKE_MM * 0.001,
        "cylX_M": [round(x * 0.001, 6) for x in CYL_X_MM],
        "camY_M": CAM_Y_MM * 0.001,
        "intakeCamZ_M": CAM_Z_MM * 0.001,
        "exhaustCamZ_M": -CAM_Z_MM * 0.001,
        "valveSeatY_M": VALVE_SEAT_Y_MM * 0.001,
        "valveSeatZ_M": VALVE_SEAT_Z_MM * 0.001,
        "valveAngleRad": round(math.radians(VALVE_ANGLE_DEG), 6),
        "maxValveLiftM": 0.0095,
        "glbBytes": stats["glbBytes"],
        "totalTriangles": stats["totalTriangles"],
    }
    merge_metadata(ROOT / "src" / "scene" / "assets" / "cadMetadata.json", "ice", meta)
    return {"stats": stats, "meta": meta}


out = build_and_export()
print("ICE_EXPORT_OK", out["stats"]["glbBytes"], out["stats"]["totalTriangles"])
result = Compound(children=[])
