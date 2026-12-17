"""Build showroom 2.0L DOHC 16V Inline-4 B-Rep CAD assembly (.STEP in mm + multi-node .GLB in m)."""
from __future__ import annotations

import json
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
    Cylinder,
    Locations,
    Mode,
    Plane,
    Shape,
    Spline,
    insert,
    loft,
    sweep,
)

from export_utils import NodeSpec, export_assembly_step_and_glb
from ice_parts import (
    BALANCER_X_MM,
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
    TURBO_PIVOT_MM,
    VALVE_ANGLE_DEG,
    VALVE_SEAT_Y_MM,
    VALVE_SEAT_Z_MM,
    build_camshaft,
    build_conrod_at_origin,
    build_crankshaft,
    build_flywheel,
    build_piston_at_origin,
    build_single_valve_solid,
    build_turbocharger,
    make_hex_flange_bolt,
    make_ribbed_belt_loop,
)

DECK_Y_MM = 219.0
TB_CENTER_MM = (207.0, 246.0, 198.0)


def build_block_and_head() -> tuple[Shape, Shape, Shape, Shape]:
    """Build detailed cast Block, finned OilPan, DOHC CylinderHead w/ cam caps, and Rosso ValveCover."""
    with BuildPart() as block:
        # Upper cylinder deck & lower crankcase skirt
        with Locations((0, 138.5, 0)):
            Box(404.0, 161.0, 164.0)
        with Locations((0, -14.0, 0)):
            Box(408.0, 144.0, 212.0)
        # Cast structural webbing ribs (vertical + diagonal + crankcase girdle flange)
        for rx in (-144.0, -96.0, -48.0, 0.0, 48.0, 96.0, 144.0):
            for sz in (-86.0, 86.0):
                with Locations((rx, 135.0, sz)):
                    Box(10.0, 140.0, 12.0)
        for rx in (-120.0, -72.0, -24.0, 24.0, 72.0, 120.0):
            for sz in (-85.0, 85.0):
                with Locations((rx, 135.0, sz)):
                    Box(7.0, 126.0, 9.0, rotation=(0, 0, 28.0 if rx > 0 else -28.0))
        with Locations((0, -80.0, 0)):
            Box(414.0, 12.0, 222.0)
        # Brass-cup style freeze plugs (3 per side)
        for fx in (-96.0, 0.0, 96.0):
            for sz in (-1.0, 1.0):
                with Locations((fx, 146.0, sz * 85.0)):
                    Cylinder(16.5, 6.0, rotation=(90, 0, 0))
                with Locations((fx, 146.0, sz * 87.5)):
                    Cylinder(13.0, 4.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        # Engine mount bosses & oil filter mounting pad on +Z skirt & -Z turbo oil gallery boss
        for sz in (-110.0, 110.0):
            with Locations((-36.0, 14.0, sz)):
                Box(42.0, 32.0, 16.0)
        with Locations((28.0, 24.0, 104.5)):
            Cylinder(36.0, 5.0)
        with Locations((-72.0, 24.0, -104.5)):
            Cylinder(7.0, 3.0)
        # Rear bellhousing flange + perimeter dowel/bolt lugs
        with Locations((-205.0, 0.0, 0.0)):
            Cylinder(152.0, 12.0, rotation=(0, 90, 0))
        # Precision cylinder bores & crankcase hollow cuts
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
        # Gasket clearance 0.3 mm below block (-86.0) and bottom fins >= -195.0 mm (above -196.2 stand)
        with Locations((11.0, -92.3, 0)):
            Box(392.0, 12.0, 222.0)
        with Locations((11.0, -142.0, 0)):
            Box(370.0, 88.0, 184.0)
        # Perimeter hex-head flange bolts on underside of oil pan flange (22 bolts)
        oil_bolt = make_hex_flange_bolt("y", -1.0, 3.6, 3.2, 4.8, 1.2)
        oil_pts = [(float(bx), -98.2, bz) for bx in range(-172, 195, 40) for bz in (-103.5, 103.5)]
        oil_pts.extend([(-178.0, -98.2, -55.0), (-178.0, -98.2, 55.0)])
        with Locations(*oil_pts):
            insert(oil_bolt)
        # Bottom longitudinal/transverse cooling fins
        for fx in range(-150, 175, 28):
            with Locations((float(fx), -190.5, 0)):
                Box(6.0, 9.0, 176.0)
        # Magnetic hex drain plug boss on -X rear sump wall
        with Locations((-178.0, -166.0, -28.0)):
            Cylinder(11.0, 10.0, rotation=(0, 90, 0))

    with BuildPart() as head:
        with Locations((0, DECK_Y_MM + 56.0, 0)):
            Box(406.0, 112.0, 176.0)
        # Front & rear cooling ribs
        for ry in (244.0, 268.0, 292.0, 314.0):
            for rx in (-205.0, 205.0):
                with Locations((rx, ry, 0)):
                    Box(6.0, 7.0, 162.0)
        for cx in CYL_X_MM:
            with Locations((cx, DECK_Y_MM + 56.0, 0)):
                Cylinder(13.0, 116.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
            with Locations((cx, DECK_Y_MM + 8.0, 0)):
                Cylinder(41.5, 18.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
            with Locations((cx, DECK_Y_MM + 48.0, 62.0)):
                Cylinder(19.0, 68.0, rotation=(-20, 0, 0), mode=Mode.SUBTRACT)
            with Locations((cx, DECK_Y_MM + 48.0, -62.0)):
                Cylinder(17.0, 68.0, rotation=(20, 0, 0), mode=Mode.SUBTRACT)
            with Locations((cx, VALVE_SEAT_Y_MM + 46.0, VALVE_SEAT_Z_MM + 16.0)):
                Box(66.0, 108.0, 46.0, rotation=(VALVE_ANGLE_DEG, 0, 0), mode=Mode.SUBTRACT)
            with Locations((cx, VALVE_SEAT_Y_MM + 46.0, -VALVE_SEAT_Z_MM - 16.0)):
                Box(66.0, 108.0, 46.0, rotation=(-VALVE_ANGLE_DEG, 0, 0), mode=Mode.SUBTRACT)
        for cz in (-CAM_Z_MM, CAM_Z_MM):
            with Locations((0, CAM_Y_MM, cz)):
                Cylinder(24.5, 420.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # 5 machined camshaft bearing cap bridges + 20 hex-head flange bolts
        head_bolt = make_hex_flange_bolt("y", 1.0, 3.4, 3.0, 4.6, 1.1)
        head_bolt_pts: list[tuple[float, float, float]] = []
        for mx in (-192.0, -96.0, 0.0, 96.0, 192.0):
            with Locations((mx, DECK_Y_MM + 126.0, 0)):
                Box(18.0, 28.0, 152.0)
            with Locations((mx, DECK_Y_MM + 132.0, 0)):
                Box(22.0, 22.0, 68.0, mode=Mode.SUBTRACT)
            for cz in (-CAM_Z_MM, CAM_Z_MM):
                with Locations((mx, CAM_Y_MM, cz)):
                    Cylinder(13.6, 22.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
            for bz in (-70.0, -41.0, 41.0, 70.0):
                head_bolt_pts.append((mx, DECK_Y_MM + 139.9, bz))
        with Locations(*head_bolt_pts):
            insert(head_bolt)

    with BuildPart() as valve_cover:
        # Raised twin cam galleries + recessed central spark plug valley (clears bridges <= 363)
        for vz in (-56.0, 56.0):
            with Locations((0, 357.0, vz)):
                Box(412.0, 50.0, 58.0)
            # Raised longitudinal Rosso DOHC rib stripes
            for rz in (-12.0, 12.0):
                with Locations((0, 383.5, vz + rz)):
                    Box(384.0, 4.0, 6.0)
        # Hollow cam gallery chambers clearing bridges & cam lobes
        for vz in (-56.0, 56.0):
            with Locations((0, 349.0, vz)):
                Box(404.0, 36.0, 44.0, mode=Mode.SUBTRACT)
        # Recessed central spark-plug valley floor
        with Locations((0, 346.5, 0)):
            Box(412.0, 7.0, 60.0)
        # Perimeter gasket skirt + 32 perimeter & valley hex-head flange bolts
        with Locations((0, 336.0, 0)):
            Box(418.0, 8.0, 182.0)
        with Locations((0, 336.0, 0)):
            Box(404.0, 10.0, 152.0, mode=Mode.SUBTRACT)
        for vz in (-56.0, 56.0):
            with Locations((205.0, CAM_Y_MM, vz)):
                Cylinder(14.5, 16.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        vc_bolt = make_hex_flange_bolt("y", 1.0, 3.4, 3.0, 4.6, 1.1)
        vc_pts = [
            (float(bx), 339.9, bz)
            for bx in (-196, -156, -116, -76, -36, 4, 44, 84, 124, 164, 198)
            for bz in (-87.5, 87.5)
        ]
        vc_pts.extend(
            [(mx, 349.9, bz) for mx in (-192.0, -96.0, 0.0, 96.0, 192.0) for bz in (-20.0, 20.0)]
        )
        with Locations(*vc_pts):
            insert(vc_bolt)
        # 4 central spark-plug well collars & bores
        for cx in CYL_X_MM:
            with Locations((cx, 350.0, 0)):
                Cylinder(16.5, 8.0, rotation=(90, 0, 0))
            with Locations((cx, 347.0, 0)):
                Cylinder(13.5, 22.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        # Anodized billet oil filler cap (+X intake cam hump) & PCV breather barb
        with Locations((160.0, 386.0, 56.0)):
            Cylinder(19.0, 10.0, rotation=(90, 0, 0))
        with Locations((160.0, 394.0, 56.0)):
            Cylinder(22.0, 8.0, rotation=(90, 0, 0))
        with Locations((-165.0, 366.0, 89.0)):
            Cylinder(6.5, 14.0)

    return block.part, oil_pan.part, head.part, valve_cover.part


def build_intake_and_fuel() -> tuple[Shape, Shape, Shape]:
    """Build CNC flange + swan-neck runners + lofted plenum + TB/TPS, ThrottlePlate, and FuelSystem."""
    tbx, tby, tbz = TB_CENTER_MM
    with BuildPart() as intake_asm:
        # CNC scalloped intake head flange (z = 88.3..98.3) + 16 hex-head flange bolts
        with Locations((0, 268.0, 93.3)):
            Box(368.0, 46.0, 10.0)
        in_bolt = make_hex_flange_bolt("z", 1.0, 3.6, 3.2, 4.8, 1.2)
        in_pts = [(bx, by, 98.2) for bx in (-172.0, -120.0, -72.0, -24.0, 24.0, 72.0, 120.0, 172.0) for by in (250.0, 286.0)]
        with Locations(*in_pts):
            insert(in_bolt)
        # 4 swept curved swan-neck intake runners + velocity-stack collars + injector bosses
        for cx in CYL_X_MM:
            with BuildLine():
                sp = Spline(
                    (cx, 264.0, 98.0),
                    (cx, 265.0, 118.0),
                    (cx * 0.94, 294.0, 156.0),
                    (cx * 0.85, 296.0, 186.0),
                    (cx * 0.82, 268.0, tbz),
                )
            with BuildSketch(Plane(sp.position_at(0), z_dir=sp.tangent_at(0))):
                Circle(17.5)
            sweep()
            # Velocity-stack bellmouth collar entering plenum
            with Locations((cx * 0.82, 272.0, tbz)):
                Cylinder(22.0, 8.0, rotation=(90, 0, 0))
            # Cast injector boss on runner throat (102 deg around X -> leans +Z toward fuel rail)
            with Locations((cx, 279.0, 110.0)):
                Cylinder(9.5, 16.0, rotation=(102, 0, 0))
        # Tapered lofted surge plenum chamber (x = -168..+172) with smooth C2 spline skin
        with BuildPart() as plenum_loft:
            for sx, sr in ((-180.0, 16.0), (-164.0, 28.0), (-55.0, 34.0), (55.0, 39.0), (172.0, 42.0)):
                with BuildSketch(Plane.YZ.offset(sx)):
                    with Locations((tby, tbz)):
                        Circle(sr)
            loft(ruled=False)
        intake_asm.part += plenum_loft.part
        for rx in (-96.0, 0.0, 96.0):
            with Locations((rx, tby, tbz)):
                Cylinder(40.5, 6.0, rotation=(0, 90, 0))
        # Flanged throttle body housing + velocity bellmouth + TPS sensor housing
        with Locations((176.0, tby, tbz)):
            Box(8.0, 86.0, 86.0)
        tb_bolt = make_hex_flange_bolt("x", 1.0, 3.6, 3.2, 4.8, 1.2)
        tb_pts = [(179.9, tby + dy, tbz + dz) for dy in (-32.0, 32.0) for dz in (-32.0, 32.0)]
        with Locations(*tb_pts):
            insert(tb_bolt)
        with Locations((tbx, tby, tbz)):
            Cylinder(31.5, 56.0, rotation=(0, 90, 0))
        with Locations((tbx + 28.0, tby, tbz)):
            Cylinder(38.0, 10.0, rotation=(0, 90, 0))
        # Black TPS sensor housing mounted above throttle shaft
        with Locations((tbx, tby + 39.0, tbz)):
            Box(30.0, 16.0, 32.0)
        with Locations((tbx, tby + 39.0, tbz + 18.0)):
            Box(16.0, 12.0, 10.0)
        # Hollow throttle bore & cross-drilled shaft bore (after adding plenum & TB)
        with Locations((tbx + 4.0, tby, tbz)):
            Cylinder(26.5, 72.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((tbx, tby, tbz)):
            Cylinder(4.6, 80.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        # Injector seat bores concentric with injector axis (0.8 mm clearance around R=5.4)
        for cx in CYL_X_MM:
            with Locations((cx, 282.0, 110.6)):
                Cylinder(6.2, 30.0, rotation=(102, 0, 0), mode=Mode.SUBTRACT)

    # Animated brass ThrottlePlate + shaft (pivot at TB_CENTER_MM)
    with BuildPart() as tb_plate:
        with Locations((tbx, tby, tbz)):
            Cylinder(24.5, 3.0, rotation=(0, 90, 0))
        with Locations((tbx, tby - 2.0, tbz)):
            Cylinder(4.0, 64.0, rotation=(90, 0, 0))
        with Locations((tbx, tby - 35.0, tbz)):
            Cylinder(7.5, 4.0, rotation=(90, 0, 0))

    # Static FuelSystem: anodized rail + FPR + AN-6 fitting + 4 injectors + rail brackets
    with BuildPart() as fuel_sys:
        with Locations((0, 320.0, 120.0)):
            Box(352.0, 16.0, 16.0)
        # Fuel pressure regulator (FPR) on -X end & AN-6 inlet fitting on +X end
        with Locations((-188.0, 320.0, 120.0)):
            Cylinder(13.0, 24.0, rotation=(0, 90, 0))
        with Locations((-188.0, 336.0, 120.0)):
            Cylinder(4.5, 10.0, rotation=(90, 0, 0))
        with Locations((186.0, 320.0, 120.0)):
            Cylinder(9.5, 20.0, rotation=(0, 90, 0))
        # 2 billet mounting brackets bolting rail down to CNC flange top (z=93.3, y=291)
        for bx in (-96.0, 96.0):
            with Locations((bx, 304.0, 105.0)):
                Box(14.0, 24.0, 16.0)
        # 4 multi-piece fuel injectors concentric inside runner injector bores
        for cx in CYL_X_MM:
            with Locations((cx, 285.9, 111.4)):
                Cylinder(5.4, 20.0, rotation=(102, 0, 0))
            with Locations((cx, 303.5, 115.2)):
                Cylinder(7.6, 18.0, rotation=(102, 0, 0))
            with Locations((cx, 306.0, 125.0)):
                Box(10.0, 10.0, 9.0, rotation=(12, 0, 0))

    return intake_asm.part, tb_plate.part, fuel_sys.part


def build_exhaust_header() -> Shape:
    """Build CNC exhaust flange, 4 swept equal-length 4-1 tubes, merge collector cone, & O2 bung."""
    # Collector entry 2x2 quad centered at (-80, 74, -188) with 36 mm spacing (> 31 mm OD)
    tube_splines = [
        [(-144.0, 267.0, -98.0), (-166.0, 224.0, -162.0), (-142.0, 146.0, -196.0), (-80.0, 92.0, -170.0)],
        [(-48.0, 267.0, -98.0), (-22.0, 238.0, -178.0), (-12.0, 166.0, -228.0), (-46.0, 108.0, -218.0), (-80.0, 92.0, -206.0)],
        [(48.0, 267.0, -98.0), (66.0, 232.0, -180.0), (54.0, 152.0, -226.0), (-2.0, 86.0, -216.0), (-80.0, 56.0, -206.0)],
        [(144.0, 267.0, -98.0), (152.0, 208.0, -162.0), (92.0, 118.0, -178.0), (4.0, 66.0, -170.0), (-80.0, 56.0, -170.0)],
    ]
    with BuildPart() as exhaust_asm:
        with Locations((0, 267.0, -93.3)):
            Box(368.0, 44.0, 10.0)
        ex_bolt = make_hex_flange_bolt("z", -1.0, 3.6, 3.2, 4.8, 1.2)
        ex_pts = [(bx, by, -98.2) for bx in (-172.0, -120.0, -72.0, -24.0, 24.0, 72.0, 120.0, 172.0) for by in (250.0, 284.0)]
        with Locations(*ex_pts):
            insert(ex_bolt)
        for pts in tube_splines:
            with BuildLine():
                sp = Spline(*pts)
            with BuildSketch(Plane(sp.position_at(0), z_dir=sp.tangent_at(0))):
                Circle(15.5)
            sweep()
        # 4-into-1 tapered merge collector cone (x = -76 -> -182)
        with BuildPart() as collector:
            with BuildSketch(Plane.YZ.offset(-76.0)):
                with Locations((74.0, -188.0)):
                    Circle(39.0)
            with BuildSketch(Plane.YZ.offset(-182.0)):
                with Locations((74.0, -188.0)):
                    Circle(26.0)
            loft()
        exhaust_asm.part += collector.part
        # V-band clamp flange, collector outlet stub (ends x=-196.0 for turbo mating), and O2 lambda sensor
        with Locations((-185.0, 74.0, -188.0)):
            Cylinder(31.0, 8.0, rotation=(0, 90, 0))
        with Locations((-192.5, 74.0, -188.0)):
            Cylinder(26.0, 7.0, rotation=(0, 90, 0))
        with Locations((-134.0, 106.0, -196.0)):
            Cylinder(9.5, 22.0, rotation=(105, 0, 0))
        with Locations((-134.0, 121.0, -200.0)):
            Cylinder(7.2, 24.0, rotation=(105, 0, 0))
    return exhaust_asm.part


def build_timing_and_accessories() -> tuple[Shape, Shape, Shape, Shape]:
    """Build TimingDrive, IgnitionCoils, Accessories (w/ coolant rail + dipstick tube), and OilDipstick."""
    # Timing belt wraps crank sprocket (r=27.5), exhaust cam (r=49.0), intake cam (r=49.0)
    timing_belt = make_ribbed_belt_loop(
        [(0.0, 0.0, 27.5), (CAM_Y_MM, -CAM_Z_MM, 49.0), (CAM_Y_MM, CAM_Z_MM, 49.0)],
        width_mm=11.0,
        thickness_mm=4.6,
        x_center=TIMING_X_MM,
    )
    with BuildPart() as timing_drive:
        # Eccentric spring tensioner pulley & arm (+Z side) + 2 flanged idlers
        with Locations((TIMING_X_MM, 180.0, 49.0)):
            Cylinder(17.5, 12.0, rotation=(0, 90, 0))
            Cylinder(20.5, 2.0, rotation=(0, 90, 0))
        with Locations((TIMING_X_MM - 13.0, 174.0, 43.0)):
            Box(16.0, 28.0, 18.0)
        with Locations((TIMING_X_MM, 170.0, -48.0)):
            Cylinder(17.0, 12.0, rotation=(0, 90, 0))
        with Locations((TIMING_X_MM - 13.0, 170.0, -48.0)):
            Cylinder(9.0, 16.0, rotation=(0, 90, 0))
        with Locations((TIMING_X_MM, 290.0, 0.0)):
            Cylinder(16.0, 12.0, rotation=(0, 90, 0))
        with Locations((TIMING_X_MM - 7.5, 290.0, 0.0)):
            Cylinder(9.0, 14.0, rotation=(0, 90, 0))
    timing_solid = timing_belt + timing_drive.part

    # IgnitionCoils: 4 COP boots + heads + horizontal wiring harness rail (clears collar <= 354)
    with BuildPart() as coils:
        for cx in CYL_X_MM:
            with Locations((cx, 322.0, 0.0)):
                Cylinder(10.2, 62.0, rotation=(90, 0, 0))
            with Locations((cx, 362.5, 0.0)):
                Box(32.0, 16.0, 32.0)
            with Locations((cx, 365.5, 17.5)):
                Box(14.0, 9.0, 6.0)
        with Locations((0.0, 365.5, 21.5)):
            Box(322.0, 8.0, 7.0)

    # Accessories: water pump + alternator + accessory belt + spin-on oil filter + cooler sandwich
    acc_belt = make_ribbed_belt_loop(
        [(0.0, 0.0, 51.5), (92.0, 0.0, 34.2), (78.0, 148.0, 24.2)],
        width_mm=12.0,
        thickness_mm=4.2,
        x_center=BALANCER_X_MM,
    )
    with BuildPart() as accessories:
        # Water pump housing & pulley (passes cleanly inside timing belt triangle at y=92, z=0)
        with Locations((209.0, 92.0, 0.0)):
            Cylinder(26.0, 12.0, rotation=(0, 90, 0))
        with Locations((229.0, 92.0, 0.0)):
            Cylinder(13.0, 38.0, rotation=(0, 90, 0))
        with Locations((BALANCER_X_MM, 92.0, 0.0)):
            Cylinder(33.2, 16.0, rotation=(0, 90, 0))
            Cylinder(27.0, 6.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Alternator finned housing, mounting bracket, and front pulley (+Z lower front)
        with Locations((208.0, 78.0, 148.0)):
            Cylinder(44.0, 52.0, rotation=(0, 90, 0))
        for gx in (196.0, 208.0, 220.0):
            with Locations((gx, 78.0, 148.0)):
                Cylinder(45.5, 4.0, rotation=(0, 90, 0))
        with Locations((186.0, 66.0, 123.5)):
            Box(24.0, 26.0, 34.0)
        with Locations((238.0, 78.0, 148.0)):
            Cylinder(11.0, 18.0, rotation=(0, 90, 0))
        with Locations((BALANCER_X_MM, 78.0, 148.0)):
            Cylinder(23.2, 16.0, rotation=(0, 90, 0))
        # Accessory tensioner pulley inside lower belt span
        with Locations((BALANCER_X_MM, 24.0, 82.0)):
            Cylinder(16.0, 15.0, rotation=(0, 90, 0))
        with Locations((BALANCER_X_MM - 13.0, 24.0, 82.0)):
            Cylinder(8.0, 16.0, rotation=(0, 90, 0))
        # Spin-on oil filter + billet oil cooler sandwich adapter along +Z (default Cylinder axis = Z)
        with Locations((28.0, 24.0, 116.5)):
            Cylinder(35.0, 18.0)
        for ay in (14.0, 34.0):
            with Locations((62.0, ay, 116.5)):
                Cylinder(6.5, 18.0, rotation=(0, 90, 0))
        with Locations((28.0, 24.0, 164.0)):
            Cylinder(32.5, 76.0)
        with Locations((28.0, 24.0, 204.0)):
            Cylinder(29.0, 6.0)

        # Stainless coolant crossover rail (+Z cylinder head jacket, y=228, z=104) -> water pump
        with Locations((8.5, 228.0, 104.0)):
            Cylinder(6.5, 408.0, rotation=(0, 90, 0))
        for cx in CYL_X_MM:
            with Locations((cx, 228.0, 96.5)):
                Cylinder(5.8, 14.0)
        with Locations((-195.5, 228.0, 104.0)):
            Cylinder(9.0, 12.0, rotation=(0, 90, 0))
        with Locations((212.0, 228.0, 104.0)):
            Cylinder(9.5, 16.0, rotation=(90, 0, 0))
        with BuildLine():
            cool_sp = Spline(
                (212.0, 228.0, 104.0),
                (212.0, 168.0, 92.0),
                (211.0, 114.0, 62.0),
                (209.0, 92.0, 24.0),
            )
        with BuildSketch(Plane(cool_sp.position_at(0), z_dir=cool_sp.tangent_at(0))):
            Circle(5.5)
        sweep()
        with Locations((209.0, 92.0, 18.0)):
            Cylinder(5.5, 14.0)

        # Steel oil dipstick guide tube rising between Cyl 3 & 4 (+Z skirt -> y=272)
        with Locations((108.0, 26.0, 108.5)):
            Cylinder(5.2, 4.0)
        with BuildLine():
            dip_sp = Spline(
                (108.0, 26.0, 110.5),
                (112.0, 110.0, 122.0),
                (112.0, 215.0, 126.0),
                (112.0, 272.0, 124.0),
            )
        with BuildSketch(Plane(dip_sp.position_at(0), z_dir=dip_sp.tangent_at(0))):
            Circle(4.0)
        sweep()
        with Locations((112.0, 268.0, 124.0)):
            Cylinder(5.6, 8.0, rotation=(90, 0, 0))

    # Yellow-handle oil dipstick pull-ring (0.5 mm above guide tube top)
    with BuildPart() as dipstick_handle:
        with Locations((112.0, 276.5, 124.0)):
            Cylinder(5.8, 8.0, rotation=(90, 0, 0))
        with Locations((112.0, 284.0, 124.0)):
            Box(6.0, 10.0, 3.6)
        with Locations((112.0, 298.0, 124.0)):
            Cylinder(12.5, 4.5)
            Cylinder(7.6, 8.0, mode=Mode.SUBTRACT)

    return timing_solid, coils.part, acc_belt + accessories.part, dipstick_handle.part


def build_and_export() -> dict:
    """Build all ICE B-Rep nodes, export STEP/GLB, and write cad/exports/ice_meta.json."""
    crank_parts = build_crankshaft()
    flywheel_parts = build_flywheel()
    intake_cam = build_camshaft(True).translate((0.0, CAM_Y_MM, CAM_Z_MM))
    exhaust_cam = build_camshaft(False).translate((0.0, CAM_Y_MM, -CAM_Z_MM))
    block, oil_pan, head, valve_cover = build_block_and_head()
    intake_man, tb_plate, fuel_sys = build_intake_and_fuel()
    exhaust_man = build_exhaust_header()
    timing_drive, ignition_coils, accessories, oil_dipstick = build_timing_and_accessories()
    turbo_turb, turbo_comp, turbo_wg, turbo_oil, turbo_wheel = build_turbocharger()

    nodes: list[NodeSpec] = [
        NodeSpec("Crankshaft", crank_parts, (216, 222, 232, 255), 0.94, 0.18, (0, 0, 0), 0.42),
        NodeSpec("Flywheel", flywheel_parts, (140, 145, 155, 255), 0.88, 0.24, (0, 0, 0), 0.45),
        NodeSpec("IntakeCam", [intake_cam], (190, 198, 210, 255), 0.92, 0.20, (0, CAM_Y_MM, CAM_Z_MM), 0.45),
        NodeSpec("ExhaustCam", [exhaust_cam], (190, 198, 210, 255), 0.92, 0.20, (0, CAM_Y_MM, -CAM_Z_MM), 0.45),
        NodeSpec("ThrottlePlate", [tb_plate], (218, 170, 62, 255), 0.92, 0.22, TB_CENTER_MM, 0.18),
        NodeSpec("Block", [block], (125, 134, 148, 255), 0.78, 0.34, (0, 0, 0), 0.65),
        NodeSpec("OilPan", [oil_pan], (58, 63, 74, 255), 0.75, 0.38, (0, 0, 0), 0.65),
        NodeSpec("CylinderHead", [head], (158, 166, 178, 255), 0.82, 0.28, (0, 0, 0), 0.65),
        NodeSpec("ValveCover", [valve_cover], (218, 41, 28, 255), 0.52, 0.32, (0, 0, 0), 0.30),
        NodeSpec("IntakeManifold", [intake_man], (176, 184, 196, 255), 0.86, 0.24, (0, 0, 0), 0.11),
        NodeSpec("ExhaustHeader", [exhaust_man], (188, 146, 112, 255), 0.90, 0.24, (0, 0, 0), 0.11),
        NodeSpec("TimingDrive", [timing_drive], (42, 46, 54, 255), 0.55, 0.45, (0, 0, 0), 0.25),
        NodeSpec("FuelSystem", [fuel_sys], (218, 41, 28, 255), 0.78, 0.26, (0, 0, 0), 0.22),
        NodeSpec("IgnitionCoils", [ignition_coils], (38, 40, 46, 255), 0.42, 0.46, (0, 0, 0), 0.30),
        NodeSpec("Accessories", [accessories], (148, 156, 168, 255), 0.82, 0.28, (0, 0, 0), 0.34),
        NodeSpec("OilDipstick", [oil_dipstick], (246, 229, 0, 255), 0.15, 0.42, (0, 0, 0), 0.34, parent_name="Accessories"),
        NodeSpec("TurboHousing", [turbo_turb], (116, 100, 92, 255), 0.86, 0.38, (0, 0, 0), 0.11),
        NodeSpec("TurboCompressor", [turbo_comp], (214, 222, 232, 255), 0.95, 0.14, (0, 0, 0), 0.10, parent_name="TurboHousing"),
        NodeSpec("TurboWastegate", [turbo_wg], (206, 174, 92, 255), 0.88, 0.26, (0, 0, 0), 0.11, parent_name="TurboHousing"),
        NodeSpec("TurboOilFeed", [turbo_oil], (188, 196, 206, 255), 0.92, 0.22, (0, 0, 0), 0.18, parent_name="TurboHousing"),
        NodeSpec("TurboWheel", [turbo_wheel], (210, 218, 228, 255), 0.95, 0.14, TURBO_PIVOT_MM, 0.14),
    ]

    v_in_base = build_single_valve_solid(True)
    v_ex_base = build_single_valve_solid(False)

    for idx, (cx, phase) in enumerate(zip(CYL_X_MM, CYL_PHASES_RAD)):
        pin_y0 = CRANK_R_MM * math.cos(phase)
        piston_y0 = pin_y0 + CONROD_L_MM
        rod_mid_y0 = (pin_y0 + piston_y0) * 0.5

        piston_part, pin_part = build_piston_at_origin()
        rod_part = build_conrod_at_origin()

        nodes.append(
            NodeSpec(
                f"Piston_{idx + 1}",
                [piston_part.translate((cx, piston_y0, 0)), pin_part.translate((cx, piston_y0, 0))],
                (226, 232, 240, 255),
                0.92,
                0.18,
                (cx, piston_y0, 0.0),
                0.42,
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
                0.45,
            )
        )
        for pair_idx, vx in enumerate((-15.5, 15.5)):
            v_num = idx * 2 + pair_idx + 1
            in_pivot = (cx + vx, VALVE_SEAT_Y_MM, VALVE_SEAT_Z_MM)
            ex_pivot = (cx + vx, VALVE_SEAT_Y_MM, -VALVE_SEAT_Z_MM)
            nodes.append(
                NodeSpec(
                    f"Valve_I{v_num}",
                    [v_in_base.translate(in_pivot)],
                    (206, 214, 224, 255),
                    0.92,
                    0.18,
                    in_pivot,
                    0.35,
                )
            )
            nodes.append(
                NodeSpec(
                    f"Valve_E{v_num}",
                    [v_ex_base.translate(ex_pivot)],
                    (198, 174, 152, 255),
                    0.90,
                    0.22,
                    ex_pivot,
                    0.35,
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
        "turboPivotM": [round(v * 0.001, 6) for v in TURBO_PIVOT_MM],
        "glbBytes": stats["glbBytes"],
        "totalTriangles": stats["totalTriangles"],
        "nodeNames": [n.name for n in nodes],
    }
    meta_path = ROOT / "cad" / "exports" / "ice_meta.json"
    meta_path.parent.mkdir(parents=True, exist_ok=True)
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    return {"stats": stats, "meta": meta}


if __name__ == "__main__":
    out = build_and_export()
    print("ICE_EXPORT_OK", out["stats"]["glbBytes"], out["stats"]["totalTriangles"], out["stats"]["solidCount"])
