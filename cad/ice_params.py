"""Master dimensions (mm) and kinematic laws for the 2.0 L DOHC 16V inline-4.

Bore, stroke and rod length match ``src/presets/ice-2l-*.json``. Everything else is sized to production
86 x 86 mm "square" 2.0 L engines: 22 mm wrist pin, ~32 mm compression height, 33/28.5 mm valves on
5.5 mm stems, ~100 mm valve length, direct-acting bucket tappets and a 9.525 mm pitch bush chain.

Axes: +X engine front (timing end), +Y up, +Z intake side. The crank turns clockwise seen from the
front (SAE J824), i.e. by ``-theta`` about +X.
"""
from __future__ import annotations

import math

from cad_helpers import LoopPath

BORE_MM = 86.0
STROKE_MM = 86.0
CRANK_R_MM = STROKE_MM / 2
CONROD_L_MM = 144.0
BORE_PITCH_MM = 96.0
# Cylinder 1 sits at the timing end, as on production engines.
CYL_X_MM = [144.0, 48.0, -48.0, -144.0]
MAIN_X_MM = [192.0, 96.0, 0.0, -96.0, -192.0]
CYL_PHASES_DEG = [0.0, 180.0, 180.0, 0.0]
# Crank angle (deg) at which each cylinder fires: order 1-3-4-2
FIRING_DEG = [0.0, 540.0, 180.0, 360.0]

# --- bottom end
MAIN_R = 28.0
PIN_R = 24.5
SNOUT_R = 17.0
DAMPER_NOSE_R = 24.0
MAIN_HALF_W = 14.0
PIN_HALF_W = 13.5
CW_R = 70.0
COMP_HEIGHT_MM = 32.0
WRIST_PIN_R = 11.0
DECK_Y_MM = 219.0
HEAD_Y0 = 219.8  # 0.8 mm multi-layer-steel gasket

# --- valvetrain
VALVE_ANGLE_DEG = 18.0
_VA = math.radians(VALVE_ANGLE_DEG)
VALVE_SEAT_Y_MM = 228.0
VALVE_SEAT_Z_MM = 20.0
VALVE_DX = 17.6
INTAKE_HEAD_R = 16.5
EXHAUST_HEAD_R = 14.25
STEM_R = 2.75
VALVE_LEN = 98.0
BUCKET_R = 16.0
BUCKET_TOP_L = 101.0  # along the valve axis from the seat plane
VALVE_LASH = 0.25
CAM_BASE_R = 17.0
CAM_L = BUCKET_TOP_L + VALVE_LASH + CAM_BASE_R
CAM_Y_MM = VALVE_SEAT_Y_MM + CAM_L * math.cos(_VA)
CAM_Z_MM = VALVE_SEAT_Z_MM + CAM_L * math.sin(_VA)
CAM_JOURNAL_R = 13.0

# Polynomial lift law s(x) = L (1 + c2 x^2 + cp x^p + cq x^q), x = cam angle from the nose / half duration
MAX_LIFT = 9.5
CAM_HALF_DUR_DEG = 70.0  # cam degrees: 280 crank deg seat-to-seat, ~236 deg at 1 mm
CAM_P, CAM_Q = 8, 10
CAM_C2 = -CAM_P * CAM_Q / ((CAM_P - 2) * (CAM_Q - 2))
CAM_CP = 2 * CAM_Q / ((CAM_P - 2) * (CAM_Q - CAM_P))
CAM_CQ = -2 * CAM_P / ((CAM_Q - 2) * (CAM_Q - CAM_P))
INTAKE_CENTRE_DEG = 468.0  # crank deg after firing TDC (108 deg ATDC overlap)
EXHAUST_CENTRE_DEG = 252.0  # 108 deg BTDC overlap

# --- timing drive (3/8 in = 9.525 mm pitch bush chain, 15T crank / 30T cams)
CHAIN_PITCH = 9.525
CRANK_TEETH, CAM_TEETH = 15, 30
CRANK_SPROCKET_R = CHAIN_PITCH / (2 * math.sin(math.pi / CRANK_TEETH))
CAM_SPROCKET_R = CHAIN_PITCH / (2 * math.sin(math.pi / CAM_TEETH))
TIMING_X_MM = 216.0
CHAIN_LINKS = 108
GUIDE_R = 220.0

# --- front accessory drive / rear
BELT_X_MM = 250.0
# Poly-V accessory drive in the (y, z) plane: centre + pitch radius (negative = back-side idler)
WATER_PUMP = (122.0, 0.0, 46.0)
IDLER_IN = (78.0, 97.0, -30.0)
AC_COMP = (-2.0, 166.0, 55.0)
TENSIONER = (-76.0, 94.0, -33.0)
CRANK_PULLEY = (0.0, 0.0, 77.5)
ALTERNATOR = (22.0, -166.0, 28.0)
IDLER_EX = (80.0, -98.0, -30.0)
# Counter-clockwise in (y, z): pump -> +Z idler -> A/C -> tensioner -> crank -> alternator -> -Z idler
BELT_LOOP = [WATER_PUMP, IDLER_IN, AC_COMP, TENSIONER, CRANK_PULLEY, ALTERNATOR, IDLER_EX]
BELT_IN, BELT_OUT = -1.5, 2.6  # belt faces relative to the pitch line
FLYWHEEL_X_MM = -227.0
STARTER_YZ = (0.0, 147.4)  # 10T pinion on the 132T ring gear, between two bellhousing bolts
TURBO_PIVOT_MM = (-6.0, 176.0, -190.0)
TB_CENTER_MM = (214.0, 245.0, 198.0)
DISPLAY_SCALE = 2.65

# --- museum section: quarter over cylinder 1 and half of cylinder 2, intake side
CUT_X = CYL_X_MM[1] - VALVE_DX
CUT_Z = 0.0


def cam_lift(phi_deg: float) -> tuple[float, float, float]:
    """Lift (mm) and its first/second derivatives per radian of cam angle, ``phi`` from the nose."""
    x = abs(phi_deg) / CAM_HALF_DUR_DEG
    if x >= 1.0:
        return 0.0, 0.0, 0.0
    h = math.radians(CAM_HALF_DUR_DEG)
    s = MAX_LIFT * (1 + CAM_C2 * x**2 + CAM_CP * x**CAM_P + CAM_CQ * x**CAM_Q)
    d = MAX_LIFT / h * (2 * CAM_C2 * x + CAM_P * CAM_CP * x ** (CAM_P - 1) + CAM_Q * CAM_CQ * x ** (CAM_Q - 1))
    dd = MAX_LIFT / h**2 * (
        2 * CAM_C2
        + CAM_P * (CAM_P - 1) * CAM_CP * x ** (CAM_P - 2)
        + CAM_Q * (CAM_Q - 1) * CAM_CQ * x ** (CAM_Q - 2)
    )
    return s, math.copysign(d, d * (1 if phi_deg >= 0 else -1)), dd


def pose_lift(cyl: int, intake: bool) -> float:
    """Valve lift (mm) of a cylinder with the crank at 0 deg, the pose of the STEP assembly."""
    centre = INTAKE_CENTRE_DEG if intake else EXHAUST_CENTRE_DEG
    phi = ((-FIRING_DEG[cyl] - centre) / 2 + 180.0) % 360.0 - 180.0
    return round(cam_lift(phi)[0], 4) if abs(phi) < CAM_HALF_DUR_DEG else 0.0


def lobe_nose_deg(cyl: int, intake: bool) -> float:
    """Lobe-nose direction at theta = 0, measured from +Y toward +Z.

    The cam turns by -theta/2, so the nose must reach the tappet axis when the cylinder is at its
    intake/exhaust centreline.
    """
    toward_tappet = 180.0 + (VALVE_ANGLE_DEG if intake else -VALVE_ANGLE_DEG)
    centre = INTAKE_CENTRE_DEG if intake else EXHAUST_CENTRE_DEG
    return (toward_tappet + (FIRING_DEG[cyl] + centre) / 2) % 360.0


def timing_path() -> LoopPath:
    """Chain pitch line: crank -> exhaust cam -> intake cam -> tensioner blade, closed on CHAIN_LINKS pitches."""
    target = CHAIN_LINKS * CHAIN_PITCH
    lo, hi = 0.05, 40.0
    # Slack-side tangent line between the intake sprocket and the crank sprocket
    straight = LoopPath([
        (0.0, 0.0, CRANK_SPROCKET_R),
        (CAM_Y_MM, -CAM_Z_MM, CAM_SPROCKET_R),
        (CAM_Y_MM, CAM_Z_MM, CAM_SPROCKET_R),
    ])
    _, p0, p1, heading = straight.segments[-1]
    mid_y, mid_z = p0[0] * 0.45 + p1[0] * 0.55, p0[1] * 0.45 + p1[1] * 0.55
    ny, nz = math.sin(heading), -math.cos(heading)  # right normal = outside of the CCW loop

    def make(push: float) -> LoopPath:
        reach = GUIDE_R - push
        return LoopPath([
            (0.0, 0.0, CRANK_SPROCKET_R),
            (CAM_Y_MM, -CAM_Z_MM, CAM_SPROCKET_R),
            (CAM_Y_MM, CAM_Z_MM, CAM_SPROCKET_R),
            (mid_y + ny * reach, mid_z + nz * reach, -GUIDE_R),
        ])

    for _ in range(60):
        mid = (lo + hi) / 2
        if make(mid).length < target:
            lo = mid
        else:
            hi = mid
    return make((lo + hi) / 2)


def valve_axis_point(l_mm: float, intake: bool, x: float = 0.0, off: float = 0.0) -> tuple[float, float, float]:
    """Point ``l_mm`` along the valve axis from the seat (``off`` = in-plane offset toward the bore wall)."""
    s = 1.0 if intake else -1.0
    y = VALVE_SEAT_Y_MM + l_mm * math.cos(_VA) - off * math.sin(_VA)
    z = VALVE_SEAT_Z_MM + l_mm * math.sin(_VA) + off * math.cos(_VA)
    return x, y, s * z


def valve_dir(intake: bool) -> tuple[float, float, float]:
    """Unit vector up the valve stem."""
    return 0.0, math.cos(_VA), math.sin(_VA) * (1.0 if intake else -1.0)
