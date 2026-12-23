"""Assemble the 6-speed manual gearbox, propshaft and final drive; export STEP, GLB and runtime metadata.

Run ``python cad/build_gearbox.py`` (``--no-audit`` skips the pairwise interference check).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from assembly_build import build_nodes, report_audit, write_assembly  # noqa: E402
from export_utils import NodeSpec, audit_nodes_in_memory  # noqa: E402
from gear_params import *  # noqa: E402,F403

BUILDERS = [
    ("gear_train", "shaft_nodes"),
    ("driveline_diff", "final_drive_nodes"),
    ("gearbox_case", "case_nodes"),
    ("gear_train", "synchro_nodes"),
    ("gearbox_case", "actuator_nodes"),
    ("driveline_diff", "driveshaft_nodes"),
    ("driveline_diff", "diff_case_nodes"),
]
HARDWARE = {"zincPlated", "blackOxide", "matteCarbonRubber", "glassNylon", "mlsGasket", "bronzeGuide", "springSteel"}
# Rotating or sliding parts: an overlap with them is a design error, never a press fit
MOVING = (
    "InputShaft", "CounterShaft", "CounterGear", "OutputShaft", "MainGear", "BlockerRings", "Synchro",
    "Driveshaft", "DiffPinion", "DiffRingCarrier",
)


def runtime_metadata() -> dict:
    """Ratios, stations and section planes used by the R3F gearbox (scene metres unless noted)."""
    scene = lambda mm: round(mm * 1e-3 * DISPLAY_SCALE, 6)  # noqa: E731
    far = 1.0
    front = [-far, -far, CUT_Z * 1e-3, far, far, far]
    gears = []
    for spec in GEAR_SPECS:
        module = module_of(spec["zMain"], spec["zCounter"])
        gears.append({
            "gear": spec["gear"], "xMm": spec["x"], "xSceneM": scene(spec["x"]),
            "zMain": spec["zMain"], "zCounter": spec["zCounter"],
            "rMainMm": round(module * spec["zMain"] / 2, 3), "rCounterMm": round(module * spec["zCounter"] / 2, 3),
            "effectiveRatio": round(PRIMARY[1] / PRIMARY[0] * spec["zMain"] / spec["zCounter"], 4),
            "targetRatio": spec["targetRatio"],
        })
    slide = scene(SYNCHRO_SLIDE)
    return {
        "displayScale": DISPLAY_SCALE,
        "centerDistMm": CENTER_DIST,
        "centerDistSceneM": scene(CENTER_DIST),
        "helixDeg": HELIX_DEG,
        "primaryRatio": PRIMARY[1] / PRIMARY[0],
        "finalDriveRatio": FINAL_DRIVE[1] / FINAL_DRIVE[0],
        "driveshaftCenterX_Mm": DRIVESHAFT_X,
        "driveshaftSceneOffsetX_M": scene(DRIVESHAFT_X),
        "diffCenterX_Mm": DIFF_X,
        "diffSceneOffsetX_M": scene(DIFF_X),
        "synchroSlideMm": SYNCHRO_SLIDE,
        "synchroSlideSceneM": slide,
        "synchroOffsetsM": {str(g): slide if g % 2 else -slide for g in range(1, 7)},
        "gears": gears,
        "sections": {"GearboxHousing": front, "DiffHousing": front},
    }


def build_and_export(audit: bool = True) -> dict:
    """Build every group, audit all pairs and write the artefacts."""
    nodes, meshes = build_nodes(BUILDERS)
    report: dict = {}
    if audit:
        report = audit_nodes_in_memory(nodes, workers=4, hardware=HARDWARE, moving=MOVING)
        report_audit("gearbox", report)
    write_assembly(nodes, meshes, "gearbox-diff", "gearbox_meta.json", "gearbox", runtime_metadata())
    return report


if __name__ == "__main__":
    build_and_export(audit="--no-audit" not in sys.argv)
