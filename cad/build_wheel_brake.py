"""Build 225/45R18 Forged Wheel, Floating Two-Piece Brake Rotor, 6-Piston Caliper & Upright (.STEP + .GLB)."""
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
    Compound,
    Cylinder,
    Locations,
    Mode,
    Plane,
    Polyline,
    RegularPolygon,
    Rot,
    Shape,
    extrude,
    make_face,
    revolve,
)

from export_utils import NodeSpec, audit_nodes_in_memory, export_assembly_step_and_glb

# True automotive scale (R = 315 mm matching ice-2l-na.json, 1416 mm track width)
TIRE_R_MM = 315.0
DISPLAY_SCALE = 0.445 / 0.315  # maps 315 mm -> 0.445 m scene radius
WHEEL_Z_MM = 1000.0 / DISPLAY_SCALE  # 707.865 mm -> 1.000 m scene track half-width

# Local radial-Z plane: local x -> +X (radius), local y -> +Z (axial)
RZ_PLANE = Plane(origin=(0.0, 0.0, 0.0), x_dir=(1.0, 0.0, 0.0), z_dir=(0.0, -1.0, 0.0))


def build_single_side(side_sign: float) -> dict[str, list[Shape]]:
    """Build all wheel/brake/upright shapes for one side (-1=L, +1=R) in assembly world mm."""
    wz = side_sign * WHEEL_Z_MM
    zw = lambda z_out: wz + side_sign * z_out

    # 1. 225/45R18 Asymmetric Semi-Slick Track Tire w/ macro-blocks, directional grooves & sidewall bands
    tire_profile = [
        (223.0, zw(-84.0)),
        (227.5, zw(-92.0)),
        (242.0, zw(-98.0)),
        (268.0, zw(-102.0)),
        (294.0, zw(-96.0)),
        (309.0, zw(-84.0)),
        (315.0, zw(-71.0)),
        (315.0, zw(71.0)),
        (309.0, zw(84.0)),
        (294.0, zw(96.0)),
        (268.0, zw(102.0)),
        (242.0, zw(98.0)),
        (227.5, zw(92.0)),
        (223.0, zw(84.0)),
        (223.0, zw(-84.0)),
    ]
    with BuildPart() as tire:
        with BuildSketch(RZ_PLANE):
            with BuildLine():
                Polyline(*tire_profile)
            make_face()
        revolve(axis=Axis.Z, revolution_arc=360.0)
        # Raised outboard sidewall typography / rim-guard relief bands
        for r_band in (256.0, 279.0):
            with BuildSketch(RZ_PLANE):
                with BuildLine():
                    Polyline(
                        (r_band, zw(99.5)),
                        (r_band + 4.5, zw(99.5)),
                        (r_band + 4.5, zw(102.8)),
                        (r_band, zw(102.8)),
                        (r_band, zw(99.5)),
                    )
                make_face()
            revolve(axis=Axis.Z, revolution_arc=360.0)
        # 4 circumferential rain grooves
        for gz in (-39.0, -13.0, 13.0, 39.0):
            with BuildSketch(RZ_PLANE):
                with BuildLine():
                    Polyline(
                        (309.2, zw(gz - 2.8)),
                        (316.5, zw(gz - 2.8)),
                        (316.5, zw(gz + 2.8)),
                        (309.2, zw(gz + 2.8)),
                        (309.2, zw(gz - 2.8)),
                    )
                make_face()
            revolve(axis=Axis.Z, revolution_arc=360.0, mode=Mode.SUBTRACT)
        # 36 asymmetric outer-shoulder macro-sipes, inner V-grooves & center diagonal sipes
        for s_idx in range(36):
            sa = s_idx * (2.0 * math.pi / 36.0)
            cx_t = 313.6 * math.cos(sa)
            cy_t = 313.6 * math.sin(sa)
            with Locations((cx_t, cy_t, zw(58.0))):
                Box(7.0, 4.2, 26.0, rotation=(24.0, 0, math.degrees(sa)), mode=Mode.SUBTRACT)
            with Locations((cx_t, cy_t, zw(-58.0))):
                Box(7.0, 4.6, 26.0, rotation=(-26.0, 0, math.degrees(sa)), mode=Mode.SUBTRACT)
            if s_idx % 2 == 0:
                with Locations((cx_t, cy_t, zw(0.0))):
                    Box(6.5, 3.2, 20.0, rotation=(18.0, 0, math.degrees(sa)), mode=Mode.SUBTRACT)

    # 2. Concave 5-Split-Y Forged Motorsport Wheel w/ I-beam spoke pockets, 12-pt titanium lugs & center emblem
    rim_profile = [
        (201.0, zw(-84.0)),
        (222.0, zw(-84.0)),
        (222.0, zw(-77.0)),
        (215.0, zw(-74.0)),
        (201.0, zw(-66.0)),
        (201.0, zw(66.0)),
        (215.0, zw(74.0)),
        (222.0, zw(77.0)),
        (222.0, zw(84.0)),
        (201.0, zw(84.0)),
        (193.0, zw(78.0)),
        (193.0, zw(-78.0)),
        (201.0, zw(-84.0)),
    ]
    with BuildPart() as rim:
        with BuildSketch(RZ_PLANE):
            with BuildLine():
                Polyline(*rim_profile)
            make_face()
        revolve(axis=Axis.Z, revolution_arc=360.0)
        # Center hub pad + scalloped weight-saving pockets + recessed center bore
        with Locations((0, 0, zw(6.0))):
            Cylinder(72.0, 56.0)
        with Locations((0, 0, zw(8.0))):
            Cylinder(33.5, 62.0, mode=Mode.SUBTRACT)
        # 5 Split-Y forged spoke pairs (10 sculpted Y-arms w/ machined lightening flutes)
        spoke_tilt = -side_sign * 19.0
        for y_idx in range(5):
            base_deg = y_idx * 72.0
            for branch_sgn in (-1.0, 1.0):
                with Locations(Rot(0, 0, base_deg)):
                    with Locations((128.0, branch_sgn * 19.0, zw(46.5))):
                        Box(142.0, 12.2, 13.5, rotation=(0, spoke_tilt, branch_sgn * 12.5))
                    with Locations((132.0, branch_sgn * 20.0, zw(52.5))):
                        Box(96.0, 5.2, 5.0, rotation=(0, spoke_tilt, branch_sgn * 12.5), mode=Mode.SUBTRACT)
            # Root Y-stem bridge joining the pair into the hub
            with Locations(Rot(0, 0, base_deg)):
                with Locations((76.0, 0.0, zw(27.0))):
                    Box(34.0, 26.0, 16.0, rotation=(0, spoke_tilt * 0.7, 0))
        # 5 lug pockets & 12-point titanium lug bolts (5x112 BCD -> r=52 mm, staggered between Y-roots)
        for l_idx in range(5):
            la = (l_idx + 0.5) * (2.0 * math.pi / 5.0)
            lx = 52.0 * math.cos(la)
            ly = 52.0 * math.sin(la)
            with Locations((lx, ly, zw(35.0))):
                Cylinder(11.0, 14.0, mode=Mode.SUBTRACT)
            with BuildSketch(Plane((lx, ly, zw(29.5)), z_dir=(0, 0, side_sign))):
                RegularPolygon(7.0, 12)
            extrude(amount=11.0)
        # Stepped billet center-lock style emblem cap
        with Locations((0, 0, zw(31.0))):
            Cylinder(32.8, 7.0)
        with Locations((0, 0, zw(35.2))):
            Cylinder(24.0, 2.5)
            Cylinder(19.5, 3.0, mode=Mode.SUBTRACT)
        with Locations((0, 0, zw(35.5))):
            Cylinder(9.0, 2.5)
        # Billet valve stem at outer barrel pocket
        va = math.radians(36.0)
        with Locations((192.0 * math.cos(va), 192.0 * math.sin(va), zw(73.0))):
            Cylinder(3.8, 18.0, rotation=(0, -side_sign * 35.0, math.degrees(va)))

    # 3. Two-piece floating cross-drilled & slotted brake rotor (Rotor_L/R + Rotor_L_Hat/R_Hat)
    rz = zw(-62.0)
    with BuildPart() as rotor_disc:
        # Outer & inner friction plates
        with Locations((0, 0, zw(-72.75))):
            Cylinder(166.0, 6.5)
            Cylinder(105.0, 8.0, mode=Mode.SUBTRACT)
        with Locations((0, 0, zw(-51.25))):
            Cylinder(166.0, 6.5)
            Cylinder(105.0, 8.0, mode=Mode.SUBTRACT)
        # 36 directional angled cooling vanes between friction plates
        for v_idx in range(36):
            va = v_idx * (2.0 * math.pi / 36.0)
            with Locations((135.5 * math.cos(va), 135.5 * math.sin(va), rz)):
                Box(56.0, 3.8, 16.0, rotation=(0, 0, math.degrees(va) + 18.0 * side_sign))
        # Cross-drilled cooling holes (15 spirals x 3 radii = 45 holes)
        for h_idx in range(15):
            ha = h_idx * (2.0 * math.pi / 15.0)
            for s_step, rr in enumerate((117.0, 136.0, 154.0)):
                aa = ha + s_step * 0.082
                with Locations((rr * math.cos(aa), rr * math.sin(aa), rz)):
                    Cylinder(2.6, 32.0, mode=Mode.SUBTRACT)
        # 10 gas-evacuation slots on both friction faces
        for sl_idx in range(10):
            sa = sl_idx * (2.0 * math.pi / 10.0) + 0.18
            for sz in (zw(-75.2), zw(-48.8)):
                with Locations((136.0 * math.cos(sa), 136.0 * math.sin(sa), sz)):
                    Box(48.0, 2.8, 3.0, rotation=(0, 0, math.degrees(sa) + 24.0), mode=Mode.SUBTRACT)

    # Lightweight perforated anodized central bell hat & 10 floating H-bobbins (0.7 mm clear of R=105 rotor)
    with BuildPart() as rotor_hat:
        hat_profile = [
            (36.0, zw(-22.8)),
            (94.0, zw(-22.8)),
            (103.5, zw(-56.0)),
            (103.5, zw(-66.0)),
            (95.0, zw(-66.0)),
            (86.0, zw(-31.0)),
            (36.0, zw(-31.0)),
            (36.0, zw(-22.8)),
        ]
        with BuildSketch(RZ_PLANE):
            with BuildLine():
                Polyline(*hat_profile)
            make_face()
        revolve(axis=Axis.Z, revolution_arc=360.0)
        for b_idx in range(10):
            ba = b_idx * (2.0 * math.pi / 10.0)
            with Locations((100.8 * math.cos(ba), 100.8 * math.sin(ba), zw(-61.0))):
                Cylinder(3.5, 12.0)
            # Conical bell weight-reduction cooling perforations
            ha_bell = ba + math.pi / 10.0
            with Locations((68.0 * math.cos(ha_bell), 68.0 * math.sin(ha_bell), zw(-27.0))):
                Cylinder(6.5, 16.0, mode=Mode.SUBTRACT)

    # 4. Sculpted 6-piston Brembo GT-R monoblock caliper + separate stainless BrakePadHardware
    cal_profile = [
        (114.0, zw(-95.0)),
        (188.0, zw(-95.0)),
        (188.0, zw(-29.0)),
        (114.0, zw(-29.0)),
        (114.0, zw(-45.0)),
        (171.0, zw(-45.0)),
        (171.0, zw(-79.0)),
        (114.0, zw(-79.0)),
        (114.0, zw(-95.0)),
    ]
    with BuildPart() as caliper:
        with BuildSketch(RZ_PLANE):
            with BuildLine():
                Polyline(*cal_profile)
            make_face()
        revolve(axis=Axis.Z, revolution_arc=76.0)
    cal_arc = caliper.part.rotate(Axis.Z, -23.0)

    with BuildPart() as caliper_full:
        caliper_full.part = cal_arc
        # Carve 2 cooling spine windows leaving 3 stiffened bridges
        for wa_deg in (2.0, 28.0):
            wa = math.radians(wa_deg)
            with Locations((180.0 * math.cos(wa), 180.0 * math.sin(wa), rz)):
                Box(26.0, 22.0, 24.0, rotation=(0, 0, wa_deg), mode=Mode.SUBTRACT)
        # 6 differential-bore piston housings (leading R=13.0, mid R=14.8, trailing R=16.4)
        for p_deg, p_rad in ((-8.0, 13.0), (15.0, 14.8), (38.0, 16.4)):
            pa = math.radians(p_deg)
            for pz in (zw(-25.0), zw(-99.0)):
                with Locations((142.0 * math.cos(pa), 142.0 * math.sin(pa), pz)):
                    Cylinder(p_rad, 9.0)
                with Locations((142.0 * math.cos(pa), 142.0 * math.sin(pa), pz + side_sign * (4.0 if pz == zw(-25.0) else -4.0))):
                    Cylinder(p_rad * 0.52, 3.0, mode=Mode.SUBTRACT)
        # Recessed outboard brand-plaque pad at 15 deg
        pa_mid = math.radians(15.0)
        with Locations((152.0 * math.cos(pa_mid), 152.0 * math.sin(pa_mid), zw(-25.2))):
            Box(18.0, 56.0, 3.0, rotation=(0, 0, 15.0))
        # 2 radial caliper mounting bosses on inboard side (z_out = -95..-108)
        for m_deg in (-4.0, 34.0):
            ma = math.radians(m_deg)
            with Locations((142.0 * math.cos(ma), 142.0 * math.sin(ma), zw(-101.5))):
                Cylinder(12.0, 13.0)

    # Contrasting stainless pad guide pins, bleed nipples, external fluid crossover tube & pad backing plates
    with BuildPart() as pad_hw:
        # 2 stainless pad retaining pins spanning cleanly inside the 24mm open top spine windows
        for wa_deg in (2.0, 28.0):
            wa = math.radians(wa_deg)
            with Locations((179.0 * math.cos(wa), 179.0 * math.sin(wa), rz)):
                Cylinder(2.2, 22.0)
        # Twin bleed screws protruding cleanly outside R=188.0 upper caliper arc (R in 188.4..192.6 < 193.0 barrel)
        ba = math.radians(49.0)
        for bz in (zw(-40.0), zw(-84.0)):
            with Locations((190.5 * math.cos(ba), 190.5 * math.sin(ba), bz)):
                Cylinder(1.8, 2.2, rotation=(90, 0, -41.0))
        # External stainless hydraulic fluid crossover hard-line at R=175.0 (clears R=166 rotor & R=193 barrel)
        ca = math.radians(-26.5)
        with Locations((175.0 * math.cos(ca), 175.0 * math.sin(ca), rz)):
            Cylinder(2.5, 52.0)
        for cz_nut in (zw(-37.0), zw(-87.0)):
            with Locations((175.0 * math.cos(ca), 175.0 * math.sin(ca), cz_nut)):
                Cylinder(4.4, 5.0)
        # Friction pad backing plates inside open throat (0.6mm clear of rotor & 0.6mm clear of caliper walls)
        pa = math.radians(15.0)
        for pz in (zw(-46.5), zw(-77.5)):
            with Locations((138.0 * math.cos(pa), 138.0 * math.sin(pa), pz)):
                Box(36.0, 72.0, 1.8, rotation=(0, 0, 15.0))

    # Inboard crescent brake cooling/dust shield built standalone first (z_out = -86..-89, 100..280 deg)
    with BuildPart() as shield_arc:
        with BuildSketch(RZ_PLANE):
            with BuildLine():
                Polyline(
                    (52.0, zw(-89.0)),
                    (164.0, zw(-89.0)),
                    (164.0, zw(-86.0)),
                    (52.0, zw(-86.0)),
                    (52.0, zw(-89.0)),
                )
            make_face()
        revolve(axis=Axis.Z, revolution_arc=180.0)
    rotated_shield = shield_arc.part.rotate(Axis.Z, 102.0)

    # 5. Pocketed CNC/forged aluminum hub knuckle upright + ventilated inboard brake dust shield
    with BuildPart() as upright:
        # Central bearing carrier housing + 4 bearing flange bolts
        with Locations((0, 0, zw(-110.0))):
            Cylinder(54.0, 52.0)
        for hb_i in range(4):
            hba = hb_i * (0.5 * math.pi) + math.pi / 4.0
            with Locations((44.0 * math.cos(hba), 44.0 * math.sin(hba), zw(-82.5))):
                Cylinder(4.2, 4.0)
        # Upper control-arm tower + CNC weight-reduction pockets + clevis
        with Locations((0, 96.0, zw(-118.0))):
            Box(42.0, 140.0, 26.0)
        for py_p in (74.0, 118.0):
            with Locations((0, py_p, zw(-107.0))):
                Box(24.0, 30.0, 8.0, mode=Mode.SUBTRACT)
        with Locations((0, 165.0, zw(-124.0))):
            Cylinder(18.0, 36.0, rotation=(0, 90, 0))
            Cylinder(9.0, 40.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Lower ball-joint arm + CNC pocket + clevis
        with Locations((0, -82.0, zw(-116.0))):
            Box(44.0, 112.0, 26.0)
        with Locations((0, -86.0, zw(-105.0))):
            Box(24.0, 42.0, 8.0, mode=Mode.SUBTRACT)
        with Locations((0, -135.0, zw(-122.0))):
            Cylinder(18.0, 34.0, rotation=(0, 90, 0))
            Cylinder(9.0, 38.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Steering tie-rod arm reaching -X with lightening groove
        with Locations((-64.0, -24.0, zw(-118.0))):
            Box(112.0, 26.0, 22.0, rotation=(0, 0, 14.0))
        with Locations((-68.0, -25.0, zw(-109.0))):
            Box(64.0, 12.0, 7.0, rotation=(0, 0, 14.0), mode=Mode.SUBTRACT)
        with Locations((-118.0, -36.0, zw(-122.0))):
            Cylinder(14.0, 26.0)
            Cylinder(7.0, 30.0, mode=Mode.SUBTRACT)
        # 2 caliper radial mount arms (z_out = -109..-124, 1.0 mm clear of caliper bosses)
        for m_deg in (-4.0, 34.0):
            ma = math.radians(m_deg)
            with Locations((88.0 * math.cos(ma), 88.0 * math.sin(ma), zw(-116.5))):
                Box(110.0, 24.0, 15.0, rotation=(0, 0, m_deg))
            with Locations((142.0 * math.cos(ma), 142.0 * math.sin(ma), zw(-116.5))):
                Cylinder(13.0, 15.0)
        # Re-open central bearing bore cleanly
        with Locations((0, 0, zw(-110.0))):
            Cylinder(36.0, 62.0, mode=Mode.SUBTRACT)
    with BuildPart() as shield_clean:
        shield_clean.part = rotated_shield
        with Locations((0, 0, zw(-88.0))):
            Cylinder(36.0, 12.0, mode=Mode.SUBTRACT)
    upright_solid = upright.part + shield_clean.part

    return {
        "tire": [tire.part],
        "rim": [rim.part],
        "rotor": [rotor_disc.part],
        "rotor_hat": [rotor_hat.part],
        "caliper": [caliper_full.part],
        "pad_hw": [pad_hw.part],
        "upright": [upright_solid],
    }


def build_and_export() -> dict:
    left = build_single_side(-1.0)
    right = build_single_side(1.0)

    nodes: list[NodeSpec] = [
        NodeSpec("Wheel_L", left["rim"], (208, 214, 224, 255), 0.92, 0.20, (0, 0, -WHEEL_Z_MM), 0.75),
        NodeSpec(
            "Wheel_L_Tire",
            left["tire"],
            (26, 28, 33, 255),
            0.08,
            0.84,
            (0, 0, -WHEEL_Z_MM),
            0.95,
            parent_name="Wheel_L",
        ),
        NodeSpec(
            "Rotor_L",
            left["rotor"],
            (182, 190, 200, 255),
            0.90,
            0.24,
            (0, 0, -WHEEL_Z_MM),
            0.65,
            parent_name="Wheel_L",
        ),
        NodeSpec(
            "Rotor_L_Hat",
            left["rotor_hat"],
            (46, 52, 62, 255),
            0.82,
            0.30,
            (0, 0, -WHEEL_Z_MM),
            0.70,
            parent_name="Rotor_L",
        ),
        NodeSpec("Caliper_L", left["caliper"], (218, 41, 28, 255), 0.52, 0.26, (0, 0, -WHEEL_Z_MM), 0.65),
        NodeSpec(
            "BrakePadHardware_L",
            left["pad_hw"],
            (212, 218, 228, 255),
            0.92,
            0.20,
            (0, 0, -WHEEL_Z_MM),
            0.55,
            parent_name="Caliper_L",
        ),
        NodeSpec("Upright_L", left["upright"], (156, 164, 176, 255), 0.80, 0.34, (0, 0, -WHEEL_Z_MM), 0.80),
        NodeSpec("Wheel_R", right["rim"], (208, 214, 224, 255), 0.92, 0.20, (0, 0, WHEEL_Z_MM), 0.75),
        NodeSpec(
            "Wheel_R_Tire",
            right["tire"],
            (26, 28, 33, 255),
            0.08,
            0.84,
            (0, 0, WHEEL_Z_MM),
            0.95,
            parent_name="Wheel_R",
        ),
        NodeSpec(
            "Rotor_R",
            right["rotor"],
            (182, 190, 200, 255),
            0.90,
            0.24,
            (0, 0, WHEEL_Z_MM),
            0.65,
            parent_name="Wheel_R",
        ),
        NodeSpec(
            "Rotor_R_Hat",
            right["rotor_hat"],
            (46, 52, 62, 255),
            0.82,
            0.30,
            (0, 0, WHEEL_Z_MM),
            0.70,
            parent_name="Rotor_R",
        ),
        NodeSpec("Caliper_R", right["caliper"], (218, 41, 28, 255), 0.52, 0.26, (0, 0, WHEEL_Z_MM), 0.65),
        NodeSpec(
            "BrakePadHardware_R",
            right["pad_hw"],
            (212, 218, 228, 255),
            0.92,
            0.20,
            (0, 0, WHEEL_Z_MM),
            0.55,
            parent_name="Caliper_R",
        ),
        NodeSpec("Upright_R", right["upright"], (156, 164, 176, 255), 0.80, 0.34, (0, 0, WHEEL_Z_MM), 0.80),
    ]

    step_path = ROOT / "cad" / "exports" / "wheel-brake.step"
    glb_path = ROOT / "public" / "models" / "wheel-assembly.glb"
    audit = audit_nodes_in_memory(nodes)
    stats = export_assembly_step_and_glb(nodes, step_path, glb_path, material_prefix="wheel")
    stats["audit"] = audit
    meta = {
        "displayScale": round(DISPLAY_SCALE, 6),
        "tireRadiusMm": TIRE_R_MM,
        "wheelZ_Mm": round(WHEEL_Z_MM, 3),
        "glbBytes": stats["glbBytes"],
        "totalTriangles": stats["totalTriangles"],
        "solidCount": stats["solidCount"],
        "nodes": stats["nodes"],
    }
    meta_path = ROOT / "cad" / "exports" / "wheel_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    return {"stats": stats, "meta": meta}


out = build_and_export()
print("WHEEL_EXPORT_OK", out["stats"]["glbBytes"], out["stats"]["totalTriangles"], out["stats"]["solidCount"], out["stats"]["audit"])
result = Compound(children=[])
