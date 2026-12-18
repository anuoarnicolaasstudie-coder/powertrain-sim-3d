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
    """Monolithic forged 4-throw crankshaft with knife-edged counterweights, oil drillings, 18T gear & 5-rib damper."""
    crank_gear = make_spur_gear_solid(24.0, 18, 11.0, 17.0).translate((TIMING_X_MM, 0, 0))
    with BuildPart() as crank:
        # 5 main bearing journals + #3 center thrust-bearing flanges
        for mx in (-192.0, -96.0, 0.0, 96.0, 192.0):
            with Locations((mx, 0, 0)):
                Cylinder(26.0, 32.0, rotation=(0, 90, 0))
        for tx in (-14.5, 14.5):
            with Locations((tx, 0, 0)):
                Cylinder(29.6, 3.0, rotation=(0, 90, 0))
        # Rear flywheel mounting flange, oil-slinger lip & 6 dowel/bolt bosses
        with Locations((-202.5, 0, 0)):
            Cylinder(34.0, 3.0, rotation=(0, 90, 0))
        with Locations((-209.0, 0, 0)):
            Cylinder(42.0, 14.0, rotation=(0, 90, 0))
        for i in range(6):
            ang = i * (math.pi / 3.0)
            with Locations((-216.0, 28.0 * math.cos(ang), 28.0 * math.sin(ang))):
                Cylinder(4.0, 3.0, rotation=(0, 90, 0))
        # Front snout extending through timing sprocket (223 mm) and harmonic balancer (250 mm)
        with Locations((229.0, 0, 0)):
            Cylinder(18.5, 58.0, rotation=(0, 90, 0))
        # 4 crankpins + 8 sculpted knife-edged counterweights with balance drillings
        for cx, phase in zip(CYL_X_MM, CYL_PHASES_RAD):
            py = CRANK_R_MM * math.cos(phase)
            pz = CRANK_R_MM * math.sin(phase)
            sign_y = 1.0 if py >= 0 else -1.0
            for wx in (cx - 28.0, cx + 28.0):
                with BuildSketch(Plane.YZ.offset(wx)):
                    with Locations((py, pz)):
                        Circle(26.2)
                    with Locations((-py * 0.78, -pz * 0.78)):
                        Circle(37.5)
                    with Locations((-sign_y * 12.0, 0)):
                        Rectangle(78.0, 44.0)
                extrude(amount=7.5, both=True)
                # Stepped knife-edge cheek bevel shoulder
                with BuildSketch(Plane.YZ.offset(wx)):
                    with Locations((-py * 0.72, -pz * 0.72)):
                        Circle(32.5)
                extrude(amount=8.8, both=True)
                # Twin dynamic balance drillings in outer counterweight arc
                for bz_off in (-11.5, 11.5):
                    with Locations((wx, -py * 1.18, bz_off)):
                        Cylinder(4.4, 18.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
            with Locations((cx, py, pz)):
                Cylinder(24.0, 44.0, rotation=(0, 90, 0))
            for sx in (cx - 19.5, cx + 19.5):
                with Locations((sx, py, pz)):
                    Cylinder(25.8, 3.5, rotation=(0, 90, 0))
            # Cross-drilled crankpin lubrication gallery hole
            with Locations((cx, py, pz)):
                Cylinder(2.2, 50.0, mode=Mode.SUBTRACT)
        # Cross-drilled main journal oil holes
        for mx in (-192.0, -96.0, 0.0, 96.0, 192.0):
            with Locations((mx, 0, 0)):
                Cylinder(2.3, 54.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        # Front 5-rib poly-V harmonic balancer pulley at BALANCER_X_MM = 250.0 (rib crests R=51.1, clear of belt R=51.5)
        with Locations((BALANCER_X_MM, 0, 0)):
            Cylinder(54.0, 20.0, rotation=(0, 90, 0))
            Cylinder(56.0, 15.2, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
            Cylinder(51.1, 15.2, rotation=(0, 90, 0))
        for gx in (245.2, 247.6, 250.0, 252.4, 254.8):
            with Locations((gx, 0, 0)):
                Cylinder(51.5, 1.25, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
                Cylinder(49.4, 1.25, rotation=(0, 90, 0))
        with Locations((BALANCER_X_MM + 6.0, 0, 0)):
            Cylinder(43.0, 10.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Elastomer damper ring & hub + 6 M8 pulley bolts
        with Locations((BALANCER_X_MM + 4.5, 0, 0)):
            Cylinder(39.5, 7.0, rotation=(0, 90, 0))
            Cylinder(36.0, 8.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((BALANCER_X_MM + 4.0, 0, 0)):
            Cylinder(34.5, 9.0, rotation=(0, 90, 0))
        for i in range(6):
            ang = i * (math.pi / 3.0)
            with Locations((BALANCER_X_MM + 9.2, 27.5 * math.cos(ang), 27.5 * math.sin(ang))):
                Cylinder(2.8, 3.0, rotation=(0, 90, 0))
            with Locations((BALANCER_X_MM + 3.0, 27.5 * math.cos(ang + math.pi / 6.0), 27.5 * math.sin(ang + math.pi / 6.0))):
                Cylinder(4.6, 12.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((BALANCER_X_MM + 4.0, 0, 0)):
            Cylinder(21.5, 12.0, rotation=(0, 90, 0))
        # Center 12-point crankshaft damper bolt
        with BuildSketch(Plane.YZ.offset(BALANCER_X_MM + 12.2)):
            RegularPolygon(10.8, 12)
        extrude(amount=4.5, both=True)
    return [crank.part + crank_gear]


def build_flywheel() -> list[Shape]:
    """Stepped billet flywheel + 48T ring gear + 6-puck sprung clutch disc + diaphragm pressure plate."""
    ring_gear = make_spur_gear_solid(136.0, 48, 12.0, 120.0).translate((FLYWHEEL_X_MM, 0, 0))
    with BuildPart() as disc:
        with Locations((FLYWHEEL_X_MM, 0, 0)):
            Cylinder(132.0, 14.0, rotation=(0, 90, 0))
        # Pilot needle-bearing register & crank bolt recess
        with Locations((FLYWHEEL_X_MM - 3.5, 0, 0)):
            Cylinder(44.0, 9.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((FLYWHEEL_X_MM - 3.0, 0, 0)):
            Cylinder(21.5, 8.0, rotation=(0, 90, 0))
            Cylinder(15.6, 12.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for i in range(6):
            ang = i * (math.pi / 3.0)
            with Locations((FLYWHEEL_X_MM + 3.0, 88.0 * math.cos(ang), 88.0 * math.sin(ang))):
                Cylinder(12.0, 10.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
            # 6 flywheel-to-crank bolt heads inside center recess
            with Locations((FLYWHEEL_X_MM - 4.0, 28.0 * math.cos(ang), 28.0 * math.sin(ang))):
                Cylinder(3.8, 3.5, rotation=(0, 90, 0))
        for i in range(12):
            ang = i * (math.pi / 6.0) + math.pi / 12.0
            with Locations((FLYWHEEL_X_MM + 4.0, 114.0 * math.cos(ang), 114.0 * math.sin(ang))):
                Cylinder(6.2, 8.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    unified_flywheel = disc.part + ring_gear

    # Sintered 6-puck sprung-hub clutch disc nestled cleanly inside R=82 pressure-plate cavity (x = -237.2)
    with BuildPart() as friction_disc:
        dx = FLYWHEEL_X_MM - 10.2  # -237.2 mm (2.2mm thick -> -238.3..-236.1, clear of -234.0 & -239.5)
        with Locations((dx, 0, 0)):
            Cylinder(79.5, 2.2, rotation=(0, 90, 0))
            Cylinder(25.0, 3.8, rotation=(0, 90, 0))
            Cylinder(16.2, 6.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for i in range(6):
            ang = i * (math.pi / 3.0)
            with Locations((dx, 66.0 * math.cos(ang), 66.0 * math.sin(ang))):
                Box(4.0, 32.0, 16.0, rotation=(math.degrees(ang), 0, 0), mode=Mode.SUBTRACT)
            ang_s = ang + math.pi / 6.0
            with Locations((dx, 40.0 * math.cos(ang_s), 40.0 * math.sin(ang_s))):
                Box(4.0, 10.0, 15.0, rotation=(math.degrees(ang_s), 0, 0), mode=Mode.SUBTRACT)

        # Multi-plate clutch pressure plate + 18 radial diaphragm spring fingers + release ring
    cx = FLYWHEEL_X_MM - 17.5
    with BuildPart() as clutch:
        with Locations((cx, 0, 0)):
            Cylinder(108.0, 18.0, rotation=(0, 90, 0))
        with Locations((cx + 1.5, 0, 0)):
            Cylinder(82.0, 17.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # 6 outer cooling vents, 3 tangential drive-strap bosses & 12 perimeter bolts
        for i in range(6):
            ang = i * (math.pi / 3.0)
            with Locations((cx, 95.0 * math.cos(ang), 95.0 * math.sin(ang))):
                Cylinder(7.2, 22.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for i in range(12):
            ang_b = i * (math.pi / 6.0) + math.pi / 12.0
            with Locations((cx - 10.5, 99.5 * math.cos(ang_b), 99.5 * math.sin(ang_b))):
                Cylinder(3.4, 5.0, rotation=(0, 90, 0))
        # Inner diaphragm spring hub, throw-out bearing collar & 18 radial fingers
        with Locations((cx - 6.0, 0, 0)):
            Cylinder(83.0, 4.0, rotation=(0, 90, 0))
        with Locations((cx - 8.5, 0, 0)):
            Cylinder(36.0, 3.0, rotation=(0, 90, 0))
        with Locations((cx - 7.0, 0, 0)):
            Cylinder(29.0, 10.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for i in range(18):
            ang = i * (2.0 * math.pi / 18.0)
            with Locations((cx - 6.0, 56.0 * math.cos(ang), 56.0 * math.sin(ang))):
                Box(7.0, 46.0, 4.2, rotation=(math.degrees(ang), 0, 0), mode=Mode.SUBTRACT)
    return [unified_flywheel, friction_disc.part, clutch.part]


def build_piston_at_origin() -> tuple[Shape, Shape]:
    """Forged 3-ring slipper piston (wrist pin y=0) with ring grooves, oil drain holes & valve reliefs."""
    with BuildPart() as piston:
        with Locations((0, 15.0, 0)):
            Cylinder(42.3, 32.0, rotation=(90, 0, 0))
        # Tapered thrust & anti-thrust slipper skirts
        for sz in (-27.0, 27.0):
            with Locations((0, -8.0, sz)):
                Box(46.0, 22.0, 16.5)
        # Side skirt weight-reduction window recesses around pin boss outsides
        for sx in (-35.0, 35.0):
            with Locations((sx, -1.0, 0)):
                Box(16.0, 18.0, 34.0, mode=Mode.SUBTRACT)
        # Pin bosses restored cleanly around wrist-pin bore
        with Locations((0, 0, 0)):
            Cylinder(16.0, 68.0, rotation=(0, 90, 0))
        # 3 machined ring grooves + split ring lands + 8 radial oil drain holes in 3rd groove
        for gy, gh in ((26.2, 1.5), (21.6, 1.5), (16.2, 2.4)):
            with Locations((0, gy, 0)):
                Cylinder(43.0, gh, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
                Cylinder(39.6, gh, rotation=(90, 0, 0))
                Cylinder(42.55, gh * 0.62, rotation=(90, 0, 0))
        for d_idx in range(8):
            da = d_idx * (math.pi / 4.0)
            with Locations((0, 16.2, 0)):
                Cylinder(1.2, 86.0, rotation=(0, math.degrees(da), 0), mode=Mode.SUBTRACT)
        # Cut con-rod small-end pocket & wrist-pin bore AFTER adding ring lands & pin bosses
        with Locations((0, 1.0, 0)):
            Box(25.0, 38.0, 42.0, mode=Mode.SUBTRACT)
        Cylinder(11.0, 86.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Circlip retaining grooves near outer ends of pin bore
        for cx_clip in (-32.5, 32.5):
            with Locations((cx_clip, 0, 0)):
                Cylinder(12.0, 1.2, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Direct-injection swirl crown bowl + 4 angled pent-roof valve relief pockets
        with Locations((0, 30.2, 0)):
            Cylinder(25.0, 2.8, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        with Locations((0, 30.8, 0)):
            Cone(11.0, 3.0, 2.4, rotation=(-90, 0, 0))
        for vx in (-15.5, 15.5):
            for vz, vrot in ((-15.5, -VALVE_ANGLE_DEG), (15.5, VALVE_ANGLE_DEG)):
                with Locations((vx, 30.4, vz)):
                    Cylinder(12.6, 3.4, rotation=(90 + vrot, 0, 0), mode=Mode.SUBTRACT)

    with BuildPart() as pin:
        Cylinder(10.2, 63.0, rotation=(0, 90, 0))
        Cylinder(5.8, 66.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    return piston.part, pin.part


def build_conrod_at_origin() -> Shape:
    """Forged H-beam connecting rod centered at midpoint (-L/2 big-end, +L/2 small-end) with ARP 12-pt bolts."""
    half_l = CONROD_L_MM * 0.5  # 72.0 mm
    with BuildPart() as rod:
        with Locations((0, -half_l, 0)):
            Cylinder(34.2, 22.0, rotation=(0, 90, 0))
        with Locations((0, half_l, 0)):
            Cylinder(17.2, 19.0, rotation=(0, 90, 0))
        # Tapered H-beam shank flaring smoothly into big-end and small-end shoulders
        with BuildSketch(Plane.YZ):
            with BuildLine():
                Polyline(
                    (-half_l + 18.0, -25.0),
                    (half_l - 14.0, -13.0),
                    (half_l - 14.0, 13.0),
                    (-half_l + 18.0, 25.0),
                    (-half_l + 18.0, -25.0),
                )
            make_face()
        extrude(amount=9.5, both=True)
        # H-beam web milling pockets on both X sides + central oil-rifle rib
        for sx in (-7.2, 7.2):
            with Locations((sx, 4.0, 0)):
                Box(4.4, CONROD_L_MM - 62.0, 12.2, mode=Mode.SUBTRACT)
            with Locations((sx * 0.65, 4.0, 0)):
                Box(2.2, CONROD_L_MM - 60.0, 3.2)
        # Split big-end cap shoulders + dual ARP 12-point cap bolts
        for bz in (-33.5, 33.5):
            with Locations((0, -half_l - 1.0, bz)):
                Box(15.0, 24.0, 11.5)
            with Locations((0, -half_l - 2.0, bz)):
                Cylinder(4.8, 28.0, rotation=(90, 0, 0))
            with BuildSketch(Plane(origin=(0, -half_l - 16.0, bz), z_dir=(0, -1, 0))):
                RegularPolygon(4.5, 12)
            extrude(amount=3.8)
        # Small-end top lubrication feed hole
        with Locations((0, half_l + 14.5, 0)):
            Cylinder(2.2, 10.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        with Locations((0, -half_l, 0)):
            Cylinder(24.6, 30.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((0, half_l, 0)):
            Cylinder(11.0, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    return rod.part


def build_camshaft(is_intake: bool) -> Shape:
    """DOHC camshaft with 5 ground journals, hex wrench flats, Hall trigger, 8 lobes & VVT/vernier 36T gear."""
    cam_gear = make_perforated_cam_gear(45.5, 36, 11.0, 12.2).translate((TIMING_X_MM, 0, 0))
    with BuildPart() as cam:
        with Locations((14.0, 0, 0)):
            Cylinder(12.4, 428.0, rotation=(0, 90, 0))
        # 5 ground bearing journals aligned to cylinder head cam bridges (0.55 mm radial clearance in R=13.6)
        for mx in (-192.0, -96.0, 0.0, 96.0, 192.0):
            with Locations((mx, 0, 0)):
                Cylinder(13.05, 15.5, rotation=(0, 90, 0))
        # 2 cast hex wrenching flats between cylinders 1-2 and 3-4
        for hx in (-72.0, 72.0):
            with BuildSketch(Plane.YZ.offset(hx)):
                RegularPolygon(14.5, 6)
            extrude(amount=6.0, both=True)
        # Rear 4-tooth Hall-effect cam-position reluctor wheel inside cam gallery (x = -168 mm)
        with Locations((-168.0, 0, 0)):
            Cylinder(15.5, 4.5, rotation=(0, 90, 0))
        for t_idx in range(4):
            ta = t_idx * (0.5 * math.pi)
            with Locations((-168.0, 16.5 * math.cos(ta), 16.5 * math.sin(ta))):
                Box(4.5, 4.5, 5.5 if t_idx > 0 else 9.0, rotation=(math.degrees(ta), 0, 0))
        # VVT hydraulic phaser rotor drum on IntakeCam front gear hub
        if is_intake:
            with Locations((TIMING_X_MM + 4.5, 0, 0)):
                Cylinder(25.5, 8.0, rotation=(0, 90, 0))
            for v_idx in range(5):
                va = v_idx * (2.0 * math.pi / 5.0) + 0.31
                with Locations((TIMING_X_MM + 9.2, 19.5 * math.cos(va), 19.5 * math.sin(va))):
                    Cylinder(2.4, 2.8, rotation=(0, 90, 0))
        for cx, cphase in zip(CYL_X_MM, FIRING_CAM_PHASES_RAD):
            phase = cphase + (1.65 if is_intake else -1.65)
            for dx in (-15.5, 15.5):
                lx = cx + dx
                with Locations((lx, 0, 0)):
                    Cylinder(16.5, 10.5, rotation=(0, 90, 0))
                ly = 10.5 * math.cos(phase)
                lz = 10.5 * math.sin(phase)
                with Locations((lx, ly, lz)):
                    Cylinder(9.2, 10.5, rotation=(0, 90, 0))
                with Locations((lx, ly * 0.5, lz * 0.5)):
                    Box(10.5, 19.0, 16.0, rotation=(math.degrees(phase), 0, 0))
    return cam.part + cam_gear


def build_single_valve_solid(is_intake: bool) -> Shape:
    """Single poppet valve w/ tulip fillet + helical valve spring + keeper collet retainer + DLC bucket."""
    sign = 1.0 if is_intake else -1.0
    ang = sign * VALVE_ANGLE_DEG
    head_r = 15.0 if is_intake else 12.8
    with BuildPart() as v:
        # Poppet head + smooth tulip cone transition + valve stem
        with Locations((0, 1.8, 0)):
            Cylinder(head_r, 3.2, rotation=(90, 0, 0))
        with Locations((0, 7.6, 0)):
            Cone(head_r - 0.6, 3.2, 8.8, rotation=(-90, 0, 0))
        with Locations((0, 45.0, 0)):
            Cylinder(3.1, 86.0, rotation=(90, 0, 0))
        # Valve-guide bronze stem seal & lower spring seat washer
        with Locations((0, 38.8, 0)):
            Cylinder(11.4, 2.2, rotation=(90, 0, 0))
            Cylinder(5.4, 7.0, rotation=(90, 0, 0))
        # Helical valve spring (6 turns from y=41 to y=75)
        with BuildLine():
            helix = Helix(
                pitch=34.0 / 6.0,
                height=34.0,
                radius=10.0,
                center=(0, 41.0, 0),
                direction=(0, 1, 0),
            )
        with BuildSketch(Plane(helix.position_at(0), z_dir=helix.tangent_at(0))):
            Circle(1.65)
        sweep()
        # Scalloped titanium spring retainer, split keeper collet & chamfered DLC bucket tappet
        with Locations((0, 77.2, 0)):
            Cone(9.2, 11.8, 4.2, rotation=(-90, 0, 0))
        with Locations((0, 79.8, 0)):
            Cylinder(5.2, 2.4, rotation=(90, 0, 0))
        with Locations((0, 84.6, 0)):
            Cylinder(12.6, 7.4, rotation=(90, 0, 0))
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

        # Central turbine shroud & CHRA mating flange + V-band clamp lug (strictly x <= -161.5)
        with Locations((turb_x, ty, tz)):
            Cylinder(29.0, 26.0, rotation=(0, 90, 0))
        with Locations((-164.0, ty, tz)):
            Cylinder(31.5, 5.0, rotation=(0, 90, 0))
        with Locations((-164.0, ty + 30.0, tz - 5.0)):
            Box(4.5, 6.5, 14.0)

        # Turbine inlet S-bend from ExhaustHeader V-band (-196.5, 74, -188) to volute mouth (-184, 108.1, tz+34.4)
        with Locations((-199.5, 74.0, -188.0)):
            Cylinder(31.5, 6.0, rotation=(0, 90, 0))
        # V-band clamp T-bolt trunnion lug fused into header-to-turbine V-band flange
        with Locations((-199.5, 104.0, -188.0)):
            Box(5.5, 7.5, 16.0)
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

        # Downpipe stub exiting -X from turbine (-197 .. -254) + V-band clamp lug
        with Locations((-199.0, ty, tz)):
            Cylinder(30.8, 5.5, rotation=(0, 90, 0))
        with Locations((-199.0, ty + 29.5, tz)):
            Box(5.0, 6.5, 15.0)
        with BuildLine():
            dp_sp = Spline((-197.0, ty, tz), (-224.0, ty - 8.0, tz), (-254.0, ty - 32.0, tz))
        with BuildSketch(Plane(dp_sp.position_at(0), z_dir=dp_sp.tangent_at(0))):
            Circle(24.5)
        sweep()
        with Locations((-254.0, ty - 32.0, tz)):
            Cylinder(30.0, 5.5, rotation=(0, 48, 0))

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

    # 2. Polished aluminum finned CHRA + ported-shroud compressor snail + lower charge elbow (x >= -161.0)
    with BuildPart() as comp:
        # Finned water-cooled CHRA center bearing housing (x = -161.0 .. -143.0)
        with Locations((chra_x, ty, tz)):
            Cylinder(22.5, 18.0, rotation=(0, 90, 0))
        for fx in (-158.0, -154.0, -150.0, -146.0):
            with Locations((fx, ty, tz)):
                Cylinder(25.8, 1.8, rotation=(0, 90, 0))
        # CHRA water-jacket hex banjo bosses (+Z inboard face only, leaving -Z clear for oil feed)
        with Locations((chra_x, ty + 4.0, tz + 24.5)):
            Cylinder(6.0, 6.0)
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

        # Compressor backplate + 6 clamp bolts, shroud & anti-surge ported intake bellmouth
        with Locations((-138.5, ty, tz)):
            Cylinder(34.5, 11.0, rotation=(0, 90, 0))
        for bi in range(6):
            ba = bi * (math.pi / 3.0) + 0.25
            with Locations((-144.8, ty + 30.0 * math.cos(ba), tz + 30.0 * math.sin(ba))):
                Cylinder(2.6, 3.0, rotation=(0, 90, 0))
        with Locations((-123.0, ty, tz)):
            Cylinder(29.8, 16.0, rotation=(0, 90, 0))
        with Locations((-114.5, ty, tz)):
            Cylinder(34.8, 5.0, rotation=(0, 90, 0))
        # 10 anti-surge ported-shroud slots machined into bellmouth ring
        for si in range(10):
            sa = si * (2.0 * math.pi / 10.0)
            with Locations((-114.2, ty + 28.6 * math.cos(sa), tz + 28.6 * math.sin(sa))):
                Box(6.0, 2.2, 5.2, rotation=(math.degrees(sa), 0, 0), mode=Mode.SUBTRACT)
        # Wastegate bracket mounting boss on top of compressor housing (top at y=129.0)
        with Locations((comp_x, 124.0, tz - 12.0)):
            Box(18.0, 10.0, 14.0)

        # Lower compressor charge elbow sweeping forward toward front intercooler + boost-reference barb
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
        with Locations((-102.0, 42.0, tz - 34.0)):
            Cylinder(3.4, 12.0, rotation=(45, 0, 0))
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
        for bz_off in (-5.5, 5.5):
            with Locations((comp_x + 2.8, 134.0, tz - 12.0 + bz_off)):
                Cylinder(2.3, 3.0, rotation=(0, 90, 0))
        # Diaphragm canister (crimped rolled seam + ribbed spring dome + rear cup + vacuum banjo barb)
        with Locations((-116.0, 158.0, tz - 12.0)):
            Cylinder(21.2, 3.8, rotation=(0, 90, 0))
        with Locations((-108.0, 158.0, tz - 12.0)):
            Cylinder(18.2, 14.0, rotation=(0, 90, 0))
        with Locations((-100.5, 158.0, tz - 12.0)):
            Cylinder(14.5, 3.0, rotation=(0, 90, 0))
        with Locations((-123.0, 158.0, tz - 12.0)):
            Cylinder(18.2, 12.0, rotation=(0, 90, 0))
        with Locations((-96.5, 158.0, tz - 12.0)):
            Cylinder(3.2, 10.0, rotation=(0, 90, 0))
        with Locations((-104.0, 177.5, tz - 12.0)):
            Cylinder(3.0, 8.0, rotation=(90, 0, 0))
        # Straight threaded actuator rod + hex jam nuts + U-clevis & pin
        with Locations((-156.0, 158.0, tz - 12.0)):
            Cylinder(2.5, 56.0, rotation=(0, 90, 0))
        for nx in (-156.0, -175.0):
            with BuildSketch(Plane(origin=(nx, 158.0, tz - 12.0), z_dir=(1, 0, 0))):
                RegularPolygon(4.5, 6)
            extrude(amount=3.2, both=True)
        with Locations((turb_x, 158.0, tz - 12.0)):
            Box(10.0, 9.0, 10.0)
            Box(8.0, 11.0, 4.2, mode=Mode.SUBTRACT)
            Cylinder(2.2, 13.0)
        # Wastegate crank arm down to 0.5mm above turbine boss (y=143.0..158.0)
        with Locations((turb_x, 150.5, tz - 12.0)):
            Box(3.8, 15.0, 8.2)

    # 4. Braided stainless AN-4 oil feed line + AN-10 lower oil return drain line & billet flanges
    with BuildPart() as oil_feed:
        with BuildLine():
            oil_sp = Spline(
                (-72.0, 24.0, -108.5),
                (-112.0, 20.0, -162.0),
                (chra_x, 26.0, tz + 46.0),
                (chra_x, 46.0, tz - 48.0),
                (chra_x, 94.0, tz - 46.0),
                (chra_x, 124.5, tz - 18.0),
                (chra_x, 117.6, tz),
            )
        with BuildSketch(Plane(oil_sp.position_at(0), z_dir=oil_sp.tangent_at(0))):
            Circle(3.0)
        sweep()
        with BuildSketch(Plane(origin=(-72.0, 24.0, -109.5), z_dir=(0, 0, -1))):
            RegularPolygon(5.6, 6)
        extrude(amount=3.0, both=True)
        with BuildSketch(Plane(origin=(chra_x, 117.6, tz), z_dir=(0, 1, 0))):
            RegularPolygon(5.6, 6)
        extrude(amount=2.4, both=True)

        # Lower CHRA oil return drain flange (clear of compressor volute x >= -149) -> crankcase boss
        with Locations((chra_x - 3.5, 43.2, tz)):
            Box(9.0, 3.4, 12.5)
        with BuildLine():
            dr_sp = Spline(
                (chra_x - 3.5, 41.4, tz),
                (-160.0, 4.0, -246.0),
                (-136.0, -34.0, -172.0),
                (-118.0, -54.0, -110.5),
            )
        with BuildSketch(Plane(dr_sp.position_at(0), z_dir=dr_sp.tangent_at(0))):
            Circle(5.0)
        sweep()
        with Locations((-118.0, -54.0, -110.0)):
            Box(22.0, 14.0, 4.0)

    # 5. TurboWheel: central shaft + 11-blade Inconel turbine wheel + 6+6-blade billet compressor impeller
    with BuildPart() as wheel:
        with Locations((-156.0, ty, tz)):
            Cylinder(4.6, 68.0, rotation=(0, 90, 0))
        # Compressor locknut (12-point dynamic balanced nut)
        with BuildSketch(Plane(origin=(-119.5, ty, tz), z_dir=(1, 0, 0))):
            RegularPolygon(5.2, 12)
        extrude(amount=2.8, both=True)

        # Turbine hub, scalloped backdisk & 11 compound-angled Inconel blades (strictly inside r=24.5 bore)
        with Locations((turb_x + 5.5, ty, tz)):
            Cylinder(19.5, 2.4, rotation=(0, 90, 0))
        with Locations((turb_x, ty, tz)):
            Cone(15.2, 5.2, 15.0, rotation=(0, -90, 0))
        for i in range(11):
            ang = i * (2.0 * math.pi / 11.0)
            by = ty + 12.6 * math.cos(ang)
            bz = tz + 12.6 * math.sin(ang)
            with Locations((turb_x - 1.0, by, bz)):
                Box(11.4, 13.0, 1.15, rotation=(math.degrees(ang), 28.0, 0))

        # Compressor hub, backdisk & 6 main + 6 splitter blades (strictly inside r=25.2 bore)
        with Locations((comp_x - 6.2, ty, tz)):
            Cylinder(21.2, 2.2, rotation=(0, 90, 0))
        with Locations((comp_x, ty, tz)):
            Cone(16.8, 5.2, 16.0, rotation=(0, 90, 0))
        for i in range(6):
            ang = i * (math.pi / 3.0)
            by = ty + 13.0 * math.cos(ang)
            bz = tz + 13.0 * math.sin(ang)
            with Locations((comp_x + 1.0, by, bz)):
                Box(12.2, 13.4, 1.15, rotation=(math.degrees(ang), -32.0, 0))
            ang_s = ang + math.pi / 6.0
            sy = ty + 13.4 * math.cos(ang_s)
            sz = tz + 13.4 * math.sin(ang_s)
            with Locations((comp_x - 2.2, sy, sz)):
                Box(8.2, 11.8, 1.05, rotation=(math.degrees(ang_s), -32.0, 0))

    return turb.part, comp.part, wg.part, oil_feed.part, wheel.part
