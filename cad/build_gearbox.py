"""Build 6-Speed Coaxial Manual Gearbox + Driveshaft + Bevel Differential B-Rep CAD (.STEP + .GLB)."""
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
    Cone,
    Cylinder,
    Locations,
    Mode,
    Plane,
    Polyline,
    Rectangle,
    RegularPolygon,
    Shape,
    Sphere,
    extrude,
    loft,
    make_face,
)

from export_utils import NodeSpec, audit_nodes_in_memory, export_assembly_step_and_glb


def add_hex_flange_bolt(
    pos: tuple[float, float, float],
    axis: str,
    direction: float,
    washer_r: float = 6.5,
    washer_h: float = 1.6,
    head_r: float = 5.0,
    head_h: float = 4.6,
) -> None:
    """Add a fused washer + 6-sided hex bolt head protruding along axis * direction inside active BuildPart."""
    px, py, pz = pos
    d = 1.0 if direction >= 0 else -1.0
    embed = 1.0
    if axis == "X":
        rot = (0, 90, 0)
        z_dir = (d, 0, 0)
        w_center = (px + d * (washer_h - embed) * 0.5, py, pz)
        h_origin = (px + d * washer_h, py, pz)
    elif axis == "Y":
        rot = (90, 0, 0)
        z_dir = (0, d, 0)
        w_center = (px, py + d * (washer_h - embed) * 0.5, pz)
        h_origin = (px, py + d * washer_h, pz)
    else:
        rot = (0, 0, 0)
        z_dir = (0, 0, d)
        w_center = (px, py, pz + d * (washer_h - embed) * 0.5)
        h_origin = (px, py, pz + d * washer_h)

    with Locations(w_center):
        Cylinder(washer_r, washer_h + embed, rotation=rot)
    with BuildSketch(Plane(origin=h_origin, z_dir=z_dir)) as sk:
        RegularPolygon(head_r, 6)
    extrude(sk.sketch, amount=head_h)

# Scale & assembly alignment:
# At DISPLAY_SCALE = 2.0, local CAD mm * 0.002 = scene meters.
# Placed at gearboxX = +0.55 m, Y = POWERTRAIN_Y (0.68 m):
#   - Bellhousing front (+328 mm) -> +1.206 m world (mates flush to ICE block rear flange +1.20675 m)
#   - InputShaft nose (+312 mm)    -> +1.174 m world (engages inside flywheel/clutch bore +1.082..+1.167 m)
#   - Driveshaft (-550 mm)         -> -0.550 m world (matches DrivelineMesh shaftX = -0.55 m)
#   - Diff center (-1150 mm)       -> -1.750 m world (matches DrivelineMesh axleX = -1.75 m)
DISPLAY_SCALE = 2.0
CENTER_DIST_MM = 128.0
DRIVESHAFT_X_MM = -550.0
DIFF_X_MM = -1150.0
SYNCHRO_SLIDE_MM = 8.5

# Axial stations (mm) along mainshaft / countershaft
X_FRONT_BEARING = 214.0
X_INPUT_MESH = 180.0
X_G1 = 136.0
X_SYN_12 = 102.0
X_G2 = 68.0
X_G3 = 34.0
X_SYN_34 = 0.0
X_G4 = -34.0
X_G5 = -68.0
X_SYN_56 = -102.0
X_G6 = -136.0
X_REAR_BEARING = -162.0

# 6-speed gear specs matching src/presets/ice-2l-na.json ratios [3.62, 2.19, 1.54, 1.21, 1.00, 0.82]
# Primary reduction: InputPinion (z=24, r=51.20) -> CounterInput (z=36, r=76.80) = 1.500:1
GEAR_SPECS = [
    {"gear": 1, "x": X_G1, "zMain": 41, "zCounter": 17, "targetRatio": 3.62},
    {"gear": 2, "x": X_G2, "zMain": 35, "zCounter": 24, "targetRatio": 2.19},
    {"gear": 3, "x": X_G3, "zMain": 31, "zCounter": 30, "targetRatio": 1.54},
    {"gear": 4, "x": X_G4, "zMain": 29, "zCounter": 36, "targetRatio": 1.21},
    {"gear": 5, "x": X_G5, "zMain": 26, "zCounter": 39, "targetRatio": 1.00},
    {"gear": 6, "x": X_G6, "zMain": 24, "zCounter": 44, "targetRatio": 0.82},
]


def _gear_pitch_radii(z_main: int, z_counter: int) -> tuple[float, float]:
    """Compute exact meshing pitch radii summing to CENTER_DIST_MM."""
    r_main = CENTER_DIST_MM * (z_main / (z_main + z_counter))
    r_counter = CENTER_DIST_MM - r_main
    return r_main, r_counter


def _tooth_profile_pts(
    pitch_r: float,
    teeth: int,
    backlash_scale: float = 0.90,
    phase_rad: float = 0.0,
) -> list[tuple[float, float]]:
    """Return closed 2D tooth-profile polyline points centered at (0, 0)."""
    circ_pitch = 2.0 * math.pi * pitch_r / teeth
    addendum = circ_pitch * 0.22
    dedendum = circ_pitch * 0.38
    outer_r = pitch_r + addendum
    root_r = max(4.0, pitch_r - dedendum)

    step = (2.0 * math.pi) / teeth
    # Narrow tooth arc slightly via backlash_scale so meshing gears maintain positive clearance
    half_base = 0.23 * step * backlash_scale
    half_tip = 0.10 * step * backlash_scale

    pts: list[tuple[float, float]] = []
    for i in range(teeth):
        center = i * step + phase_rad
        a0 = center - 0.5 * step
        a1 = center - half_base
        a2 = center - half_tip
        a3 = center + half_tip
        a4 = center + half_base
        pts.append((root_r * math.cos(a0), root_r * math.sin(a0)))
        pts.append((root_r * math.cos(a1), root_r * math.sin(a1)))
        pts.append((outer_r * math.cos(a2), outer_r * math.sin(a2)))
        pts.append((outer_r * math.cos(a3), outer_r * math.sin(a3)))
        pts.append((root_r * math.cos(a4), root_r * math.sin(a4)))
    pts.append(pts[0])
    return pts


def make_gear_solid(
    pitch_r: float,
    teeth: int,
    thickness: float,
    bore_r: float,
    tooth_at_angle_rad: float = 0.0,
    web_recess: bool = True,
) -> Shape:
    """Create a CNC-detailed spur gear along X centered at origin with a tooth centered at tooth_at_angle_rad."""
    pts = _tooth_profile_pts(pitch_r, teeth, backlash_scale=0.88, phase_rad=tooth_at_angle_rad)
    root_r = pitch_r - (2.0 * math.pi * pitch_r / teeth) * 0.38

    with BuildPart() as p:
        with BuildSketch(Plane.YZ):
            with BuildLine():
                Polyline(*pts)
            make_face()
        extrude(amount=thickness * 0.5, both=True)

        if web_recess and (root_r - bore_r) > 22.0:
            recess_outer = root_r - 7.5
            recess_inner = bore_r + 7.5
            if recess_outer > recess_inner + 4.0:
                for sx in (-1.0, 1.0):
                    with Locations((sx * (thickness * 0.5 - 1.4), 0, 0)):
                        Cylinder(recess_outer, 3.2, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
                        Cylinder(recess_inner, 3.2, rotation=(0, 90, 0))
                if (recess_outer - recess_inner) > 12.0:
                    hole_r = min(5.5, (recess_outer - recess_inner) * 0.28)
                    hole_orbit = (recess_outer + recess_inner) * 0.5
                    for h in range(6):
                        ha = h * (math.pi / 3.0)
                        with Locations((0, hole_orbit * math.cos(ha), hole_orbit * math.sin(ha))):
                            Cylinder(hole_r, thickness + 2.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

        if bore_r > 0.5:
            Cylinder(bore_r, thickness + 4.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    return p.part


def make_bevel_gear_solid(
    r_inner: float,
    r_outer: float,
    ax_inner: float,
    ax_outer: float,
    teeth: int,
    bore_r: float,
    axis: str = "X",
    phase_rad: float = 0.0,
) -> Shape:
    """Create a stepped/tapered conical bevel gear along X or Z (clean analytical cones + tooth ribs)."""
    circ_pitch = 2.0 * math.pi * (0.5 * (r_inner + r_outer)) / teeth
    addendum = circ_pitch * 0.20
    dedendum = circ_pitch * 0.38
    mid_ax = 0.5 * (ax_inner + ax_outer)
    span = abs(ax_outer - ax_inner)
    root_in = max(4.0, r_inner - dedendum)
    root_out = max(4.0, r_outer - dedendum)
    tip_in = r_inner + addendum
    tip_out = r_outer + addendum
    step = (2.0 * math.pi) / teeth
    tooth_w_in = max(2.2, circ_pitch * 0.34 * (r_inner / (0.5 * (r_inner + r_outer))))
    tooth_w_out = max(2.8, circ_pitch * 0.34 * (r_outer / (0.5 * (r_inner + r_outer))))

    with BuildPart() as p:
        if axis == "X":
            with Locations((mid_ax, 0, 0)):
                Cone(root_in, root_out, span, rotation=(0, 90, 0))
            for i in range(teeth):
                ang = i * step + phase_rad
                r_mid = 0.5 * (root_in + tip_in + root_out + tip_out) * 0.25 + 0.5 * (r_inner + r_outer) * 0.5
                cone_tilt = math.degrees(math.atan2(r_outer - r_inner, span))
                tooth_h = 0.5 * ((tip_in - root_in) + (tip_out - root_out)) + 1.0
                # Tapered tooth rib placed cleanly on pitch cone
                with Locations((mid_ax, (0.5 * (root_in + root_out) + tooth_h * 0.45) * math.cos(ang), (0.5 * (root_in + root_out) + tooth_h * 0.45) * math.sin(ang))):
                    Box(span * 0.96, tooth_h, 0.5 * (tooth_w_in + tooth_w_out), rotation=(math.degrees(ang), 0, cone_tilt))
        else:
            with Locations((0, 0, mid_ax)):
                Cone(root_in, root_out, span)
            for i in range(teeth):
                ang = i * step + phase_rad
                cone_tilt = math.degrees(math.atan2(ax_outer - ax_inner, r_outer - r_inner))
                tooth_h = 0.5 * ((tip_in - root_in) + (tip_out - root_out)) + 1.0
                r_mid = 0.5 * (r_inner + r_outer)
                z_mid = mid_ax - tooth_h * 0.35
                with Locations((r_mid * math.cos(ang), r_mid * math.sin(ang), z_mid)):
                    Box(span * 1.15, 0.5 * (tooth_w_in + tooth_w_out), tooth_h, rotation=(0, -cone_tilt, math.degrees(ang)))

        if bore_r > 0.5:
            rot = (0, 90, 0) if axis == "X" else (0, 0, 0)
            loc = (mid_ax, 0, 0) if axis == "X" else (0, 0, mid_ax)
            with Locations(loc):
                Cylinder(bore_r, span + 10.0, rotation=rot, mode=Mode.SUBTRACT)
    return p.part


def build_gearbox_housing() -> Shape:
    """Build ribbed split cast-aluminum bellhousing + 6-speed main case + tailshaft + flanges + bosses."""
    with BuildPart() as h:
        # 1. Bellhousing front mating flange (x = +316..+328 mm -> +1.206 m world)
        with Locations((322.0, 0, 0)):
            Cylinder(198.0, 12.0, rotation=(0, 90, 0))
        # Tapered bellhousing cone (x = +218..+316 mm)
        with Locations((267.0, 0, 0)):
            Cone(188.0, 122.0, 98.0, rotation=(0, -90, 0))

        # 2. Main transmission housing shell (x = -168..+220 mm)
        with Locations((26.0, -58.0, 0)):
            Box(388.0, 344.0, 232.0)

        # Split center perimeter flanges (left/right & top/bottom) + diagonal waffle webbing ribs
        with Locations((26.0, -58.0, 0)):
            Box(382.0, 358.0, 16.0)
        for fx in (-128.0, -64.0, 0.0, 64.0, 128.0, 184.0):
            with Locations((fx, -58.0, 0)):
                Box(7.0, 356.0, 244.0)
        for wx, wang in ((-96.0, 26.0), (-32.0, -26.0), (32.0, 26.0), (96.0, -26.0), (156.0, 26.0)):
            for sz_w in (-118.0, 118.0):
                with Locations((wx, -58.0, sz_w)):
                    Box(56.0, 210.0, 7.0, rotation=(0, 0, wang))
        # Bellhousing hydraulic clutch-slave mounting pad on -Z cone
        with Locations((262.0, -28.0, -146.0)):
            Box(46.0, 34.0, 20.0)
        add_hex_flange_bolt((248.0, -28.0, -156.0), "Z", -1.0, washer_r=4.2, washer_h=1.2, head_r=3.2, head_h=3.4)
        add_hex_flange_bolt((276.0, -28.0, -156.0), "Z", -1.0, washer_r=4.2, washer_h=1.2, head_r=3.2, head_h=3.4)
        # Longitudinal lower sump cooling ribs
        for rz in (-72.0, -36.0, 0.0, 36.0, 72.0):
            with Locations((26.0, -234.0, rz)):
                Box(340.0, 10.0, 7.0)

        # Top shift-tower boss, breather vent cap & selector cover (x = -130..+130 mm)
        with Locations((0.0, 132.0, 0)):
            Box(290.0, 44.0, 122.0)
        with Locations((-108.0, 159.0, 0.0)):
            Cylinder(5.5, 10.0, rotation=(90, 0, 0))
        with Locations((-108.0, 165.0, 0.0)):
            Cylinder(8.5, 4.0, rotation=(90, 0, 0))

        # Magnetic drain & oil-level fill bosses + hex plugs
        with Locations((0.0, -240.0, 0)):
            Cylinder(14.0, 12.0, rotation=(90, 0, 0))
        add_hex_flange_bolt((0.0, -246.0, 0.0), "Y", -1.0, washer_r=7.5, washer_h=1.5, head_r=5.8, head_h=4.5)
        with Locations((-40.0, -110.0, 122.0)):
            Cylinder(13.0, 14.0)
        add_hex_flange_bolt((-40.0, -110.0, 129.0), "Z", 1.0, washer_r=7.2, washer_h=1.5, head_r=5.6, head_h=4.5)

        # Bellhousing perimeter bolt lugs (12) + rear-facing hex flange bolts (clear +328 mm mating face)
        for idx in range(12):
            ang = idx * (2.0 * math.pi / 12.0)
            by = 194.0 * math.cos(ang)
            bz = 194.0 * math.sin(ang)
            with Locations((320.0, by, bz)):
                Cylinder(10.5, 16.0, rotation=(0, 90, 0))
            add_hex_flange_bolt(
                (312.5, by, bz),
                "X",
                -1.0,
                washer_r=7.5,
                washer_h=1.6,
                head_r=5.8,
                head_h=5.2,
            )

        # Front & rear split-case perimeter flanges + hex bolts
        with Locations((216.0, -58.0, 0)):
            Box(10.0, 356.0, 244.0)
        with Locations((-164.0, -58.0, 0)):
            Box(10.0, 356.0, 244.0)
        for fy in (-210.0, -110.0, -10.0, 90.0):
            for fz in (-115.0, 115.0):
                add_hex_flange_bolt((221.0, fy, fz), "X", 1.0, washer_r=5.5, washer_h=1.4, head_r=4.2, head_h=4.4)
                add_hex_flange_bolt((-169.0, fy, fz), "X", -1.0, washer_r=5.5, washer_h=1.4, head_r=4.2, head_h=4.4)
        for fz in (-75.0, 0.0, 75.0):
            add_hex_flange_bolt((221.0, -228.0, fz), "X", 1.0, washer_r=5.5, washer_h=1.4, head_r=4.2, head_h=4.4)
            add_hex_flange_bolt((-169.0, -228.0, fz), "X", -1.0, washer_r=5.5, washer_h=1.4, head_r=4.2, head_h=4.4)

        # Bottom split-seam bolt lugs & hex bolts along Z=0 parting plane
        for bx in (-144.0, -96.0, -32.0, 32.0, 96.0, 156.0):
            with Locations((bx, -230.0, 0)):
                Box(22.0, 12.0, 24.0)
            for sz_dir in (-1.0, 1.0):
                add_hex_flange_bolt((bx, -230.0, 12.0 * sz_dir), "Z", sz_dir, washer_r=5.0, washer_h=1.2, head_r=3.9, head_h=4.0)

        # Top shift-tower cover perimeter hex bolts
        for bx in (-125.0, -45.0, 45.0, 125.0):
            for fz in (-52.0, 52.0):
                add_hex_flange_bolt((bx, 154.0, fz), "Y", 1.0, washer_r=4.8, washer_h=1.2, head_r=3.8, head_h=3.8)

        # Alfa TCT style hydraulic shift-actuator manifold, spherical accumulator & 4-solenoid valve rack (+Z side)
        with Locations((78.0, 18.0, 128.0)):
            Box(148.0, 74.0, 32.0)
        for mx in (14.0, 78.0, 142.0):
            for my in (-11.0, 47.0):
                add_hex_flange_bolt((mx, my, 144.0), "Z", 1.0, washer_r=4.5, washer_h=1.2, head_r=3.5, head_h=3.6)
        # Twin hydraulic shift-piston actuator barrels under manifold
        with Locations((52.0, -10.0, 142.0)):
            Cylinder(8.0, 92.0, rotation=(0, 90, 0))
        with Locations((52.0, -24.0, 130.0)):
            Cylinder(8.5, 92.0, rotation=(0, 90, 0))
        # Spherical hydraulic pressure accumulator on cast bracket & hex neck
        with Locations((118.0, 52.0, 146.0)):
            Box(32.0, 16.0, 32.0)
        with Locations((118.0, 68.0, 158.0)):
            Cylinder(13.0, 30.0, rotation=(90, 0, 0))
        with BuildSketch(Plane(origin=(118.0, 58.0, 158.0), z_dir=(0, 1, 0))) as acc_hex:
            RegularPolygon(17.0, 6)
        extrude(acc_hex.sketch, amount=6.0)
        with Locations((118.0, 104.0, 158.0)):
            Sphere(33.0)
        with Locations((118.0, 137.0, 158.0)):
            Cylinder(7.5, 8.0, rotation=(90, 0, 0))
        add_hex_flange_bolt((118.0, 141.0, 158.0), "Y", 1.0, washer_r=5.2, washer_h=1.2, head_r=4.0, head_h=4.0)
        # 4-Solenoid proportional valve rack + clamp bar
        for sx in (18.0, 42.0, 66.0, 90.0):
            with Locations((sx, 16.0, 147.0)):
                Cylinder(10.0, 10.0)
            with Locations((sx, 16.0, 160.0)):
                Cylinder(8.6, 28.0)
            with Locations((sx, 27.0, 165.0)):
                Box(11.0, 12.0, 12.0)
        with Locations((54.0, 16.0, 175.0)):
            Box(88.0, 8.0, 5.0)
        for cx in (14.0, 94.0):
            add_hex_flange_bolt((cx, 16.0, 177.5), "Z", 1.0, washer_r=3.8, washer_h=1.0, head_r=3.0, head_h=3.0)

        # 3. Rear tailshaft extension housing (x = -168..-262 mm)
        with Locations((-215.0, 0, 0)):
            Cone(78.0, 44.0, 94.0, rotation=(0, -90, 0))
        with Locations((-258.0, 0, 0)):
            Cylinder(50.0, 10.0, rotation=(0, 90, 0))

        # --- SUBTRACT INTERNAL CAVITIES & BEARING BORES ---
        # Bellhousing cavity
        with Locations((272.0, 0, 0)):
            Cone(178.0, 108.0, 112.0, rotation=(0, -90, 0), mode=Mode.SUBTRACT)
        # Main gear cluster cavity (leaves 10mm front wall at +206..+220 and rear wall at -170..-154)
        with Locations((26.0, -56.0, 0)):
            Box(362.0, 320.0, 206.0, mode=Mode.SUBTRACT)
        # Shift-tower cavity above mainshaft for SelectorRails & ShiftForks (clears gate up to Y=138)
        with Locations((0.0, 117.0, 0)):
            Box(272.0, 42.0, 98.0, mode=Mode.SUBTRACT)
        # Front bearing wall bores (x = +204..+224)
        with Locations((X_FRONT_BEARING, 0, 0)):
            Cylinder(30.0, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((X_FRONT_BEARING, -CENTER_DIST_MM, 0)):
            Cylinder(26.0, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Rear bearing wall bores (x = -172..-152)
        with Locations((X_REAR_BEARING, 0, 0)):
            Cylinder(30.0, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((X_REAR_BEARING, -CENTER_DIST_MM, 0)):
            Cylinder(26.0, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Tailshaft internal bore
        with Locations((-216.0, 0, 0)):
            Cylinder(26.0, 104.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Shift-rail front & rear support pockets in end bulkheads
        for rz in (-30.0, 0.0, 30.0):
            with Locations((0.0, 116.0, rz)):
                Cylinder(6.6, 360.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

    return h.part


def build_bearing_ring(inner_r: float, outer_r: float, width: float) -> Shape:
    """Create a ball-bearing race assembly centered at origin along X."""
    mid_r = 0.5 * (inner_r + outer_r)
    ball_r = (outer_r - inner_r) * 0.28
    with BuildPart() as b:
        Cylinder(inner_r + 2.6, width, rotation=(0, 90, 0))
        Cylinder(inner_r, width + 2.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        Cylinder(outer_r, width, rotation=(0, 90, 0))
        Cylinder(outer_r - 2.6, width + 2.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for i in range(10):
            a = i * (2.0 * math.pi / 10.0)
            with Locations((0, mid_r * math.cos(a), mid_r * math.sin(a))):
                Cylinder(ball_r, width * 0.45, rotation=(0, 90, 0))
    return b.part


def build_input_shaft() -> Shape:
    """InputShaft: pilot nose + clutch splines + front ball bearing + integral 24T input pinion gear."""
    pinion = make_gear_solid(51.20, 24, 20.0, 14.0, tooth_at_angle_rad=math.pi, web_recess=False).translate(
        (X_INPUT_MESH, 0, 0)
    )
    b_in_front = build_bearing_ring(19.2, 29.4, 14.0).translate((X_FRONT_BEARING, 0, 0))
    with BuildPart() as shaft:
        # Pilot bearing nose inside engine flywheel
        with Locations((300.0, 0, 0)):
            Cylinder(15.0, 24.0, rotation=(0, 90, 0))
        # Splined clutch disc section
        with Locations((274.0, 0, 0)):
            Cylinder(20.5, 28.0, rotation=(0, 90, 0))
        for i in range(12):
            a = i * (2.0 * math.pi / 12.0)
            with Locations((274.0, 20.8 * math.cos(a), 20.8 * math.sin(a))):
                Box(26.0, 2.2, 2.2, rotation=(math.degrees(a), 0, 0))
        # Main shaft body & bearing seat (overlaps pinion cleanly at x=178..190)
        with Locations((220.0, 0, 0)):
            Cylinder(19.2, 84.0, rotation=(0, 90, 0))
        with Locations((175.0, 0, 0)):
            Cylinder(16.0, 26.0, rotation=(0, 90, 0))
    return shaft.part + pinion + b_in_front


def build_counter_shaft_and_gears() -> tuple[Shape, list[tuple[int, Shape]]]:
    """CounterShaft (with integral 36T input driven gear, splines & bearings) + CounterGear_1..6 child solids."""
    step_in = 2.0 * math.pi / 36.0
    counter_input = make_gear_solid(
        76.80, 36, 20.0, 15.5, tooth_at_angle_rad=0.5 * step_in, web_recess=True
    ).translate((X_INPUT_MESH, -CENTER_DIST_MM, 0))

    b_front = build_bearing_ring(16.2, 25.4, 14.0).translate((X_FRONT_BEARING, -CENTER_DIST_MM, 0))
    b_rear = build_bearing_ring(16.2, 25.4, 14.0).translate((X_REAR_BEARING, -CENTER_DIST_MM, 0))

    with BuildPart() as cshaft:
        with Locations((26.0, -CENTER_DIST_MM, 0)):
            Cylinder(15.8, 396.0, rotation=(0, 90, 0))
        # Longitudinal external drive splines visible between countershaft gears (R <= 16.05 < 16.2 gear bore)
        for sp_x in (102.0, 0.0, -102.0):
            for s_i in range(10):
                sa = s_i * (2.0 * math.pi / 10.0)
                with Locations((sp_x, -CENTER_DIST_MM + 15.2 * math.cos(sa), 15.2 * math.sin(sa))):
                    Box(46.0, 1.6, 2.0, rotation=(math.degrees(sa), 0, 0))
    counter_shaft_solid = cshaft.part + counter_input + b_front + b_rear

    counter_gears: list[tuple[int, Shape]] = []
    for spec in GEAR_SPECS:
        _, r_c = _gear_pitch_radii(spec["zMain"], spec["zCounter"])
        step_c = 2.0 * math.pi / spec["zCounter"]
        cg = make_gear_solid(
            r_c,
            spec["zCounter"],
            18.0,
            16.2,
            tooth_at_angle_rad=0.5 * step_c,
            web_recess=(r_c > 56.0),
        ).translate((spec["x"], -CENTER_DIST_MM, 0))
        counter_gears.append((spec["gear"], cg))

    return counter_shaft_solid, counter_gears


def build_output_shaft_and_gears() -> tuple[Shape, list[tuple[int, Shape]]]:
    """OutputShaft (coaxial mainshaft + bearings + rear output flange) + MainGear_1..6 child solids."""
    b_rear = build_bearing_ring(18.2, 29.4, 14.0).translate((X_REAR_BEARING, 0, 0))

    with BuildPart() as oshaft:
        # Main coaxial shaft (starts at +158 mm, leaving 4 mm axial gap behind InputShaft at +162 mm)
        with Locations((-56.0, 0, 0)):
            Cylinder(17.8, 428.0, rotation=(0, 90, 0))
        # Synchro spline hubs at X_SYN_12, X_SYN_34, X_SYN_56
        for sx in (X_SYN_12, X_SYN_34, X_SYN_56):
            with Locations((sx, 0, 0)):
                Cylinder(27.5, 14.0, rotation=(0, 90, 0))
        # Rear companion flange at x = -268..-274 mm
        with Locations((-268.0, 0, 0)):
            Cylinder(38.0, 8.0, rotation=(0, 90, 0))
        for i in range(4):
            a = i * (0.5 * math.pi)
            with Locations((-268.0, 29.0 * math.cos(a), 29.0 * math.sin(a))):
                Cylinder(4.0, 10.0, rotation=(0, 90, 0))

    output_shaft_solid = oshaft.part + b_rear

    main_gears: list[tuple[int, Shape]] = []
    for spec in GEAR_SPECS:
        r_m, _ = _gear_pitch_radii(spec["zMain"], spec["zCounter"])
        mg_base = make_gear_solid(
            r_m,
            spec["zMain"],
            18.0,
            18.2,
            tooth_at_angle_rad=math.pi,
            web_recess=(r_m > 58.0),
        ).translate((spec["x"], 0, 0))
        # Add synchro dog-clutch engagement teeth crown facing adjacent Synchro sleeve (0.65mm clear of blocker)
        dog_side = -1.0 if (spec["gear"] % 2 == 1) else 1.0
        dog_x = spec["x"] + dog_side * 10.1
        with BuildPart() as dog_ring:
            with Locations((dog_x, 0, 0)):
                Cylinder(30.2, 2.8, rotation=(0, 90, 0))
            for dt_i in range(18):
                dta = dt_i * (2.0 * math.pi / 18.0)
                with Locations((dog_x, 30.8 * math.cos(dta), 30.8 * math.sin(dta))):
                    Box(2.6, 2.6, 2.6, rotation=(math.degrees(dta), 0, 0))
            with Locations((dog_x, 0, 0)):
                Cylinder(18.2, 4.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        main_gears.append((spec["gear"], mg_base + dog_ring.part))

    return output_shaft_solid, main_gears


def build_synchros_forks_rails() -> tuple[
    list[tuple[str, Shape]],
    list[tuple[str, Shape]],
    list[tuple[str, Shape]],
    Shape,
]:
    """Build BlockerRings_*, Synchro_* sliding sleeves, ShiftFork_*, and SelectorRails."""
    blocker_nodes: list[tuple[str, Shape]] = []
    synchro_nodes: list[tuple[str, Shape]] = []
    fork_nodes: list[tuple[str, Shape]] = []

    pairs = [
        ("12", X_SYN_12, 30.0),
        ("34", X_SYN_34, 0.0),
        ("56", X_SYN_56, -30.0),
    ]

    for tag, sx, rail_z in pairs:
        # 1. Brass blocker rings (flanking sleeve at sx +/- 19.5 mm)
        with BuildPart() as blockers:
            for side in (-1.0, 1.0):
                bx = sx + side * 19.5
                with Locations((bx, 0, 0)):
                    Cylinder(32.5, 4.5, rotation=(0, 90, 0))
                    Cylinder(21.0, 5.5, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
                for t in range(18):
                    ta = t * (2.0 * math.pi / 18.0)
                    with Locations((bx, 32.8 * math.cos(ta), 32.8 * math.sin(ta))):
                        Box(4.2, 2.8, 2.8, rotation=(math.degrees(ta), 0, 0))
        blocker_nodes.append((f"BlockerRings_{tag}", blockers.part))

        # 2. Dog-tooth sliding sleeve (Synchro_12/34/56) with circumferential fork groove
        with BuildPart() as sleeve:
            with Locations((sx, 0, 0)):
                Cylinder(42.0, 16.0, rotation=(0, 90, 0))
                # Groove for shift fork pads (x = sx-3.8..sx+3.8, R = 36.5)
                Cylinder(43.0, 8.2, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
                Cylinder(36.5, 8.6, rotation=(0, 90, 0))
                # Inner bore clearing synchro hub (27.5 mm)
                Cylinder(28.5, 18.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
            for t in range(20):
                ta = t * (2.0 * math.pi / 20.0)
                with Locations((sx - 6.0, 42.2 * math.cos(ta), 42.2 * math.sin(ta))):
                    Box(3.5, 3.0, 3.0, rotation=(math.degrees(ta), 0, 0))
                with Locations((sx + 6.0, 42.2 * math.cos(ta), 42.2 * math.sin(ta))):
                    Box(3.5, 3.0, 3.0, rotation=(math.degrees(ta), 0, 0))
        synchro_nodes.append((f"Synchro_{tag}", sleeve.part))

        # 3. C-shaped shift fork riding inside sleeve groove & clamped onto steel selector rail
        with BuildPart() as fork:
            # Upper rail boss at (sx, 116, rail_z)
            with Locations((sx, 116.0, rail_z)):
                Cylinder(10.5, 18.0, rotation=(0, 90, 0))
            # Short neck from rail boss (Y=116) down to bridge height (Y=96) at rail_z only
            with Locations((sx, 106.0, rail_z)):
                Box(6.8, 20.0, 12.0)
            # Horizontal bridge at Y=96 (below all 3 rails!) from Z=0 to Z=rail_z
            if abs(rail_z) > 1.0:
                with Locations((sx, 96.0, rail_z * 0.5)):
                    Box(6.8, 10.0, abs(rail_z) + 12.0)
            # Vertical stem at Z=0 from C-arch top (Y=46) to bridge (Y=96)
            with Locations((sx, 71.0, 0.0)):
                Box(6.8, 52.0, 12.0)
            # C-arch embracing sleeve groove (R_in = 37.5, R_out = 48.0)
            with Locations((sx, 0, 0)):
                Cylinder(48.5, 6.8, rotation=(0, 90, 0))
                Cylinder(37.5, 8.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
            # Open bottom half of C-arch so it slips cleanly over sleeve
            with Locations((sx, -28.0, 0)):
                Box(10.0, 56.0, 102.0, mode=Mode.SUBTRACT)
            # Bore for selector rail (6.4 mm clears 6.0 mm rail) + pinch clamp bolt boss
            clamp_z = rail_z + (10.5 if rail_z >= 0 else -10.5)
            with Locations((sx, 116.0, clamp_z)):
                Box(8.0, 9.0, 7.0)
            with Locations((sx, 116.0, rail_z)):
                Cylinder(6.4, 22.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        fork_nodes.append((f"ShiftFork_{tag}", fork.part))

    # 4. 3 Parallel hardened steel SelectorRails w/ 3-position detent notches + top shift gate block
    with BuildPart() as rails:
        for rz in (-30.0, 0.0, 30.0):
            with Locations((0.0, 116.0, rz)):
                Cylinder(6.0, 304.0, rotation=(0, 90, 0))
            for dx_det in (-72.0, -62.0, -52.0):
                with Locations((dx_det, 122.2, rz)):
                    Sphere(2.2, mode=Mode.SUBTRACT)
        with Locations((0.0, 132.5, 0.0)):
            Box(22.0, 9.0, 74.0)

    return blocker_nodes, synchro_nodes, fork_nodes, rails.part


def build_driveshaft() -> Shape:
    """Tubular steel Driveshaft w/ splined slip-joint dust boot, balance weight & Cardan U-joint yokes."""
    with BuildPart() as ds:
        # Hollow tubular steel driveshaft body (x = -790 .. -310) + splined slip-joint boot convolutes
        with Locations((DRIVESHAFT_X_MM, 0, 0)):
            Cylinder(22.0, 480.0, rotation=(0, 90, 0))
        with Locations((-362.0, 0, 0)):
            Cylinder(25.2, 48.0, rotation=(0, 90, 0))
        for bx in (-378.0, -368.0, -358.0, -348.0):
            with Locations((bx, 0, 0)):
                Cylinder(27.2, 4.5, rotation=(0, 90, 0))
        # Dynamic balance weight tab welded on rear shaft section
        with Locations((-728.0, 22.4, 0.0)):
            Box(24.0, 2.4, 14.0)
        with Locations((DRIVESHAFT_X_MM, 0, 0)):
            Cylinder(17.5, 484.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Front & rear weld collars + Cardan U-joints (x = -274..-310 and -826..-790)
        for ux, dir_x in ((-292.0, 1.0), (-808.0, -1.0)):
            # Yoke flange & collar + 4 inboard companion-flange bolt heads
            with Locations((ux + dir_x * 16.0, 0, 0)):
                Cylinder(36.0, 6.0, rotation=(0, 90, 0))
            for bi in range(4):
                ba = bi * (0.5 * math.pi)
                add_hex_flange_bolt(
                    (ux + dir_x * 13.0, 28.5 * math.cos(ba), 28.5 * math.sin(ba)),
                    "X",
                    -dir_x,
                    washer_r=3.8,
                    washer_h=1.0,
                    head_r=3.0,
                    head_h=2.8,
                )
            with Locations((ux - dir_x * 15.0, 0, 0)):
                Cylinder(26.0, 12.0, rotation=(0, 90, 0))
            # Yoke ears (Y-ears on shaft side, Z-ears on flange side)
            for sz in (-22.0, 22.0):
                with Locations((ux - dir_x * 4.0, 0, sz)):
                    Box(28.0, 22.0, 7.0)
            for sy in (-22.0, 22.0):
                with Locations((ux + dir_x * 4.0, sy, 0)):
                    Box(28.0, 7.0, 22.0)
            # Cross spider trunnions + bearing-cup snap-ring end caps
            with Locations((ux, 0, 0)):
                Cylinder(7.5, 53.0, rotation=(90, 0, 0))
                Cylinder(7.5, 53.0)
                Cylinder(9.2, 55.2, rotation=(90, 0, 0))
                Cylinder(9.2, 55.2)
                Cylinder(10.0, 49.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
                Cylinder(10.0, 49.0, mode=Mode.SUBTRACT)
            with Locations((ux, 0, 0)):
                Cylinder(7.5, 53.0, rotation=(90, 0, 0))
                Cylinder(7.5, 53.0)
    return ds.part


def build_diff_housing() -> list[Shape]:
    """Finned cast-aluminum rear differential case + bolted rear cover (translucent in cutaway)."""
    with BuildPart() as case:
        # Main pumpkin body at DIFF_X_MM
        with Locations((DIFF_X_MM, 0, 0)):
            Cylinder(122.0, 196.0)
        # Front pinion snout extending toward driveshaft + 4 cast stiffening gusset ribs
        with Locations((DIFF_X_MM + 188.0, 0, 0)):
            Cone(62.0, 44.0, 212.0, rotation=(0, -90, 0))
        for ry_g in (-48.0, 48.0):
            with Locations((DIFF_X_MM + 150.0, ry_g, 0)):
                Box(136.0, 12.0, 8.0, rotation=(0, 0, -8.0 if ry_g > 0 else 8.0))
        for rz_g in (-48.0, 48.0):
            with Locations((DIFF_X_MM + 150.0, 0, rz_g)):
                Box(136.0, 8.0, 12.0, rotation=(0, 8.0 if rz_g > 0 else -8.0, 0))
        with Locations((DIFF_X_MM + 292.0, 0, 0)):
            Cylinder(48.0, 10.0, rotation=(0, 90, 0))
        # Rear cover mounting flange
        with Locations((DIFF_X_MM - 106.0, 0, 0)):
            Cylinder(124.0, 12.0, rotation=(0, 90, 0))
        # Left/Right axle bearing snouts
        for sz in (-1.0, 1.0):
            with Locations((DIFF_X_MM, 0, sz * 102.0)):
                Cylinder(36.0, 42.0)
        # External cooling fins underneath pumpkin
        for fz in (-56.0, -28.0, 0.0, 28.0, 56.0):
            with Locations((DIFF_X_MM, -118.0, fz)):
                Box(132.0, 16.0, 6.0)

        # Internal cavity + pinion bore + axle bores + rear inspection opening
        with Locations((DIFF_X_MM, 0, 0)):
            Cylinder(104.0, 168.0, mode=Mode.SUBTRACT)
            Cylinder(22.0, 260.0, mode=Mode.SUBTRACT)
            Box(118.0, 178.0, 152.0, mode=Mode.SUBTRACT)
        with Locations((DIFF_X_MM - 64.0, 0, 0)):
            Cylinder(94.0, 110.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((DIFF_X_MM + 178.0, 0, 0)):
            Cylinder(27.0, 250.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

        # Trim rear of main pumpkin flat at DIFF_X_MM - 112 so rear_cover mates cleanly with 0.5mm seam
        with Locations((DIFF_X_MM - 142.0, 0, 0)):
            Box(60.0, 260.0, 260.0, mode=Mode.SUBTRACT)

    with BuildPart() as rear_cover:
        with Locations((DIFF_X_MM - 118.0, 0, 0)):
            Cylinder(122.0, 10.0, rotation=(0, 90, 0))
        with Locations((DIFF_X_MM - 130.0, 0, 0)):
            Cone(104.0, 72.0, 18.0, rotation=(0, -90, 0))
        for ry in (-42.0, -14.0, 14.0, 42.0):
            with Locations((DIFF_X_MM - 140.0, ry, 0)):
                Box(6.0, 6.0, 128.0)
        for i in range(8):
            a = i * (2.0 * math.pi / 8.0)
            with Locations((DIFF_X_MM - 119.0, 112.0 * math.cos(a), 112.0 * math.sin(a))):
                Cylinder(7.5, 8.0, rotation=(0, 90, 0))
            add_hex_flange_bolt(
                (DIFF_X_MM - 123.0, 112.0 * math.cos(a), 112.0 * math.sin(a)),
                "X",
                -1.0,
                washer_r=5.2,
                washer_h=1.2,
                head_r=4.0,
                head_h=3.8,
            )
        # Rear cover magnetic oil drain & level-inspection hex plugs
        add_hex_flange_bolt((DIFF_X_MM - 139.0, -56.0, 0.0), "X", -1.0, washer_r=6.0, washer_h=1.4, head_r=4.6, head_h=4.0)
        add_hex_flange_bolt((DIFF_X_MM - 139.0, 0.0, 28.0), "X", -1.0, washer_r=6.0, washer_h=1.4, head_r=4.6, head_h=4.0)
        # Hollow inside cover
        with Locations((DIFF_X_MM - 120.0, 0, 0)):
            Cylinder(86.0, 20.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

    return [case.part, rear_cover.part]


def build_diff_pinion() -> Shape:
    """10T conical bevel pinion meshing with 41T ring gear + pinion shaft + front companion flange."""
    # Cone apex at (DIFF_X_MM, 0, 0); gamma_p = atan(10/41) = 13.708 deg
    gamma_p = math.atan2(10.0, 41.0)
    ax_in, ax_out = 68.0, 88.0
    r_in = ax_in * math.tan(gamma_p)   # ~16.58 mm
    r_out = ax_out * math.tan(gamma_p) # ~21.46 mm
    pinion_head = make_bevel_gear_solid(
        r_in, r_out, ax_in, ax_out, 10, 0.0, axis="X", phase_rad=math.pi * 0.5
    ).translate((DIFF_X_MM, 0, 0))

    with BuildPart() as shaft:
        # Pinion shaft spanning X = -1062 .. -834 mm
        with Locations((DIFF_X_MM + 202.0, 0, 0)):
            Cylinder(16.5, 224.0, rotation=(0, 90, 0))
        # Front & rear pinion bearing collars
        with Locations((DIFF_X_MM + 124.0, 0, 0)):
            Cylinder(22.0, 16.0, rotation=(0, 90, 0))
        with Locations((DIFF_X_MM + 276.0, 0, 0)):
            Cylinder(22.0, 16.0, rotation=(0, 90, 0))
        # Companion flange at X = -834 mm (2 mm gap to Driveshaft at -832 mm)
        with Locations((DIFF_X_MM + 314.0, 0, 0)):
            Cylinder(36.0, 8.0, rotation=(0, 90, 0))
        for i in range(4):
            a = i * (0.5 * math.pi)
            with Locations((DIFF_X_MM + 314.0, 28.0 * math.cos(a), 28.0 * math.sin(a))):
                Cylinder(4.0, 10.0, rotation=(0, 90, 0))

    return pinion_head + shaft.part


def build_diff_ring_carrier() -> Shape:
    """41T conical bevel ring gear + open spider-gear differential cage centered at (DIFF_X_MM, 0, 0)."""
    # Ring pitch cone: gamma_r = atan(41/10) = 76.292 deg, apex at (DIFF_X_MM, 0, 0)
    # Place ring gear on +Z side with positive axial backlash clearance (+6.0 mm) to DiffPinion
    gamma_r = math.atan2(41.0, 10.0)
    r_in = 70.0 * math.sin(gamma_r)   # 68.00 mm
    r_out = 90.0 * math.sin(gamma_r)  # 87.44 mm
    z_in = 70.0 * math.cos(gamma_r) + 6.0   # 22.59 mm
    z_out = 90.0 * math.cos(gamma_r) + 6.0  # 27.32 mm
    step_r = 2.0 * math.pi / 41.0

    # Offset ring phase by half tooth pitch so pinion tooth at +Z aligns with ring valley at +X
    ring_teeth = make_bevel_gear_solid(
        r_in, r_out, z_in, z_out, 41, 56.0, axis="Z", phase_rad=0.5 * step_r
    ).translate((DIFF_X_MM, 0, 0))

    with BuildPart() as carrier:
        # Ring gear backing flange (Z = +26 .. +38 mm, fused cleanly with ring_teeth)
        with Locations((DIFF_X_MM, 0, 32.0)):
            Cylinder(90.0, 12.0)
            Cylinder(46.0, 14.0, mode=Mode.SUBTRACT)
        for i in range(8):
            a = i * (2.0 * math.pi / 8.0)
            with Locations((DIFF_X_MM + 66.0 * math.cos(a), 66.0 * math.sin(a), 39.0)):
                Cylinder(4.0, 5.0)

        # Open-window spider-gear cage spanning Z = -46 .. +26 mm
        with Locations((DIFF_X_MM, 0, -40.0)):
            Cylinder(52.0, 12.0)
        for sy in (-40.0, 40.0):
            with Locations((DIFF_X_MM, sy, -7.0)):
                Box(46.0, 14.0, 68.0)
        # Side axle hub stubs + radial web connecting +Z hub to ring-gear backing flange
        with Locations((DIFF_X_MM, 0, 34.0)):
            Cylinder(47.5, 6.0)
        for sz in (-58.0, 44.0):
            with Locations((DIFF_X_MM, 0, sz)):
                Cylinder(25.0, 24.0)
        for sz_sign in (-1.0, 1.0):
            # Stub shaft (R=20.4 clears DiffHousing R=22.0 bore cleanly) from carrier hub out to Z=+-140
            stub_start = 44.0 if sz_sign > 0 else -58.0
            stub_end = sz_sign * 140.0
            stub_mid = 0.5 * (stub_start + stub_end)
            stub_len = abs(stub_end - stub_start)
            with Locations((DIFF_X_MM, 0, stub_mid)):
                Cylinder(20.4, stub_len)
            # Outer bearing/seal shoulder collar outside DiffHousing snout (Z=+-126..+-140)
            with Locations((DIFF_X_MM, 0, sz_sign * 133.0)):
                Cylinder(26.0, 14.0)
            # Machined 6-bolt CV/tripod flange disc (Z=+-140..+-151) with 6 radial scallops
            flange_z = sz_sign * 145.5
            with Locations((DIFF_X_MM, 0, flange_z)):
                Cylinder(48.0, 11.0)
            for k in range(6):
                sa = (k + 0.5) * (2.0 * math.pi / 6.0)
                with Locations((DIFF_X_MM + 50.0 * math.cos(sa), 50.0 * math.sin(sa), flange_z)):
                    Cylinder(13.5, 14.0, mode=Mode.SUBTRACT)
            # Outer CV grease-cap recess & pilot register + 6 hex flange CV bolts
            with Locations((DIFF_X_MM, 0, sz_sign * 149.8)):
                Cylinder(24.0, 3.6, mode=Mode.SUBTRACT)
            with Locations((DIFF_X_MM, 0, sz_sign * 148.6)):
                Cylinder(11.0, 4.4)
            for k in range(6):
                ba = k * (2.0 * math.pi / 6.0)
                add_hex_flange_bolt(
                    (DIFF_X_MM + 37.5 * math.cos(ba), 37.5 * math.sin(ba), sz_sign * 151.0),
                    "Z",
                    sz_sign,
                    washer_r=4.6,
                    washer_h=1.2,
                    head_r=3.6,
                    head_h=4.0,
                )

        # Internal toothed bevel side gears (12T at Z = +/- 23 mm) + 10T spider pinions on cross-pin
        for sz in (-23.0, 23.0):
            with Locations((DIFF_X_MM, 0, sz)):
                Cone(21.5, 14.5, 9.0, rotation=(180 if sz < 0 else 0, 0, 0))
            for st_i in range(12):
                sta = st_i * (2.0 * math.pi / 12.0)
                z_tooth = sz - (2.2 if sz > 0 else -2.2)
                with Locations((DIFF_X_MM + 16.8 * math.cos(sta), 16.8 * math.sin(sta), z_tooth)):
                    Box(6.0, 2.4, 3.2, rotation=(0, 0, math.degrees(sta)))
        # Hardened cross pin (along Y) & 2 toothed 10T spider pinions (at Y = +/- 22.5 mm, clear of side teeth)
        with Locations((DIFF_X_MM, 0, 0)):
            Cylinder(6.5, 92.0, rotation=(90, 0, 0))
        for sy in (-22.5, 22.5):
            with Locations((DIFF_X_MM, sy, 0)):
                Cone(14.5, 9.0, 8.5, rotation=(90 if sy > 0 else -90, 0, 0))
            for sp_i in range(10):
                spa = sp_i * (2.0 * math.pi / 10.0) + 0.15
                y_tooth = sy - (2.0 if sy > 0 else -2.0)
                with Locations((DIFF_X_MM + 11.2 * math.cos(spa), y_tooth, 11.2 * math.sin(spa))):
                    Box(4.8, 2.8, 2.2, rotation=(0, -math.degrees(spa), 0))

        # Axle shaft bore through carrier + hollow stub shafts up to outer CV grease caps
        with Locations((DIFF_X_MM, 0, 0)):
            Cylinder(16.0, 150.0, mode=Mode.SUBTRACT)
        for sz_sign in (-1.0, 1.0):
            with Locations((DIFF_X_MM, 0, sz_sign * 108.0)):
                Cylinder(13.5, 74.0, mode=Mode.SUBTRACT)

    return carrier.part + ring_teeth


def build_and_export() -> dict:
    housing = build_gearbox_housing()
    input_shaft = build_input_shaft()
    counter_shaft, counter_gears = build_counter_shaft_and_gears()
    output_shaft, main_gears = build_output_shaft_and_gears()
    blocker_nodes, synchro_nodes, fork_nodes, rails = build_synchros_forks_rails()
    driveshaft = build_driveshaft()
    diff_housing = build_diff_housing()
    diff_pinion = build_diff_pinion()
    diff_ring_carrier = build_diff_ring_carrier()

    nodes: list[NodeSpec] = [
        NodeSpec("GearboxHousing", [housing], (116, 126, 140, 255), 0.78, 0.34, (0.0, 0.0, 0.0), 0.85),
        NodeSpec("InputShaft", [input_shaft], (76, 152, 185, 255), 0.90, 0.22, (0.0, 0.0, 0.0), 0.45),
        NodeSpec("CounterShaft", [counter_shaft], (202, 212, 224, 255), 0.90, 0.22, (0.0, -CENTER_DIST_MM, 0.0), 0.45),
    ]

    for gear_num, cg in counter_gears:
        nodes.append(
            NodeSpec(
                f"CounterGear_{gear_num}",
                [cg],
                (148, 158, 172, 255),
                0.88,
                0.24,
                (0.0, -CENTER_DIST_MM, 0.0),
                0.45,
                parent_name="CounterShaft",
            )
        )

    nodes.append(
        NodeSpec("OutputShaft", [output_shaft], (216, 222, 232, 255), 0.92, 0.20, (0.0, 0.0, 0.0), 0.45)
    )

    for gear_num, mg in main_gears:
        nodes.append(
            NodeSpec(
                f"MainGear_{gear_num}",
                [mg],
                (136, 146, 160, 255),
                0.88,
                0.24,
                (0.0, 0.0, 0.0),
                0.45,
                parent_name="OutputShaft",
            )
        )

    for b_name, b_shape in blocker_nodes:
        nodes.append(
            NodeSpec(
                b_name,
                [b_shape],
                (212, 166, 68, 255),
                0.90,
                0.22,
                (0.0, 0.0, 0.0),
                0.45,
                parent_name="OutputShaft",
            )
        )

    for s_name, s_shape in synchro_nodes:
        nodes.append(
            NodeSpec(
                s_name,
                [s_shape],
                (198, 162, 86, 255),
                0.90,
                0.22,
                (0.0, 0.0, 0.0),
                0.45,
                parent_name="OutputShaft",
            )
        )

    for f_name, f_shape in fork_nodes:
        nodes.append(
            NodeSpec(
                f_name,
                [f_shape],
                (218, 41, 28, 255),
                0.56,
                0.30,
                (0.0, 0.0, 0.0),
                0.55,
            )
        )

    nodes.extend([
        NodeSpec("SelectorRails", [rails], (208, 214, 224, 255), 0.92, 0.18, (0.0, 0.0, 0.0), 0.5),
        NodeSpec("Driveshaft", [driveshaft], (200, 208, 220, 255), 0.88, 0.22, (DRIVESHAFT_X_MM, 0.0, 0.0), 0.55),
        NodeSpec("DiffHousing", diff_housing, (108, 118, 132, 255), 0.78, 0.34, (DIFF_X_MM, 0.0, 0.0), 0.8),
        NodeSpec("DiffPinion", [diff_pinion], (76, 152, 185, 255), 0.90, 0.22, (DIFF_X_MM + 85.0, 0.0, 0.0), 0.45),
        NodeSpec("DiffRingCarrier", [diff_ring_carrier], (224, 178, 68, 255), 0.88, 0.24, (DIFF_X_MM, 0.0, 0.0), 0.5),
    ])

    step_path = ROOT / "cad" / "exports" / "gearbox-diff.step"
    glb_path = ROOT / "public" / "models" / "gearbox-diff.glb"
    audit = audit_nodes_in_memory(nodes)
    stats = export_assembly_step_and_glb(nodes, step_path, glb_path, material_prefix="gearbox")
    stats["audit"] = audit

    gear_pitch_meta = []
    for spec in GEAR_SPECS:
        rm, rc = _gear_pitch_radii(spec["zMain"], spec["zCounter"])
        gear_pitch_meta.append({
            "gear": spec["gear"],
            "xMm": spec["x"],
            "xSceneM": round(spec["x"] * 0.001 * DISPLAY_SCALE, 6),
            "zMain": spec["zMain"],
            "zCounter": spec["zCounter"],
            "rMainMm": round(rm, 3),
            "rCounterMm": round(rc, 3),
            "effectiveRatio": round(1.5 * spec["zMain"] / spec["zCounter"], 4),
            "targetRatio": spec["targetRatio"],
        })

    meta = {
        "displayScale": DISPLAY_SCALE,
        "centerDistMm": CENTER_DIST_MM,
        "centerDistSceneM": round(CENTER_DIST_MM * 0.001 * DISPLAY_SCALE, 6),
        "primaryRatio": 1.5,
        "finalDriveRatio": 4.1,
        "driveshaftCenterX_Mm": DRIVESHAFT_X_MM,
        "driveshaftSceneOffsetX_M": round(DRIVESHAFT_X_MM * 0.001 * DISPLAY_SCALE, 6),
        "diffCenterX_Mm": DIFF_X_MM,
        "diffSceneOffsetX_M": round(DIFF_X_MM * 0.001 * DISPLAY_SCALE, 6),
        "synchroSlideMm": SYNCHRO_SLIDE_MM,
        "synchroSlideSceneM": round(SYNCHRO_SLIDE_MM * 0.001 * DISPLAY_SCALE, 6),
        "synchroOffsetsM": {
            "1": round(SYNCHRO_SLIDE_MM * 0.001 * DISPLAY_SCALE, 6),
            "2": round(-SYNCHRO_SLIDE_MM * 0.001 * DISPLAY_SCALE, 6),
            "3": round(SYNCHRO_SLIDE_MM * 0.001 * DISPLAY_SCALE, 6),
            "4": round(-SYNCHRO_SLIDE_MM * 0.001 * DISPLAY_SCALE, 6),
            "5": round(SYNCHRO_SLIDE_MM * 0.001 * DISPLAY_SCALE, 6),
            "6": round(-SYNCHRO_SLIDE_MM * 0.001 * DISPLAY_SCALE, 6),
        },
        "gears": gear_pitch_meta,
        "glbBytes": stats["glbBytes"],
        "totalTriangles": stats["totalTriangles"],
        "solidCount": stats["solidCount"],
        "nodes": stats["nodes"],
    }

    meta_path = ROOT / "cad" / "exports" / "gearbox_meta.json"
    meta_path.parent.mkdir(parents=True, exist_ok=True)
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    return {"stats": stats, "meta": meta}


out = build_and_export()
print(
    "GEARBOX_EXPORT_OK",
    out["stats"]["glbBytes"],
    out["stats"]["totalTriangles"],
    "solids=",
    out["stats"]["solidCount"],
    out["stats"]["audit"],
)
result = Compound(children=[])
