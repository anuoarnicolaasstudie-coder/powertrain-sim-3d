"""Assemble the 2.0 L DOHC 16V inline-4 (NA + turbo variants) and export STEP, GLB and runtime metadata.

Run ``python cad/build_ice_i4.py`` (``--no-audit`` skips the pairwise interference check).
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from assembly_build import build_nodes, report_audit, write_assembly  # noqa: E402
from export_utils import NodeSpec, audit_nodes_in_memory  # noqa: E402
from ice_params import *  # noqa: E402,F403

BUILDERS = [
    ("ice_castings", "head_nodes"),
    ("ice_breathing", "intake_nodes"),
    ("ice_breathing", "turbo_nodes"),
    ("ice_ancillaries", "accessory_nodes"),
    ("ice_castings", "block_nodes"),
    ("ice_rotating", "crank_nodes"),
    ("ice_rotating", "camshaft_nodes"),
    ("ice_rotating", "flywheel_nodes"),
    ("ice_rotating", "piston_rod_nodes"),
    ("ice_rotating", "valvetrain_nodes"),
    ("ice_castings", "valve_cover_nodes"),
    ("ice_castings", "timing_cover_nodes"),
    ("ice_castings", "oil_pan_nodes"),
    ("ice_ancillaries", "timing_nodes"),
    ("ice_ancillaries", "ignition_nodes"),
    ("ice_breathing", "header_nodes"),
]
# Alternative parts that never coexist on one engine (audited separately against the common assembly)
NA_ONLY = {"ExhaustHeader"}
HARDWARE = {
    "zincPlated", "zincYellow", "blackOxide", "groundSteel", "forgedSteel", "matteCarbonRubber", "bearingOverlay",
    "bronzeGuide", "mlsGasket", "glassNylon", "satinBlack", "warmBrass", "springSteel", "signalYellow", "machinedAluminum",
}
# Nodes that move against the rest: any overlap with them is a design error, never a fit
MOVING = (
    "Crankshaft", "Piston", "ConRod", "Flywheel", "IntakeCam", "ExhaustCam", "Valve_", "ValveSpring", "Pulley",
    "TurboWheel", "ThrottlePlate", "TimingChain",
)
TURBO_ONLY = {"TurboManifold", "TurboHousing", "TurboCompressor", "TurboWastegate", "TurboOilFeed", "TurboWheel"}


def audit_variant(nodes: list[NodeSpec], focus: set[str] | None) -> dict:
    """Seat the hardware of one engine variant and test every remaining pair."""
    return audit_nodes_in_memory(nodes, focus=focus, workers=4, hardware=HARDWARE, moving=MOVING)


def section_regions() -> dict[str, list[float]]:
    """Removed region of every ``*_Section`` twin: [x0, y0, z0, x1, y1, z1] in metres (node space = engine space)."""
    far = 1.0
    quarter = [CUT_X * 1e-3, -far, CUT_Z * 1e-3, far, far, far]
    half = [-far, -far, CUT_Z * 1e-3, far, far, far]
    turbo = [-far, TURBO_PIVOT_MM[1] * 1e-3, -far, far, far, TURBO_PIVOT_MM[2] * 1e-3]
    regions = {name: quarter for name in (
        "Block", "CylinderHead", "HeadGasket", "CamCaps", "ValveCover", "OilPan", "IntakeManifold")}
    return regions | {"ThrottlePlate": [-far, -far, -far, far, far, far], "TimingCover": half, "TurboHousing": turbo, "TurboCompressor": turbo}


def runtime_metadata() -> dict:
    """Kinematic constants shared with ``src/physics/valvetrain.ts`` and the R3F scene (SI units)."""
    chain = timing_path()
    crank_r = CRANK_PULLEY[2]

    def segments(path: LoopPath) -> list[dict]:
        out = []
        for seg in path.segments:
            if path.seg_len(seg) < 1e-4:
                continue
            if seg[0] == "line":
                out.append({"y0": seg[1][0], "z0": seg[1][1], "heading": seg[3], "length": path.seg_len(seg)})
            else:
                _, y, z, r, a0, turn = seg
                out.append({"y": y, "z": z, "r": r, "heading": a0, "turn": turn, "length": path.seg_len(seg)})
        for item in out:
            for key in ("y0", "z0", "y", "z", "r", "length"):
                if key in item:
                    item[key] = round(item[key] * 1e-3, 7)
            for key in ("heading", "turn"):
                if key in item:
                    item[key] = round(item[key], 7)
        return out

    return {
        "displayScale": DISPLAY_SCALE,
        "boreM": BORE_MM * 1e-3,
        "strokeM": STROKE_MM * 1e-3,
        "crankRadiusM": CRANK_R_MM * 1e-3,
        "rodLengthM": CONROD_L_MM * 1e-3,
        "compressionHeightM": COMP_HEIGHT_MM * 1e-3,
        "deckY_M": DECK_Y_MM * 1e-3,
        "cylX_M": [round(x * 1e-3, 6) for x in CYL_X_MM],
        "crankPhasesRad": [round(math.radians(p), 7) for p in CYL_PHASES_DEG],
        "firingOffsetsRad": [round(math.radians(p), 7) for p in FIRING_DEG],
        "camY_M": round(CAM_Y_MM * 1e-3, 7),
        "intakeCamZ_M": round(CAM_Z_MM * 1e-3, 7),
        "exhaustCamZ_M": round(-CAM_Z_MM * 1e-3, 7),
        "valveSeatY_M": VALVE_SEAT_Y_MM * 1e-3,
        "valveSeatZ_M": VALVE_SEAT_Z_MM * 1e-3,
        "valveAngleRad": round(math.radians(VALVE_ANGLE_DEG), 7),
        "maxValveLiftM": MAX_LIFT * 1e-3,
        "valveSpringLengthM": round((VALVE_LEN - 9.4 - 46.0) * 1e-3, 6),
        "camLaw": {
            "maxLiftM": MAX_LIFT * 1e-3,
            "halfDurationCamRad": round(math.radians(CAM_HALF_DUR_DEG), 7),
            "p": CAM_P,
            "q": CAM_Q,
            "intakeCentreRad": round(math.radians(INTAKE_CENTRE_DEG), 7),
            "exhaustCentreRad": round(math.radians(EXHAUST_CENTRE_DEG), 7),
        },
        "timingChain": {
            "links": CHAIN_LINKS,
            "pitchM": CHAIN_PITCH * 1e-3,
            "crankTeeth": CRANK_TEETH,
            "planeX_M": TIMING_X_MM * 1e-3,
            "segments": segments(chain),
        },
        # Signed speed ratios to the crankshaft; back-side idlers turn the other way
        "pulleyRatios": {
            "PulleyWaterPump": round(crank_r / WATER_PUMP[2], 5),
            "PulleyAlternator": round(crank_r / ALTERNATOR[2], 5),
            "PulleyAcCompressor": round(crank_r / AC_COMP[2], 5),
            "PulleyTensioner": round(crank_r / TENSIONER[2], 5),
            "PulleyIdlerIntake": round(crank_r / IDLER_IN[2], 5),
            "PulleyIdlerExhaust": round(crank_r / IDLER_EX[2], 5),
        },
        "turboPivotM": [round(v * 1e-3, 6) for v in TURBO_PIVOT_MM],
        "sections": section_regions(),
    }


def build_and_export(audit: bool = True) -> dict:
    """Build the engine, audit both variants and write every artefact."""
    nodes, meshes = build_nodes(BUILDERS)
    report: dict = {}
    if audit:
        for label, skip in (("naturallyAspirated", TURBO_ONLY), ("turbocharged", NA_ONLY)):
            only = TURBO_ONLY if label == "turbocharged" else None
            report[label] = audit_variant([n for n in nodes if n.name not in skip], only)
            report_audit(label, report[label])
    write_assembly(nodes, meshes, "ice-i4", "ice_meta.json", "ice", runtime_metadata())
    return report


if __name__ == "__main__":
    build_and_export(audit="--no-audit" not in sys.argv)
