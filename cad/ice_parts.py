"""Parametric Build123d B-Rep sub-parts for the 2.0L DOHC 16-Valve Inline-4 engine."""
from __future__ import annotations

import math
from build123d import (
    Align,
    Axis,
    Box,
    BuildLine,
    BuildPart,
    BuildSketch,
    Circle,
    Cone,
    Cylinder,
    Helix,
    Locations,
    Mode,
    Plane,
    Polyline,
    Rectangle,
    RegularPolygon,
    Shape,
    Spline,
    extrude,
    loft,
    make_face,
    sweep,
)

# True 1:1 mm dimensions matching src/presets/ice-2l-na.json
BORE_MM = 86.0
STROKE_MM = 86.0
CRANK_R_MM = STROKE_MM * 0.5  # 43.0 mm
CONROD_L_MM = 144.0
CYL_X_MM = [-144.0, -48.0, 48.0, 144.0]
CYL_PHASES_RAD = [0.0, math.pi, math.pi, 0.0]
FIRING_CAM_PHASES_RAD = [0.0, 1.5 * math.pi, 0.5 * math.pi, math.pi]  # 1-3-4-2
VALVE_ANGLE_DEG = 18.0
VALVE_SEAT_Y_MM = 232.0
VALVE_SEAT_Z_MM = 21.0
CAM_Y_MM = 342.0
CAM_Z_MM = 56.0
FLYWHEEL_X_MM = -227.0
TIMING_X_MM = 223.0
BALANCER_X_MM = 250.0
TURBO_Y_MM = 84.0
TURBO_Z_MM = -286.0
TURBO_PIVOT_MM = (-152.0, TURBO_Y_MM, TURBO_Z_MM)
DISPLAY_SCALE = 2.65


def make_hex_flange_bolt(
    axis: str = "y",
    sign: float = 1.0,
    head_r: float = 3.8,
    head_h: float = 3.4,
    washer_r: float = 5.0,
    washer_h: float = 1.2,
) -> Shape:
    """Create a hex-head flange bolt protruding from z=0 along the requested signed axis."""
    with BuildPart() as b:
        Cylinder(washer_r, washer_h, align=(Align.CENTER, Align.CENTER, Align.MIN))
        with BuildSketch(Plane.XY.offset(washer_h)):
            RegularPolygon(head_r, 6)
        extrude(amount=head_h)
    part = b.part
    if axis == "y":
        return part.rotate(Axis.X, -90.0 if sign > 0 else 90.0)
    if axis == "x":
        return part.rotate(Axis.Y, 90.0 if sign > 0 else -90.0)
    if sign < 0:
        return part.rotate(Axis.X, 180.0)
    return part


def make_spur_gear_solid(
    pitch_r: float,
    teeth: int,
    thickness: float,
    bore_r: float,
) -> Shape:
    """Create an extruded toothed spur gear solid with axis along X centered at origin."""
    addendum = (2.0 * math.pi * pitch_r / teeth) * 0.24
    dedendum = (2.0 * math.pi * pitch_r / teeth) * 0.36
    outer_r = pitch_r + addendum
    root_r = max(bore_r + 2.5, pitch_r - dedendum)

    pts: list[tuple[float, float]] = []
    step = (2.0 * math.pi) / teeth
    for i in range(teeth):
        a = i * step
        pts.append((root_r * math.cos(a), root_r * math.sin(a)))
        pts.append((root_r * math.cos(a + step * 0.14), root_r * math.sin(a + step * 0.14)))
        pts.append((outer_r * math.cos(a + step * 0.27), outer_r * math.sin(a + step * 0.27)))
        pts.append((outer_r * math.cos(a + step * 0.47), outer_r * math.sin(a + step * 0.47)))
        pts.append((root_r * math.cos(a + step * 0.60), root_r * math.sin(a + step * 0.60)))
        pts.append((root_r * math.cos(a + step * 0.88), root_r * math.sin(a + step * 0.88)))
    pts.append(pts[0])

    with BuildPart() as p:
        with BuildSketch(Plane.YZ):
            with BuildLine():
                Polyline(*pts)
            make_face()
            if bore_r > 0.5:
                with Locations((0, 0)):
                    Circle(bore_r, mode=Mode.SUBTRACT)
        extrude(amount=thickness * 0.5, both=True)
    return p.part


def make_perforated_cam_gear(
    pitch_r: float = 45.5,
    teeth: int = 36,
    thickness: float = 11.0,
    bore_r: float = 12.2,
) -> Shape:
    """Create a 5-spoke perforated billet cam gear with recessed web and 4 vernier bolts."""
    base_gear = make_spur_gear_solid(pitch_r, teeth, thickness, bore_r)
    with BuildPart() as gear:
        # Fuse toothed ring then machine recessed web & 5 spoke cutouts
        with Locations((0, 0, 0)):
            Cylinder(pitch_r - 2.0, thickness, rotation=(0, 90, 0))
        for side in (-1.0, 1.0):
            with Locations((side * (thickness * 0.5 - 1.2), 0, 0)):
                Cylinder(36.0, 2.6, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for side in (-1.0, 1.0):
            with Locations((side * (thickness * 0.5 - 1.2), 0, 0)):
                Cylinder(19.0, 2.6, rotation=(0, 90, 0))
        # 5 radial lightening perforations
        for i in range(5):
            ang = i * (2.0 * math.pi / 5.0)
            wy = 27.5 * math.cos(ang)
            wz = 27.5 * math.sin(ang)
            with Locations((0, wy, wz)):
                Cylinder(5.8, thickness + 2.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # 4 vernier adjustment socket-head bolts on inner hub face
        for i in range(4):
            ang = i * (0.5 * math.pi) + 0.4
            by = 15.5 * math.cos(ang)
            bz = 15.5 * math.sin(ang)
            with Locations((thickness * 0.5 + 1.2, by, bz)):
                Cylinder(2.3, 3.0, rotation=(0, 90, 0))
        with Locations((0, 0, 0)):
            Cylinder(bore_r, thickness + 4.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    return base_gear + gear.part


def make_ribbed_belt_loop(
    pulleys: list[tuple[float, float, float]],
    width_mm: float,
    thickness_mm: float,
    x_center: float,
) -> Shape:
    """Create a smooth closed bitangent belt loop wrapping CCW-ordered pulleys [(y, z, r_inner), ...]."""
    pts_outer: list[tuple[float, float]] = []
    pts_inner: list[tuple[float, float]] = []
    n = len(pulleys)

    def _out_angle(p_a: tuple[float, float, float], p_b: tuple[float, float, float]) -> float:
        dy = p_b[0] - p_a[0]
        dz = p_b[1] - p_a[1]
        d = max(1e-6, math.hypot(dy, dz))
        ratio = max(-0.98, min(0.98, (p_a[2] - p_b[2]) / d))
        # Right-hand outward normal angle for CCW loop + exact unequal-radius bitangent shift
        return math.atan2(dz, dy) - math.pi * 0.5 + math.asin(ratio)

    for i in range(n):
        p_prev = pulleys[(i - 1) % n]
        p_curr = pulleys[i]
        p_next = pulleys[(i + 1) % n]
        y1, z1, r1 = p_curr
        a_prev = _out_angle(p_prev, p_curr)
        a_next = _out_angle(p_curr, p_next)
        da = (a_next - a_prev) % (2.0 * math.pi)
        steps = max(4, int(math.ceil(da / 0.22)))
        for s in range(steps + 1):
            a = a_prev + (da * s) / steps
            pts_inner.append((y1 + r1 * math.cos(a), z1 + r1 * math.sin(a)))
            pts_outer.append((y1 + (r1 + thickness_mm) * math.cos(a), z1 + (r1 + thickness_mm) * math.sin(a)))

    pts_outer.append(pts_outer[0])
    pts_inner.append(pts_inner[0])

    with BuildPart() as belt:
        with BuildSketch(Plane.YZ.offset(x_center)):
            with BuildLine():
                Polyline(*pts_outer)
            make_face()
            with BuildLine():
                Polyline(*pts_inner)
            make_face(mode=Mode.SUBTRACT)
        extrude(amount=width_mm * 0.5, both=True)
    return belt.part


def build_crankshaft() -> list[Shape]:
    """Monolithic forged 4-throw crankshaft with knife-edged counterweights, 18T gear & harmonic damper."""
    crank_gear = make_spur_gear_solid(24.0, 18, 11.0, 17.0).translate((TIMING_X_MM, 0, 0))
    with BuildPart() as crank:
        # 5 main bearing journals
        for mx in (-192.0, -96.0, 0.0, 96.0, 192.0):
            with Locations((mx, 0, 0)):
                Cylinder(26.0, 32.0, rotation=(0, 90, 0))
        # Rear flywheel mounting flange & bolt circle
        with Locations((-209.0, 0, 0)):
            Cylinder(42.0, 14.0, rotation=(0, 90, 0))
        for i in range(6):
            ang = i * (math.pi / 3.0)
            with Locations((-216.0, 28.0 * math.cos(ang), 28.0 * math.sin(ang))):
                Cylinder(4.0, 3.0, rotation=(0, 90, 0))
        # Front snout extending through timing sprocket (223 mm) and harmonic balancer (250 mm)
        with Locations((229.0, 0, 0)):
            Cylinder(18.5, 58.0, rotation=(0, 90, 0))
        # 4 crankpins + 8 sculpted knife-edged counterweights
        for cx, phase in zip(CYL_X_MM, CYL_PHASES_RAD):
            py = CRANK_R_MM * math.cos(phase)
            pz = CRANK_R_MM * math.sin(phase)
            sign_y = 1.0 if py >= 0 else -1.0
            for wx in (cx - 28.0, cx + 28.0):
                with BuildSketch(Plane.YZ.offset(wx)):
                    with Locations((py, pz)):
                        Circle(26.0)
                    with Locations((-py * 0.78, -pz * 0.78)):
                        Circle(37.0)
                    with Locations((-sign_y * 12.0, 0)):
                        Rectangle(78.0, 44.0)
                extrude(amount=7.5, both=True)
            with Locations((cx, py, pz)):
                Cylinder(24.0, 44.0, rotation=(0, 90, 0))
        # Front harmonic balancer pulley at BALANCER_X_MM = 250.0 (cut groove > 54 mm first)
        with Locations((BALANCER_X_MM, 0, 0)):
            Cylinder(54.0, 20.0, rotation=(0, 90, 0))
            Cylinder(56.0, 15.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
            Cylinder(50.0, 15.0, rotation=(0, 90, 0))
        with Locations((BALANCER_X_MM + 6.0, 0, 0)):
            Cylinder(42.0, 10.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((BALANCER_X_MM + 4.0, 0, 0)):
            Cylinder(23.0, 12.0, rotation=(0, 90, 0))
        for i in range(4):
            ang = i * (0.5 * math.pi)
            with Locations((BALANCER_X_MM + 3.0, 32.0 * math.cos(ang), 32.0 * math.sin(ang))):
                Cylinder(6.5, 12.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Center crankshaft damper hex bolt
        with BuildSketch(Plane.YZ.offset(BALANCER_X_MM + 12.0)):
            RegularPolygon(11.0, 6)
        extrude(amount=4.5, both=True)
    return [crank.part + crank_gear]


def build_flywheel() -> list[Shape]:
    """Stepped billet flywheel + 48T starter ring gear & multi-plate diaphragm clutch cover."""
    ring_gear = make_spur_gear_solid(136.0, 48, 12.0, 120.0).translate((FLYWHEEL_X_MM, 0, 0))
    with BuildPart() as disc:
        with Locations((FLYWHEEL_X_MM, 0, 0)):
            Cylinder(132.0, 14.0, rotation=(0, 90, 0))
        with Locations((FLYWHEEL_X_MM - 4.0, 0, 0)):
            Cylinder(44.0, 10.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for i in range(6):
            ang = i * (math.pi / 3.0)
            with Locations((FLYWHEEL_X_MM + 3.0, 88.0 * math.cos(ang), 88.0 * math.sin(ang))):
                Cylinder(12.0, 10.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    unified_flywheel = disc.part + ring_gear

    # Multi-plate clutch pressure plate + 18 radial diaphragm spring fingers (0.6 mm clear of flywheel)
    cx = FLYWHEEL_X_MM - 17.5
    with BuildPart() as clutch:
        with Locations((cx, 0, 0)):
            Cylinder(108.0, 18.0, rotation=(0, 90, 0))
        with Locations((cx - 3.0, 0, 0)):
            Cylinder(82.0, 16.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # 6 outer cooling vents & perimeter bolts
        for i in range(6):
            ang = i * (math.pi / 3.0)
            with Locations((cx, 95.0 * math.cos(ang), 95.0 * math.sin(ang))):
                Cylinder(6.5, 22.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
            ang_b = ang + math.pi / 6.0
            with Locations((cx - 10.5, 99.0 * math.cos(ang_b), 99.0 * math.sin(ang_b))):
                Cylinder(3.8, 5.0, rotation=(0, 90, 0))
        # Inner diaphragm spring hub & 18 radial fingers
        with Locations((cx - 6.0, 0, 0)):
            Cylinder(83.0, 4.0, rotation=(0, 90, 0))
        with Locations((cx - 6.0, 0, 0)):
            Cylinder(30.0, 8.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for i in range(18):
            ang = i * (2.0 * math.pi / 18.0)
            with Locations((cx - 6.0, 56.0 * math.cos(ang), 56.0 * math.sin(ang))):
                Box(7.0, 48.0, 4.2, rotation=(math.degrees(ang), 0, 0), mode=Mode.SUBTRACT)
    return [unified_flywheel, clutch.part]


def build_piston_at_origin() -> tuple[Shape, Shape]:
    """Forged 3-ring slipper piston (wrist pin y=0) with valve reliefs + hollow steel wrist pin."""
    with BuildPart() as piston:
        with Locations((0, 15.0, 0)):
            Cylinder(42.2, 32.0, rotation=(90, 0, 0))
        for sz in (-27.0, 27.0):
            with Locations((0, -8.0, sz)):
                Box(46.0, 22.0, 16.0)
        for gy in (25.5, 20.5, 15.5):
            with Locations((0, gy, 0)):
                Cylinder(42.5, 1.9, rotation=(90, 0, 0))
        # Cut con-rod small-end pocket & wrist-pin bore AFTER adding ring lands
        with Locations((0, 1.0, 0)):
            Box(25.0, 38.0, 40.0, mode=Mode.SUBTRACT)
        Cylinder(11.0, 86.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Crown combustion dish & 4 valve relief pockets
        with Locations((0, 30.4, 0)):
            Cylinder(26.0, 2.4, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        for vx in (-15.5, 15.5):
            for vz in (-15.5, 15.5):
                with Locations((vx, 30.2, vz)):
                    Cylinder(12.2, 3.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)

    with BuildPart() as pin:
        Cylinder(10.2, 70.0, rotation=(0, 90, 0))
        Cylinder(5.8, 72.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    return piston.part, pin.part


def build_conrod_at_origin() -> Shape:
    """Forged H-beam connecting rod centered at midpoint (-L/2 big-end, +L/2 small-end)."""
    half_l = CONROD_L_MM * 0.5  # 72.0 mm
    with BuildPart() as rod:
        with Locations((0, -half_l, 0)):
            Cylinder(34.0, 22.0, rotation=(0, 90, 0))
        with Locations((0, half_l, 0)):
            Cylinder(17.0, 19.0, rotation=(0, 90, 0))
        with BuildSketch(Plane.YZ):
            Rectangle(CONROD_L_MM - 28.0, 22.0)
        extrude(amount=9.5, both=True)
        # H-beam web milling pockets on both X sides
        for sx in (-7.2, 7.2):
            with Locations((sx, 4.0, 0)):
                Box(4.2, CONROD_L_MM - 64.0, 11.5, mode=Mode.SUBTRACT)
        # Dual ARP-style big-end cap bolts
        for bz in (-34.0, 34.0):
            with Locations((0, -half_l - 2.0, bz)):
                Cylinder(5.4, 28.0, rotation=(90, 0, 0))
        with Locations((0, -half_l, 0)):
            Cylinder(24.6, 30.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((0, half_l, 0)):
            Cylinder(11.0, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    return rod.part


def build_camshaft(is_intake: bool) -> Shape:
    """DOHC camshaft centered at (0,0,0) with 8 teardrop lobes & 36T perforated billet cam gear."""
    cam_gear = make_perforated_cam_gear(45.5, 36, 11.0, 12.2).translate((TIMING_X_MM, 0, 0))
    with BuildPart() as cam:
        with Locations((14.0, 0, 0)):
            Cylinder(12.5, 428.0, rotation=(0, 90, 0))
        for cx, cphase in zip(CYL_X_MM, FIRING_CAM_PHASES_RAD):
            phase = cphase + (1.65 if is_intake else -1.65)
            for dx in (-15.5, 15.5):
                lx = cx + dx
                with Locations((lx, 0, 0)):
                    Cylinder(16.5, 10.0, rotation=(0, 90, 0))
                ly = 10.5 * math.cos(phase)
                lz = 10.5 * math.sin(phase)
                with Locations((lx, ly, lz)):
                    Cylinder(9.2, 10.0, rotation=(0, 90, 0))
                with Locations((lx, ly * 0.5, lz * 0.5)):
                    Box(10.0, 19.0, 16.0, rotation=(math.degrees(phase), 0, 0))
    return cam.part + cam_gear


def build_single_valve_solid(is_intake: bool) -> Shape:
    """Single poppet valve + helical valve spring + titanium retainer + bucket tappet at origin."""
    sign = 1.0 if is_intake else -1.0
    ang = sign * VALVE_ANGLE_DEG
    with BuildPart() as v:
        # Poppet head + tulip transition + valve stem
        with Locations((0, 2.0, 0)):
            Cylinder(15.0 if is_intake else 12.8, 3.8, rotation=(90, 0, 0))
        with Locations((0, 45.0, 0)):
            Cylinder(3.1, 86.0, rotation=(90, 0, 0))
        # Helical valve spring (6 turns from y=41 to y=75)
        with BuildLine():
            helix = Helix(
                pitch=34.0 / 5.5,
                height=34.0,
                radius=10.0,
                center=(0, 41.0, 0),
                direction=(0, 1, 0),
            )
        with BuildSketch(Plane(helix.position_at(0), z_dir=helix.tangent_at(0))):
            Circle(1.65)
        sweep()
        # Machined titanium spring retainer & bucket tappet
        with Locations((0, 77.5, 0)):
            Cylinder(11.6, 4.5, rotation=(90, 0, 0))
        with Locations((0, 84.5, 0)):
            Cylinder(12.6, 7.5, rotation=(90, 0, 0))
    return v.part.rotate(Axis.X, ang)


def build_turbocharger() -> tuple[Shape, Shape, Shape, Shape, Shape]:
    """Build B-Rep Turbocharger (turbine, compressor+CHRA, wastegate, oil feed, TurboWheel)."""
    ty = TURBO_Y_MM
    tz = TURBO_Z_MM
    turb_x = -184.0
    comp_x = -130.0
    chra_x = TURBO_PIVOT_MM[0]  # -152.0

    # 1. Cast turbine volute snail + collector S-bend up-pipe + downpipe stub (TurboHousing parent)
    with BuildPart() as turb:
        with BuildPart() as t_volute:
            for i in range(9):
                t = i / 8.0
                ang = math.radians(140.0 + 275.0 * t)
                rc = 24.0 + 18.0 * t
                rt = 9.0 + 13.5 * t
                cy = ty + rc * math.cos(ang)
                cz = tz + rc * math.sin(ang)
                pl = Plane(origin=(turb_x, cy, cz), x_dir=(1, 0, 0), z_dir=(0, -math.sin(ang), math.cos(ang)))
                with BuildSketch(pl):
                    Circle(rt)
            loft(ruled=False)
        turb.part += t_volute.part

        # Central turbine shroud & CHRA mating flange (strictly x <= -161.5)
        with Locations((turb_x, ty, tz)):
            Cylinder(29.0, 26.0, rotation=(0, 90, 0))
        with Locations((-164.0, ty, tz)):
            Cylinder(31.0, 5.0, rotation=(0, 90, 0))

        # Turbine inlet S-bend from ExhaustHeader V-band (-196.5, 74, -188) to volute mouth (-184, 108.1, tz+34.4)
        with Locations((-199.5, 74.0, -188.0)):
            Cylinder(30.5, 6.0, rotation=(0, 90, 0))
        with Locations((-204.5, 74.0, -188.0)):
            Cylinder(22.5, 16.0, rotation=(0, 90, 0))
        with BuildLine():
            in_sp = Spline(
                (-210.0, 74.0, -188.0),
                (-222.0, 76.0, -206.0),
                (-212.0, 92.0, tz + 42.0),
                (turb_x, 108.1, tz + 34.4),
            )
        with BuildSketch(Plane(in_sp.position_at(0), z_dir=in_sp.tangent_at(0))):
            Circle(22.5)
        sweep()

        # Downpipe stub exiting -X from turbine (-197 .. -254) + V-band flanges
        with Locations((-199.0, ty, tz)):
            Cylinder(30.0, 5.0, rotation=(0, 90, 0))
        with BuildLine():
            dp_sp = Spline((-197.0, ty, tz), (-224.0, ty - 8.0, tz), (-254.0, ty - 32.0, tz))
        with BuildSketch(Plane(dp_sp.position_at(0), z_dir=dp_sp.tangent_at(0))):
            Circle(24.5)
        sweep()
        with Locations((-254.0, ty - 32.0, tz)):
            Cylinder(29.5, 5.0, rotation=(0, 48, 0))

        # Wastegate swing-valve pivot boss on turbine top-outboard (ends at y=142.5)
        with Locations((turb_x, 136.0, tz - 12.0)):
            Cylinder(6.5, 10.0, rotation=(0, 90, 0))

        # Hollow turbine bore (clears r=21.2 wheel) & downpipe core & shaft bore
        with Locations((turb_x, ty, tz)):
            Cylinder(24.5, 30.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((turb_x + 4.0, ty, tz)):
            Cylinder(6.2, 38.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with BuildLine():
            dp_cut = Spline((-196.0, ty, tz), (-224.0, ty - 8.0, tz), (-257.0, ty - 34.5, tz))
        with BuildSketch(Plane(dp_cut.position_at(0), z_dir=dp_cut.tangent_at(0))):
            Circle(20.5)
        sweep(mode=Mode.SUBTRACT)

    # 2. Polished aluminum CHRA + compressor snail + bellmouth + lower charge elbow (x >= -161.0)
    with BuildPart() as comp:
        # CHRA center bearing housing (x = -161.0 .. -143.0)
        with Locations((chra_x, ty, tz)):
            Cylinder(23.0, 18.0, rotation=(0, 90, 0))
            Cylinder(26.5, 5.0, rotation=(0, 90, 0))
        with Locations((chra_x, ty + 24.5, tz)):
            Cylinder(7.5, 10.0, rotation=(90, 0, 0))
        with Locations((chra_x, ty - 24.0, tz)):
            Box(18.0, 6.0, 16.0)
        with Locations((chra_x, ty - 31.0, tz)):
            Cylinder(7.0, 12.0, rotation=(90, 0, 0))

        # Compressor volute snail at x = -130.0 (sweeps -60..+195 deg to bottom-outboard discharge)
        with BuildPart() as c_volute:
            for i in range(9):
                t = i / 8.0
                ang = math.radians(-60.0 + 255.0 * t)
                rc = 25.0 + 17.5 * t
                rt = 9.0 + 10.5 * t
                cy = ty + rc * math.cos(ang)
                cz = tz + rc * math.sin(ang)
                pl = Plane(origin=(comp_x, cy, cz), x_dir=(1, 0, 0), z_dir=(0, -math.sin(ang), math.cos(ang)))
                with BuildSketch(pl):
                    Circle(rt)
            loft(ruled=False)
        comp.part += c_volute.part

        # Compressor backplate, shroud & flared +X intake bellmouth
        with Locations((-138.5, ty, tz)):
            Cylinder(33.5, 11.0, rotation=(0, 90, 0))
        with Locations((-123.0, ty, tz)):
            Cylinder(29.5, 16.0, rotation=(0, 90, 0))
        with Locations((-114.5, ty, tz)):
            Cylinder(34.0, 4.5, rotation=(0, 90, 0))
        # Wastegate bracket mounting boss on top of compressor housing (top at y=129.0)
        with Locations((comp_x, 124.0, tz - 12.0)):
            Box(18.0, 10.0, 14.0)

        # Lower compressor charge elbow sweeping forward toward front intercooler
        with BuildLine():
            ch_sp = Spline(
                (comp_x, 42.9, tz - 11.0),
                (-108.0, 28.0, tz - 30.0),
                (-66.0, 22.0, tz - 32.0),
                (-30.0, 24.0, tz - 26.0),
            )
        with BuildSketch(Plane(ch_sp.position_at(0), z_dir=ch_sp.tangent_at(0))):
            Circle(18.5)
        sweep()
        with Locations((-32.0, 24.0, tz - 26.0)):
            Cylinder(21.5, 5.0, rotation=(0, 90, 0))

        # Hollow compressor inlet bore (clears r=22.0 impeller), shaft bore, & charge outlet core
        with Locations((-125.0, ty, tz)):
            Cylinder(25.2, 32.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((-140.0, ty, tz)):
            Cylinder(6.2, 46.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((-35.0, 24.0, tz - 26.0)):
            Cylinder(15.2, 22.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

    # 3. Pneumatic wastegate diaphragm canister + stamped bracket + threaded rod/clevis + arm
    with BuildPart() as wg:
        # Stamped L-bracket from y=129.5 (0.5mm above comp boss) to canister (-116, 158, tz-12)
        with Locations((comp_x, 143.5, tz - 12.0)):
            Box(16.0, 28.0, 4.0)
        with Locations((-123.0, 157.0, tz - 12.0)):
            Box(22.0, 4.0, 18.0)
        # Diaphragm canister (crimped seam + spring dome + rear cup + vacuum barb)
        with Locations((-116.0, 158.0, tz - 12.0)):
            Cylinder(20.5, 3.8, rotation=(0, 90, 0))
        with Locations((-108.0, 158.0, tz - 12.0)):
            Cylinder(18.0, 14.0, rotation=(0, 90, 0))
        with Locations((-123.0, 158.0, tz - 12.0)):
            Cylinder(18.0, 12.0, rotation=(0, 90, 0))
        with Locations((-97.0, 158.0, tz - 12.0)):
            Cylinder(3.0, 9.0, rotation=(0, 90, 0))
        # Straight threaded actuator rod + hex turnbuckle nut + U-clevis & pin
        with Locations((-156.0, 158.0, tz - 12.0)):
            Cylinder(2.5, 56.0, rotation=(0, 90, 0))
        with BuildSketch(Plane(origin=(-156.0, 158.0, tz - 12.0), z_dir=(1, 0, 0))):
            RegularPolygon(4.5, 6)
        extrude(amount=4.5, both=True)
        with Locations((turb_x, 158.0, tz - 12.0)):
            Box(10.0, 9.0, 10.0)
            Box(8.0, 11.0, 4.2, mode=Mode.SUBTRACT)
            Cylinder(2.0, 12.0)
        # Wastegate crank arm down to 0.5mm above turbine boss (y=143.0..158.0)
        with Locations((turb_x, 150.5, tz - 12.0)):
            Box(3.6, 15.0, 8.0)

    # 4. Braided stainless oil feed line from block (-72, 24, -108.5) to CHRA (-152, 116.5, tz)
    with BuildPart() as oil_feed:
        with BuildLine():
            oil_sp = Spline(
                (-72.0, 24.0, -108.5),
                (-112.0, 20.0, -162.0),
                (chra_x, 24.0, tz + 48.0),
                (chra_x, 68.0, tz - 40.0),
                (chra_x, 122.0, tz - 18.0),
                (chra_x, 116.5, tz),
            )
        with BuildSketch(Plane(oil_sp.position_at(0), z_dir=oil_sp.tangent_at(0))):
            Circle(3.0)
        sweep()
        with BuildSketch(Plane(origin=(-72.0, 24.0, -109.5), z_dir=(0, 0, -1))):
            RegularPolygon(5.5, 6)
        extrude(amount=3.0, both=True)
        with BuildSketch(Plane(origin=(chra_x, 116.5, tz), z_dir=(0, 1, 0))):
            RegularPolygon(5.5, 6)
        extrude(amount=2.5, both=True)

    # 5. TurboWheel: central shaft + 9-blade turbine wheel + 12-blade compressor impeller
    with BuildPart() as wheel:
        with Locations((-156.0, ty, tz)):
            Cylinder(4.6, 68.0, rotation=(0, 90, 0))
        with BuildSketch(Plane(origin=(-119.5, ty, tz), z_dir=(1, 0, 0))):
            RegularPolygon(5.2, 6)
        extrude(amount=2.5, both=True)

        # Turbine hub & 9 angled Inconel blades (strictly inside r=24.5 bore)
        with Locations((turb_x, ty, tz)):
            Cone(14.5, 5.0, 15.0, rotation=(0, -90, 0))
        for i in range(9):
            ang = i * (2.0 * math.pi / 9.0)
            by = ty + 12.5 * math.cos(ang)
            bz = tz + 12.5 * math.sin(ang)
            with Locations((turb_x - 1.0, by, bz)):
                Box(11.0, 12.5, 1.2, rotation=(math.degrees(ang), 26.0, 0))

        # Compressor hub & 6 main + 6 splitter blades (strictly inside r=25.2 bore)
        with Locations((comp_x, ty, tz)):
            Cone(16.5, 5.0, 16.0, rotation=(0, 90, 0))
        for i in range(6):
            ang = i * (math.pi / 3.0)
            by = ty + 13.0 * math.cos(ang)
            bz = tz + 13.0 * math.sin(ang)
            with Locations((comp_x + 1.0, by, bz)):
                Box(12.0, 13.0, 1.2, rotation=(math.degrees(ang), -30.0, 0))
            ang_s = ang + math.pi / 6.0
            sy = ty + 13.2 * math.cos(ang_s)
            sz = tz + 13.2 * math.sin(ang_s)
            with Locations((comp_x - 2.0, sy, sz)):
                Box(8.0, 11.5, 1.1, rotation=(math.degrees(ang_s), -30.0, 0))

    return turb.part, comp.part, wg.part, oil_feed.part, wheel.part
