"""Assemble the 48-slot / 8-pole IPMSM traction motor with its SiC inverter; export STEP, GLB and runtime metadata.

Run ``python cad/build_ev_motor.py`` (``--no-audit`` skips the pairwise interference check).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from assembly_build import build_nodes, report_audit, write_assembly  # noqa: E402
from ev_housing import CABLE_CUT_Z, HOUSING_CUT_Y, INV_RIM  # noqa: E402
from ev_params import *  # noqa: E402,F403
from export_utils import audit_nodes_in_memory  # noqa: E402

BUILDERS = [
    ("ev_machine", "hairpin_nodes"),
    ("ev_housing", "housing_nodes"),
    ("ev_machine", "rotor_nodes"),
    ("ev_machine", "stator_nodes"),
    ("ev_housing", "cover_nodes"),
    ("ev_housing", "inverter_nodes"),
    ("ev_housing", "cable_nodes"),
]
HARDWARE = {
    "zincPlated", "blackOxide", "matteCarbonRubber", "glassNylon", "warmBrass", "groundSteel", "bronzeGuide",
    "slotInsulation", "signalYellow",
}
MOVING = ("Rotor", "RotorMagnets")


def runtime_metadata() -> dict:
    """Machine constants and section planes used by the R3F scene."""
    far = 1.0
    opening = [-far, HOUSING_CUT_Y * 1e-3, CUT * 1e-3, far, (INVERTER_FLOOR - 14.0) * 1e-3, far]
    quarter = [-far, CUT * 1e-3, CUT * 1e-3, far, far, far]
    return {
        "displayScale": DISPLAY_SCALE,
        "statorOdMm": STATOR_OD_R * 2,
        "statorBoreMm": STATOR_BORE_R * 2,
        "rotorOdMm": ROTOR_R * 2,
        "airGapMm": AIR_GAP,
        "stackLengthMm": STACK_HALF * 2,
        "poleCount": POLES,
        "slotCount": SLOTS,
        "conductorsPerSlot": LAYERS,
        "sections": {
            "EvMotor": opening,
            "EvEndShield": opening,
            "StatorCore": quarter,
            "CopperHairpins": quarter,
            "HvCables": [-far, -far, CABLE_CUT_Z * 1e-3, far, far, far],
            "InverterCover": [-far, (INV_RIM + 14.0) * 1e-3, -0.074, far, far, far],
        },
    }


def build_and_export(audit: bool = True) -> dict:
    """Build every group, audit all pairs and write the artefacts."""
    nodes, meshes = build_nodes(BUILDERS)
    report: dict = {}
    if audit:
        report = audit_nodes_in_memory(nodes, workers=4, hardware=HARDWARE, moving=MOVING)
        report_audit("ev", report)
    write_assembly(nodes, meshes, "ev-motor", "ev_meta.json", "ev", runtime_metadata())
    return report


if __name__ == "__main__":
    build_and_export(audit="--no-audit" not in sys.argv)
