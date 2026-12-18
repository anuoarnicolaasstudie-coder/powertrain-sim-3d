"""Build McLaren MP4-12C / Ferrari Daytona SP3 inspired Motorsport Rolling Chassis (.STEP + .GLB).

All CAD coordinates are built directly in 1:1 scene-aligned millimeters (displayScale = 1.0,
origin = (0, 0, 0), floor = Y=0 mm, powertrain centerline = Y=680 mm, Z=0 mm):
  - Rear axle: X = -1750 mm, Y = 680 mm, wheels Z = +-1000 mm (DynoBed clears Y < 280)
  - Differential: X = -1750 mm (Housing X[-2036, -1156], Y[428, 928], Z[-248, +248])
  - Driveshaft: X[-1104, +4], Y[608, 752], Z[-72, +72]
  - Gearbox: X[+24, +1206], Y[180, 1090], Z[-410, +410]
  - Engine / EV Motor: X[+1191, +2456], Y[163, 1735], Z[-648, +656]
  - Front radiator & intercooler: X[+2560, +2665], Y[220, 870], Z[-400, +400]
  - Front axle: X = +3180 mm, Y = 445 mm (225/45R18 tires grounded flush on Y = 0 mm)
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

ROOT = Path(r"C:\Users\anuoa\.gemini\antigravity\scratch\powertrain-sim-3d")
if str(ROOT / "cad") not in sys.path:
    sys.path.insert(0, str(ROOT / "cad"))

from build123d import (
    Axis,
    Box,
    BuildLine,
    BuildPart,
    BuildSketch,
    Circle,
    Compound,
    Cylinder,
    Helix,
    Locations,
    Mode,
    Plane,
    Polyline,
    Rectangle,
    RegularPolygon,
    Rot,
    Shape,
    Spline,
    extrude,
    insert,
    make_face,
    revolve,
    sweep,
)

from export_utils import (
    NodeSpec,
    audit_nodes_in_memory,
    export_assembly_step_and_glb,
)

DISPLAY_SCALE = 1.0
REAR_AXLE_X = -1750.0
FRONT_AXLE_X = 3180.0
POWERTRAIN_Y = 680.0
TRACK_HALF_Z = 1000.0
TIRE_R_MM = 445.0

RZ_PLANE = Plane(origin=(0.0, 0.0, 0.0), x_dir=(1.0, 0.0, 0.0), z_dir=(0.0, -1.0, 0.0))


def _strut_between(
    p1: tuple[float, float, float],
    p2: tuple[float, float, float],
    radius: float,
) -> Shape:
    """Create a solid cylinder strut spanning cleanly between two 3D points."""
    x1, y1, z1 = p1
    x2, y2, z2 = p2
    dx, dy, dz = x2 - x1, y2 - y1, z2 - z1
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    mid = (0.5 * (x1 + x2), 0.5 * (y1 + y2), 0.5 * (z1 + z2))
    plane = Plane(origin=mid, z_dir=(dx, dy, dz))
    with BuildPart() as s:
        with Locations(plane):
            Cylinder(radius, length)
    return s.part


def _tube_between(
    p1: tuple[float, float, float],
    p2: tuple[float, float, float],
    width: float,
    height: float,
) -> Shape:
    """Create a rectangular extruded box beam spanning cleanly between two 3D points."""
    x1, y1, z1 = p1
    x2, y2, z2 = p2
    dx, dy, dz = x2 - x1, y2 - y1, z2 - z1
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    mid = (0.5 * (x1 + x2), 0.5 * (y1 + y2), 0.5 * (z1 + z2))
    plane = Plane(origin=mid, z_dir=(dx, dy, dz))
    with BuildPart() as b:
        with Locations(plane):
            Box(width, height, length)
    return b.part


def build_chassis_subframe() -> list[Shape]:
    """Extruded aluminum front/rear rails, shock towers, waffle gussets & mounting cradles."""
    with BuildPart() as rear_frame:
        # Rear longitudinal extruded rails (Z = +-460, Y = 445..505, X = -2240..-1120)
        for sz in (-1.0, 1.0):
            with Locations((-1680.0, 475.0, sz * 460.0)):
                Box(1120.0, 60.0, 52.0)
            # Outer flange lips
            for fy in (448.0, 502.0):
                with Locations((-1680.0, fy, sz * 460.0)):
                    Box(1120.0, 6.0, 62.0)
            # Rear upper wishbone clevis tabs at X=-1890, -1610, Y=890, Z=+-475
            for cx in (-1890.0, -1610.0):
                with Locations((cx, 890.0, sz * 474.0)):
                    Box(28.0, 34.0, 32.0)
            # Rear lower wishbone clevis tabs at X=-1920, -1580, Y=470, Z=+-475
            for cx in (-1920.0, -1580.0):
                with Locations((cx, 470.0, sz * 474.0)):
                    Box(30.0, 36.0, 32.0)

            # Rear cast shock tower at X=-1750, Z=+-575 (inboard of coilover Z<=-598), rising Y=500..1048
            with Locations((REAR_AXLE_X, 774.0, sz * 575.0)):
                Box(96.0, 548.0, 38.0)
            # Upper overhang clevis bracket reaching Z=+-648 at Y=1022..1052
            with Locations((REAR_AXLE_X, 1036.0, sz * 604.0)):
                Box(92.0, 36.0, 92.0)
            # Shock tower lightening pockets (staying clear of top clevis Y>990 and base Y<540)
            for py in (630.0, 770.0, 900.0):
                with Locations((REAR_AXLE_X, py, sz * 575.0)):
                    Cylinder(22.0, 44.0, mode=Mode.SUBTRACT)
            # Waffle-ribbed shear gussets straddling X=-1750 at rail-to-tower junction
            for gx in (-1820.0, -1680.0):
                with Locations((gx, 520.0, sz * 520.0)):
                    Box(18.0, 76.0, 120.0)
                with Locations((gx, 535.0, sz * 520.0)):
                    Box(22.0, 26.0, 44.0, mode=Mode.SUBTRACT)

            # Diagonal truss struts bracing rear shock tower steeply inside upper A-arm V
            insert(_strut_between(
                (REAR_AXLE_X + 18.0, 1015.0, sz * 565.0),
                (-1480.0, 500.0, sz * 465.0),
                17.0,
            ))
            insert(_strut_between(
                (REAR_AXLE_X - 18.0, 1015.0, sz * 565.0),
                (-2020.0, 500.0, sz * 465.0),
                17.0,
            ))
            # Upper A-arm mount subframe vertical leg
            insert(_strut_between(
                (-1890.0, 890.0, sz * 474.0),
                (-1890.0, 495.0, sz * 465.0),
                15.0,
            ))
            insert(_strut_between(
                (-1610.0, 890.0, sz * 474.0),
                (-1610.0, 495.0, sz * 465.0),
                15.0,
            ))
            # Diff side-cradle gusset arms (Z=+-270..+-460, fused solidly into rails at Z=+-460)
            with Locations((REAR_AXLE_X, 495.0, sz * 365.0)):
                Box(76.0, 44.0, 200.0)
            with Locations((REAR_AXLE_X, 520.0, sz * 276.0)):
                Cylinder(26.0, 28.0)

        # Rear crossmembers & curved crash beam (Y=450..498 overlaps rails Y=445..505 so fused!)
        with Locations((-2130.0, 474.0, 0.0)):
            Box(56.0, 48.0, 920.0)
        with Locations((-1120.0, 468.0, 0.0)):
            Box(56.0, 48.0, 920.0)
        # Rear crash bar at X=-2255, Y=475, Z=-500..+500 with crush cans
        with Locations((-2258.0, 475.0, 0.0)):
            Box(42.0, 68.0, 1020.0)
        for sz in (-1.0, 1.0):
            with Locations((-2205.0, 475.0, sz * 460.0)):
                Box(68.0, 56.0, 64.0)
            # Rear ARB pillow blocks mounted onto rear rail at X=-2060, Y=525, Z=+-460 (bored R=15 clears R=12 ARB)
            with Locations((-2060.0, 525.0, sz * 460.0)):
                Box(36.0, 56.0, 34.0)
            with Locations((-2060.0, 545.0, sz * 460.0)):
                Cylinder(15.0, 40.0, mode=Mode.SUBTRACT)

        # Upper cross-tower strut brace arching cleanly above DiffHousing (Y=928)
        with Locations((REAR_AXLE_X, 1052.0, 0.0)):
            Box(46.0, 26.0, 1180.0)
        # Re-cut upper coilover clevis pockets in tower overhang (centered at Y=1020, Z=+-620)
        for sz in (-1.0, 1.0):
            with Locations((REAR_AXLE_X, 1018.0, sz * 622.0)):
                Box(36.0, 48.0, 52.0, mode=Mode.SUBTRACT)

    with BuildPart() as front_frame:
        # Front extruded longitudinal rails (Z=+-590, Y=310..375, X=+986..+3446)
        for sz in (-1.0, 1.0):
            with Locations((2216.0, 342.0, sz * 590.0)):
                Box(2460.0, 64.0, 50.0)
            for fy in (313.0, 371.0):
                with Locations((2216.0, fy, sz * 590.0)):
                    Box(2460.0, 6.0, 60.0)

            # Waffle-ribbed shear gusset at monocoque front bulkhead (X=990..1150, Z=+-590..+-660)
            with Locations((1070.0, 385.0, sz * 620.0)):
                Box(160.0, 140.0, 38.0)
            for wx in (1035.0, 1105.0):
                with Locations((wx, 385.0, sz * 620.0)):
                    Cylinder(19.0, 46.0, mode=Mode.SUBTRACT)

            # Engine mounting cradle arms & billet isolator pads (X=+1655, Z=+-455..+-580, fused cleanly)
            with Locations((1655.0, 410.0, sz * 525.0)):
                Box(62.0, 130.0, 115.0)
            with Locations((1655.0, 530.0, sz * 475.0)):
                Cylinder(26.0, 128.0, rotation=(90, 0, 0))
            # Gearbox rear-side mount gussets (X=+1120, Z=+-455..+-580)
            with Locations((1120.0, 360.0, sz * 518.0)):
                Box(54.0, 72.0, 115.0)

            # Front cast shock towers at X=3180, Z=+-590, Y=375..765
            with Locations((FRONT_AXLE_X, 570.0, sz * 590.0)):
                Box(112.0, 390.0, 46.0)
            for py in (475.0, 595.0):
                with Locations((FRONT_AXLE_X, py, sz * 590.0)):
                    Cylinder(22.0, 54.0, mode=Mode.SUBTRACT)
            # Front tower diagonal truss struts (forward to crash beam, rearward to radiator bay)
            insert(_strut_between(
                (FRONT_AXLE_X - 24.0, 735.0, sz * 585.0),
                (2690.0, 365.0, sz * 585.0),
                16.0,
            ))
            insert(_strut_between(
                (FRONT_AXLE_X + 24.0, 735.0, sz * 585.0),
                (3420.0, 365.0, sz * 585.0),
                15.0,
            ))
            # Upper wishbone clevis bosses bridged cleanly onto front tower (X=3040..3320, Y=595, Z=+-590)
            with Locations((FRONT_AXLE_X, 595.0, sz * 592.0)):
                Box(306.0, 30.0, 40.0)
            # Lower wishbone clevis bosses on front rail (X=3010, 3350, Y=305, Z=+-572)
            for cx in (3010.0, 3350.0):
                with Locations((cx, 312.0, sz * 572.0)):
                    Box(28.0, 38.0, 36.0)

        # Front radiator support crossmember (X=+2550, Y=245..285 with end risers up to Y=335 into rails)
        with Locations((2550.0, 265.0, 0.0)):
            Box(46.0, 40.0, 1180.0)
        for sz in (-1.0, 1.0):
            with Locations((2550.0, 300.0, sz * 575.0)):
                Box(46.0, 68.0, 34.0)
        # Front axle crossmember (X=+3180, Y=265..305 with end risers up to Y=335 into rails) + upper tower strut bar
        with Locations((FRONT_AXLE_X, 285.0, 0.0)):
            Box(54.0, 40.0, 1180.0)
        with Locations((FRONT_AXLE_X, 752.0, 0.0)):
            Box(38.0, 22.0, 1180.0)
        for sz in (-1.0, 1.0):
            with Locations((FRONT_AXLE_X, 308.0, sz * 575.0)):
                Box(54.0, 60.0, 34.0)
        # Tandem brake master-cylinder & dual fluid reservoirs on left front firewall gusset
        with Locations((1070.0, 468.0, -620.0)):
            Cylinder(17.0, 92.0, rotation=(0, 90, 0))
        for rx_m in (1052.0, 1088.0):
            with Locations((rx_m, 495.0, -620.0)):
                Cylinder(12.5, 24.0, rotation=(90, 0, 0))
        # Front crash beam + aerodynamic billet crush cans (X=+3475, Y=345, Z=-680..+680)
        with Locations((3482.0, 345.0, 0.0)):
            Box(46.0, 76.0, 1360.0)
        for sz in (-1.0, 1.0):
            with Locations((3435.0, 342.0, sz * 590.0)):
                Box(62.0, 62.0, 64.0)

    return [rear_frame.part, front_frame.part]


def build_chassis_monocoque() -> list[Shape]:
    """Sculpted carbon-fiber MonoCell tub: Venturi strakes, sidepod intakes, GT3 seats, steering wheel & roof scoop."""
    # Standalone swept front windshield cowl arch clearing GearboxHousing top (Y=1090) at Y=1145..1200
    with BuildPart() as cowl:
        with BuildLine():
            sp = Spline(
                (940.0, 1138.0, -690.0),
                (965.0, 1185.0, -340.0),
                (980.0, 1200.0, 0.0),
                (965.0, 1185.0, 340.0),
                (940.0, 1138.0, 690.0),
            )
        with BuildSketch(Plane(sp.position_at(0), z_dir=sp.tangent_at(0))):
            Rectangle(76.0, 46.0)
        sweep()

    # Standalone swept rear roll-hoop arch clearing DiffHousing (Y=928) at Y=1085..1160
    with BuildPart() as roll_arch:
        with BuildLine():
            sp2 = Spline(
                (-1120.0, 1085.0, -680.0),
                (-1135.0, 1142.0, -340.0),
                (-1140.0, 1160.0, 0.0),
                (-1135.0, 1142.0, 340.0),
                (-1120.0, 1085.0, 680.0),
            )
        with BuildSketch(Plane(sp2.position_at(0), z_dir=sp2.tangent_at(0))):
            Rectangle(78.0, 48.0)
        sweep()

    with BuildPart() as tub:
        # 1. Central carbon sandwich floor pan + 4 underfloor Venturi diffuser strakes
        with Locations((-85.0, 147.0, 0.0)):
            Box(2110.0, 22.0, 1480.0)
        for sz in (-1.0, 1.0):
            for z_strake in (210.0, 470.0):
                with Locations((-625.0, 124.0, sz * z_strake)):
                    Box(990.0, 28.0, 10.0)

        # 2. Sculpted side sill rockers w/ sidepod cooling intakes, splitter vanes & front aero bargeboards
        for sz in (-1.0, 1.0):
            with Locations((-85.0, 334.0, sz * 725.0)):
                Box(2130.0, 352.0, 110.0)
            # Sidepod radiator intake recess & dual carbon horizontal splitter vanes
            with Locations((-450.0, 334.0, sz * 762.0)):
                Box(860.0, 204.0, 48.0, mode=Mode.SUBTRACT)
            for vy in (298.0, 370.0):
                with Locations((-450.0, vy, sz * 756.0)):
                    Box(840.0, 8.0, 42.0)
            # Upper aero shoulder flange bevel & lower ground-effect side skirt lip + front bargeboard winglet
            with Locations((-85.0, 514.0, sz * 710.0)):
                Box(2090.0, 26.0, 132.0)
            with Locations((-80.0, 148.0, sz * 768.0)):
                Box(2070.0, 18.0, 76.0)
            with Locations((860.0, 274.0, sz * 782.0)):
                Box(150.0, 240.0, 10.0)

            # 3. Front A-pillar cowl columns & rear B-pillar roll-hoop flying buttresses
            with Locations((940.0, 650.0, sz * 690.0)):
                Box(82.0, 986.0, 120.0)
            with Locations((-1120.0, 624.0, sz * 680.0)):
                Box(82.0, 932.0, 120.0)
            insert(_tube_between(
                (-1120.0, 1085.0, sz * 645.0),
                (-1430.0, 965.0, sz * 580.0),
                74.0,
                54.0,
            ))

        insert(cowl.part)
        insert(roll_arch.part)

        # 4. Transverse carbon cockpit seat cross-bridge (Y=478..502 clears EvBatteryPack Y<=340 & Exhaust Y<=441)
        with Locations((-750.0, 490.0, 0.0)):
            Box(120.0, 24.0, 1380.0)

        # 5. Twin GT3 anatomical carbon bucket seat shells (5-point harness slots + Halo headrest wings)
        for sz in (-1.0, 1.0):
            zc = sz * 420.0
            with Locations((-685.0, 512.0, zc)):
                Box(330.0, 24.0, 310.0, rotation=(0, 0, -9.0))
            for bz_off in (-148.0, 148.0):
                with Locations((-685.0, 544.0, zc + bz_off)):
                    Box(310.0, 76.0, 20.0, rotation=(0, 0, -9.0))
            with Locations((-885.0, 735.0, zc)):
                Box(26.0, 470.0, 310.0, rotation=(0, 0, 16.0))
            for hz_off in (-64.0, 64.0):
                with Locations((-905.0, 845.0, zc + hz_off)):
                    Box(48.0, 58.0, 44.0, rotation=(0, 0, 16.0), mode=Mode.SUBTRACT)
            for bz_off in (-154.0, 154.0):
                with Locations((-850.0, 735.0, zc + bz_off)):
                    Box(105.0, 220.0, 18.0, rotation=(0, 0, 16.0))
            for bz_off in (-118.0, 118.0):
                with Locations((-925.0, 935.0, zc + bz_off)):
                    Box(115.0, 96.0, 18.0)
            insert(_tube_between(
                (-945.0, 935.0, zc),
                (-1125.0, 1105.0, zc),
                120.0,
                32.0,
            ))

        # 6. Driver carbon steering column & GT3 butterfly steering wheel (Z=-420 clears Gearbox Z>=-244)
        insert(_tube_between(
            (955.0, 1148.0, -420.0),
            (645.0, 995.0, -420.0),
            46.0,
            46.0,
        ))
        with Locations((632.0, 988.0, -420.0)):
            Box(22.0, 134.0, 268.0, rotation=(0, 0, -24.0))
        for wy_off in (-56.0, 56.0):
            with Locations((632.0, 988.0 + wy_off, -420.0)):
                Box(36.0, 44.0, 156.0, rotation=(0, 0, -24.0), mode=Mode.SUBTRACT)

        # 7. Central roof roll-hoop ram-air intake scoop & dorsal aero shark-fin
        with Locations((-1215.0, 1192.0, 0.0)):
            Box(210.0, 82.0, 142.0)
        with Locations((-1115.0, 1200.0, 0.0)):
            Box(46.0, 48.0, 108.0, mode=Mode.SUBTRACT)
        with Locations((-1295.0, 1246.0, 0.0)):
            Box(220.0, 68.0, 12.0)

    return [tub.part]


def build_rear_suspension_side(side_sign: float) -> tuple[Shape, Shape, Shape]:
    """Build RearSusp_L/R (A-arms + ARB half) and Coilover_L/R (damper + 8-coil spring)."""
    # Subframe clevis tabs end at Z=+-490; keep clear gap -> inboard arm starts at Z=+-498.
    # Upright_L/R clevis bosses sit at Z=+-799.4..+-850.4, X=-1750+-25.4 -> straddle with forked clevis!
    z_in = side_sign * 498.0
    z_up_out = side_sign * 782.0
    z_lo_out = side_sign * 782.0
    z_pin_up = side_sign * 825.0
    z_pin_lo = side_sign * 828.0

    with BuildPart() as susp:
        # Upper forged A-arm legs (open V so coilover passes cleanly through X=-1750, Z=+-642!)
        insert(_tube_between(
            (-1890.0, 890.0, z_in),
            (REAR_AXLE_X - 24.0, 913.0, z_up_out),
            24.0,
            18.0,
        ))
        insert(_tube_between(
            (-1610.0, 890.0, z_in),
            (REAR_AXLE_X + 24.0, 913.0, z_up_out),
            24.0,
            18.0,
        ))
        # Upper outer Heim-joint spherical rod-end housing (Z=+-768..+-796, 3.4 mm clear of Upright Z<=-799.4)
        with Locations((REAR_AXLE_X, 913.0, side_sign * 780.0)):
            Box(64.0, 22.0, 22.0)
            Cylinder(16.0, 24.0, rotation=(90, 0, 0))
        with Locations((REAR_AXLE_X, 913.0, side_sign * 788.0)):
            Cylinder(11.0, 12.0)

        # Lower forged A-arm legs + stiffening web + coilover clevis tab at Z=+-718, Y=518
        insert(_tube_between(
            (-1920.0, 470.0, z_in),
            (REAR_AXLE_X - 26.0, 489.0, z_lo_out),
            26.0,
            22.0,
        ))
        insert(_tube_between(
            (-1580.0, 470.0, z_in),
            (REAR_AXLE_X + 26.0, 489.0, z_lo_out),
            26.0,
            22.0,
        ))
        # Lower A-arm cross-brace at Z=+-718 with twin clevis ears clearing coilover eyelet (X=-1762..-1738)
        with Locations((REAR_AXLE_X, 492.0, side_sign * 718.0)):
            Box(126.0, 24.0, 34.0)
        for ex in (-1770.0, -1730.0):
            with Locations((ex, 514.0, side_sign * 718.0)):
                Box(8.0, 28.0, 26.0)
        # Lower outer Heim-joint spherical rod-end housing (Z=+-768..+-796, 3.4 mm clear of Upright Z<=-799.4)
        with Locations((REAR_AXLE_X, 489.0, side_sign * 780.0)):
            Box(68.0, 24.0, 22.0)
            Cylinder(17.0, 26.0, rotation=(90, 0, 0))
        with Locations((REAR_AXLE_X, 489.0, side_sign * 788.0)):
            Cylinder(11.5, 12.0)

        # Anti-roll bar (ARB) torsion half + lever arm + drop link (X=-2060, Y=545, Z=+-2..+-580)
        arb_mid_z = side_sign * 291.0
        with Locations((-2060.0, 545.0, arb_mid_z)):
            Cylinder(12.0, 578.0)
        insert(_tube_between(
            (-2060.0, 545.0, side_sign * 580.0),
            (-1905.0, 545.0, side_sign * 580.0),
            16.0,
            22.0,
        ))
        insert(_strut_between(
            (-1905.0, 545.0, side_sign * 580.0),
            (-1895.0, 480.0, side_sign * 545.0),
            7.0,
        ))

    # Coilover damper + 8-coil helical spring (upper mount (-1750, 1020, +-620) -> lower (-1750, 522, +-718))
    p_top = (REAR_AXLE_X, 1020.0, side_sign * 622.0)
    p_bot = (REAR_AXLE_X, 524.0, side_sign * 718.0)
    dx, dy, dz = p_bot[0] - p_top[0], p_bot[1] - p_top[1], p_bot[2] - p_top[2]
    total_len = math.sqrt(dx * dx + dy * dy + dz * dz)
    dir_v = (dx / total_len, dy / total_len, dz / total_len)

    def _pt_along(dist: float) -> tuple[float, float, float]:
        return (
            p_top[0] + dir_v[0] * dist,
            p_top[1] + dir_v[1] * dist,
            p_top[2] + dir_v[2] * dist,
        )

    with BuildPart() as damper:
        # Upper mounting eye + threaded damper barrel (top 290 mm)
        with Locations(p_top):
            Cylinder(15.0, 26.0, rotation=(0, 90, 0))
        with Locations(Plane(origin=_pt_along(155.0), z_dir=dir_v)):
            Cylinder(21.0, 280.0)
        # External Ohlins TTX-style piggyback nitrogen reservoir canister (+52mm forward in +X, clears R=36.2 spring)
        p_bridge = _pt_along(60.0)
        p_res = _pt_along(114.0)
        with Locations((REAR_AXLE_X + 26.0, p_bridge[1], p_bridge[2])):
            Box(52.0, 16.0, 16.0)
        with Locations(Plane(origin=(REAR_AXLE_X + 52.0, p_res[1], p_res[2]), z_dir=dir_v)):
            Cylinder(12.2, 112.0)
        # Upper & lower notched CNC spring perches & preload lock-rings
        with Locations(Plane(origin=_pt_along(65.0), z_dir=dir_v)):
            Cylinder(36.0, 12.0)
        with Locations(Plane(origin=_pt_along(55.0), z_dir=dir_v)):
            Cylinder(31.0, 7.0)
        with Locations(Plane(origin=_pt_along(395.0), z_dir=dir_v)):
            Cylinder(36.0, 12.0)
        # Chrome piston rod down to lower eyelet
        with Locations(Plane(origin=_pt_along(395.0), z_dir=dir_v)):
            Cylinder(10.0, 185.0)
        with Locations(p_bot):
            Cylinder(14.0, 24.0, rotation=(0, 90, 0))

    # 8-coil helical spring centered around dist = 78.5 .. 381.5 (clears perches at <=71 and >=389)
    spring_start = _pt_along(78.5)
    spring_h = 303.0
    n_coils = 8.0
    with BuildPart() as spring:
        with BuildLine():
            helix = Helix(
                pitch=spring_h / n_coils,
                height=spring_h,
                radius=30.0,
                center=spring_start,
                direction=dir_v,
            )
        with BuildSketch(Plane(helix.position_at(0), z_dir=helix.tangent_at(0))):
            Circle(6.2)
        sweep()

    return susp.part, damper.part, spring.part


def build_ice_cooling_exhaust() -> tuple[Shape, Shape]:
    """Build front radiator + intercooler + charge pipes (Al) and mid-pipe + cat + twin mufflers (Ti)."""
    with BuildPart() as cooling:
        # 1. Crossflow aluminum radiator core w/ horizontal tube louvers, billet cap & twin 7-blade electric fans
        with Locations((2615.0, 640.0, 0.0)):
            Box(46.0, 450.0, 680.0)
        for ry_rad in range(445, 845, 42):
            with Locations((2639.0, float(ry_rad), 0.0)):
                Box(4.0, 4.0, 668.0)
        # TIG-welded end tanks + winged pressure cap + dual cooling fan shrouds & 7-blade impellers on -X face
        for sz in (-1.0, 1.0):
            with Locations((2615.0, 640.0, sz * 366.0)):
                Box(54.0, 464.0, 56.0)
            with Locations((2582.0, 354.0, sz * 366.0)):
                Box(26.0, 128.0, 26.0)
        with Locations((2615.0, 882.0, 366.0)):
            Cylinder(22.0, 20.0, rotation=(90, 0, 0))
        with Locations((2615.0, 894.0, 366.0)):
            Box(12.0, 6.0, 52.0)
        for fz in (-170.0, 170.0):
            with Locations((2582.0, 640.0, fz)):
                Cylinder(165.0, 24.0, rotation=(0, 90, 0))
                Cylinder(151.0, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
                Cylinder(38.0, 28.0, rotation=(0, 90, 0))
            for st_i in range(4):
                sta = st_i * (0.5 * math.pi) + math.pi / 4.0
                with Locations((2574.0, 640.0 + 94.0 * math.cos(sta), fz + 94.0 * math.sin(sta))):
                    Box(8.0, 118.0, 10.0, rotation=(math.degrees(sta), 0, 0))
            for bl_i in range(7):
                bla = bl_i * (2.0 * math.pi / 7.0)
                with Locations((2584.0, 640.0 + 92.0 * math.cos(bla), fz + 92.0 * math.sin(bla))):
                    Box(6.0, 108.0, 28.0, rotation=(math.degrees(bla), 24.0, 0))

        # 2. Lower bar-and-plate intercooler core w/ fin bars & silicone coupler humps
        with Locations((2624.0, 300.0, 0.0)):
            Box(64.0, 156.0, 640.0)
        for ry_ic in (242.0, 271.0, 300.0, 329.0, 358.0):
            with Locations((2657.0, ry_ic, 0.0)):
                Box(4.0, 5.0, 628.0)
        for sz in (-1.0, 1.0):
            with Locations((2624.0, 300.0, sz * 356.0)):
                Box(64.0, 156.0, 76.0)
            with Locations((2615.0, 300.0, sz * 402.0)):
                Cylinder(27.5, 22.0)

        # 3. Hot-side (-Z) & cold-side (+Z) aluminum charge pipes (clear of Block/Mounts/Crossmember/HV!)
        with BuildLine():
            sp_hot = Spline(
                (1480.0, 480.0, -435.0),
                (1560.0, 326.0, -435.0),
                (1980.0, 326.0, -435.0),
                (2470.0, 328.0, -435.0),
                (2550.0, 326.0, -420.0),
                (2615.0, 300.0, -392.0),
            )
        with BuildSketch(Plane(sp_hot.position_at(0), z_dir=sp_hot.tangent_at(0))):
            Circle(22.0)
        sweep()

        with BuildLine():
            sp_cold = Spline(
                (2615.0, 300.0, 392.0),
                (2510.0, 420.0, 485.0),
                (2485.0, 920.0, 515.0),
                (2465.0, 1320.0, 525.0),
                (2415.0, 1330.0, 525.0),
            )
        with BuildSketch(Plane(sp_cold.position_at(0), z_dir=sp_cold.tangent_at(0))):
            Circle(26.0)
        sweep()

    with BuildPart() as exhaust:
        # Hydroformed exhaust downpipe/mid-pipe (Y=415 clears EvBatteryPack Y<=335 & dips to Y=380 at X=-1120)
        with BuildLine():
            sp_mid = Spline(
                (1040.0, 680.0, -500.0),
                (920.0, 480.0, -495.0),
                (720.0, 415.0, -495.0),
                (120.0, 415.0, -495.0),
                (-400.0, 415.0, -485.0),
                (-980.0, 405.0, -465.0),
                (-1120.0, 380.0, -440.0),
                (-1220.0, 315.0, -370.0),
            )
        with BuildSketch(Plane(sp_mid.position_at(0), z_dir=sp_mid.tangent_at(0))):
            Circle(26.0)
        sweep()
        # V-band inlet flange at X=1040 + corrugated flex-bellows coupling at X=740..790
        with Locations((1040.0, 680.0, -500.0)):
            Cylinder(33.0, 12.0, rotation=(60, 0, 0))
        for fx_bel in (736.0, 750.0, 764.0, 778.0):
            with Locations((fx_bel, 415.0, -495.0)):
                Cylinder(32.5, 7.0, rotation=(0, 90, 0))
        # Metallic-substrate catalytic converter canister w/ heat-shield ribs & O2 sensor bosses
        with Locations((550.0, 415.0, -495.0)):
            Cylinder(54.0, 250.0, rotation=(0, 90, 0))
        for cx_rib in (465.0, 520.0, 580.0, 635.0):
            with Locations((cx_rib, 415.0, -495.0)):
                Cylinder(57.5, 8.0, rotation=(0, 90, 0))
        for ox_s in (405.0, 695.0):
            with Locations((ox_s, 444.0, -495.0)):
                Cylinder(7.0, 22.0, rotation=(90, 0, 0))

        # Hydroformed crossover Y-branch (+Z pipe from X=-1220, Z=-370 -> X=-1380, Z=+330 below diff)
        with BuildLine():
            sp_cross = Spline(
                (-1220.0, 315.0, -370.0),
                (-1280.0, 310.0, -60.0),
                (-1330.0, 315.0, 240.0),
                (-1380.0, 360.0, 330.0),
            )
        with BuildSketch(Plane(sp_cross.position_at(0), z_dir=sp_cross.tangent_at(0))):
            Circle(23.0)
        sweep()

        # Twin over-axle titanium pipes (Z=+-330, arching over half-shaft Y=680 up to Y=865, exiting Y=625 over ARB)
        for sz in (-1.0, 1.0):
            start_pt = (-1220.0, 315.0, -370.0) if sz < 0 else (-1380.0, 360.0, 330.0)
            with BuildLine():
                sp_over = Spline(
                    start_pt,
                    (-1460.0, 560.0, sz * 330.0),
                    (-1750.0, 865.0, sz * 330.0),
                    (-1980.0, 675.0, sz * 330.0),
                    (-2095.0, 625.0, sz * 330.0),
                )
            with BuildSketch(Plane(sp_over.position_at(0), z_dir=sp_over.tangent_at(0))):
                Circle(23.0)
            sweep()
            # Rear brushed titanium muffler canister w/ end-cap seams + hollowed double-wall tailpipe tip
            with Locations((-2195.0, 625.0, sz * 330.0)):
                Cylinder(52.0, 200.0, rotation=(0, 90, 0))
            for mx_seam in (-2100.0, -2290.0):
                with Locations((mx_seam, 625.0, sz * 330.0)):
                    Cylinder(54.5, 6.0, rotation=(0, 90, 0))
            with Locations((-2335.0, 625.0, sz * 330.0)):
                Cylinder(27.5, 80.0, rotation=(0, 90, 0))
            with Locations((-2345.0, 625.0, sz * 330.0)):
                Cylinder(23.0, 64.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

    return cooling.part, exhaust.part


def build_ev_battery_pack() -> tuple[Shape, Shape]:
    """Build 800V underfloor structural skateboard battery pack + HV orange busbars."""
    with BuildPart() as pack:
        # Thermal liquid cooling plate (X=-1065..-45, Y=172..188, Z=-580..+580)
        with Locations((-555.0, 180.0, 0.0)):
            Box(1020.0, 16.0, 1160.0)
        # Extruded aluminum crash rails framing pack perimeter (|Z| <= 604 clears monocoque pillars at +-620)
        for sz in (-1.0, 1.0):
            with Locations((-555.0, 255.0, sz * 586.0)):
                Box(1030.0, 150.0, 32.0)
        for ex in (-1060.0, -50.0):
            with Locations((ex, 255.0, 0.0)):
                Box(30.0, 150.0, 1204.0)
        # Central spine stiffening beam
        with Locations((-555.0, 255.0, 0.0)):
            Box(990.0, 146.0, 28.0)

        # 8 longitudinal 800V cell modules + perimeter rail ribs + BMS master controller enclosure
        for bx in (-805.0, -305.0):
            for bz in (-435.0, -175.0, 175.0, 435.0):
                with Locations((bx, 260.0, bz)):
                    Box(440.0, 134.0, 212.0)
                with Locations((bx, 330.0, bz)):
                    Box(420.0, 10.0, 172.0)
        for rx_bolt in range(-980, -110, 140):
            for sz in (-1.0, 1.0):
                with Locations((float(rx_bolt), 333.0, sz * 586.0)):
                    Cylinder(7.5, 8.0, rotation=(90, 0, 0))
        with Locations((-155.0, 342.0, 0.0)):
            Box(136.0, 22.0, 210.0)

    with BuildPart() as hv_busbars:
        # Safety-orange Manual Service Disconnect (MSD) HV plug (1.0mm clear above BMS enclosure Y<=353)
        with Locations((-155.0, 362.0, 0.0)):
            Box(42.0, 16.0, 56.0)
        # Twin safety-orange HV DC+ / DC- busbar feeders along Z=+-525, Y=235 (clears Gearbox, mounts & charge pipes)
        for sz in (-1.0, 1.0):
            with BuildLine():
                sp = Spline(
                    (-28.0, 255.0, sz * 525.0),
                    (220.0, 235.0, sz * 525.0),
                    (700.0, 235.0, sz * 525.0),
                    (1200.0, 235.0, sz * 525.0),
                    (1670.0, 235.0, sz * 525.0),
                    (1760.0, 275.0, sz * 515.0),
                    (1825.0, 480.0, sz * 505.0),
                    (1855.0, 740.0, sz * 505.0),
                )
            with BuildSketch(Plane(sp.position_at(0), z_dir=sp.tangent_at(0))):
                Circle(13.0)
            sweep()
            # Front HV connector gland collar at X=1855
            with Locations((1855.0, 740.0, sz * 505.0)):
                Cylinder(18.0, 24.0, rotation=(90, 0, 0))

    return pack.part, hv_busbars.part


def build_front_axle_steering() -> tuple[Shape, list[Shape], list[Shape], list[Shape]]:
    """Build FrontAxleSteering: double-wishbones, steering rack, uprights + grounded 225/45R18 wheels."""
    with BuildPart() as susp_rack:
        # Steering rack housing + convoluted tie-rod bellows boots above front rails
        with Locations((3035.0, 418.0, 0.0)):
            Cylinder(20.0, 1180.0)
        for sz in (-1.0, 1.0):
            with Locations((3035.0, 418.0, sz * 615.0)):
                Cylinder(24.0, 70.0)
            for bz_boot in (555.0, 567.0, 579.0):
                with Locations((3035.0, 418.0, sz * bz_boot)):
                    Cylinder(27.5, 6.5)
        # Rack steering pinion input tower
        with Locations((3015.0, 455.0, -140.0)):
            Cylinder(22.0, 86.0, rotation=(72, 0, 0))

        for sz in (-1.0, 1.0):
            # Upper A-arm (starts at Z=+-624, 9 mm clear of front shock tower Z=+-613)
            insert(_tube_between(
                (3040.0, 595.0, sz * 624.0),
                (FRONT_AXLE_X - 16.0, 610.0, sz * 812.0),
                22.0,
                16.0,
            ))
            insert(_tube_between(
                (3320.0, 595.0, sz * 624.0),
                (FRONT_AXLE_X + 16.0, 610.0, sz * 812.0),
                22.0,
                16.0,
            ))
            with Locations((FRONT_AXLE_X, 610.0, sz * 816.0)):
                Box(48.0, 20.0, 26.0)

            # Lower A-arm (starts at Z=+-602, 10 mm clear of clevis bosses Z<=+-590)
            insert(_tube_between(
                (3010.0, 295.0, sz * 602.0),
                (FRONT_AXLE_X - 18.0, 295.0, sz * 816.0),
                24.0,
                20.0,
            ))
            insert(_tube_between(
                (3350.0, 295.0, sz * 602.0),
                (FRONT_AXLE_X + 18.0, 295.0, sz * 816.0),
                24.0,
                20.0,
            ))
            with Locations((FRONT_AXLE_X, 295.0, sz * 818.0)):
                Box(52.0, 22.0, 28.0)

            # Front damper strut passing through upper A-arm V (top Y=745,Z=+-644 clear of tower -> bottom Y=300,Z=+-712)
            insert(_strut_between(
                (FRONT_AXLE_X, 745.0, sz * 644.0),
                (FRONT_AXLE_X, 300.0, sz * 712.0),
                20.0,
            ))
            # Lower strut cross-bridge on lower A-arm (spans X=3180+-95 to fuse into both A-arm legs)
            with Locations((FRONT_AXLE_X, 296.0, sz * 712.0)):
                Box(190.0, 18.0, 32.0)

            # Tie rod from steering rack end (3035, 418, +-648) to upright steering arm (3065, 412, +-818)
            insert(_strut_between(
                (3035.0, 418.0, sz * 648.0),
                (3065.0, 412.0, sz * 818.0),
                9.5,
            ))

            # Cast aluminum front knuckle upright (centered at X=3180, Y=445, Z=+-835)
            with Locations((FRONT_AXLE_X, TIRE_R_MM, sz * 836.0)):
                Cylinder(62.0, 44.0)
            with Locations((FRONT_AXLE_X, 525.0, sz * 830.0)):
                Box(44.0, 165.0, 26.0)
            with Locations((FRONT_AXLE_X, 370.0, sz * 830.0)):
                Box(46.0, 150.0, 26.0)
            with Locations((3118.0, 424.0, sz * 826.0)):
                Box(120.0, 28.0, 22.0, rotation=(0, 0, 10.0))

    # Front 225/45R18 Tires, Forged Rims & Brakes (grounded flush on Y=0 -> wheel center Y = 445 mm!)
    front_tires: list[Shape] = []
    front_rims: list[Shape] = []
    front_calipers: list[Shape] = []
    for sz in (-1.0, 1.0):
        wz = sz * TRACK_HALF_Z
        zw = lambda z_out, _wz=wz, _sz=sz: _wz + _sz * z_out
        tire_prof = [
            (315.0, zw(-118.0)),
            (330.0, zw(-134.0)),
            (372.0, zw(-142.0)),
            (418.0, zw(-134.0)),
            (445.0, zw(-102.0)),
            (445.0, zw(102.0)),
            (418.0, zw(134.0)),
            (372.0, zw(142.0)),
            (330.0, zw(134.0)),
            (315.0, zw(118.0)),
            (315.0, zw(-118.0)),
        ]
        with BuildPart() as t_side:
            with BuildSketch(RZ_PLANE):
                with BuildLine():
                    Polyline(*tire_prof)
                make_face()
            revolve(axis=Axis.Z, revolution_arc=360.0)
            for r_band in (362.0, 394.0):
                with BuildSketch(RZ_PLANE):
                    with BuildLine():
                        Polyline(
                            (r_band, zw(139.0)),
                            (r_band + 6.0, zw(139.0)),
                            (r_band + 6.0, zw(143.0)),
                            (r_band, zw(143.0)),
                            (r_band, zw(139.0)),
                        )
                    make_face()
                revolve(axis=Axis.Z, revolution_arc=360.0)
            for gz in (-58.0, -20.0, 20.0, 58.0):
                with BuildSketch(RZ_PLANE):
                    with BuildLine():
                        Polyline(
                            (437.0, zw(gz - 4.0)),
                            (447.0, zw(gz - 4.0)),
                            (447.0, zw(gz + 4.0)),
                            (437.0, zw(gz + 4.0)),
                            (437.0, zw(gz - 4.0)),
                        )
                    make_face()
                revolve(axis=Axis.Z, revolution_arc=360.0, mode=Mode.SUBTRACT)
            for s_idx in range(36):
                sa = s_idx * (2.0 * math.pi / 36.0)
                cx_t = 442.8 * math.cos(sa)
                cy_t = 442.8 * math.sin(sa)
                for sz_t, rot_t in ((82.0, 24.0), (-82.0, -24.0)):
                    with Locations((cx_t, cy_t, zw(sz_t))):
                        Box(10.0, 5.8, 36.0, rotation=(rot_t, 0, math.degrees(sa)), mode=Mode.SUBTRACT)
        front_tires.append(t_side.part.translate((FRONT_AXLE_X, TIRE_R_MM, 0.0)))

        rim_prof = [
            (285.0, zw(-118.0)),
            (314.0, zw(-118.0)),
            (314.0, zw(118.0)),
            (285.0, zw(118.0)),
            (272.0, zw(108.0)),
            (272.0, zw(-108.0)),
            (285.0, zw(-118.0)),
        ]
        with BuildPart() as r_side:
            with BuildSketch(RZ_PLANE):
                with BuildLine():
                    Polyline(*rim_prof)
                make_face()
            revolve(axis=Axis.Z, revolution_arc=360.0)
            with Locations((0, 0, zw(10.0))):
                Cylinder(96.0, 72.0)
                Cylinder(45.0, 78.0, mode=Mode.SUBTRACT)
            # 5 Split-Y forged front spokes w/ side-milled lightening flutes (z_out >= +20 clears brake glow mask)
            f_tilt = -sz * 18.0
            for y_idx in range(5):
                base_deg = y_idx * 72.0
                for branch_sgn in (-1.0, 1.0):
                    with Locations(Rot(0, 0, base_deg)):
                        with Locations((182.0, branch_sgn * 26.0, zw(64.0))):
                            Box(198.0, 16.5, 18.0, rotation=(0, f_tilt, branch_sgn * 12.5))
                        with Locations((186.0, branch_sgn * 27.0, zw(72.0))):
                            Box(132.0, 7.0, 6.5, rotation=(0, f_tilt, branch_sgn * 12.5), mode=Mode.SUBTRACT)
                with Locations(Rot(0, 0, base_deg)):
                    with Locations((108.0, 0.0, zw(38.0))):
                        Box(46.0, 34.0, 20.0, rotation=(0, f_tilt * 0.7, 0))
            for l_idx in range(5):
                la = (l_idx + 0.5) * (2.0 * math.pi / 5.0)
                lx, ly = 72.0 * math.cos(la), 72.0 * math.sin(la)
                with Locations((lx, ly, zw(48.0))):
                    Cylinder(14.5, 18.0, mode=Mode.SUBTRACT)
                with BuildSketch(Plane((lx, ly, zw(41.0)), z_dir=(0, 0, sz))):
                    RegularPolygon(9.5, 12)
                extrude(amount=14.0)
            with Locations((0, 0, zw(42.0))):
                Cylinder(44.0, 9.0)
            # Cross-drilled & slotted front brake rotor strictly inside shader glow mask (R=142..228, z_out=-96..-72)
            with Locations((0, 0, zw(-84.0))):
                Cylinder(228.0, 24.0)
                Cylinder(142.0, 28.0, mode=Mode.SUBTRACT)
            for h_idx in range(12):
                ha = h_idx * (2.0 * math.pi / 12.0)
                for s_step, rr in enumerate((160.0, 185.0, 210.0)):
                    aa = ha + s_step * 0.085
                    with Locations((rr * math.cos(aa), rr * math.sin(aa), zw(-84.0))):
                        Cylinder(3.6, 30.0, mode=Mode.SUBTRACT)
            for sl_idx in range(8):
                sa = sl_idx * (2.0 * math.pi / 8.0) + 0.2
                for sz_slot in (zw(-95.0), zw(-73.0)):
                    with Locations((185.0 * math.cos(sa), 185.0 * math.sin(sa), sz_slot)):
                        Box(64.0, 3.8, 3.5, rotation=(0, 0, math.degrees(sa) + 22.0), mode=Mode.SUBTRACT)
            with Locations((0, 0, zw(-42.0))):
                Cylinder(142.0, 12.0)
        front_rims.append(r_side.part.translate((FRONT_AXLE_X, TIRE_R_MM, 0.0)))

        cal_prof = [
            (165.0, zw(-118.0)),
            (258.0, zw(-118.0)),
            (258.0, zw(-50.0)),
            (165.0, zw(-50.0)),
            (165.0, zw(-68.0)),
            (236.0, zw(-68.0)),
            (236.0, zw(-100.0)),
            (165.0, zw(-100.0)),
            (165.0, zw(-118.0)),
        ]
        with BuildPart() as c_base:
            with BuildSketch(RZ_PLANE):
                with BuildLine():
                    Polyline(*cal_prof)
                make_face()
            revolve(axis=Axis.Z, revolution_arc=70.0)
        with BuildPart() as c_side:
            c_side.part = c_base.part
            for wa_deg in (20.0, 50.0):
                wa = math.radians(wa_deg)
                with Locations((248.0 * math.cos(wa), 248.0 * math.sin(wa), zw(-84.0))):
                    Box(30.0, 26.0, 26.0, rotation=(0, 0, wa_deg), mode=Mode.SUBTRACT)
            for p_deg, p_rad in ((12.0, 17.5), (35.0, 19.5), (58.0, 21.5)):
                pa = math.radians(p_deg)
                for pz_c in (zw(-46.0), zw(-122.0)):
                    with Locations((198.0 * math.cos(pa), 198.0 * math.sin(pa), pz_c)):
                        Cylinder(p_rad, 10.0)
        front_calipers.append(c_side.part.rotate(Axis.Z, 155.0).translate((FRONT_AXLE_X, TIRE_R_MM, 0.0)))

    return susp_rack.part, front_tires, front_rims, front_calipers


def build_and_export() -> dict:
    subframe = build_chassis_subframe()
    monocoque = build_chassis_monocoque()
    susp_l, damper_l, spring_l = build_rear_suspension_side(-1.0)
    susp_r, damper_r, spring_r = build_rear_suspension_side(1.0)
    ice_cooling, ice_exhaust = build_ice_cooling_exhaust()
    ev_pack, ev_hv = build_ev_battery_pack()
    front_susp, front_tires, front_rims, front_calipers = build_front_axle_steering()

    coil_l_pivot = (REAR_AXLE_X, 1020.0, -620.0)
    coil_r_pivot = (REAR_AXLE_X, 1020.0, 620.0)
    front_l_pivot = (FRONT_AXLE_X, TIRE_R_MM, -TRACK_HALF_Z)
    front_r_pivot = (FRONT_AXLE_X, TIRE_R_MM, TRACK_HALF_Z)

    nodes: list[NodeSpec] = [
        NodeSpec("ChassisSubframe", subframe, (164, 174, 186, 255), 0.86, 0.30, (0, 0, 0), 0.90),
        NodeSpec("ChassisMonocoque", monocoque, (32, 36, 44, 255), 0.22, 0.32, (0, 0, 0), 0.85),
        NodeSpec("RearSusp_L", [susp_l], (178, 186, 198, 255), 0.88, 0.24, (0, 0, 0), 0.70),
        NodeSpec("RearSusp_R", [susp_r], (178, 186, 198, 255), 0.88, 0.24, (0, 0, 0), 0.70),
        NodeSpec("Coilover_L", [damper_l], (212, 166, 68, 255), 0.90, 0.20, coil_l_pivot, 0.65),
        NodeSpec(
            "Coilover_L_Spring",
            [spring_l],
            (218, 41, 28, 255),
            0.46,
            0.30,
            coil_l_pivot,
            0.75,
            parent_name="Coilover_L",
        ),
        NodeSpec("Coilover_R", [damper_r], (212, 166, 68, 255), 0.90, 0.20, coil_r_pivot, 0.65),
        NodeSpec(
            "Coilover_R_Spring",
            [spring_r],
            (218, 41, 28, 255),
            0.46,
            0.30,
            coil_r_pivot,
            0.75,
            parent_name="Coilover_R",
        ),
        NodeSpec("IceCoolingExhaust", [ice_cooling], (208, 214, 224, 255), 0.90, 0.22, (0, 0, 0), 0.80),
        NodeSpec(
            "IceExhaustPipes",
            [ice_exhaust],
            (182, 138, 98, 255),
            0.90,
            0.24,
            (0, 0, 0),
            0.80,
            parent_name="IceCoolingExhaust",
        ),
        NodeSpec("EvBatteryPack", [ev_pack], (52, 58, 68, 255), 0.80, 0.30, (0, 0, 0), 0.90),
        NodeSpec(
            "EvBatteryHvBusbars",
            [ev_hv],
            (255, 94, 0, 255),
            0.14,
            0.34,
            (0, 0, 0),
            0.65,
            parent_name="EvBatteryPack",
        ),
        NodeSpec("FrontAxleSteering", [front_susp], (178, 186, 198, 255), 0.88, 0.24, (0, 0, 0), 0.70),
        NodeSpec(
            "FrontWheel_L",
            [front_rims[0]],
            (208, 214, 224, 255),
            0.92,
            0.20,
            front_l_pivot,
            0.95,
            parent_name="FrontAxleSteering",
        ),
        NodeSpec(
            "FrontWheel_L_Tire",
            [front_tires[0]],
            (26, 28, 33, 255),
            0.08,
            0.84,
            front_l_pivot,
            1.15,
            parent_name="FrontWheel_L",
        ),
        NodeSpec(
            "FrontWheel_R",
            [front_rims[1]],
            (208, 214, 224, 255),
            0.92,
            0.20,
            front_r_pivot,
            0.95,
            parent_name="FrontAxleSteering",
        ),
        NodeSpec(
            "FrontWheel_R_Tire",
            [front_tires[1]],
            (26, 28, 33, 255),
            0.08,
            0.84,
            front_r_pivot,
            1.15,
            parent_name="FrontWheel_R",
        ),
        NodeSpec(
            "FrontCalipers",
            front_calipers,
            (218, 41, 28, 255),
            0.50,
            0.24,
            (0, 0, 0),
            0.85,
            parent_name="FrontAxleSteering",
        ),
    ]

    step_path = ROOT / "cad" / "exports" / "chassis-rig.step"
    glb_path = ROOT / "public" / "models" / "chassis-rig.glb"
    audit = audit_nodes_in_memory(nodes)
    stats = export_assembly_step_and_glb(nodes, step_path, glb_path, material_prefix="chassis")
    stats["audit"] = audit

    meta = {
        "displayScale": DISPLAY_SCALE,
        "rearAxleX_M": REAR_AXLE_X * 0.001,
        "frontAxleX_M": FRONT_AXLE_X * 0.001,
        "wheelbaseSceneM": (FRONT_AXLE_X - REAR_AXLE_X) * 0.001,
        "powertrainY_M": POWERTRAIN_Y * 0.001,
        "trackHalfZ_M": TRACK_HALF_Z * 0.001,
        "tireRadiusM": TIRE_R_MM * 0.001,
        "frontWheelPivotL_M": [round(v * 0.001, 4) for v in front_l_pivot],
        "frontWheelPivotR_M": [round(v * 0.001, 4) for v in front_r_pivot],
        "coiloverUpperPivotL_M": [round(v * 0.001, 4) for v in coil_l_pivot],
        "coiloverUpperPivotR_M": [round(v * 0.001, 4) for v in coil_r_pivot],
        "coiloverRestLengthM": 0.507,
        "glbBytes": stats["glbBytes"],
        "totalTriangles": stats["totalTriangles"],
        "solidCount": stats["solidCount"],
        "nodes": stats["nodes"],
    }
    meta_path = ROOT / "cad" / "exports" / "chassis_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    return {"stats": stats, "meta": meta}


if __name__ == "__main__":
    out = build_and_export()
    print(
        "CHASSIS_EXPORT_OK",
        out["stats"]["glbBytes"],
        out["stats"]["totalTriangles"],
        out["stats"]["solidCount"],
        out["stats"]["audit"],
    )
result = Compound(children=[])
