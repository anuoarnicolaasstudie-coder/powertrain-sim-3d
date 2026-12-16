"""Parametric Build123d B-Rep sub-parts for the 2.0L DOHC 16-Valve Inline-4 engine."""
from __future__ import annotations

import math
from build123d import (
    Axis,
    Box,
    BuildLine,
    BuildPart,
    BuildSketch,
    Circle,
    Cylinder,
    Locations,
    Mode,
    Plane,
    Polyline,
    Rectangle,
    Shape,
    extrude,
    make_face,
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
DISPLAY_SCALE = 2.65


def make_spur_gear_solid(
    pitch_r: float,
    teeth: int,
    thickness: float,
    bore_r: float,
) -> Shape:
    """Create a genuine extruded toothed spur gear solid with axis along X centered at origin."""
    addendum = (2.0 * math.pi * pitch_r / teeth) * 0.25
    dedendum = (2.0 * math.pi * pitch_r / teeth) * 0.36
    outer_r = pitch_r + addendum
    root_r = max(bore_r + 3.0, pitch_r - dedendum)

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


def build_crankshaft() -> list[Shape]:
    """Monolithic forged 4-throw flat-plane crankshaft with 5 main journals, counterweights, and snout."""
    with BuildPart() as crank:
        for mx in (-192.0, -96.0, 0.0, 96.0, 192.0):
            with Locations((mx, 0, 0)):
                Cylinder(26.0, 32.0, rotation=(0, 90, 0))
        with Locations((-209.0, 0, 0)):
            Cylinder(42.0, 14.0, rotation=(0, 90, 0))
        # Snout extends cleanly through front crank sprocket at TIMING_X_MM = 223 mm
        with Locations((219.0, 0, 0)):
            Cylinder(19.0, 26.0, rotation=(0, 90, 0))
        for cx, phase in zip(CYL_X_MM, CYL_PHASES_RAD):
            py = CRANK_R_MM * math.cos(phase)
            pz = CRANK_R_MM * math.sin(phase)
            for wx in (cx - 28.0, cx + 28.0):
                with BuildSketch(Plane.YZ.offset(wx)):
                    with Locations((py, pz)):
                        Circle(28.0)
                    with Locations((-py * 0.82, -pz * 0.82)):
                        Circle(36.0)
                    Rectangle(70.0, 48.0)
                extrude(amount=8.0, both=True)
            with Locations((cx, py, pz)):
                Cylinder(24.0, 44.0, rotation=(0, 90, 0))
    return [crank.part]


def build_flywheel() -> list[Shape]:
    """Unified billet flywheel + 48T ring gear, and rear clutch diaphragm cover."""
    ring_gear = make_spur_gear_solid(136.0, 48, 12.0, 118.0).translate((FLYWHEEL_X_MM, 0, 0))
    with BuildPart() as disc:
        with Locations((FLYWHEEL_X_MM, 0, 0)):
            Cylinder(132.0, 14.0, rotation=(0, 90, 0))
        with Locations((FLYWHEEL_X_MM - 5.0, 0, 0)):
            Cylinder(42.0, 10.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    unified_flywheel = disc.part + ring_gear
    with BuildPart() as clutch:
        with Locations((FLYWHEEL_X_MM - 17.0, 0, 0)):
            Cylinder(102.0, 16.0, rotation=(0, 90, 0))
        with Locations((FLYWHEEL_X_MM - 20.0, 0, 0)):
            Cylinder(54.0, 14.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    return [unified_flywheel, clutch.part]


def build_piston_at_origin() -> tuple[Shape, Shape]:
    """Fresh forged 3-ring slipper piston (wrist pin y=0) with hollow con-rod pocket + steel pin."""
    with BuildPart() as piston:
        with Locations((0, 15.0, 0)):
            Cylinder(42.2, 32.0, rotation=(90, 0, 0))
        for sz in (-27.0, 27.0):
            with Locations((0, -8.0, sz)):
                Box(46.0, 22.0, 16.0)
        for gy in (25.5, 20.5, 15.5):
            with Locations((0, gy, 0)):
                Cylinder(42.6, 2.0, rotation=(90, 0, 0))
        # Cut con-rod small-end clearance & wrist-pin bore AFTER adding ring lands
        with Locations((0, 1.0, 0)):
            Box(25.0, 38.0, 40.0, mode=Mode.SUBTRACT)
        Cylinder(11.0, 86.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for vx in (-15.0, 15.0):
            for vz in (-15.5, 15.5):
                with Locations((vx, 30.2, vz)):
                    Cylinder(12.2, 3.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)

    with BuildPart() as pin:
        Cylinder(10.2, 70.0, rotation=(0, 90, 0))
    return piston.part, pin.part


def build_conrod_at_origin() -> Shape:
    """Fresh H-beam forged connecting rod centered at midpoint (-L/2 big-end, +L/2 small-end)."""
    half_l = CONROD_L_MM * 0.5  # 72.0 mm
    with BuildPart() as rod:
        with Locations((0, -half_l, 0)):
            Cylinder(34.0, 22.0, rotation=(0, 90, 0))
        with Locations((0, half_l, 0)):
            Cylinder(17.0, 19.0, rotation=(0, 90, 0))
        with BuildSketch(Plane.YZ):
            Rectangle(CONROD_L_MM - 28.0, 22.0)
        extrude(amount=9.5, both=True)
        for sx in (-7.0, 7.0):
            with Locations((sx, 4.0, 0)):
                Box(4.0, CONROD_L_MM - 64.0, 11.0, mode=Mode.SUBTRACT)
        for bz in (-34.0, 34.0):
            with Locations((0, -half_l - 2.0, bz)):
                Cylinder(5.5, 28.0, rotation=(90, 0, 0))
        with Locations((0, -half_l, 0)):
            Cylinder(24.6, 30.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((0, half_l, 0)):
            Cylinder(11.0, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    return rod.part


def build_camshaft(is_intake: bool) -> Shape:
    """Monolithic DOHC camshaft centered at origin (0,0,0) with 8 cam lobes + front 24T sprocket."""
    cam_gear = make_spur_gear_solid(42.0, 24, 12.0, 11.0).translate((TIMING_X_MM, 0, 0))
    with BuildPart() as cam:
        Cylinder(13.0, 444.0, rotation=(0, 90, 0))
        for cx, cphase in zip(CYL_X_MM, FIRING_CAM_PHASES_RAD):
            phase = cphase + (1.65 if is_intake else -1.65)
            for dx in (-15.5, 15.5):
                lx = cx + dx
                with Locations((lx, 0, 0)):
                    Cylinder(17.5, 10.0, rotation=(0, 90, 0))
                ly = 9.0 * math.cos(phase)
                lz = 9.0 * math.sin(phase)
                with Locations((lx, ly, lz)):
                    Cylinder(10.0, 10.0, rotation=(0, 90, 0))
    return cam.part + cam_gear


def build_valve_pair_solids(is_intake: bool) -> list[Shape]:
    """Fresh monolithic dual poppet valves + spring retainers pivoted at valve seat origin (0,0,0)."""
    sign = 1.0 if is_intake else -1.0
    ang = sign * VALVE_ANGLE_DEG
    parts: list[Shape] = []
    for vx in (-15.5, 15.5):
        with BuildPart() as v:
            with Locations((vx, 2.0, 0)):
                Cylinder(15.0 if is_intake else 12.8, 3.8, rotation=(90, 0, 0))
            with Locations((vx, 45.0, 0)):
                Cylinder(3.1, 86.0, rotation=(90, 0, 0))
            for sy in (48.0, 56.0, 64.0, 72.0):
                with Locations((vx, sy, 0)):
                    Cylinder(10.2, 3.2, rotation=(90, 0, 0))
            with Locations((vx, 82.0, 0)):
                Cylinder(11.2, 5.0, rotation=(90, 0, 0))
        parts.append(v.part.rotate(Axis.X, ang))
    return parts
