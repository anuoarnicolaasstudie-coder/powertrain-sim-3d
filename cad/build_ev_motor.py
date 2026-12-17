"""Build 150-300 kW 8-Pole IPMSM Traction Motor & 800V SiC Inverter B-Rep CAD (.STEP + .GLB)."""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

ROOT = Path(r"C:\Users\anuoa\.gemini\antigravity\scratch\powertrain-sim-3d")
if str(ROOT / "cad") not in sys.path:
    sys.path.insert(0, str(ROOT / "cad"))

from build123d import (
    Box,
    BuildLine,
    BuildPart,
    BuildSketch,
    Circle,
    Compound,
    Cylinder,
    Locations,
    Mode,
    Plane,
    Rectangle,
    Rot,
    Shape,
    Spline,
    sweep,
)

from export_utils import NodeSpec, export_assembly_step_and_glb

DISPLAY_SCALE = 2.65


def build_housing_and_cover() -> tuple[Shape, Shape]:
    """Build finned outer EvMotor housing (with bolted end-bells & HV bosses) and InverterCover."""
    with BuildPart() as housing:
        # Main ribbed barrel (x = -180..+180)
        Cylinder(144.0, 360.0, rotation=(0, 90, 0))
        # Circumferential cooling fins
        for fx in (-140.0, -105.0, -70.0, -35.0, 0.0, 35.0, 70.0, 105.0, 140.0):
            with Locations((fx, 0, 0)):
                Cylinder(159.0, 7.0, rotation=(0, 90, 0))
        # Carve flat top saddle for inverter coldplate clearance (y > 160 cleared, pad at y=142..160)
        with Locations((0, 186.0, 0)):
            Box(276.0, 52.0, 184.0, mode=Mode.SUBTRACT)
        with Locations((0, 151.0, 0)):
            Box(260.0, 18.0, 170.0)
        # Lower dyno mounting pedestals (bottom y = -183 mm)
        for mx in (-105.0, 105.0):
            with Locations((mx, -158.0, 0)):
                Box(46.0, 50.0, 210.0)
        # Side HV stator terminal bosses at z = +-152
        for sz in (-152.0, 152.0):
            with Locations((70.0, 48.0, sz)):
                Box(68.0, 44.0, 28.0)
        # Drive-end (-X) & non-drive-end (+X) bolted end-bells
        with Locations((-186.0, 0, 0)):
            Cylinder(142.0, 16.0, rotation=(0, 90, 0))
        with Locations((186.0, 0, 0)):
            Cylinder(142.0, 16.0, rotation=(0, 90, 0))
        with Locations((198.0, 0, 0)):
            Cylinder(56.0, 14.0, rotation=(0, 90, 0))
        for ex in (-193.0, 193.0):
            for b_idx in range(8):
                ba = b_idx * (2.0 * math.pi / 8.0)
                with Locations((ex, 131.0 * math.cos(ba), 131.0 * math.sin(ba))):
                    Cylinder(7.5, 10.0, rotation=(0, 90, 0))

        # Hollow main stator bore + end-bell shaft & resolver bores
        Cylinder(127.0, 344.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((-186.0, 0, 0)):
            Cylinder(26.5, 34.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((188.0, 0, 0)):
            Cylinder(46.0, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # 3 vertical ceramic feedthrough gland bores through top saddle
        for gz in (-32.0, 0.0, 32.0):
            with Locations((-55.0, 146.0, gz)):
                Cylinder(12.0, 40.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        # Side HV terminal gland bores
        for sz in (-154.0, 154.0):
            with Locations((70.0, 48.0, sz)):
                Cylinder(11.5, 32.0, mode=Mode.SUBTRACT)

    with BuildPart() as inv_cover:
        with Locations((0, 204.5, 0)):
            Box(264.0, 88.0, 174.0)
        # Top cooling fins
        for fx in range(-105, 115, 22):
            with Locations((float(fx), 252.5, 0)):
                Box(6.0, 8.0, 164.0)
        # Hollow interior clearing coldplate/capacitors/PCB/busbars
        with Locations((0, 198.0, 0)):
            Box(248.0, 77.0, 158.0, mode=Mode.SUBTRACT)
        # HV cable exit bores on +X wall
        for gz in (-48.0, 48.0):
            with Locations((132.0, 198.0, gz)):
                Cylinder(11.5, 22.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

    return housing.part, inv_cover.part


def build_stator_and_hairpins() -> tuple[Shape, list[Shape]]:
    """Build 36-slot laminated stator core with cooling jacket channels and interwoven copper hairpins."""
    with BuildPart() as stator_steel:
        Cylinder(125.5, 248.0, rotation=(0, 90, 0))
        Cylinder(80.5, 254.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # 36 crisp stator slots
        for idx in range(36):
            a = idx * (2.0 * math.pi / 36.0)
            sy = 95.0 * math.cos(a)
            sz = 95.0 * math.sin(a)
            with Locations((0, sy, sz)):
                Box(252.0, 31.0, 6.6, rotation=(math.degrees(a), 0, 0), mode=Mode.SUBTRACT)
        # Outer cooling jacket axial channels + circumferential lamination rings
        for c_idx in range(18):
            ca = c_idx * (2.0 * math.pi / 18.0)
            cy = 124.5 * math.cos(ca)
            cz = 124.5 * math.sin(ca)
            with Locations((0, cy, cz)):
                Box(234.0, 4.5, 9.0, rotation=(math.degrees(ca), 0, 0), mode=Mode.SUBTRACT)
        for lx in (-96.0, -64.0, -32.0, 0.0, 32.0, 64.0, 96.0):
            with Locations((lx, 0, 0)):
                Cylinder(126.2, 3.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
                Cylinder(122.0, 5.0, rotation=(0, 90, 0))
        # Re-open inner bore cleanly after lamination rings
        Cylinder(80.5, 254.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for idx in range(36):
            a = idx * (2.0 * math.pi / 36.0)
            with Locations((0, 95.0 * math.cos(a), 95.0 * math.sin(a))):
                Box(256.0, 31.0, 6.6, rotation=(math.degrees(a), 0, 0), mode=Mode.SUBTRACT)

    # Interwoven 36-slot dual-layer copper hairpins + 3-phase bus rings (planar B-Rep for crisp, fast CAD)
    hairpins: list[Shape] = []
    d_ang = 2.0 * math.pi / 36.0
    ring_specs = [(159.5, 110.0), (164.0, 115.0), (168.5, 120.0)]

    for phase in range(3):
        ring_x, ring_r = ring_specs[phase]
        with BuildPart() as phase_part:
            # Concentric phase bus ring on +X lead end
            with Locations((ring_x, 0, 0)):
                Cylinder(ring_r + 1.8, 3.6, rotation=(0, 90, 0))
                Cylinder(ring_r - 1.8, 5.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

            for idx in range(phase, 36, 3):
                a_out = idx * d_ang
                a_mid = a_out + 0.5 * d_ang
                a_in = a_out + d_ang

                # Straight outer & inner slot bars (x = -126..+126, clearing stator end faces at +-124)
                with Locations((0.0, 100.5 * math.cos(a_out), 100.5 * math.sin(a_out))):
                    Box(252.0, 4.6, 3.6, rotation=(math.degrees(a_out), 0, 0))
                with Locations((0.0, 88.5 * math.cos(a_in), 88.5 * math.sin(a_in))):
                    Box(252.0, 4.6, 3.6, rotation=(math.degrees(a_in), 0, 0))

                # Interwoven angled hairpin end-turn twists + crown jumpers on -X & +X (outside |x| > 125.5)
                for sgn_x in (-1.0, 1.0):
                    a_q1 = a_out + 0.25 * d_ang
                    with Locations(
                        Rot(math.degrees(a_q1), 0, 0)
                        * Locations((139.5 * sgn_x, 100.5, 0.0)).locations[0]
                        * Rot(0, -sgn_x * 17.5, 0)
                    ):
                        Box(29.5, 4.6, 3.6)
                    a_q2 = a_in - 0.25 * d_ang
                    with Locations(
                        Rot(math.degrees(a_q2), 0, 0)
                        * Locations((139.5 * sgn_x, 88.5, 0.0)).locations[0]
                        * Rot(0, sgn_x * 17.5, 0)
                    ):
                        Box(29.5, 4.6, 3.6)
                    with Locations((154.0 * sgn_x, 94.5 * math.cos(a_mid), 94.5 * math.sin(a_mid))):
                        Box(5.5, 16.5, 3.8, rotation=(math.degrees(a_mid), 0, 0))

                # Lead jumper linking +X crown apex cleanly to its phase bus ring
                lead_len = ring_x - 154.0
                with Locations((154.0 + lead_len * 0.5, 94.5 * math.cos(a_mid), 94.5 * math.sin(a_mid))):
                    Box(lead_len + 1.5, 3.8, 3.8, rotation=(math.degrees(a_mid), 0, 0))
                rad_span = ring_r - 94.0
                with Locations((ring_x, (94.0 + rad_span * 0.5) * math.cos(a_mid), (94.0 + rad_span * 0.5) * math.sin(a_mid))):
                    Box(3.4, rad_span + 1.5, 3.6, rotation=(math.degrees(a_mid), 0, 0))

        hairpins.extend(phase_part.part.solids())

    return stator_steel.part, hairpins


def build_rotor_and_magnets() -> tuple[Shape, list[Shape]]:
    """Build 5-step skewed 8-pole Dual-V IPM Rotor core + splined shaft + resolver ring, and RotorMagnets."""
    with BuildPart() as rotor_core:
        # Central hub core + splined output shaft (-240..+166 mm)
        Cylinder(29.0, 276.0, rotation=(0, 90, 0))
        with Locations((-37.0, 0, 0)):
            Cylinder(21.0, 406.0, rotation=(0, 90, 0))
        # 12 external shaft spline ribs at gearbox drive end (-238..-196 mm)
        for s_idx in range(12):
            sa = s_idx * (2.0 * math.pi / 12.0)
            with Locations((-217.0, 21.0 * math.cos(sa), 21.0 * math.sin(sa))):
                Box(42.0, 3.6, 3.2, rotation=(math.degrees(sa), 0, 0))
        # Balancing end-rings at x = +-130.5 mm
        for ex in (-130.5, 130.5):
            with Locations((ex, 0, 0)):
                Cylinder(74.0, 9.0, rotation=(0, 90, 0))
            for b_idx in range(8):
                ba = b_idx * (2.0 * math.pi / 8.0)
                with Locations((ex, 61.0 * math.cos(ba), 61.0 * math.sin(ba))):
                    Cylinder(3.4, 11.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # 8-lobe resolver ring at +X shaft end (x = +142..+156)
        with Locations((149.0, 0, 0)):
            Cylinder(33.0, 14.0, rotation=(0, 90, 0))
        for r_idx in range(8):
            ra = r_idx * (2.0 * math.pi / 8.0)
            with Locations((149.0, 33.5 * math.cos(ra), 33.5 * math.sin(ra))):
                Box(14.0, 6.5, 7.0, rotation=(math.degrees(ra), 0, 0))

        # 3 stepped axial lamination stacks with 1.0 mm inter-stack groove
        seg_centers = (-83.0, 0.0, 83.0)
        for s_idx, sx in enumerate(seg_centers):
            skew_deg = (s_idx - 1) * 2.2
            with Locations((sx, 0, 0)):
                Cylinder(77.5, 82.0, rotation=(0, 90, 0))
            for p in range(8):
                ang = p * (2.0 * math.pi / 8.0) + math.radians(skew_deg)
                # Flux-barrier lightening bore
                with Locations((sx, 33.0 * math.cos(ang), 33.0 * math.sin(ang))):
                    Cylinder(3.2, 83.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
                # Dual-V pockets (outer V at R=62, inner V at R=45)
                for sgn in (-1.0, 1.0):
                    o_ang = ang + sgn * math.radians(11.5)
                    with Locations((sx, 62.0 * math.cos(o_ang), 62.0 * math.sin(o_ang))):
                        Box(83.0, 5.0, 12.5, rotation=(math.degrees(ang) + sgn * 26.0, 0, 0), mode=Mode.SUBTRACT)
                    i_ang = ang + sgn * math.radians(8.5)
                    with Locations((sx, 45.0 * math.cos(i_ang), 45.0 * math.sin(i_ang))):
                        Box(83.0, 4.6, 11.0, rotation=(math.degrees(ang) + sgn * 22.0, 0, 0), mode=Mode.SUBTRACT)

    magnets: list[Shape] = []
    seg_centers = (-83.0, 0.0, 83.0)
    for s_idx, sx in enumerate(seg_centers):
        skew_deg = (s_idx - 1) * 2.2
        for p in range(8):
            ang = p * (2.0 * math.pi / 8.0) + math.radians(skew_deg)
            for sgn in (-1.0, 1.0):
                o_ang = ang + sgn * math.radians(11.5)
                with BuildPart() as mo:
                    with Locations((sx, 62.0 * math.cos(o_ang), 62.0 * math.sin(o_ang))):
                        Box(80.6, 4.2, 11.7, rotation=(math.degrees(ang) + sgn * 26.0, 0, 0))
                magnets.append(mo.part)
                i_ang = ang + sgn * math.radians(8.5)
                with BuildPart() as mi:
                    with Locations((sx, 45.0 * math.cos(i_ang), 45.0 * math.sin(i_ang))):
                        Box(80.6, 3.8, 10.2, rotation=(math.degrees(ang) + sgn * 22.0, 0, 0))
                magnets.append(mi.part)

    return rotor_core.part, magnets


def build_inverter_and_cables():
    """Build 800V SiC power stack sub-nodes and twin safety-orange HV cables."""
    # 1. Liquid-cooled pin-fin coldplate
    with BuildPart() as coldplate:
        with Locations((0, 164.5, 0)):
            Box(242.0, 8.0, 152.0)
        for gz in (-32.0, 0.0, 32.0):
            with Locations((-55.0, 164.5, gz)):
                Cylinder(11.8, 10.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        # Perimeter cooling pin-fins along coldplate rails
        for px in range(-110, 115, 16):
            for pz in (-66.0, 66.0):
                with Locations((float(px), 170.5, pz)):
                    Cylinder(3.2, 4.0)
        # Coolant inlet/outlet hose barbs on -X edge (y=165.5, R=4.8 -> clears y=160 pad)
        for cz in (-34.0, 34.0):
            with Locations((-134.0, 165.5, cz)):
                Cylinder(4.8, 26.0, rotation=(0, 90, 0))

    # 2. InverterInternals: copper DBC substrates, laminated planar DC-link busbars, AC phase leads & HV block
    with BuildPart() as inv_copper:
        # 3 Copper DBC substrates under SiC modules
        for sz in (-32.0, 0.0, 32.0):
            with Locations((-55.0, 170.2, sz)):
                Box(44.0, 2.8, 28.0)
            # Copper AC phase terminal drop stems down to motor top cavity (clear of stator/housing)
            with Locations((-55.0, 132.5, sz)):
                Box(10.0, 7.0, 8.0)
        # Laminated planar DC-link busbars (+DC & -DC separated by 2.5 mm)
        with Locations((26.0, 206.0, 0.0)):
            Box(176.0, 3.0, 112.0)
        with Locations((26.0, 211.5, 0.0)):
            Box(176.0, 3.0, 112.0)
        # Busbar risers from DBC/modules to planar busbars
        for sz in (-32.0, 0.0, 32.0):
            with Locations((-30.0, 189.0, sz)):
                Box(8.0, 34.0, 10.0)
        # Front HV DC terminal bulkhead block
        with Locations((116.0, 198.0, 0.0)):
            Box(14.0, 28.0, 120.0)

    # 3. 3-phase SiC MOSFET power modules + ceramic feedthrough glands
    sic_parts: list[Shape] = []
    for sz in (-32.0, 0.0, 32.0):
        with BuildPart() as mod:
            with Locations((-55.0, 177.8, sz)):
                Box(38.0, 11.2, 24.0)
        sic_parts.append(mod.part)
        with BuildPart() as gland:
            with Locations((-55.0, 149.5, sz)):
                Cylinder(9.5, 25.0, rotation=(90, 0, 0))
        sic_parts.append(gland.part)

    # 4. Cylindrical DC-link film capacitor bank (4 cans)
    cap_parts: list[Shape] = []
    for cz in (-45.0, -15.0, 15.0, 45.0):
        with BuildPart() as cap:
            with Locations((52.0, 186.2, cz)):
                Cylinder(13.5, 34.0, rotation=(90, 0, 0))
        cap_parts.append(cap.part)

    # 5. Gate-driver PCB with SMT IC chips
    with BuildPart() as gate_pcb:
        with Locations((-55.0, 195.0, 0.0)):
            Box(74.0, 2.4, 124.0)
        # 4 mounting standoffs (y = 169..193.8)
        for sx in (-86.0, -24.0):
            for sz in (-54.0, 54.0):
                with Locations((sx, 181.4, sz)):
                    Cylinder(3.2, 24.6, rotation=(90, 0, 0))
        # 6 SMT gate-driver IC packages
        for ix in (-70.0, -40.0):
            for iz in (-32.0, 0.0, 32.0):
                with Locations((ix, 197.6, iz)):
                    Box(14.0, 2.6, 16.0)

    # 6. Twin Safety-Orange HV cables + hex glands
    hv_cables: list[Shape] = []
    for sz in (-1.0, 1.0):
        with BuildPart() as cable:
            with BuildLine():
                sp = Spline(
                    (125.0, 198.0, 48.0 * sz),
                    (176.0, 172.0, 118.0 * sz),
                    (145.0, 96.0, 186.0 * sz),
                    (70.0, 48.0, 174.0 * sz),
                )
            with BuildSketch(Plane(sp.position_at(0), z_dir=sp.tangent_at(0))):
                Circle(7.8)
            sweep()
            with Locations((134.0, 198.0, 48.0 * sz)):
                Cylinder(10.8, 10.0, rotation=(0, 90, 0))
            with Locations((70.0, 48.0, 171.5 * sz)):
                Cylinder(10.8, 10.0)
        hv_cables.append(cable.part)

    return coldplate.part, inv_copper.part, sic_parts, cap_parts, gate_pcb.part, hv_cables


def build_and_export() -> dict:
    housing, inv_cover = build_housing_and_cover()
    stator_steel, hairpins = build_stator_and_hairpins()
    rotor_core, magnets = build_rotor_and_magnets()
    coldplate, inv_copper, sic_parts, cap_parts, gate_pcb, hv_cables = build_inverter_and_cables()

    nodes: list[NodeSpec] = [
        NodeSpec("EvMotor", [housing], (92, 102, 118, 255), 0.78, 0.30, (0, 0, 0), 0.45),
        NodeSpec("StatorCore", [stator_steel], (58, 66, 78, 255), 0.86, 0.32, (0, 0, 0), 0.40),
        NodeSpec("CopperHairpins", hairpins, (217, 119, 6, 255), 0.92, 0.20, (0, 0, 0), 0.85),
        NodeSpec("Rotor", [rotor_core], (54, 64, 76, 255), 0.86, 0.28, (0, 0, 0), 0.40),
        NodeSpec(
            "RotorMagnets",
            magnets,
            (218, 226, 236, 255),
            0.94,
            0.14,
            (0, 0, 0),
            0.40,
            parent_name="Rotor",
        ),
        NodeSpec("InverterCover", [inv_cover], (75, 85, 99, 255), 0.80, 0.28, (0, 0, 0), 0.55),
        NodeSpec("InverterInternals", [inv_copper], (208, 128, 42, 255), 0.90, 0.22, (0, 0, 0), 0.45),
        NodeSpec(
            "InverterColdplate",
            [coldplate],
            (184, 194, 206, 255),
            0.88,
            0.24,
            (0, 0, 0),
            0.50,
            parent_name="InverterInternals",
        ),
        NodeSpec(
            "InverterSiCModules",
            sic_parts,
            (38, 42, 48, 255),
            0.25,
            0.45,
            (0, 0, 0),
            0.45,
            parent_name="InverterInternals",
        ),
        NodeSpec(
            "InverterCaps",
            cap_parts,
            (76, 152, 185, 255),
            0.72,
            0.26,
            (0, 0, 0),
            0.45,
            parent_name="InverterInternals",
        ),
        NodeSpec(
            "InverterGatePcb",
            [gate_pcb],
            (19, 108, 62, 255),
            0.18,
            0.50,
            (0, 0, 0),
            0.45,
            parent_name="InverterInternals",
        ),
        NodeSpec("HvCables", hv_cables, (255, 94, 0, 255), 0.10, 0.40, (0, 0, 0), 0.30),
    ]

    step_path = ROOT / "cad" / "exports" / "ev-motor.step"
    glb_path = ROOT / "public" / "models" / "ev-motor.glb"
    stats = export_assembly_step_and_glb(nodes, step_path, glb_path, material_prefix="ev")
    meta = {
        "displayScale": DISPLAY_SCALE,
        "statorOdMm": 251.0,
        "rotorOdMm": 155.0,
        "poleCount": 8,
        "slotCount": 36,
        "glbBytes": stats["glbBytes"],
        "totalTriangles": stats["totalTriangles"],
        "solidCount": stats["solidCount"],
        "nodes": stats["nodes"],
    }
    meta_path = ROOT / "cad" / "exports" / "ev_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    return {"stats": stats, "meta": meta}


out = build_and_export()
print("EV_EXPORT_OK", out["stats"]["glbBytes"], out["stats"]["totalTriangles"], out["stats"]["solidCount"])
result = Compound(children=[])
