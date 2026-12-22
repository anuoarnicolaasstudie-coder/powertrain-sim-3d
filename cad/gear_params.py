"""Shared dimensions of the 6-speed coaxial manual gearbox, driveshaft and final drive (mm).

Local origin = mainshaft axis, scene scale 2.0, placed at x = +0.55 m, y = POWERTRAIN_Y:
  bellhousing face +328 -> engine rear plane, propshaft centre -550, axle centre -1150.
"""
from __future__ import annotations

import math

from cad_helpers import *  # noqa: F401,F403

DISPLAY_SCALE = 2.0
CENTER_DIST = 128.0
DRIVESHAFT_X = -550.0
DIFF_X = -1150.0
SYNCHRO_SLIDE = 8.5
BELL_X = 328.0
# Engine flange: bolt circle 150 mm at engine scale 2.65 -> 198.75 mm here, 10 bolts from +Y
BELL_BOLT_R = 198.75
BELL_BOLTS = 10

X_FRONT_BEARING = 214.0
X_INPUT_MESH = 180.0
X_REAR_BEARING = -162.0
SYNCHRO_X = {"12": 102.0, "34": 0.0, "56": -102.0}
RAIL_Y = 116.0
RAIL_Z = {"12": 30.0, "34": 0.0, "56": -30.0}

GEAR_W = 20.0
HELIX_DEG = 27.0  # all countershaft gears right-hand so the input and output thrusts oppose
PRIMARY = (24, 36)
FINAL_DRIVE = (10, 41)
# Tooth counts matching the src/presets/ice-2l-na.json ratios with the 1.5:1 primary pair
GEAR_SPECS = [
    {"gear": 1, "x": 136.0, "zMain": 41, "zCounter": 17, "targetRatio": 3.62},
    {"gear": 2, "x": 68.0, "zMain": 35, "zCounter": 24, "targetRatio": 2.19},
    {"gear": 3, "x": 34.0, "zMain": 31, "zCounter": 30, "targetRatio": 1.54},
    {"gear": 4, "x": -34.0, "zMain": 29, "zCounter": 36, "targetRatio": 1.21},
    {"gear": 5, "x": -68.0, "zMain": 26, "zCounter": 39, "targetRatio": 1.00},
    {"gear": 6, "x": -136.0, "zMain": 24, "zCounter": 44, "targetRatio": 0.82},
]

X = (1.0, 0.0, 0.0)
Y = (0.0, 1.0, 0.0)
Z = (0.0, 0.0, 1.0)
CUT_Z = 3.0  # museum section plane just off the shaft centre plane


def module_of(z_a: int, z_b: int) -> float:
    """Transverse module that puts a gear pair exactly on the shaft centre distance."""
    return 2.0 * CENTER_DIST / (z_a + z_b)


def ring_points(n: int, r: float, x: float, phase: float = 0.0, y: float = 0.0, z: float = 0.0) -> list[tuple]:
    """n points on a circle in the plane x = const."""
    return [(x, y + r * math.cos(phase + 2 * math.pi * i / n), z + r * math.sin(phase + 2 * math.pi * i / n)) for i in range(n)]
