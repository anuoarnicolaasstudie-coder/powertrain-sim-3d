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

from export_utils import NodeSpec, export_assembly_step_and_glb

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

    # 1. 225/45R18 Tire with rounded shoulders, rim-guard sidewalls, circumferential grooves & sipes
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
        # 4 circumferential tread grooves
        for gz in (-42.0, -14.0, 14.0, 42.0):
            with BuildSketch(RZ_PLANE):
                with BuildLine():
                    Polyline(
                        (309.5, zw(gz - 2.8)),
                        (316.5, zw(gz - 2.8)),
                        (316.5, zw(gz + 2.8)),
                        (309.5, zw(gz + 2.8)),
                        (309.5, zw(gz - 2.8)),
                    )
                make_face()
            revolve(axis=Axis.Z, revolution_arc=360.0, mode=Mode.SUBTRACT)
        # 32 angled shoulder tread sipes
        for s_idx in range(32):
            sa = s_idx * (2.0 * math.pi / 32.0)
            for sz in (-64.0, 64.0):
                with Locations((313.5 * math.cos(sa), 313.5 * math.sin(sa), zw(sz))):
                    Box(7.0, 5.0, 26.0, rotation=(22.0 * (1 if sz > 0 else -1), 0, math.degrees(sa)), mode=Mode.SUBTRACT)

    # 2. Concave 10-spoke forged motorsport wheel + center bore, 5 lug bolts, center cap & valve stem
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
        # Center hub pad + recessed center bore
        with Locations((0, 0, zw(6.0))):
            Cylinder(70.0, 56.0)
        with Locations((0, 0, zw(8.0))):
            Cylinder(33.5, 62.0, mode=Mode.SUBTRACT)
        # 10 concave swept spokes bridging hub (r=64, z=+24) to barrel (r=196, z=+68)
        spoke_tilt = -side_sign * 19.0
        for sp_idx in range(10):
            ang_deg = sp_idx * 36.0
            with Locations(Rot(0, 0, ang_deg)):
                with Locations((130.0, 0, zw(46.0))):
                    Box(140.0, 15.0, 14.0, rotation=(0, spoke_tilt, 0))
        # 5 lug pockets & hex lug bolts (5x112 BCD -> r=52 mm)
        for l_idx in range(5):
            la = l_idx * (2.0 * math.pi / 5.0)
            lx = 52.0 * math.cos(la)
            ly = 52.0 * math.sin(la)
            with Locations((lx, ly, zw(35.0))):
                Cylinder(11.0, 14.0, mode=Mode.SUBTRACT)
            with BuildSketch(Plane((lx, ly, zw(30.0)), z_dir=(0, 0, side_sign))):
                RegularPolygon(7.2, 6)
            extrude(amount=11.0)
        # Recessed center cap disc
        with Locations((0, 0, zw(31.0))):
            Cylinder(32.8, 7.0)
        # Valve stem at outer barrel pocket (ang=18 deg)
        va = math.radians(18.0)
        with Locations((192.0 * math.cos(va), 192.0 * math.sin(va), zw(73.0))):
            Cylinder(4.0, 18.0, rotation=(0, -side_sign * 35.0, math.degrees(va)))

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
        # 30 radial cooling vanes between friction plates
        for v_idx in range(30):
            va = v_idx * (2.0 * math.pi / 30.0)
            with Locations((135.5 * math.cos(va), 135.5 * math.sin(va), rz)):
                Box(56.0, 4.2, 16.0, rotation=(0, 0, math.degrees(va)))
        # Cross-drilled cooling holes (12 spirals x 3 radii)
        for h_idx in range(12):
            ha = h_idx * (2.0 * math.pi / 12.0)
            for s_step, rr in enumerate((118.0, 136.0, 154.0)):
                aa = ha + s_step * 0.085
                with Locations((rr * math.cos(aa), rr * math.sin(aa), rz)):
                    Cylinder(2.8, 32.0, mode=Mode.SUBTRACT)
        # 6 gas-evacuation slots on both friction faces
        for sl_idx in range(6):
            sa = sl_idx * (2.0 * math.pi / 6.0) + 0.25
            for sz in (zw(-75.2), zw(-48.8)):
                with Locations((136.0 * math.cos(sa), 136.0 * math.sin(sa), sz)):
                    Box(48.0, 3.2, 3.0, rotation=(0, 0, math.degrees(sa) + 22.0), mode=Mode.SUBTRACT)

    # Anodized central hat & 10 floating bobbins (0.35 mm clear of rotor disc)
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
            with Locations((101.5 * math.cos(ba), 101.5 * math.sin(ba), zw(-61.0))):
                Cylinder(4.0, 12.0)

    # 4. Sculpted 6-piston Brembo-style monoblock caliper (clear of 28mm rotor by 3mm/side)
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
        # Rotate caliper arc cleanly into +X/-23..+53 deg quadrant (around +15 deg center)
    cal_arc = caliper.part.rotate(Axis.Z, -23.0)

    with BuildPart() as caliper_full:
        caliper_full.part = cal_arc
        # Carve 2 cooling spine windows leaving 3 stiffened bridges
        for wa_deg in (2.0, 28.0):
            wa = math.radians(wa_deg)
            with Locations((180.0 * math.cos(wa), 180.0 * math.sin(wa), rz)):
                Box(26.0, 22.0, 24.0, rotation=(0, 0, wa_deg), mode=Mode.SUBTRACT)
        # 6 stepped piston bosses (3 outboard, 3 inboard)
        for p_deg in (-8.0, 15.0, 38.0):
            pa = math.radians(p_deg)
            for pz in (zw(-25.0), zw(-99.0)):
                with Locations((142.0 * math.cos(pa), 142.0 * math.sin(pa), pz)):
                    Cylinder(14.5, 9.0)
        # 2 bleed nipples on upper caliper end (+51 deg)
        ba = math.radians(50.0)
        for bz in (zw(-40.0), zw(-84.0)):
            with Locations((184.0 * math.cos(ba), 184.0 * math.sin(ba), bz)):
                Cylinder(4.0, 14.0, rotation=(0, 0, 50.0))
        # Pad backing plates visible inside channel (1.5 mm clear of rotor faces)
        for pa_deg in (15.0,):
            pa = math.radians(pa_deg)
            for pz in (zw(-46.5), zw(-77.5)):
                with Locations((140.0 * math.cos(pa), 140.0 * math.sin(pa), pz)):
                    Box(42.0, 82.0, 2.5, rotation=(0, 0, pa_deg))
        # 2 radial caliper mounting bosses on inboard side (z_out = -95..-108)
        for m_deg in (-4.0, 34.0):
            ma = math.radians(m_deg)
            with Locations((142.0 * math.cos(ma), 142.0 * math.sin(ma), zw(-101.5))):
                Cylinder(12.0, 13.0)

    # 5. Cast aluminum hub knuckle upright (Upright_L / Upright_R)
    with BuildPart() as upright:
        # Central bearing carrier housing (bore r=36 clears half-shaft)
        with Locations((0, 0, zw(-110.0))):
            Cylinder(54.0, 52.0)
            Cylinder(36.0, 56.0, mode=Mode.SUBTRACT)
        # Upper control-arm tower + clevis
        with Locations((0, 96.0, zw(-118.0))):
            Box(42.0, 140.0, 26.0)
        with Locations((0, 165.0, zw(-124.0))):
            Cylinder(18.0, 36.0, rotation=(0, 90, 0))
            Cylinder(9.0, 40.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Lower ball-joint arm + clevis
        with Locations((0, -82.0, zw(-116.0))):
            Box(44.0, 112.0, 26.0)
        with Locations((0, -135.0, zw(-122.0))):
            Cylinder(18.0, 34.0, rotation=(0, 90, 0))
            Cylinder(9.0, 38.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Steering tie-rod arm reaching -X
        with Locations((-64.0, -24.0, zw(-118.0))):
            Box(112.0, 26.0, 22.0, rotation=(0, 0, 14.0))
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

    return {
        "tire": [tire.part],
        "rim": [rim.part],
        "rotor": [rotor_disc.part],
        "rotor_hat": [rotor_hat.part],
        "caliper": [caliper_full.part],
        "upright": [upright.part],
    }


def build_and_export() -> dict:
    left = build_single_side(-1.0)
    right = build_single_side(1.0)

    nodes: list[NodeSpec] = [
        NodeSpec("Wheel_L", left["rim"], (208, 214, 224, 255), 0.92, 0.20, (0, 0, -WHEEL_Z_MM), 0.85),
        NodeSpec(
            "Wheel_L_Tire",
            left["tire"],
            (26, 28, 33, 255),
            0.08,
            0.84,
            (0, 0, -WHEEL_Z_MM),
            1.1,
            parent_name="Wheel_L",
        ),
        NodeSpec(
            "Rotor_L",
            left["rotor"],
            (182, 190, 200, 255),
            0.90,
            0.24,
            (0, 0, -WHEEL_Z_MM),
            0.75,
            parent_name="Wheel_L",
        ),
        NodeSpec(
            "Rotor_L_Hat",
            left["rotor_hat"],
            (46, 52, 62, 255),
            0.82,
            0.30,
            (0, 0, -WHEEL_Z_MM),
            0.80,
            parent_name="Rotor_L",
        ),
        NodeSpec("Caliper_L", left["caliper"], (218, 41, 28, 255), 0.52, 0.26, (0, 0, -WHEEL_Z_MM), 0.75),
        NodeSpec("Upright_L", left["upright"], (156, 164, 176, 255), 0.80, 0.34, (0, 0, -WHEEL_Z_MM), 0.90),
        NodeSpec("Wheel_R", right["rim"], (208, 214, 224, 255), 0.92, 0.20, (0, 0, WHEEL_Z_MM), 0.85),
        NodeSpec(
            "Wheel_R_Tire",
            right["tire"],
            (26, 28, 33, 255),
            0.08,
            0.84,
            (0, 0, WHEEL_Z_MM),
            1.1,
            parent_name="Wheel_R",
        ),
        NodeSpec(
            "Rotor_R",
            right["rotor"],
            (182, 190, 200, 255),
            0.90,
            0.24,
            (0, 0, WHEEL_Z_MM),
            0.75,
            parent_name="Wheel_R",
        ),
        NodeSpec(
            "Rotor_R_Hat",
            right["rotor_hat"],
            (46, 52, 62, 255),
            0.82,
            0.30,
            (0, 0, WHEEL_Z_MM),
            0.80,
            parent_name="Rotor_R",
        ),
        NodeSpec("Caliper_R", right["caliper"], (218, 41, 28, 255), 0.52, 0.26, (0, 0, WHEEL_Z_MM), 0.75),
        NodeSpec("Upright_R", right["upright"], (156, 164, 176, 255), 0.80, 0.34, (0, 0, WHEEL_Z_MM), 0.90),
    ]

    step_path = ROOT / "cad" / "exports" / "wheel-brake.step"
    glb_path = ROOT / "public" / "models" / "wheel-assembly.glb"
    stats = export_assembly_step_and_glb(nodes, step_path, glb_path, material_prefix="wheel")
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
print("WHEEL_EXPORT_OK", out["stats"]["glbBytes"], out["stats"]["totalTriangles"], out["stats"]["solidCount"])
result = Compound(children=[])
