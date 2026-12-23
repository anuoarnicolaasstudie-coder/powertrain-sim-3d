"""Stationary castings of the 2.0 L inline-4: block, main caps, head, gasket, covers and oil pan.

Each casting that hides the internals also gets a ``*_Section`` twin: a true B-Rep cut (quarter over
cylinder 1 and half of cylinder 2 on the intake side) whose cut faces carry the ``sectionPaint`` role.
"""
from __future__ import annotations

import math

from cad_helpers import *  # noqa: F403
from export_utils import FaceRule, MaterialPart, NodeSpec, section_rules
from ice_params import *  # noqa: F403

X = (1.0, 0.0, 0.0)
Y = (0.0, 1.0, 0.0)
Z = (0.0, 0.0, 1.0)

BLOCK_X0, BLOCK_X1 = -205.0, 202.0
RAIL_Y = -58.0
HEAD_X0 = -212.0
HEAD_TOP = 326.0
HEAD_BOLT_Z = 52.0
BELL_BOLT_R = 150.0
BELL_FLANGE_R = 158.0
COVER_FRONT_X = 236.5
# (y, z) outline shared by block front flange, head front flange, timing cover and cam-cover chain bulge
TIMING_HALF = [(326.0, 114.0), (300.0, 114.0), (66.0, 80.0), (22.0, 82.0), (-58.0, 92.0)]


def mirror_z(half: list[V2]) -> list[V2]:
    """Close a +z half outline into a symmetric (y, z) polygon."""
    return list(half) + [(y, -z) for y, z in reversed(half)]


def section_box(y0: float = -400.0, y1: float = 500.0, x0: float = CUT_X) -> Part:
    """The quarter removed from sectioned castings."""
    return box(x0, 400.0, y0, y1, CUT_Z, 400.0)


CUT_RULES = section_rules(((CUT_X, 0, 0), X), ((0, 0, CUT_Z), Z))


def section_twin(node: NodeSpec, tool: Shape | None = None) -> NodeSpec:
    """Cut a full casting node with ``tool`` (default quarter), dropping parts that vanish."""
    tool = tool or section_box()
    bb = tool.bounding_box()
    parts = []
    for p in node.parts:
        kept: list[Shape] = []
        for sh in p.shapes:
            b = sh.bounding_box()
            if b.max.X <= bb.min.X or b.max.Z <= bb.min.Z or b.max.Y <= bb.min.Y:
                kept.append(sh)
                continue
            if b.min.X >= bb.min.X and b.min.Z >= bb.min.Z and b.min.Y >= bb.min.Y:
                continue
            res = sh - tool
            kept += [s for s in res.solids() if s.volume > 1.0]
        if kept:
            parts.append(MaterialPart(p.role, kept, p.face_rules, p.deflection_mm, p.angular_deflection_rad))
    return NodeSpec(
        f"{node.name}_Section", pivot_mm=node.pivot_mm, deflection_mm=node.deflection_mm,
        angular_deflection_rad=node.angular_deflection_rad, parts=parts, parent_name=node.parent_name,
        section_rules=CUT_RULES, in_step=False,
    )


# --------------------------------------------------------------------------- cylinder block
def head_bolt_xz() -> list[V2]:
    return [(mx, sz * HEAD_BOLT_Z) for mx in MAIN_X_MM for sz in (-1, 1)]


def bell_bolts() -> list[tuple[float, float, float]]:
    """(angle, y, z) of the 10 bellhousing bolts; the lower three thread into the oil pan flange."""
    out = []
    for i in range(10):
        a = math.radians(36.0 * i)
        out.append((a, BELL_BOLT_R * math.cos(a), BELL_BOLT_R * math.sin(a)))
    return out


def _bell_flange() -> Part:
    """Scalloped bellhousing flange: rim plate with ten bolt lugs."""
    rim = cx(BELL_FLANGE_R - 4.0, BLOCK_X0, BLOCK_X0 + 11.0)
    lugs = [cx(11.0, BLOCK_X0, BLOCK_X0 + 15.0, y, z) for _, y, z in bell_bolts()]
    return fuse([rim] + lugs)


def _block() -> Part:
    x0, x1 = BLOCK_X0, BLOCK_X1
    solids: list[Shape] = []
    # Scalloped siamese barrel walls with head-bolt columns
    for c in CYL_X_MM:
        solids.append(rod((c, 84.0, 0), (c, DECK_Y_MM, 0), 62.5))
    solids.append(box(x0, x1, 84.0, DECK_Y_MM, -50.0, 50.0))
    for bx, bz in head_bolt_xz():
        solids.append(rod((bx, 70.0, bz), (bx, DECK_Y_MM, bz), 12.5))
    solids.append(box(x0, x1, DECK_Y_MM - 11.0, DECK_Y_MM, -66.0, 66.0))
    # Flared deep-skirt crankcase
    case = [(112.0, 57.0), (88.0, 61.0), (52.0, 89.0), (RAIL_Y, 92.0)]
    solids.append(poly_x(mirror_z(case), x0, x1, {1: 14.0, 2: 16.0, 5: 16.0, 6: 14.0}))
    solids.append(box(x0, x1, RAIL_Y, RAIL_Y + 9.0, -99.0, 99.0))
    # Main-bulkhead ribs, longitudinal girdle ribs, diagonal bracing
    rib = [(196.0, 60.0), (112.0, 63.0), (90.0, 68.0), (54.0, 95.5), (RAIL_Y + 4.0, 97.0)]
    for mx in MAIN_X_MM[1:4]:
        solids.append(poly_x(mirror_z(rib), mx - 3.5, mx + 3.5, {2: 14.0, 3: 14.0, 6: 14.0, 7: 14.0}))
    for sz in (-1, 1):
        solids.append(box(x0, x1, 8.0, 15.0, *sorted((sz * 80.0, sz * 96.5))))
        solids.append(box(x0, x1, 128.0, 134.0, *sorted((sz * 45.0, sz * 65.5))))
        for i in range(4):
            a, b = MAIN_X_MM[i + 1] + 6, MAIN_X_MM[i] - 6
            if i % 2:
                a, b = b, a
            solids.append(poly_z([(a, -46), (a + 6, -46), (b + 3, 10), (b - 3, 10)], *sorted((sz * 80.0, sz * 95.0))))
    # Bellhousing flange (upper portion) with gussets
    flange = _bell_flange() & box(-260, 0, RAIL_Y, 200, -200, 200)
    solids.append(flange)
    for sz in (-1, 1):
        for gy, gz in (((-36.0, 136.0), (62.0, 128.0)) if sz < 0 else ((66.0, 126.0),)):
            z_in = 88.0 if gy < 0 else 74.0
            solids.append(poly_y([(x0 + 4, sz * gz), (x0 + 4, sz * z_in), (x0 + 74, sz * z_in)], gy - 4, gy + 4))
        solids.append(poly_x([(150.0, sz * 30.0), (150.0, sz * 38.0), (90.0, sz * 38.0), (90.0, sz * 30.0)], x0, x0 + 14))
    # Front flange carrying the timing cover
    front = poly_x(mirror_z([(DECK_Y_MM, 95.0)] + TIMING_HALF[2:]), x1 - 12.0, x1)
    solids.append(front)
    # Bosses: engine mount pads, oil-filter pad, knock sensor, core plugs, dipstick, drain
    for px, py in ((168.0, 28.0), (168.0, -30.0), (112.0, 28.0), (112.0, -30.0)):
        solids.append(rod((px, py, 80), (px, py, 104.0), 11.0))
    solids.append(rod((-44.0, 12.0, 80), (-44.0, 12.0, 103.0), 36.0))
    solids.append(rod((-44.0, 142.0, 50), (-44.0, 142.0, 70.0), 11.0))
    for sz in (-1, 1):
        for c in CYL_X_MM:
            solids.append(rod((c, 172.0, sz * 40), (c, 172.0, sz * 66.0), 20.0))
    for px in (-150.0, 60.0):
        solids.append(rod((px, 40.0, -80), (px, 40.0, -100.0), 12.0))
    body = fuse(solids)

    cuts: list[Shape] = []
    # Open-deck coolant jacket around the siamese barrels
    outer = fuse([rod((c, 118.0, 0), (c, DECK_Y_MM + 1, 0), 57.0) for c in CYL_X_MM])
    inner = fuse([rod((c, 110.0, 0), (c, DECK_Y_MM + 2, 0), 50.5) for c in CYL_X_MM]
                 + [box(-144, 144, 110, DECK_Y_MM + 2, -16, 16)])
    cuts.append(cut(outer, [inner]))
    # Crank bays, bores, main tunnel
    bay = [(RAIL_Y - 1, 85.0), (48.0, 83.0), (86.0, 52.0)]
    for c in CYL_X_MM:
        cuts.append(poly_x(mirror_z(bay), c - 36.0, c + 36.0, {1: 14.0, 4: 14.0}))
        cuts.append(rod((c, 60.0, 0), (c, DECK_Y_MM + 2, 0), 46.0))
    cuts.append(cx(30.0, x0 - 2, x1 + 2))
    # Register for the main caps
    for mx in MAIN_X_MM:
        cuts.append(box(mx - 14.0, mx + 14.0, RAIL_Y - 1, 0.0, -48.1, 48.1))
    cuts.append(cx(139.0, x0 - 1, x0 + 2.5) & box(-260, 0, RAIL_Y - 1, 200, -200, 200))
    cuts.append(box(x1 - 12.0, x1 + 1, RAIL_Y - 1, 40, -48.1, 48.1))
    # Head-bolt holes, core plugs, breather/drain-back passages, tapped bosses
    cuts += [rod((bx, DECK_Y_MM - 60, bz), (bx, DECK_Y_MM + 1, bz), 5.5) for bx, bz in head_bolt_xz()]
    for sz in (-1, 1):
        cuts += [rod((c, 172.0, sz * 55.0), (c, 172.0, sz * 67.0), 15.5) for c in CYL_X_MM]
        cuts += [rod((mx, 96.0, sz * 34.0), (mx, DECK_Y_MM + 1, sz * 34.0), 3.0) for mx in MAIN_X_MM[1:4]]
    cuts += [rod((px, py, 92), (px, py, 105), 5.0) for px, py in ((168, 28), (168, -30), (112, 28), (112, -30))]
    cuts += [cx(4.6, x0 - 1, x0 + 20, y, z) for _, y, z in bell_bolts() if y > RAIL_Y]
    cuts.append(cx(20.2, x0 - 1, x0 + 40, *STARTER_YZ))
    # Main oil gallery with feeds to every main bearing
    cuts.append(cx(6.0, x0 + 30, x1 + 1, 62.0, -66.0))
    cuts += [rod((mx, 62.0, -66.0), (mx, 20.0, -21.0), 2.6) for mx in MAIN_X_MM]
    return cut(body, cuts)


def block_nodes() -> list[NodeSpec]:
    """Aluminium open-deck block with cast-in iron liners, core plugs, rear seal carrier and main caps."""
    x0, x1 = BLOCK_X0, BLOCK_X1
    body = split_solids(_block())[:1]
    liners = [rod((c, 90.0, 0), (c, DECK_Y_MM, 0), 46.0, BORE_MM / 2) for c in CYL_X_MM]
    plugs = []
    for sz in (-1, 1):
        for c in CYL_X_MM:
            cup = rod((c, 172.0, sz * 58.0), (c, 172.0, sz * 64.4), 15.5) - rod((c, 172.0, sz * 59.6), (c, 172.0, sz * 66), 13.9)
            plugs.append(cup)
    carrier = revolve_x([(x0 - 8.0, 47.0), (x0 - 8.0, 60.0), (x0 - 3.0, 64.0), (x0 - 3.0, 76.0), (x0 + 2.5, 76.0),
                         (x0 + 2.5, 47.0)], radius=0.8)
    lip = revolve_x([(x0 - 7.4, 42.3), (x0 - 7.4, 46.9), (x0 + 1.5, 46.9), (x0 + 1.5, 44.5), (x0 - 5.0, 44.5), (x0 - 5.0, 42.3)])
    carrier_bolts = bolts([(x0 - 3.0, 70.0 * math.cos(a), 70.0 * math.sin(a)) for a in
                           (math.radians(60 * i + 30) for i in range(6))], (-1, 0, 0), 6)
    knock = [fuse([rod((-44, 142, 70), (-44, 142, 82), 9.0), box(-50, -38, 124, 139, 72, 82)])]
    text = text_solid("1998 CC", 13.0, Plane(origin=(-148.0, 34.0, 92.0), z_dir=Z, x_dir=X), 1.6)
    machined = [
        FaceRule("machinedAluminum", "plane", (0, DECK_Y_MM, 0), Y),
        FaceRule("machinedAluminum", "plane", (x1, 0, 0), X),
        FaceRule("machinedAluminum", "plane", (x0, 0, 0), X),
        FaceRule("machinedAluminum", "plane", (0, RAIL_Y, 0), Y),
        FaceRule("machinedAluminum", "plane", (0, 0, 104.0), Z),
        FaceRule("machinedAluminum", "plane", (0, 0, 103.0), Z),
        FaceRule("machinedAluminum", "plane", (0, 0, -100.0), Z),
        FaceRule("machinedAluminum", "cyl", radius=30.0, normal=X),
        FaceRule("machinedAluminum", "cyl", radius=15.5, normal=Z),
    ]
    block = NodeSpec("Block", deflection_mm=0.35, angular_deflection_rad=0.3, parts=[
        MaterialPart("castAluminum", body, machined),
        MaterialPart("castIron", liners, [FaceRule("honedIron", "cyl", radius=BORE_MM / 2, normal=Y)], 0.12, 0.12),
        MaterialPart("zincYellow", plugs),
        MaterialPart("dieCastAluminum", [carrier]),
        MaterialPart("matteCarbonRubber", [lip]),
        MaterialPart("zincPlated", carrier_bolts),
        MaterialPart("dlcBlack", knock),
        MaterialPart("machinedAluminum", text, deflection_mm=0.2),
    ])

    caps, cap_bolts, shells = [], [], []
    for mx in MAIN_X_MM:
        w = 11.0 if abs(mx) < 190 else 9.5
        c = mx if abs(mx) < 190 else mx - math.copysign(1.2, mx)
        cap = poly_x(mirror_z([(0.0, 48.0), (-38.0, 48.0), (-40.0, 25.0), (-47.0, 20.0)]), c - w, c + w, {1: 4.0, 6: 4.0})
        cap = cut(cap, [cx(30.0, mx - 20, mx + 20)])
        caps.append(cap)
        cap_bolts += bolts([(c, -38.6, sz * 37.0) for sz in (-1, 1)], (0, -1, 0), 10, "twelve")
        for half in ((0.03, 60.0), (-60.0, -0.03)):
            shells.append(cx(29.98, mx - 9.4, mx + 9.4, r_in=MAIN_R + 0.03) & box(-300, 300, *half, -60, 60))
    main_caps = NodeSpec("CrankMainCaps", parent_name="Block", deflection_mm=0.2, angular_deflection_rad=0.25, parts=[
        MaterialPart("nodularIron", caps, [FaceRule("groundSteel", "plane", (0, 0, 0), Y)]),
        MaterialPart("bearingOverlay", shells),
        MaterialPart("blackOxide", cap_bolts),
    ])
    return [block, section_twin(block), main_caps]


# --------------------------------------------------------------------------- cylinder head
def _bezier(p0: V3, p1: V3, p2: V3, p3: V3, t: float) -> tuple[V3, V3]:
    u = 1 - t
    pos = tuple(u**3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t**3 * d for a, b, c, d in zip(p0, p1, p2, p3))
    tan = tuple(3 * u * u * (b - a) + 6 * u * t * (c - b) + 3 * t * t * (d - c) for a, b, c, d in zip(p0, p1, p2, p3))
    return pos, tan  # type: ignore[return-value]


INTAKE_PORT_Y, EXHAUST_PORT_Y = 262.0, 250.0


def port_solid(intake: bool, vx: float, grow: float = 0.0) -> Part:
    """One port branch from the valve throat to the head flange (relative to the cylinder axis)."""
    s = 1.0 if intake else -1.0
    d = valve_dir(intake)
    p0 = valve_axis_point(1.0, intake, vx)
    lead = 18.0
    p1 = tuple(a + lead * b for a, b in zip(p0, d))
    end_y, slope, r0, r1, r2 = (
        (INTAKE_PORT_Y, 0.20, INTAKE_HEAD_R - 2.5, 12.7, 14.6) if intake else (EXHAUST_PORT_Y, -0.10, EXHAUST_HEAD_R - 2.5, 11.9, 13.4)
    )
    ex = math.copysign(14.5 if intake else 12.5, vx)
    p3 = (ex, end_y, s * 90.0)
    p2 = (ex, end_y - slope * 36.0, s * 54.0)
    stations = []
    for i in range(7):
        t = i / 6
        pos, tan = _bezier(p0, p1, p2, p3, t)
        r = r0 + (r1 - r0) * min(1.0, t / 0.45) if t < 0.45 else r1 + (r2 - r1) * (t - 0.45) / 0.55
        stations.append((pos, tan, r + grow))
    return loft_circles(stations)


def _head() -> Part:
    prof = [(HEAD_Y0, 68.0), (236.0, 70.0), (240.0, 82.0), (284.0, 82.0), (300.0, 90.0), (HEAD_TOP, 90.0)]
    solids = [poly_x(mirror_z(prof), HEAD_X0, BLOCK_X1, {1: 5.0, 2: 5.0, 3: 8.0, 4: 8.0, 7: 8.0, 8: 8.0, 9: 5.0, 10: 5.0})]
    # Port flanges stand proud of the casting as machined pads
    for c in CYL_X_MM:
        for sz, py, hw, hh in ((1, INTAKE_PORT_Y, 38.0, 20.0), (-1, EXHAUST_PORT_Y, 34.0, 19.0)):
            pad = poly_z([(c - hw, py - hh), (c + hw, py - hh), (c + hw, py + hh), (c - hw, py + hh)],
                         *sorted((sz * 70.0, sz * 88.0)), radius=16.0)
            solids.append(pad)
            for ox, oy in ((-44.0, 10.0), (44.0, -8.0)):
                solids.append(rod((c + ox, py + oy, sz * 70.0), (c + ox, py + oy, sz * 88.0), 7.5))
    solids.append(box(-190, 190, 253, 259, 70, 87.0))
    solids.append(box(-190, 190, 243, 249, -87.0, -70))
    # Front chain flange, cover rail bosses
    solids.append(poly_x(mirror_z([TIMING_HALF[0], TIMING_HALF[1], (HEAD_Y0, 95.0)]), BLOCK_X1 - 10.0, BLOCK_X1))
    solids.append(box(HEAD_X0, BLOCK_X1, HEAD_TOP - 9.0, HEAD_TOP, -97.0, 97.0))
    body = fuse(solids)

    # --- cavities
    floor = 300.0
    cavity = box(HEAD_X0 + 5.0, 184.0, floor, HEAD_TOP + 5, -84.0, 84.0)
    body = body - cavity
    adds: list[Shape] = []
    for mx in MAIN_X_MM:
        a, b = (184.0, 200.8) if mx > 190 else (mx - 9.5, mx + 9.5)
        for sz in (-1, 1):
            tower = poly_x([(floor - 2, sz * 28.0), (floor - 2, sz * 84.5), (CAM_Y_MM, sz * 84.0), (CAM_Y_MM, sz * 29.0)], a, b)
            adds.append(tower)
    for c in CYL_X_MM:
        adds.append(rod((c, floor - 2, 0), (c, 341.0, 0), 16.5))
        for intake in (True, False):
            for vx in (-VALVE_DX, VALVE_DX):
                adds.append(rod(valve_axis_point(56.0, intake, c + vx), valve_axis_point(93.0, intake, c + vx), 19.4))
    body = fuse([body] + adds)

    cuts: list[Shape] = [box(200.8, 203, 296, 400, -84, 84)]
    va = math.radians(VALVE_ANGLE_DEG)
    ridge = VALVE_SEAT_Y_MM + VALVE_SEAT_Z_MM * math.tan(va)
    edge = ridge - 60 * math.tan(va)
    roof = [(edge, -60.0), (ridge, 0.0), (edge, 60.0), (190.0, 60.0), (190.0, -60.0)]
    for c in CYL_X_MM:
        # Pent-roof chamber square to both valve rows, with sloped squish ends
        pent = poly_x(roof, c - 50, c + 50) & rod((c, 200, 0), (c, 250, 0), BORE_MM / 2)
        pent = pent & poly_z([(c - 43.2, 200), (c + 43.2, 200), (c + 43.2, HEAD_Y0), (c + 30.5, 237), (c - 30.5, 237), (c - 43.2, HEAD_Y0)], -60, 60)
        cuts.append(pent)
        cuts += [rod((c, 225, 0), (c, 262, 0), 6.0), rod((c, 255.0, 0), (c, 345, 0), 12.6)]
        for intake in (True, False):
            hr = INTAKE_HEAD_R if intake else EXHAUST_HEAD_R
            for vx in (-VALVE_DX, VALVE_DX):
                at = Pos(c, 0, 0)
                cuts.append(at * port_solid(intake, vx))
                pt = lambda l: valve_axis_point(l, intake, c + vx)  # noqa: E731
                cuts.append(rod(pt(-3.0), pt(6.5), hr + 1.4))
                cuts.append(rod(pt(12.0), pt(52.0), 5.5))
                cuts.append(rod(pt(SPRING_SEAT_L), pt(70.0), 12.6))
                cuts.append(rod(pt(66.0), pt(125.0), BUCKET_R + 0.04))
    for sz in (-1, 1):
        cuts.append(cx(CAM_JOURNAL_R + 0.03, -215, 205, CAM_Y_MM, sz * CAM_Z_MM))
        for mx in MAIN_X_MM:
            cuts.append(rod((mx, HEAD_Y0 - 1, sz * HEAD_BOLT_Z), (mx, 292, sz * HEAD_BOLT_Z), 5.7))
    # Coolant core: longitudinal gallery between the port rows, cross passages at the bolt planes
    core = fuse([box(-182, 182, 244.0, 261.0, -12.0, 12.0)]
                + [box(mx - 7.5, mx + 7.5, 244.0, 261.0, -36.0, 36.0) for mx in MAIN_X_MM[1:4]])
    keep: list[Shape] = []
    for c in CYL_X_MM:
        keep.append(rod((c, 230, 0), (c, 270, 0), 17.0))
        for intake in (True, False):
            hr = INTAKE_HEAD_R if intake else EXHAUST_HEAD_R
            for vx in (-VALVE_DX, VALVE_DX):
                keep.append(rod(valve_axis_point(-10, intake, c + vx), valve_axis_point(45, intake, c + vx), hr + 2.5))
    core = cut(core, keep)
    cuts += [s for s in core.solids() if s.volume > 200]
    cuts += [rod((mx, HEAD_Y0 - 1, sz * 24.0), (mx, 246, sz * 24.0), 4.5) for mx in MAIN_X_MM[1:4] for sz in (-1, 1)]
    return cut(body, cuts)


SPRING_SEAT_L = 46.0


def _cam_caps() -> list[tuple[float, float, Part]]:
    """Ten machined camshaft caps as (x, z, solid)."""
    out = []
    for mx in MAIN_X_MM:
        a, b = (184.4, 200.4) if mx > 190 else (mx - 8.5, mx + 8.5)
        for sz in (-1, 1):
            z = sz * CAM_Z_MM
            half = [(CAM_Y_MM + 0.04, 26.5), (CAM_Y_MM + 9.0, 26.5), (CAM_Y_MM + 9.0, 15.0), (CAM_Y_MM + 18.5, 8.0)]
            prof = [(y, z + dz) for y, dz in mirror_z(half)]
            cap = poly_x(prof, a, b, {0: 0.0, 1: 2.0, 2: 3.0, 3: 5.0, 4: 5.0, 5: 3.0, 6: 2.0})
            cap = cut(cap, [cx(CAM_JOURNAL_R + 0.03, -230, 230, CAM_Y_MM, z)])
            out.append((mx, z, cap))
    return out


def head_nodes() -> list[NodeSpec]:
    """Pent-roof 4-valve head with siamese ports, seats, guides, stem seals, cam caps and MLS gasket."""
    body = split_solids(_head())[:1]
    seats, guides, seals = [], [], []
    for intake in (True, False):
        hr = INTAKE_HEAD_R if intake else EXHAUST_HEAD_R
        tilt = Rot(VALVE_ANGLE_DEG if intake else -VALVE_ANGLE_DEG, 0, 0)
        ring = revolve(Plane.XY * Polygon(
            (hr + 0.05, 0.0), (hr + 1.4, 0.0), (hr + 1.4, 6.5), (hr - 2.5, 6.5), (hr - 2.5, 2.6), (hr - 1.44, 1.56),
            align=None), axis=Axis.Y)
        guide = rod((0, 22.0, 0), (0, 52.0, 0), 5.5, STEM_R + 0.03)
        seal = revolve(Plane.XY * Polygon((5.55, 47.5), (7.4, 47.5), (7.4, 53.5), (4.6, 57.5), (STEM_R + 0.03, 57.5),
                                          (STEM_R + 0.03, 52.05), (5.55, 52.05), align=None), axis=Axis.Y)
        for c in CYL_X_MM:
            for vx in (-VALVE_DX, VALVE_DX):
                at = Pos(*valve_axis_point(0.0, intake, c + vx)) * tilt
                seats.append(at * ring)
                guides.append(at * guide)
                seals.append(at * seal)
    va = math.radians(VALVE_ANGLE_DEG)
    ridge = (0.0, VALVE_SEAT_Y_MM + VALVE_SEAT_Z_MM * math.tan(va), 0.0)
    machined = [
        FaceRule("machinedAluminum", "plane", (0, HEAD_Y0, 0), Y),
        FaceRule("machinedAluminum", "plane", (0, HEAD_TOP, 0), Y),
        FaceRule("machinedAluminum", "plane", (0, CAM_Y_MM, 0), Y),
        FaceRule("machinedAluminum", "plane", (BLOCK_X1, 0, 0), X),
        FaceRule("machinedAluminum", "plane", (200.8, 0, 0), X),
        FaceRule("machinedAluminum", "plane", (0, 0, 88.0), Z),
        FaceRule("machinedAluminum", "plane", (0, 0, -88.0), Z),
        FaceRule("machinedAluminum", "plane", ridge, (0, math.cos(va), math.sin(va))),
        FaceRule("machinedAluminum", "plane", ridge, (0, math.cos(va), -math.sin(va))),
        FaceRule("machinedAluminum", "cyl", radius=BORE_MM / 2, normal=Y),
        FaceRule("machinedAluminum", "cyl", radius=BUCKET_R + 0.04),
        FaceRule("machinedAluminum", "cyl", radius=CAM_JOURNAL_R + 0.03, normal=X),
        FaceRule("machinedAluminum", "cyl", radius=12.6),
    ]
    head = NodeSpec("CylinderHead", deflection_mm=0.35, angular_deflection_rad=0.32, parts=[
        MaterialPart("castAluminum", body, machined),
        MaterialPart("groundSteel", seats, deflection_mm=0.15),
        MaterialPart("bronzeGuide", guides, deflection_mm=0.15),
        MaterialPart("matteCarbonRubber", seals, deflection_mm=0.15),
    ])

    caps = _cam_caps()

    def cap_node(name: str, items, in_step: bool) -> NodeSpec:
        pts = [((a[0] if a[0] < 190 else 192.4), CAM_Y_MM + 9.0, a[1] + o) for a in items for o in (-20.5, 20.5)]
        return NodeSpec(name, parent_name="CylinderHead", deflection_mm=0.2, angular_deflection_rad=0.25, in_step=in_step, parts=[
            MaterialPart("machinedAluminum", [a[2] for a in items]),
            MaterialPart("blackOxide", bolts(pts, Y, 7, "hexflange")),
        ])

    cam_caps = cap_node("CamCaps", caps, True)
    cam_caps_cut = cap_node("CamCaps_Section", [c for c in caps if not (c[0] > CUT_X and c[1] > 0)], False)
    # Section copies stay siblings of the head so they are not hidden together with the full casting
    cam_caps.parent_name = cam_caps_cut.parent_name = None

    outline = [(HEAD_X0 + 8, -66), (BLOCK_X1 - 0.5, -66), (BLOCK_X1 - 0.5, 66), (HEAD_X0 + 8, 66)]
    sheet = poly_y(outline, DECK_Y_MM + 0.02, HEAD_Y0 - 0.02, 7.0)
    holes = [rod((c, 200, 0), (c, 230, 0), 43.6) for c in CYL_X_MM]
    holes += [rod((bx, 200, bz), (bx, 230, bz), 5.9) for bx, bz in head_bolt_xz()]
    holes += [rod((mx, 200, sz * 24.0), (mx, 230, sz * 24.0), 4.0) for mx in MAIN_X_MM[1:4] for sz in (-1, 1)]
    gasket = NodeSpec("HeadGasket", deflection_mm=0.15, angular_deflection_rad=0.2, parts=[
        MaterialPart("mlsGasket", [cut(sheet, holes)])])
    return [head, section_twin(head), cam_caps, cam_caps_cut, gasket, section_twin(gasket)]


# --------------------------------------------------------------------------- cam cover
def _hump(off: float) -> list[V2]:
    """Twin-hump cam-cover profile (y, z) shrunk by ``off``."""
    return mirror_z([
        (HEAD_TOP - (6.0 if off else 0.0), 92.0 - off), (352.0, 92.0 - off), (377.0 - off, 74.0 - 0.5 * off),
        (377.0 - off, 42.0 + 0.4 * off), (357.0 - off, 25.0 + off * 0.6),
    ])


def _bulge(off: float) -> list[V2]:
    return mirror_z([
        (HEAD_TOP - (6.0 if off else 0.0), 114.0 - off), (362.0, 114.0 - off), (399.0 - off, 88.0 - 0.6 * off),
    ])


def valve_cover_nodes() -> list[NodeSpec]:
    """Crinkle-red cam cover with chain bulge, coil valley, lettering, breather, phaser solenoid and filler cap."""
    x0, x1 = HEAD_X0, 246.0
    radii = {1: 14.0, 2: 13.0, 3: 12.0, 4: 8.0, 5: 8.0, 6: 12.0, 7: 13.0, 8: 14.0}
    bulge_r = {1: 14.0, 2: 24.0, 3: 24.0, 4: 14.0}
    r_in = {k: max(3.0, v - 4.0) for k, v in radii.items()}
    outer = fuse([
        poly_x(_hump(0.0), x0, 206.0, radii),
        poly_x(_bulge(0.0), 197.0, x1, bulge_r),
        # Gasket flange and bolt ears
        box(x0, BLOCK_X1, HEAD_TOP, HEAD_TOP + 6.0, -97.0, 97.0),
        poly_x(mirror_z([(HEAD_TOP, 120.0), (HEAD_TOP + 6.5, 120.0)]), 197.0, x1),
    ])
    ends = [e for e in outer.edges() if abs(e.center().X - x1) < 0.01 and e.center().Y > 340 or abs(e.center().X - x0) < 0.01 and e.center().Y > 336]
    outer = try_fillet(outer, ends, (6.0, 4.0, 2.0))
    ribs = []
    for sz in (-1, 1):
        for k in range(3):
            zc = sz * (52.0 + 6.0 * k)
            ribs.append(box(-196.0, -96.0, 374.0, 379.0, zc - 1.6, zc + 1.6))
    bosses = [rod((c, 350, 0), (c, 361.0, 0), 17.0) for c in CYL_X_MM]
    ears = [rod((c + 31.0, 350, 0), (c + 31.0, 361.0, 0), 7.0) for c in CYL_X_MM]
    neck = rod((-60.0, 372, CAM_Z_MM), (-60.0, 385.0, CAM_Z_MM), 24.0)
    ocv = rod((221.0, 380, 57.0), (221.0, 406.0, 57.0), 16.0)
    body = fuse([outer] + ribs + bosses + ears + [neck, ocv])
    inner = fuse([poly_x(_hump(4.2), x0 + 4.2, 210.0, r_in), poly_x(_bulge(4.2), 201.2, x1 - 4.2, {k: v - 4.0 for k, v in bulge_r.items()})])
    body = cut(body, [inner] + [rod((c, 330, 0), (c, 370, 0), 13.6) for c in CYL_X_MM]
               + [rod((-60, 360, CAM_Z_MM), (-60, 390, CAM_Z_MM), 18.5), rod((221, 380, 57), (221, 410, 57), 11.0)])
    # Plug-well tubes hang inside the cover down to the head towers
    tubes = [rod((c, 341.4, 0), (c, 354.0, 0), 16.4, 13.6) for c in CYL_X_MM]
    body = fuse([body] + tubes)

    top = Plane(origin=(18.0, 377.0, 58.0), z_dir=Y, x_dir=X)
    letters = text_solid("DOHC 16V", 17.0, top, 1.6)
    letters += text_solid("DOHC 16V", 17.0, Plane(origin=(18.0, 377.0, -58.0), z_dir=Y, x_dir=(-1, 0, 0)), 1.6)
    letters += text_solid("2.0", 24.0, Plane(origin=(124.0, 377.0, 58.0), z_dir=Y, x_dir=X), 1.6)
    letters += text_solid("1-3-4-2", 8.0, Plane(origin=(-96.0, 357.0, 0.0), z_dir=Y, x_dir=X), 1.0)
    rail = []
    for sz in (-1, 1):
        rail += [(x, HEAD_TOP + 6.0, sz * 94.2) for x in (-200.0, -120.0, -40.0, 40.0, 120.0)]
        rail += [(224.0, HEAD_TOP + 6.5, sz * 116.6)]
    ear = fuse([rod((x, HEAD_TOP, z), (x, HEAD_TOP + 6.0 + (0.5 if x > 200 else 0), z), 8.0) for x, _, z in rail])
    body = fuse([body, ear])
    fasteners = bolts(rail, Y, 6, "hexflange")
    breather = [rod((-176.0, 377, -58), (-176.0, 392, -58), 9.0, 5.5), rod((-176.0, 386, -58), (-176.0, 386, -92), 7.0, 4.8)]
    solenoid = [rod((221, 404.0, 57), (221, 424.0, 57), 13.0), rod((221, 424, 57), (221, 428, 57), 10.0)]
    plug = [box(213, 229, 408, 420, 69, 86)]
    machined = [
        FaceRule("machinedAluminum", "plane", (0, 361.0, 0), Y),
        FaceRule("machinedAluminum", "plane", (0, 379.0, 0), Y),
        FaceRule("machinedAluminum", "plane", (0, 385.0, 0), Y),
        FaceRule("machinedAluminum", "plane", (0, 406.0, 0), Y),
        FaceRule("machinedAluminum", "plane", (0, HEAD_TOP, 0), Y),
    ]
    cover = NodeSpec("ValveCover", deflection_mm=0.3, angular_deflection_rad=0.26, parts=[
        MaterialPart("rossoCrinkle", split_solids(body)[:1], machined),
        MaterialPart("machinedAluminum", letters, deflection_mm=0.12),
        MaterialPart("zincPlated", fasteners),
        MaterialPart("glassNylon", breather),
        MaterialPart("satinBlack", solenoid),
        MaterialPart("connectorGrey", plug),
    ])
    cap_body = rod((-60, 385.05, CAM_Z_MM), (-60, 398, CAM_Z_MM), 23.0)
    grips = [Pos(-60, 0, CAM_Z_MM) * box(20.5, 25.0, 387, 397, -3, 3).rotate(Axis.Y, 30.0 * i) for i in range(12)]
    bar = Pos(-60, 0, CAM_Z_MM) * (box(-21, 21, 397, 405, -9.0, 0.0))
    cap = fuse([cut(cap_body, grips), bar])
    icon = text_solid("OIL", 9.0, Plane(origin=(-60.0, 398.0, CAM_Z_MM + 13), z_dir=Y, x_dir=X), 0.8)
    filler = NodeSpec("OilFillerCap", parent_name="ValveCover", deflection_mm=0.2, angular_deflection_rad=0.25, parts=[
        MaterialPart("glassNylon", [cap]), MaterialPart("signalYellow", icon, deflection_mm=0.1)])
    return [cover, section_twin(cover), filler]


# --------------------------------------------------------------------------- timing cover
def timing_cover_nodes() -> list[NodeSpec]:
    """Die-cast front cover with perimeter bolts, ribs, crank seal and crank-angle sensor."""
    x0, x1 = BLOCK_X1, COVER_FRONT_X
    out = mirror_z(TIMING_HALF)
    rad = {1: 30.0, 2: 60.0, 3: 30.0, 6: 30.0, 7: 60.0, 8: 30.0}

    def grown(d: float) -> list[V2]:
        half = [(TIMING_HALF[0][0], TIMING_HALF[0][1] - d)] + [(y, z - d * 1.05) for y, z in TIMING_HALF[1:-1]]
        return mirror_z(half + [(TIMING_HALF[-1][0] + d, TIMING_HALF[-1][1] - d * 1.25)])

    outer = fuse([
        poly_x(out, x0, x0 + 8.0, rad),
        poly_x(grown(7.0), x0, x1, rad),
        poly_x(mirror_z([(326.0, 110.0), (292.0, 110.0), (262.0, 87.0)]), x0, 246.0, {1: 16.0, 2: 10.0, 3: 10.0, 4: 16.0}),
    ])
    # Structural ribs and pads on the front face
    ribs = []
    for i in range(7):  # fan of stiffening ribs radiating from the water-pump pad
        a = math.radians(-54.0 + 18.0 * i)
        c, s = math.cos(a), math.sin(a)
        wy, wz = WATER_PUMP[0], WATER_PUMP[1]
        reach = (150.0, 150.0, 138.0, 98.0)[abs(i - 3)]
        ribs.append(poly_x([(wy + 46 * c - 2.4 * s, wz + 46 * s + 2.4 * c), (wy + reach * c - 1.8 * s, wz + reach * s + 1.8 * c),
                            (wy + reach * c + 1.8 * s, wz + reach * s - 1.8 * c), (wy + 46 * c + 2.4 * s, wz + 46 * s - 2.4 * c)],
                           x1 - 1.5, x1 + 3.4))
    pump_pad = cx(50.0, x0 + 6, x1 + 1.2, WATER_PUMP[0], WATER_PUMP[1])
    seal_boss = cx(44.0, x0 + 6, x1 + 0.6)
    pts = polyline_points(mirror_z([(322.0, 114.0)] + TIMING_HALF[1:-1] + [(-54.0, 91.0)]), 56.0, inset=2.2)
    pts = [p for p in pts if p[0] < 318.0]
    ears = [cx(7.6, x0, x0 + 8.0, y, z) for y, z in pts]
    body = fuse([outer, pump_pad, seal_boss] + ribs + ears)
    cavity = fuse([
        poly_x(grown(11.5), x0 - 1, x1 - 4.0, {k: max(4, v - 6) for k, v in rad.items()}),
        poly_x(mirror_z([(330.0, 106.2), (293.0, 106.2), (264.0, 82.0)]), x0 - 1, 242.0, {1: 12.0, 2: 6.0, 3: 6.0, 4: 12.0}),
    ])
    body = cut(body, [cavity, cx(33.0, x0 - 5, x1 + 5)])
    lip = DAMPER_NOSE_R + 0.1
    seal = revolve_x([(x1 - 9, lip), (x1 - 6.5, lip), (x1 - 6, 28.5), (x1 - 3, 28.5), (x1 - 3, lip + 0.8), (x1 - 0.6, lip + 0.8),
                      (x1 - 0.6, 32.95), (x1 - 9, 32.95)])
    lettering = text_solid("2.0 DOHC", 20.0, Plane(origin=(246.0, 306.0, 0.0), z_dir=X, x_dir=(0, 0, -1)), 1.4)
    sensor = [fuse([rod((216.0, -34.0, -70.0), (216.0, -44.0, -100.0), 7.5), Pos(216, -46, -106) * Rot(-18, 0, 0) * Box(15, 16, 14)])]
    cover = NodeSpec("TimingCover", deflection_mm=0.35, angular_deflection_rad=0.3, parts=[
        MaterialPart("dieCastAluminum", split_solids(body)[:1], [
            FaceRule("machinedAluminum", "plane", (x0, 0, 0), X), FaceRule("machinedAluminum", "plane", (x1 + 1.2, 0, 0), X),
            FaceRule("machinedAluminum", "plane", (x1 + 0.6, 0, 0), X)]),
        MaterialPart("matteCarbonRubber", [seal]),
        MaterialPart("machinedAluminum", lettering, deflection_mm=0.15),
        MaterialPart("zincPlated", bolts([(x0 + 8.0, y, z) for y, z in pts], X, 6, "hexflange")),
        MaterialPart("glassNylon", sensor),
    ])
    return [cover, section_twin(cover, section_box(x0=100.0))]


# --------------------------------------------------------------------------- oil pan
def oil_pan_nodes() -> list[NodeSpec]:
    """Stepped cast oil pan with finned sump, windage tray, pickup and drain plug."""
    top = RAIL_Y - 0.1
    x0, x1 = BLOCK_X0, BLOCK_X1
    shallow = poly_x(mirror_z([(top, 91.0), (-84.0, 88.0), (-97.0, 70.0)]), x0, x1, {1: 12.0, 2: 12.0, 3: 12.0, 4: 12.0})
    sump_side = [(x0 + 6, top - 4), (54.0, top - 4), (54.0, -90.0), (28.0, -148.0), (x0 + 24, -148.0), (x0 + 6, -118.0)]
    sump = poly_z(sump_side, -84.0, 84.0, {2: 10.0, 3: 16.0, 4: 12.0, 5: 10.0})
    sump = sump & poly_x(mirror_z([(top, 84.0), (-120.0, 80.0), (-148.0, 58.0)]), x0, x1, {1: 16.0, 2: 14.0, 3: 14.0, 4: 16.0})
    rail = box(x0, x1, top - 8.0, top, -99.0, 99.0)
    flange = _bell_flange() & box(-260, 0, -200, top, -200, 200)
    fins = [box(-168.0, 18.0, -154.0, -140.0, z - 1.8, z + 1.8) for z in (-45, -30, -15, 0, 15, 30, 45)]
    side_ribs = [poly_x(mirror_z([(top - 4, 92.0), (-112.0, 84.5), (-126.0, 70.0)]), x - 3, x + 3) for x in (-150.0, -96.0, -42.0, 12.0)]
    front_ribs = [poly_x(mirror_z([(top - 4, 92.0), (-86.0, 91.0), (-101.0, 70.0)]), x - 3, x + 3) for x in (96.0, 144.0)]
    drain_boss = rod((40.0, -120.0, 30.0), (56.0, -127.2, 30.0), 13.0)
    pts = [(x, sz * 94.5) for sz in (-1, 1) for x in (-172.0, -114.0, -57.0, 0.0, 57.0, 114.0, 172.0)]
    ears = [rod((x, top - 8.0, z), (x, top, z), 8.4) for x, z in pts]
    body = fuse([shallow, sump, rail, flange, drain_boss] + fins + side_ribs + front_ribs + ears)
    cavity = fuse([
        poly_x(mirror_z([(top + 1, 86.0), (-82.0, 83.5), (-92.5, 67.0)]), x0 + 14, x1 - 6, {1: 8.0, 2: 8.0, 3: 8.0, 4: 8.0}),
        poly_z([(x0 + 14, top), (48.5, top), (48.5, -90.0), (24.5, -142.5), (x0 + 27, -142.5), (x0 + 14, -116.0)], -79, 79,
               {2: 6.0, 3: 12.0, 4: 8.0, 5: 6.0})
        & poly_x(mirror_z([(top, 79.0), (-118.0, 75.0), (-142.5, 55.0)]), x0, x1, {1: 12.0, 2: 10.0, 3: 10.0, 4: 12.0}),
        cx(48.0, x0 - 1, x0 + 15),
    ])
    body = cut(body, [cavity, cx(139.0, x0 - 1, x0 + 2.5)] + [cx(4.6, x0 - 1, x0 + 20, y, z) for _, y, z in bell_bolts() if y < top])

    tray = cut(box(-176.0, 24.0, -90.0, -88.8, -74.0, 74.0), [
        box(x, x + 34, -92, -86, z - 2.5, z + 2.5) for x in (-164, -112, -60, -8) for z in (-52, -36, -20, 20, 36, 52)
    ] + [box(-94, -68, -92, -86, 46, 80)])
    pickup = [
        # Swings outboard past the windage tray and up into the bulkhead port, clear of the rod sweep
        tube([(-66.0, -128.0, 0.0), (-66.0, -113.0, 0.0), (-70.0, -104.0, 26.0), (-78.0, -98.0, 52.0), (-81.0, -80.0, 65.0), (-81.0, -60.2, 65.0)],
             8.0, 6.5),
    ]
    bell = taper((-66.0, -138.0, 0), (-66.0, -126.0, 0), 26.0, 10.0) - taper((-66.0, -138.1, 0), (-66.0, -127.5, 0), 24.0, 7.0)
    pickup.append(bell - rod((-66, -130, 0), (-66, -120, 0), 6.5))
    screen = [rod((-66.0, -137.6, 0), (-66.0, -136.8, 0), 23.8)]
    pan = NodeSpec("OilPan", deflection_mm=0.35, angular_deflection_rad=0.3, parts=[
        MaterialPart("castAluminum", split_solids(body)[:1], [
            FaceRule("machinedAluminum", "plane", (0, top, 0), Y), FaceRule("machinedAluminum", "plane", (x0, 0, 0), X)]),
        MaterialPart("zincPlated", bolts([(x, top - 8.0, z) for x, z in pts], (0, -1, 0), 6)),
        MaterialPart("zincYellow", [tray]),
        MaterialPart("satinBlack", pickup),
        MaterialPart("brushedCopper", screen),
    ])
    d = Vector(16.0, -7.2, 0).normalized()
    base = Vector(56.0, -127.2, 30.0)
    washer = rod(tuple(base + d * 0.05), tuple(base + d * 1.6), 11.0)
    plug = bolts([tuple(base + d * 1.65)], tuple(d), 14)
    drain = NodeSpec("SumpDrainPlug", parent_name="OilPan", deflection_mm=0.15, parts=[
        MaterialPart("brushedCopper", [washer]), MaterialPart("zincPlated", plug)])
    return [pan, section_twin(pan), drain]
