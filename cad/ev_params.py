"""Shared dimensions of the traction motor (mm). Crank/rotor axis = X, +X = vehicle front, gearbox on -X."""
from __future__ import annotations

import math

from build123d import Axis  # noqa: F401

from cad_helpers import *  # noqa: F401,F403
from gear_params import ring_points  # noqa: F401

DISPLAY_SCALE = 2.65
POLES, SLOTS, LAYERS = 8, 48, 8
SLOT_DEG = 360.0 / SLOTS
STACK_HALF = 102.0
STATOR_OD_R, STATOR_BORE_R = 125.5, 80.5
AIR_GAP = 0.8
ROTOR_R = STATOR_BORE_R - AIR_GAP
ROTOR_SEG = 67.0  # length of each of the three skewed rotor packs
SKEW_DEG = SLOT_DEG / 3.0
# Rectangular hairpin wire, eight layers per slot
WIRE_T, WIRE_W = 1.73, 4.0
LAYER_PITCH = 2.0
SLOT_W = 4.7
SLOT_R0 = STATOR_BORE_R + 2.4
SLOT_R1 = SLOT_R0 + LAYERS * LAYER_PITCH + 0.8
LEAD_X = -150.0
PHASE_Z = (-34.0, 0.0, 34.0)
INVERTER_FLOOR = 150.0
CUT = 2.0  # museum section planes y = z = CUT

X = (1.0, 0.0, 0.0)
Y = (0.0, 1.0, 0.0)
Z = (0.0, 0.0, 1.0)


def layer_radius(layer: int) -> float:
    """Mean radius of a conductor layer (0 = air-gap side)."""
    return SLOT_R0 + 0.4 + LAYER_PITCH * (layer + 0.5)
