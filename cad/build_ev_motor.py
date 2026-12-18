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
    Cone,
    Cylinder,
    Locations,
    Mode,
    Plane,
    Rectangle,
    RegularPolygon,
    Rot,
    Shape,
    Sphere,
    Spline,
    extrude,
    insert,
    sweep,
)

from export_utils import NodeSpec, audit_nodes_in_memory, export_assembly_step_and_glb

DISPLAY_SCALE = 2.65


def add_hex_flange_bolt(
    pos: tuple[float, float, float],
    axis: str,
    direction: float,
    washer_r: float = 6.5,
    washer_h: float = 1.6,
    head_r: float = 5.0,
    head_h: float = 4.6,
) -> None:
    """Add a fused washer + 6-sided hex bolt head protruding along axis * direction inside active BuildPart."""
    px, py, pz = pos
    d = 1.0 if direction >= 0 else -1.0
    embed = 1.0
    if axis == "X":
        rot = (0, 90, 0)
        z_dir = (d, 0, 0)
        w_center = (px + d * (washer_h - embed) * 0.5, py, pz)
        h_origin = (px + d * washer_h, py, pz)
    elif axis == "Y":
        rot = (90, 0, 0)
        z_dir = (0, d, 0)
        w_center = (px, py + d * (washer_h - embed) * 0.5, pz)
        h_origin = (px, py + d * washer_h, pz)
    else:
        rot = (0, 0, 0)
        z_dir = (0, 0, d)
        w_center = (px, py, pz + d * (washer_h - embed) * 0.5)
        h_origin = (px, py, pz + d * washer_h)

    with Locations(w_center):
        Cylinder(washer_r, washer_h + embed, rotation=rot)
    with BuildSketch(Plane(origin=h_origin, z_dir=z_dir)) as sk:
        RegularPolygon(head_r, 6)
    extrude(sk.sketch, amount=head_h)


def add_coolant_hose_barb(
    pos: tuple[float, float, float],
    axis: str,
    direction: float,
    stem_r: float = 4.8,
    collar_r: float = 7.2,
    barb_r: float = 6.2,
) -> None:
    """Add a machined hex collar + 3-ribbed liquid-coolant hose barb inside active BuildPart."""
    px, py, pz = pos
    d = 1.0 if direction >= 0 else -1.0
    if axis == "X":
        rot = (0, 90, 0)
        z_dir = (d, 0, 0)
        pt = lambda offset: (px + d * offset, py, pz)
    elif axis == "Y":
        rot = (90, 0, 0)
        z_dir = (0, d, 0)
        pt = lambda offset: (px, py + d * offset, pz)
    else:
        rot = (0, 0, 0)
        z_dir = (0, 0, d)
        pt = lambda offset: (px, py, pz + d * offset)

    # Stem spanning -2..+26 mm along direction
    with Locations(pt(12.0)):
        Cylinder(stem_r, 28.0, rotation=rot)
    # Hex wrench collar at 1.0..6.0 mm
    with BuildSketch(Plane(origin=pt(1.0), z_dir=z_dir)) as sk:
        RegularPolygon(collar_r, 6)
    extrude(sk.sketch, amount=5.0)
    # Retaining shoulder collar + 2 conical barb beads
    with Locations(pt(7.2)):
        Cylinder(stem_r + 1.1, 2.4, rotation=rot)
    for b_off in (12.5, 19.0):
        cone_rot = (0, 90 if d > 0 else -90, 0) if axis == "X" else ((90 if d < 0 else -90, 0, 0) if axis == "Y" else (0, 0 if d > 0 else 180, 0))
        with Locations(pt(b_off)):
            Cone(barb_r, stem_r - 0.1, 4.5, rotation=cone_rot)


def build_housing_and_cover() -> tuple[Shape, Shape]:
    """Build finned outer EvMotor housing (with bolted end-bells, stator coolant barbs & HV bosses) and InverterCover."""
    with BuildPart() as housing:
        # Main ribbed barrel (x = -180..+180)
        Cylinder(144.0, 360.0, rotation=(0, 90, 0))
        # Circumferential + longitudinal waffle cooling fins
        for fx in (-140.0, -105.0, -70.0, -35.0, 0.0, 35.0, 70.0, 105.0, 140.0):
            with Locations((fx, 0, 0)):
                Cylinder(159.0, 7.0, rotation=(0, 90, 0))
        for lz_sgn in (-1.0, 1.0):
            for ly_ang in (-26.0, 0.0, -52.0):
                la = math.radians(ly_ang)
                with Locations((0.0, 150.0 * math.sin(la), lz_sgn * 150.0 * math.cos(la))):
                    Box(310.0, 7.0, 14.0, rotation=(ly_ang * lz_sgn, 0, 0))
        # Carve flat top saddle for inverter coldplate clearance (y > 160 cleared, pad at y=142..160)
        with Locations((0, 186.0, 0)):
            Box(276.0, 52.0, 184.0, mode=Mode.SUBTRACT)
        with Locations((0, 151.0, 0)):
            Box(260.0, 18.0, 170.0)
        # Cast hoist lifting lug on front-right upper shoulder (outside InverterCover z=+-97)
        with Locations((120.0, 132.0, 114.0)):
            Box(28.0, 32.0, 12.0)
            Cylinder(7.5, 16.0, mode=Mode.SUBTRACT)
        # Lower dyno mounting pedestals (bottom y = -183 mm)
        for mx in (-105.0, 105.0):
            with Locations((mx, -158.0, 0)):
                Box(46.0, 50.0, 210.0)
        # Side HV stator terminal bosses at z = +-152
        for sz in (-152.0, 152.0):
            with Locations((70.0, 48.0, sz)):
                Box(68.0, 44.0, 28.0)
        # Stator jacket liquid-coolant manifold boss & twin hose barbs on +Z side (x = -86, -54)
        with Locations((-70.0, 52.0, 140.0)):
            Box(58.0, 30.0, 24.0)
        for cx in (-86.0, -54.0):
            add_coolant_hose_barb((cx, 52.0, 151.5), "Z", 1.0, stem_r=4.6, collar_r=7.0, barb_r=6.0)

        # Drive-end (-X) & non-drive-end (+X) bolted end-bells + 8 radial stiffening ribs + bearing bosses
        with Locations((-186.0, 0, 0)):
            Cylinder(142.0, 16.0, rotation=(0, 90, 0))
        with Locations((-178.0, 0, 0)):
            Cylinder(48.0, 20.0, rotation=(0, 90, 0))
        with Locations((186.0, 0, 0)):
            Cylinder(142.0, 16.0, rotation=(0, 90, 0))
        with Locations((178.0, 0, 0)):
            Cylinder(48.0, 24.0, rotation=(0, 90, 0))
        for ex_rib in (-194.5, 194.5):
            for r_i in range(8):
                ra = r_i * (math.pi / 4.0) + math.pi / 12.0
                with Locations((ex_rib, 86.0 * math.cos(ra), 86.0 * math.sin(ra))):
                    Box(4.5, 62.0, 7.5, rotation=(math.degrees(ra), 0, 0))
        with Locations((198.0, 0, 0)):
            Cylinder(56.0, 14.0, rotation=(0, 90, 0))
        # Circular 6-pin Deutsch resolver signal receptacle on +X resolver cap
        with Locations((198.0, 0.0, 61.0)):
            Cylinder(9.5, 16.0)
            Cylinder(7.2, 12.0, mode=Mode.SUBTRACT)

        # 12 perimeter hex flange bolts on both end-bells + 6 on resolver cap
        for ex, d_x in ((-194.0, -1.0), (194.0, 1.0)):
            for b_idx in range(12):
                ba = b_idx * (2.0 * math.pi / 12.0)
                add_hex_flange_bolt(
                    (ex, 131.0 * math.cos(ba), 131.0 * math.sin(ba)),
                    "X",
                    d_x,
                    washer_r=7.0,
                    washer_h=1.6,
                    head_r=5.4,
                    head_h=5.0,
                )
        for b_idx in range(6):
            ba = b_idx * (2.0 * math.pi / 6.0)
            add_hex_flange_bolt(
                (205.0, 49.0 * math.cos(ba), 49.0 * math.sin(ba)),
                "X",
                1.0,
                washer_r=4.2,
                washer_h=1.2,
                head_r=3.3,
                head_h=3.6,
            )

        # Hollow main stator bore + end-bell deep-groove bearing pockets & shaft seal bores
        Cylinder(127.0, 344.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((-191.0, 0, 0)):
            Cylinder(25.0, 18.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((-178.5, 0, 0)):
            Cylinder(36.3, 18.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((173.0, 0, 0)):
            Cylinder(36.3, 24.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        with Locations((191.0, 0, 0)):
            Cylinder(26.0, 18.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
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
        # Bottom mounting flange skirt (y = 160.5..167.5)
        with Locations((0, 164.0, 0)):
            Box(284.0, 7.0, 194.0)
        # Top cooling fins + raised central HV warning plaque pad
        for fx in range(-105, 115, 22):
            with Locations((float(fx), 252.5, 0)):
                Box(6.0, 8.0, 164.0)
        with Locations((0.0, 255.2, 0.0)):
            Box(56.0, 3.6, 46.0)
        # Rectangular 24-pin CAN/LV control header shroud on -Z wall
        with Locations((-68.0, 206.0, -90.0)):
            Box(42.0, 20.0, 10.0)
        with Locations((-68.0, 206.0, -93.0)):
            Box(36.0, 14.0, 8.0, mode=Mode.SUBTRACT)
        # Twin circular HV interlock connector barrels on +Z wall (x = 76, 104, y = 208)
        for hx in (76.0, 104.0):
            with Locations((hx, 208.0, 89.5)):
                Cylinder(11.5, 7.0)
            with Locations((hx, 208.0, 99.0)):
                Cylinder(8.8, 12.0)
            with Locations((hx, 208.0, 99.5)):
                Cylinder(10.0, 2.8)
            # External O-ring groove for orange interlock seal
            with Locations((hx, 208.0, 95.7)):
                Cylinder(9.2, 3.4, mode=Mode.SUBTRACT)
                Cylinder(7.6, 3.6)
        # 16 perimeter hex flange bolts on InverterCover mounting flange
        for fx in (-112.0, -56.0, 0.0, 56.0, 112.0):
            for fz in (-92.0, 92.0):
                add_hex_flange_bolt(
                    (fx, 167.5, fz),
                    "Y",
                    1.0,
                    washer_r=4.4,
                    washer_h=1.2,
                    head_r=3.4,
                    head_h=3.6,
                )
        for fz in (-70.0, 0.0, 70.0):
            for fx in (-137.0, 137.0):
                add_hex_flange_bolt(
                    (fx, 167.5, fz),
                    "Y",
                    1.0,
                    washer_r=4.4,
                    washer_h=1.2,
                    head_r=3.4,
                    head_h=3.6,
                )
        # Hollow interior clearing coldplate/capacitors/PCB/busbars
        with Locations((0, 198.0, 0)):
            Box(248.0, 77.0, 158.0, mode=Mode.SUBTRACT)
        # HV cable exit bores on +X wall
        for gz in (-48.0, 48.0):
            with Locations((132.0, 198.0, gz)):
                Cylinder(11.5, 22.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Coldplate coolant hose barb pass-through bores on -X wall
        for cz in (-34.0, 34.0):
            with Locations((-134.0, 165.5, cz)):
                Cylinder(6.8, 28.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        # Inner socket bores for twin HV interlock connectors
        for hx in (76.0, 104.0):
            with Locations((hx, 208.0, 99.5)):
                Cylinder(6.2, 14.0, mode=Mode.SUBTRACT)

    return housing.part, inv_cover.part


def build_stator_and_hairpins() -> tuple[Shape, list[Shape]]:
    """Build 36-slot T-shoe laminated stator core w/ cooling channels and interwoven copper hairpins + neutral ring."""
    with BuildPart() as stator_steel:
        Cylinder(125.5, 248.0, rotation=(0, 90, 0))
        Cylinder(80.5, 254.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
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
        # Re-open inner bore + 36 semi-closed T-shoe stator slots (clearing hairpins R=86.2..90.8 & 98.2..102.8)
        Cylinder(80.5, 254.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for idx in range(36):
            a = idx * (2.0 * math.pi / 36.0)
            with Locations((0, 97.5 * math.cos(a), 97.5 * math.sin(a))):
                Box(256.0, 26.0, 6.6, rotation=(math.degrees(a), 0, 0), mode=Mode.SUBTRACT)
            with Locations((0, 82.0 * math.cos(a), 82.0 * math.sin(a))):
                Box(256.0, 6.5, 2.6, rotation=(math.degrees(a), 0, 0), mode=Mode.SUBTRACT)

    # Interwoven 36-slot dual-layer copper hairpins + 3-phase bus rings + -X neutral star ring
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
            if phase == 0:
                # Concentric neutral star-point busbar ring on -X weld end (x = -161.5)
                with Locations((-161.5, 0, 0)):
                    Cylinder(106.0, 3.4, rotation=(0, 90, 0))
                    Cylinder(102.4, 5.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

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

                if phase == 0 and idx in (0, 12, 24):
                    with Locations((-157.8, 94.5 * math.cos(a_mid), 94.5 * math.sin(a_mid))):
                        Box(8.0, 3.6, 3.6, rotation=(math.degrees(a_mid), 0, 0))
                    with Locations((-161.5, 99.5 * math.cos(a_mid), 99.5 * math.sin(a_mid))):
                        Box(3.4, 11.0, 3.6, rotation=(math.degrees(a_mid), 0, 0))

                # Lead jumper linking +X crown apex cleanly to its phase bus ring
                lead_len = ring_x - 154.0
                with Locations((154.0 + lead_len * 0.5, 94.5 * math.cos(a_mid), 94.5 * math.sin(a_mid))):
                    Box(lead_len + 1.5, 3.8, 3.8, rotation=(math.degrees(a_mid), 0, 0))
                rad_span = ring_r - 94.0
                with Locations((ring_x, (94.0 + rad_span * 0.5) * math.cos(a_mid), (94.0 + rad_span * 0.5) * math.sin(a_mid))):
                    Box(3.4, rad_span + 1.5, 3.6, rotation=(math.degrees(a_mid), 0, 0))

        hairpins.extend(phase_part.part.solids())

    return stator_steel.part, hairpins


def build_deep_groove_bearing(
    x_center: float,
    inner_r: float = 21.0,
    outer_r: float = 35.5,
    width: float = 14.0,
    ball_count: int = 10,
) -> Shape:
    """Build a connected deep-groove ball bearing (inner/outer races, cage & spheres) along X."""
    mid_r = 0.5 * (inner_r + outer_r)
    ball_r = (outer_r - inner_r) * 0.23
    with BuildPart() as i_race:
        with Locations((x_center, 0, 0)):
            Cylinder(inner_r + 4.8, width, rotation=(0, 90, 0))
            Cylinder(inner_r - 0.5, width + 2.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    with BuildPart() as o_race:
        with Locations((x_center, 0, 0)):
            Cylinder(outer_r, width, rotation=(0, 90, 0))
            Cylinder(outer_r - 4.4, width + 2.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    with BuildPart() as cage:
        with Locations((x_center, 0, 0)):
            Cylinder(mid_r + 1.0, width * 0.62, rotation=(0, 90, 0))
            Cylinder(mid_r - 1.0, width * 0.70, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
    with BuildPart() as brg:
        for idx in range(ball_count):
            ang = idx * (2.0 * math.pi / ball_count)
            with Locations((x_center, mid_r * math.cos(ang), mid_r * math.sin(ang))):
                Sphere(ball_r)
            insert(i_race.part)
            insert(o_race.part)
            insert(cage.part)
    return brg.part


def build_rotor_and_magnets() -> tuple[Shape, list[Shape], Shape]:
    """Build skewed 8-pole Dual-V IPM Rotor core + bearings + resolver ring, RotorMagnets, and stationary ResolverStator."""
    with BuildPart() as rotor_core:
        # Central hub core + hollow splined output shaft (-240..+182 mm)
        Cylinder(29.0, 276.0, rotation=(0, 90, 0))
        with Locations((-29.0, 0, 0)):
            Cylinder(21.0, 422.0, rotation=(0, 90, 0))
        with Locations((-164.0, 0, 0)):
            Cylinder(24.5, 8.0, rotation=(0, 90, 0))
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
        # 8-lobe resolver ring at +X shaft end (x = +142..+156) + shaft locknut
        with Locations((149.0, 0, 0)):
            Cylinder(33.0, 14.0, rotation=(0, 90, 0))
        for r_idx in range(8):
            ra = r_idx * (2.0 * math.pi / 8.0)
            with Locations((149.0, 33.5 * math.cos(ra), 33.5 * math.sin(ra))):
                Box(14.0, 6.5, 7.0, rotation=(math.degrees(ra), 0, 0))
        with BuildSketch(Plane.YZ.offset(158.5)):
            RegularPolygon(24.5, 6)
        extrude(amount=2.5, both=True)

        # 3 stepped axial lamination stacks with 1.0 mm inter-stack groove, q-axis notches & cooling ducts
        seg_centers = (-83.0, 0.0, 83.0)
        for s_idx, sx in enumerate(seg_centers):
            skew_deg = (s_idx - 1) * 2.2
            with Locations((sx, 0, 0)):
                Cylinder(77.5, 82.0, rotation=(0, 90, 0))
            for p in range(8):
                ang = p * (2.0 * math.pi / 8.0) + math.radians(skew_deg)
                q_ang = ang + math.pi / 8.0
                # Flux-barrier lightening bore & inter-pole axial rotor cooling duct
                with Locations((sx, 33.0 * math.cos(ang), 33.0 * math.sin(ang))):
                    Cylinder(3.2, 83.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
                with Locations((sx, 36.0 * math.cos(q_ang), 36.0 * math.sin(q_ang))):
                    Cylinder(3.6, 83.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
                # Outer surface q-axis reluctance torque-ripple reduction notch
                with Locations((sx, 77.4 * math.cos(q_ang), 77.4 * math.sin(q_ang))):
                    Box(83.0, 2.8, 3.4, rotation=(math.degrees(q_ang), 0, 0), mode=Mode.SUBTRACT)
                # Dual-V pockets (outer V at R=62, inner V at R=45)
                for sgn in (-1.0, 1.0):
                    o_ang = ang + sgn * math.radians(11.5)
                    with Locations((sx, 62.0 * math.cos(o_ang), 62.0 * math.sin(o_ang))):
                        Box(83.0, 5.0, 12.5, rotation=(math.degrees(ang) + sgn * 26.0, 0, 0), mode=Mode.SUBTRACT)
                    i_ang = ang + sgn * math.radians(8.5)
                    with Locations((sx, 45.0 * math.cos(i_ang), 45.0 * math.sin(i_ang))):
                        Box(83.0, 4.6, 11.0, rotation=(math.degrees(ang) + sgn * 22.0, 0, 0), mode=Mode.SUBTRACT)

        # Hollow concentric shaft bore through rotor hub & splined shaft (-242..+184 mm)
        with Locations((-29.0, 0, 0)):
            Cylinder(11.5, 426.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)

    # Visible deep-groove ball bearings at drive-end (-178.5) and non-drive-end (+172.0)
    brg_de = build_deep_groove_bearing(-178.5, inner_r=21.0, outer_r=35.5, width=14.0, ball_count=10)
    brg_nde = build_deep_groove_bearing(172.0, inner_r=21.0, outer_r=35.5, width=14.0, ball_count=10)
    rotor_part = rotor_core.part + brg_de + brg_nde

    # Stationary 12-tooth variable-reluctance resolver stator ring encircling 8-lobe resolver (R_in >= 40.5 > 37.5)
    with BuildPart() as resolver_stator:
        with Locations((149.0, 0, 0)):
            Cylinder(54.0, 13.0, rotation=(0, 90, 0))
            Cylinder(44.5, 16.0, rotation=(0, 90, 0), mode=Mode.SUBTRACT)
        for rs_i in range(12):
            rsa = rs_i * (2.0 * math.pi / 12.0)
            with Locations((149.0, 42.8 * math.cos(rsa), 42.8 * math.sin(rsa))):
                Box(11.5, 4.4, 4.4, rotation=(math.degrees(rsa), 0, 0))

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

    return rotor_part, magnets, resolver_stator.part


def build_inverter_and_cables():
    """Build 800V SiC power stack sub-nodes, current transducers, detailed PCB ICs/magnetics & HV cables."""
    # 1. Liquid-cooled pin-fin coldplate
    with BuildPart() as coldplate:
        with Locations((0, 164.5, 0)):
            Box(242.0, 8.0, 152.0)
        for gz in (-32.0, 0.0, 32.0):
            with Locations((-55.0, 164.5, gz)):
                Cylinder(11.8, 10.0, rotation=(90, 0, 0), mode=Mode.SUBTRACT)
        # Dense perimeter cooling pin-fin array + 4 corner M5 hex hold-down bolts
        for px in range(-110, 115, 11):
            for pz in (-68.0, -61.0, 61.0, 68.0):
                with Locations((float(px), 170.5, pz)):
                    Cylinder(2.4, 4.0, rotation=(90, 0, 0))
        for cx_b in (-114.0, 114.0):
            for cz_b in (-71.0, 71.0):
                add_hex_flange_bolt((cx_b, 168.5, cz_b), "Y", 1.0, washer_r=3.6, washer_h=1.0, head_r=2.8, head_h=2.8)
        # Coolant inlet/outlet hex collars & barbed hose nipples on -X edge (y=165.5, z=+-34)
        for cz in (-34.0, 34.0):
            add_coolant_hose_barb((-139.0, 165.5, cz), "X", -1.0, stem_r=4.6, collar_r=6.8, barb_r=5.9)
            with Locations((-130.0, 165.5, cz)):
                Cylinder(4.8, 20.0, rotation=(0, 90, 0))

    # 2. InverterInternals: copper DBC substrates, laminated planar DC-link busbars, AC phase leads & HV block
    with BuildPart() as inv_copper:
        # 3 Copper DBC substrates under SiC modules
        for sz in (-32.0, 0.0, 32.0):
            with Locations((-55.0, 170.2, sz)):
                Box(44.0, 2.8, 28.0)
            with Locations((-55.0, 132.5, sz)):
                Box(10.0, 7.0, 8.0)
        # Laminated planar DC-link busbars (+DC & -DC separated by 2.5 mm) + M5 cap terminal bolts
        with Locations((26.0, 206.0, 0.0)):
            Box(176.0, 3.0, 112.0)
        with Locations((26.0, 211.5, 0.0)):
            Box(176.0, 3.0, 112.0)
        for cz in (-45.0, -15.0, 15.0, 45.0):
            for tx_off in (-5.5, 5.5):
                with Locations((52.0 + tx_off, 214.0, cz)):
                    Cylinder(2.4, 2.4, rotation=(90, 0, 0))
        # Busbar risers from DBC/modules to planar busbars
        for sz in (-32.0, 0.0, 32.0):
            with Locations((-30.0, 189.0, sz)):
                Box(8.0, 34.0, 10.0)
        # Front HV DC terminal bulkhead block
        with Locations((116.0, 198.0, 0.0)):
            Box(14.0, 28.0, 120.0)

    # Hall-effect closed-loop phase current sensor housings around the 3 copper busbar risers (above SiC top 184.9)
    with BuildPart() as current_sensors:
        for sz in (-32.0, 0.0, 32.0):
            with Locations((-30.0, 189.2, sz)):
                Box(14.0, 6.8, 19.0)
                Box(10.4, 9.5, 12.4, mode=Mode.SUBTRACT)

    # 3. 3-phase SiC MOSFET power modules (flanged baseplates + creepage ribs + Kelvin headers) + ceramic glands
    sic_parts: list[Shape] = []
    for sz in (-32.0, 0.0, 32.0):
        with BuildPart() as mod:
            with Locations((-55.0, 173.2, sz)):
                Box(42.0, 2.0, 26.0)
            with Locations((-55.0, 178.0, sz)):
                Box(38.0, 10.4, 24.0)
            for rx_off in (-10.0, 0.0, 10.0):
                with Locations((-55.0 + rx_off, 184.0, sz)):
                    Box(2.6, 1.8, 22.0)
            with Locations((-70.0, 185.5, sz)):
                Box(4.5, 4.6, 9.0)
        sic_parts.append(mod.part)
        with BuildPart() as gland:
            with Locations((-55.0, 149.5, sz)):
                Cylinder(9.5, 25.0, rotation=(90, 0, 0))
        sic_parts.append(gland.part)

    # 4. Cylindrical DC-link film capacitor bank (4 cans w/ stepped potting collars & twin terminals)
    cap_parts: list[Shape] = []
    for cz in (-45.0, -15.0, 15.0, 45.0):
        with BuildPart() as cap:
            with Locations((52.0, 185.8, cz)):
                Cylinder(13.5, 33.2, rotation=(90, 0, 0))
            with Locations((52.0, 202.8, cz)):
                Cylinder(11.4, 1.2, rotation=(90, 0, 0))
            for tx_off in (-5.5, 5.5):
                with Locations((52.0 + tx_off, 203.6, cz)):
                    Cylinder(2.1, 1.0, rotation=(90, 0, 0))
        cap_parts.append(cap.part)

    # 5. Green FR-4 Gate-driver PCB (x = -92..-35.5 clears -34.0 copper risers) + separate ICs & magnetics
    with BuildPart() as gate_pcb:
        with Locations((-63.8, 195.0, 0.0)):
            Box(56.4, 2.4, 124.0)
        # 4 mounting standoffs (y = 169.1..193.8, 0.6mm clear above coldplate 168.5)
        for sx in (-86.0, -41.0):
            for sz in (-54.0, 54.0):
                with Locations((sx, 181.45, sz)):
                    Cylinder(3.2, 24.5, rotation=(90, 0, 0))

    with BuildPart() as pcb_chips:
        # 6 isolated gate-driver SOIC-16W ASIC packages (0.4 mm clear above PCB y=196.2)
        for ix in (-79.0, -45.0):
            for iz in (-32.0, 0.0, 32.0):
                with Locations((ix, 197.6, iz)):
                    Box(10.0, 2.0, 13.5)
        # Central automotive real-time control DSP LQFP-144 + 16-pin LV control header shroud
        with Locations((-62.0, 197.6, 50.0)):
            Box(15.0, 2.0, 15.0)
        with Locations((-62.0, 198.9, -49.0)):
            Box(16.0, 4.6, 10.0)

    with BuildPart() as pcb_magnetics:
        # 3 Kapton-wrapped planar gate-drive pulse transformers + 4 corner brass standoff screw heads
        for iz in (-32.0, 0.0, 32.0):
            with Locations((-62.0, 198.2, iz)):
                Box(11.5, 3.2, 12.5)
        for sx in (-86.0, -41.0):
            for sz in (-54.0, 54.0):
                with Locations((sx, 197.3, sz)):
                    Cylinder(3.2, 1.4, rotation=(90, 0, 0))

    # 6. Twin Safety-Orange HV cables + strain-relief hex glands (straight axial exit clears x=123 bulkhead & R=11.5 bore)
    hv_cables: list[Shape] = []
    for sz in (-1.0, 1.0):
        with BuildPart() as cable:
            with BuildLine():
                sp = Spline(
                    (126.5, 198.0, 48.0 * sz),
                    (145.0, 198.0, 48.0 * sz),
                    (178.0, 172.0, 118.0 * sz),
                    (145.0, 96.0, 186.0 * sz),
                    (70.0, 48.0, 176.0 * sz),
                )
            with BuildSketch(Plane(sp.position_at(0), z_dir=sp.tangent_at(0))):
                Circle(7.4)
            sweep()
            with Locations((137.5, 198.0, 48.0 * sz)):
                Cylinder(10.6, 9.0, rotation=(0, 90, 0))
            with BuildSketch(Plane(origin=(142.2, 198.0, 48.0 * sz), z_dir=(1, 0, 0))):
                RegularPolygon(10.2, 6)
            extrude(amount=4.2)
            with Locations((70.0, 48.0, 172.5 * sz)):
                Cylinder(10.6, 9.0)
            with BuildSketch(Plane(origin=(70.0, 48.0, 177.2 * sz), z_dir=(0, 0, sz))):
                RegularPolygon(10.2, 6)
            extrude(amount=4.2)
        hv_cables.append(cable.part)

    # Twin HV interlock orange silicone ring seals & inner HVIL plugs on InverterCover +Z wall
    for hx in (76.0, 104.0):
        with BuildPart() as seal_ring:
            with Locations((hx, 208.0, 95.7)):
                Cylinder(10.5, 3.0)
                Cylinder(7.8, 3.4, mode=Mode.SUBTRACT)
        hv_cables.append(seal_ring.part)
        with BuildPart() as hvil_plug:
            with Locations((hx, 208.0, 99.5)):
                Cylinder(5.8, 12.0)
            for pz in (-2.2, 2.2):
                with Locations((hx + pz, 208.0, 105.0)):
                    Cylinder(1.2, 3.0)
        hv_cables.append(hvil_plug.part)

    return (
        coldplate.part,
        inv_copper.part,
        current_sensors.part,
        sic_parts,
        cap_parts,
        gate_pcb.part,
        pcb_chips.part,
        pcb_magnetics.part,
        hv_cables,
    )


def build_and_export() -> dict:
    housing, inv_cover = build_housing_and_cover()
    stator_steel, hairpins = build_stator_and_hairpins()
    rotor_core, magnets, resolver_stator = build_rotor_and_magnets()
    (
        coldplate,
        inv_copper,
        current_sensors,
        sic_parts,
        cap_parts,
        gate_pcb,
        pcb_chips,
        pcb_magnetics,
        hv_cables,
    ) = build_inverter_and_cables()

    nodes: list[NodeSpec] = [
        NodeSpec("EvMotor", [housing], (92, 102, 118, 255), 0.78, 0.30, (0, 0, 0), 0.50),
        NodeSpec("ResolverStator", [resolver_stator], (56, 88, 108, 255), 0.84, 0.28, (0, 0, 0), 0.45, parent_name="EvMotor"),
        NodeSpec("StatorCore", [stator_steel], (58, 66, 78, 255), 0.86, 0.32, (0, 0, 0), 0.45),
        NodeSpec("CopperHairpins", hairpins, (217, 119, 6, 255), 0.92, 0.20, (0, 0, 0), 0.85),
        NodeSpec("Rotor", [rotor_core], (54, 64, 76, 255), 0.86, 0.28, (0, 0, 0), 0.45),
        NodeSpec(
            "RotorMagnets",
            magnets,
            (218, 226, 236, 255),
            0.94,
            0.14,
            (0, 0, 0),
            0.45,
            parent_name="Rotor",
        ),
        NodeSpec("InverterCover", [inv_cover], (75, 85, 99, 255), 0.80, 0.28, (0, 0, 0), 0.55),
        NodeSpec("InverterInternals", [inv_copper], (208, 128, 42, 255), 0.90, 0.22, (0, 0, 0), 0.45),
        NodeSpec(
            "InverterCurrentSensors",
            [current_sensors],
            (30, 34, 42, 255),
            0.30,
            0.42,
            (0, 0, 0),
            0.42,
            parent_name="InverterInternals",
        ),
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
        NodeSpec(
            "InverterPcbChips",
            [pcb_chips],
            (32, 36, 44, 255),
            0.22,
            0.38,
            (0, 0, 0),
            0.38,
            parent_name="InverterGatePcb",
        ),
        NodeSpec(
            "InverterPcbMagnetics",
            [pcb_magnetics],
            (218, 168, 44, 255),
            0.68,
            0.28,
            (0, 0, 0),
            0.38,
            parent_name="InverterGatePcb",
        ),
        NodeSpec("HvCables", hv_cables, (255, 94, 0, 255), 0.10, 0.40, (0, 0, 0), 0.35),
    ]

    step_path = ROOT / "cad" / "exports" / "ev-motor.step"
    glb_path = ROOT / "public" / "models" / "ev-motor.glb"
    audit = audit_nodes_in_memory(nodes)
    stats = export_assembly_step_and_glb(nodes, step_path, glb_path, material_prefix="ev")
    stats["audit"] = audit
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
print("EV_EXPORT_OK", out["stats"]["glbBytes"], out["stats"]["totalTriangles"], out["stats"]["solidCount"], out["stats"]["audit"])
result = Compound(children=[])
